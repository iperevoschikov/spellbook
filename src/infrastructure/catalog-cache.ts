import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { legacyArtUrl } from "./scryfall";
import { normalize } from "../domain/collection";
import type {
  CatalogCache,
  CatalogEntry,
  CatalogCard,
  CatalogPrinting,
  CatalogVersion,
  Installed,
  Rules,
  SearchRules,
} from "../domain/catalog";

interface Schema extends DBSchema {
  meta: { key: string; value: Installed };
  printings: { key: [string, string]; value: Stored };
  rules: { key: [string, string]; value: Rules };
}

// Keep reversible and alternate face layouts distinct from their ordinary printings.
export function rulesKey({ printing, rules }: CatalogCard) {
  return printing.oracleId + ":" + rules.name;
}

type Stored = CatalogPrinting & { rule: string };

function searchable(r: Rules): SearchRules {
  const faces = [r, ...(r.faces ?? [])];
  return {
    type: normalize(faces.map((f) => f.type).join("\n")),
    text: normalize(faces.map((f) => f.text).join("\n")),
    colors: [...new Set(faces.flatMap((f) => f.colors ?? []))]
      .join("")
      .toLowerCase(),
    identity: r.identity.join("").toLowerCase(),
    manaValue: r.manaValue,
    formats: Object.keys(r.legalities).filter(
      (key) => r.legalities[key] === "legal",
    ),
  };
}

export class LocalCatalog implements CatalogCache {
  private connection?: Promise<IDBPDatabase<Schema>>;
  private db() {
    return (this.connection ??= openDB<Schema>("mtg-spellbook-catalog", 1, {
      upgrade(db) {
        db.createObjectStore("meta");
        db.createObjectStore("printings");
        db.createObjectStore("rules");
      },
      blocking: () => this.close(),
      terminated: () => {
        this.connection = undefined;
      },
    }).catch((error) => {
      this.connection = undefined;
      throw error;
    }));
  }
  close() {
    void this.connection?.then(
      (db) => db.close(),
      () => {},
    );
    this.connection = undefined;
  }
  async current() {
    return (await this.db()).get("meta", "active");
  }

  async searchIndex(generation: string) {
    const db = await this.db();
    const entries: CatalogEntry[] = [];
    const rules = new Map<string, SearchRules>();
    let start = "";
    // Both requests share the same transaction, key range and traversal order.
    while (true) {
      const range = IDBKeyRange.bound(
        [generation, start],
        [generation, []],
        true,
      );
      const tx = db.transaction("rules");
      const [keys, values] = await Promise.all([
        tx.store.getAllKeys(range, 500),
        tx.store.getAll(range, 500),
        tx.done,
      ]);
      for (const [i, key] of keys.entries()) {
        start = key[1];
        rules.set(start, searchable(values[i]!));
      }
      if (keys.length < 500) break;
    }
    let after = "";
    // Read bounded batches and discard image URLs before loading the next batch.
    while (true) {
      const range = IDBKeyRange.bound(
        [generation, after],
        [generation, []],
        true,
      );
      const batch = await db.getAll("printings", range, 500);
      for (const {
        id,
        oracleId,
        set,
        setName,
        rarity,
        number,
        finishes,
        rule,
      } of batch) {
        // rulesKey stores the full English name, including any colons.
        const name = rule.slice(oracleId.length + 1);
        const metadata = rules.get(rule);
        if (!metadata)
          throw new Error("Missing card rules. Rebuild the catalog.");
        entries.push({
          id,
          oracleId,
          set,
          setName,
          rarity,
          rules: metadata,
          number,
          finishes,
          name,
          normalizedName: normalize(name),
        });
        after = id;
      }
      if (batch.length < 500) return entries;
    }
  }

  async lookup(generation: string, ids: string[]) {
    const db = await this.db();
    const tx = db.transaction(["printings", "rules"]);
    const found = new Map<string, CatalogCard>();
    await Promise.all([
      tx.done,
      ...ids.map(async (id) => {
        const printing = await tx
          .objectStore("printings")
          .get([generation, id]);
        if (!printing) return;
        for (const image of printing.images) {
          if (
            !image.art &&
            "thumb" in image &&
            typeof image.thumb === "string"
          ) {
            image.art = legacyArtUrl(image.thumb);
          }
        }
        const rules = await tx
          .objectStore("rules")
          .get([generation, printing.rule]);
        if (rules) found.set(id, { printing, rules });
      }),
    ]);
    return found;
  }

  async install(
    version: CatalogVersion,
    batches: AsyncIterable<CatalogCard[]>,
    signal: AbortSignal,
  ) {
    const db = await this.db();
    const generation = crypto.randomUUID();
    const seen = new Set<string>();
    let count = 0;
    try {
      for await (const batch of batches) {
        signal.throwIfAborted();
        const tx = db.transaction(["printings", "rules"], "readwrite");
        const writes: Promise<unknown>[] = [tx.done];
        for (const card of batch) {
          const rule = rulesKey(card);
          const value = { ...card.printing, rule };
          writes.push(
            tx.objectStore("printings").add(value, [generation, value.id]),
          );
          if (!seen.has(rule)) {
            seen.add(rule);
            writes.push(
              tx.objectStore("rules").add(card.rules, [generation, rule]),
            );
          }
          count++;
        }
        await Promise.all(writes);
      }
      signal.throwIfAborted();
      if (!count) throw new Error("No paper printings found.");
      const installed = {
        generation,
        updated: version.updated,
        installed: Date.now(),
        count,
      };
      const tx = db.transaction("meta", "readwrite");
      const old = await tx.store.get("active");
      if (
        signal.aborted ||
        (old && Date.parse(old.updated) > Date.parse(version.updated))
      ) {
        await tx.done;
        throw new Error("Catalog update superseded.");
      }
      await Promise.all([tx.store.put(installed, "active"), tx.done]);
      if (old) await this.remove(db, old.generation).catch(() => {});
      return installed;
    } catch (error) {
      await this.remove(db, generation).catch(() => {});
      throw error;
    }
  }
  private async remove(db: IDBPDatabase<Schema>, generation: string) {
    const range = IDBKeyRange.bound([generation], [generation, []]);
    const tx = db.transaction(["printings", "rules"], "readwrite");
    await Promise.all([
      tx.objectStore("printings").delete(range),
      tx.objectStore("rules").delete(range),
      tx.done,
    ]);
  }
  async clear() {
    const db = await this.db();
    const tx = db.transaction(["meta", "printings", "rules"], "readwrite");
    await Promise.all([
      tx.done,
      tx.objectStore("meta").clear(),
      tx.objectStore("rules").clear(),
      tx.objectStore("printings").clear(),
    ]);
  }
}
