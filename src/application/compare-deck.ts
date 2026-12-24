import {
  copies,
  normalize,
  type Collection,
  type Printing,
} from "../domain/collection";
import type { CatalogEntry, CatalogIndex } from "../domain/catalog";
import type { Deck } from "./deck";
import { unowned } from "./search";

// Each installed catalog generation has one shared name lookup across notes.
const names = new WeakMap<CatalogIndex, Map<string, CatalogEntry>>();
function catalogNames(index: CatalogIndex) {
  const cached = names.get(index);
  if (cached) return cached;
  const result = new Map<string, CatalogEntry>();
  for (const entry of index.values()) {
    const key = entry.rules.normalizedName;
    if (!result.has(key)) result.set(key, entry);
  }
  // A full card name takes precedence over a face of another card.
  for (const [key, entry] of result) {
    if (!key.includes("//")) continue;
    for (const face of key.split("//")) {
      if (!result.has(face.trim())) result.set(face.trim(), entry);
    }
  }
  names.set(index, result);
  return result;
}

export type DeckRow = {
  name: string;
  quantity: number;
  owned: number;
  available: number;
  missing: number;
  printings: Printing[];
  art?: Printing;
};

export function compareDeck(
  deck: Deck,
  collection?: Collection,
  index?: CatalogIndex,
) {
  const catalog = index && catalogNames(index);
  const used = new Map<string, number>();
  const missing = new Map<string, { name: string; quantity: number }>();
  let totalMissing = 0;
  function match({ name, quantity }: Deck["mainboard"][number]): DeckRow {
    const key = normalize(name);
    const entry = catalog?.get(key);
    const direct = collection?.byName.get(key)?.[0];
    const id =
      direct?.oracleId ??
      entry?.oracleId ??
      collection?.byFace.get(key)?.[0]?.oracleId;
    const printings = (id && collection?.byOracle.get(id)) || [];
    const identity = id ?? key;
    const owned = printings.reduce((n, p) => n + copies(p), 0);
    const allocated = used.get(identity) ?? 0;
    const available = Math.min(quantity, owned - allocated);
    used.set(identity, allocated + available);
    const short = quantity - available;
    if (short) {
      totalMissing += short;
      const item = missing.get(identity) ?? { name, quantity: 0 };
      item.quantity += short;
      missing.set(identity, item);
    }
    const art =
      printings.find((p) => index?.has(p.scryfallId)) ??
      (entry ? unowned(entry) : printings[0]);
    return { name, quantity, owned, available, missing: short, printings, art };
  }
  const mainboard = deck.mainboard.map(match);
  const sideboard = deck.sideboard.map(match);
  return {
    mainboard,
    sideboard,
    totalMissing,
    missingList: Array.from(
      missing.values(),
      (p) => `${p.quantity} ${p.name}`,
    ).join("\n"),
  };
}
