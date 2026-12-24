import {
  compare,
  finishes,
  type Finish,
  natural,
  normalize,
  printingOrder,
  type Collection,
  type Printing,
} from "../domain/collection";

import type { CatalogEntry } from "../domain/catalog";

const operators = {
  "=": (a: number, b: number) => a === b,
  "!=": (a: number, b: number) => a !== b,
  ">": (a: number, b: number) => a > b,
  "<": (a: number, b: number) => a < b,
  ">=": (a: number, b: number) => a >= b,
  "<=": (a: number, b: number) => a <= b,
};

export function parseQuery(text: string) {
  const names: string[] = [];
  const finishes: Finish[] = [];
  const quantities: ((value: number) => boolean)[] = [];
  let set: string | undefined;
  for (const token of normalize(text).match(/(?:[^\s"]+|"[^"]*")+/g) ?? []) {
    if (/^"[^"]+"$/.test(token)) {
      names.push(token.slice(1, -1));
      continue;
    }
    if (/^(?:c|id|mv|t|o|r|f)[:<>=!]/.test(token))
      throw new Error(`Advanced catalog filter ${token} is not supported yet.`);
    if (/^s:[a-z0-9]+$/.test(token)) {
      if (set) throw new Error("Specify a single set.");
      set = token.slice(2).toUpperCase();
    } else if (token.startsWith("is:")) {
      const finish = token.slice(3);
      if (finish !== "nonfoil" && finish !== "foil" && finish !== "etched")
        throw new Error("Use is:nonfoil, is:foil or is:etched.");
      finishes.push(finish);
    } else if (/^qty(?:$|[!<>=:])/.test(token)) {
      const match = /^qty(!=|>=|<=|=|>|<)(\d+)$/.exec(token);
      if (!match || !Number.isSafeInteger(Number(match[2])))
        throw new Error("Use a whole quantity, e.g. qty>=4.");
      const test = operators[match[1] as keyof typeof operators];
      const threshold = Number(match[2]);
      quantities.push((value) => test(value, threshold));
    } else if (/[:<>=!]/.test(token))
      throw new Error(`Unknown or invalid filter: ${token}`);
    else names.push(token);
  }
  if ((text.match(/"/g)?.length ?? 0) % 2)
    throw new Error("Unclosed quotation mark.");
  return { name: names.join(" "), set, finishes, quantities };
}

export type Sort = "name" | "quantity" | "set" | "number";

export function search(
  collection: Collection,
  text: string,
  sort: Sort = "name",
  descending = false,
  catalog?: readonly CatalogEntry[],
) {
  const query = parseQuery(text);
  let rows: Iterable<Printing> = collection.byId.values();
  if (query.set) rows = collection.bySet.get(query.set) ?? [];
  else if (query.name) {
    const matches: Printing[] = [];
    for (const [name, group] of collection.byName) {
      if (name.includes(query.name)) matches.push(...group);
    }
    rows = matches;
  }
  const results: { printing: Printing; finish: Finish; quantity: number }[] =
    [];
  const selected = finishes.filter((f) =>
    query.finishes.every((filter) => filter === f),
  );
  for (const p of rows) {
    if (query.set && query.name && !normalize(p.name).includes(query.name))
      continue;
    for (const finish of selected) {
      const quantity = p[finish];
      if (quantity && query.quantities.every((test) => test(quantity)))
        results.push({ printing: p, finish, quantity });
    }
  }
  if (catalog && text.trim() && query.quantities.every((test) => test(0))) {
    for (const entry of catalog) {
      if (query.set && entry.set !== query.set) continue;
      if (query.name && !entry.normalizedName.includes(query.name)) continue;
      const owned = collection.byId.get(entry.id);
      let printing = owned;
      for (const finish of selected) {
        if (owned?.[finish] || !entry.finishes.includes(finish)) continue;
        printing ??= {
          scryfallId: entry.id,
          oracleId: entry.oracleId,
          name: entry.name,
          set: entry.set,
          collectorNumber: entry.number,
          nonfoil: 0,
          foil: 0,
          etched: 0,
        };
        results.push({ printing, finish, quantity: 0 });
      }
    }
  }
  return results.sort((a, b) => {
    const x = a.printing,
      y = b.printing;
    const primary =
      sort === "quantity"
        ? a.quantity - b.quantity
        : sort === "set"
          ? printingOrder(x, y)
          : sort === "number"
            ? natural(x.collectorNumber, y.collectorNumber)
            : compare(x.name, y.name);
    return (
      (descending ? -primary : primary) ||
      compare(x.name, y.name) ||
      compare(x.scryfallId, y.scryfallId) ||
      finishes.indexOf(a.finish) - finishes.indexOf(b.finish)
    );
  });
}
