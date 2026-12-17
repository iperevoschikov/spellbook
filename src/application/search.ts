import {
  compare,
  copies,
  natural,
  normalize,
  printingOrder,
  type Collection,
  type Printing,
} from "../domain/collection";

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
  const finishes: ("nonfoil" | "foil" | "etched")[] = [];
  const quantities: ((value: number) => boolean)[] = [];
  let set: string | undefined;
  for (const token of normalize(text).match(/(?:[^\s"]+|"[^"]*")+/g) ?? []) {
    if (/^"[^"]+"$/.test(token)) {
      names.push(token.slice(1, -1));
      continue;
    }
    if (/^(?:c|id|mv|t|o|r|f)[:<>=!]/.test(token))
      throw new Error(
        `Filter ${token} requires a Scryfall catalog, unavailable in this version.`,
      );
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

export type Result = {
  first: Printing;
  printings: Printing[];
  quantity: number;
};
export type Sort = "name" | "quantity" | "set" | "number";

export function aggregate(
  rows: Iterable<Printing>,
  grouped: boolean,
): Result[] {
  const groups = new Map<string, Result>();
  for (const p of rows) {
    const key = grouped ? p.oracleId : p.scryfallId;
    const group = groups.get(key);
    if (group) {
      group.printings.push(p);
      group.quantity += copies(p);
    } else groups.set(key, { first: p, printings: [p], quantity: copies(p) });
  }
  return Array.from(groups.values());
}

export function search(
  collection: Collection,
  text: string,
  grouped = true,
  sort: Sort = "name",
  descending = false,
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
  if ((query.set && query.name) || query.finishes.length) {
    rows = Array.from(rows).filter(
      (p) =>
        (!query.set || !query.name || normalize(p.name).includes(query.name)) &&
        query.finishes.every((finish) => p[finish] > 0),
    );
  }
  const results = aggregate(rows, grouped).filter((r) =>
    query.quantities.every((test) => test(r.quantity)),
  );
  return results.sort((a, b) => {
    const x = a.first,
      y = b.first;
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
      compare(x.scryfallId, y.scryfallId)
    );
  });
}
