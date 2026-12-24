import {
  compare,
  finishes,
  natural,
  normalize,
  printingOrder,
  type Collection,
  type Finish,
  type Printing,
} from "../domain/collection";
import type { CatalogEntry, CatalogIndex } from "../domain/catalog";
import { parseQuery, type Query } from "./query";

export type Sort = "name" | "quantity" | "set" | "number";
export type Result = { printing: Printing; finish: Finish; quantity: number };
type Options = {
  sort?: Sort;
  descending?: boolean;
  catalog?: CatalogIndex;
  includeMissing?: boolean;
};

function candidates(
  collection: Collection,
  { set, name }: Query,
): Iterable<Printing> {
  if (set) {
    const bucket = collection.bySet.get(set) ?? [];
    return name
      ? bucket.filter((p) => normalize(p.name).includes(name))
      : bucket;
  }
  if (!name) return collection.byId.values();
  const matches: Printing[] = [];
  for (const [key, group] of collection.byName) {
    if (key.includes(name)) matches.push(...group);
  }
  return matches;
}

export function unowned(entry: CatalogEntry): Printing {
  return {
    scryfallId: entry.id,
    oracleId: entry.oracleId,
    name: entry.rules.name,
    set: entry.set,
    collectorNumber: entry.number,
    nonfoil: 0,
    foil: 0,
    etched: 0,
  };
}

const order: Record<Sort, (a: Result, b: Result) => number> = {
  quantity: (a, b) => a.quantity - b.quantity,
  set: (a, b) => printingOrder(a.printing, b.printing),
  number: (a, b) =>
    natural(a.printing.collectorNumber, b.printing.collectorNumber),
  name: (a, b) => compare(a.printing.name, b.printing.name),
};

export function search(
  collection: Collection,
  input: string | Query,
  {
    sort = "name",
    descending = false,
    catalog,
    includeMissing = false,
  }: Options = {},
): Result[] {
  const query = typeof input === "string" ? parseQuery(input) : input;
  if (query.filters.length && !catalog)
    throw new Error("Download the Scryfall catalog to use this filter.");
  if (!query.finishes.length) return [];
  const results: Result[] = [];
  for (const printing of candidates(collection, query)) {
    if (!query.numbers.every((test) => test(printing.collectorNumber)))
      continue;
    if (query.filters.length) {
      const entry = catalog?.get(printing.scryfallId);
      if (!entry || !query.filters.every((test) => test(entry))) continue;
    }
    for (const finish of query.finishes) {
      const quantity = printing[finish];
      if (quantity && query.quantities.every((test) => test(quantity)))
        results.push({ printing, finish, quantity });
    }
  }

  // Only an unlocked search accepting zero needs to enumerate the catalog.
  if (includeMissing && query.matchesZero && catalog) {
    for (const entry of catalog.values()) {
      if (query.set && entry.set !== query.set) continue;
      if (query.name && !entry.rules.normalizedName.includes(query.name))
        continue;
      if (!query.numbers.every((test) => test(entry.number))) continue;
      if (!query.filters.every((test) => test(entry))) continue;
      let printing = collection.byId.get(entry.id);
      for (const finish of query.finishes) {
        if (printing?.[finish] || !entry.finishes.includes(finish)) continue;
        printing ??= unowned(entry);
        results.push({ printing, finish, quantity: 0 });
      }
    }
  }
  const primary = order[sort];
  return results.sort(
    (a, b) =>
      (descending ? -1 : 1) * primary(a, b) ||
      order.name(a, b) ||
      compare(a.printing.scryfallId, b.printing.scryfallId) ||
      finishes.indexOf(a.finish) - finishes.indexOf(b.finish),
  );
}
