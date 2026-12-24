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
export const rarities = [
  "common",
  "uncommon",
  "rare",
  "mythic",
  "special",
  "bonus",
];
export const formats = [
  "standard",
  "pioneer",
  "modern",
  "legacy",
  "vintage",
  "commander",
  "pauper",
  "historic",
  "timeless",
  "brawl",
  "standardbrawl",
  "competitivebrawl",
  "alchemy",
  "duel",
  "future",
  "gladiator",
  "oathbreaker",
  "oldschool",
  "paupercommander",
  "penny",
  "predh",
  "premodern",
  "tlr",
];
const colors: Record<string, string> = {
  white: "w",
  blue: "u",
  black: "b",
  red: "r",
  green: "g",
  colorless: "c",
};

export function needsCatalog(text: string) {
  return /(?:^|\s)(?:c|id|mv|t|o|r|f)[:<>=!]/i.test(text);
}

export function parseQuery(text: string) {
  const names: string[] = [];
  const finishes: Finish[] = [];
  const quantities: ((value: number) => boolean)[] = [];
  const numbers: ((value: string) => boolean)[] = [];
  const filters: ((entry: CatalogEntry) => boolean)[] = [];
  let set: string | undefined;
  if ((text.match(/"/g)?.length ?? 0) % 2)
    throw new Error("Unclosed quotation mark.");
  for (const token of normalize(text).match(/(?:[^\s"]+|"[^"]*")+/g) ?? []) {
    if (/^"[^"]+"$/.test(token)) {
      names.push(token.slice(1, -1));
      continue;
    }
    const comparison = /^(mv|cn)(:|!=|>=|<=|=|>|<)(.+)$/.exec(token);
    if (comparison) {
      const value = comparison[3]!;
      const op =
        comparison[2] === ":" ? "=" : (comparison[2] as keyof typeof operators);
      const test = operators[op];
      if (comparison[1] === "cn") {
        if (!/^[\p{L}\d★☆†‡_-]+$/u.test(value) || value === "-")
          throw new Error("Use a collector number, e.g. cn:141 or cn>=100.");
        numbers.push((number) => test(natural(normalize(number), value), 0));
      } else {
        if (!/^\d+(?:\.\d+)?$/.test(value) || !Number.isFinite(Number(value)))
          throw new Error("Use a mana value, e.g. mv<=3.");
        const n = Number(value);
        filters.push(
          ({ rules }) =>
            rules.manaValue !== undefined && test(rules.manaValue, n),
        );
      }
      continue;
    }
    const field = /^(c|id|t|o|r|f):(?:"([^"]+)"|([^\s"!:<>=]+))$/.exec(token);
    if (field) {
      const key = field[1],
        value = (field[2] ?? field[3])!.trim();
      if (!value) throw new Error(`Missing value for ${key}:`);
      if (key === "t" || key === "o") {
        filters.push(({ rules }) =>
          (key === "t" ? rules.type : rules.text).includes(value),
        );
      } else if (key === "r") {
        const rarity = rarities.find((r) => r === value || r[0] === value);
        if (!rarity) throw new Error(`Unknown rarity: ${value}`);
        filters.push((entry) => entry.rarity === rarity);
      } else if (key === "f") {
        if (!formats.includes(value))
          throw new Error(`Unknown format: ${value}`);
        filters.push(({ rules }) => rules.formats.includes(value));
      } else {
        const code = Object.prototype.hasOwnProperty.call(colors, value)
          ? colors[value]!
          : value;
        if (!/^(?:[wubrg]+|c)$/.test(code))
          throw new Error("Use W, U, B, R, G or C for colorless.");
        const wanted = [...code];
        filters.push(({ rules }) => {
          const actual = key === "id" ? rules.identity : rules.colors;
          if (code === "c") return !actual;
          return key === "id"
            ? [...actual].every((c) => code.includes(c))
            : wanted.every((c) => actual.includes(c));
        });
      }
      continue;
    }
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
  return { name: names.join(" "), set, finishes, quantities, numbers, filters };
}

export type Sort = "name" | "quantity" | "set" | "number";

export function search(
  collection: Collection,
  text: string,
  sort: Sort = "name",
  descending = false,
  catalog?: readonly CatalogEntry[],
  includeMissing = true,
) {
  const query = parseQuery(text);
  if (query.filters.length && !catalog)
    throw new Error("Download the Scryfall catalog to use this filter.");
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
  if (!query.filters.length)
    for (const p of rows) {
      if (query.set && query.name && !normalize(p.name).includes(query.name))
        continue;
      if (!query.numbers.every((test) => test(p.collectorNumber))) continue;
      for (const finish of selected) {
        const quantity = p[finish];
        if (quantity && query.quantities.every((test) => test(quantity)))
          results.push({ printing: p, finish, quantity });
      }
    }
  const missing =
    includeMissing &&
    !!text.trim() &&
    query.quantities.every((test) => test(0));
  if (catalog && (missing || query.filters.length)) {
    for (const entry of catalog) {
      if (query.set && entry.set !== query.set) continue;
      if (query.name && !entry.normalizedName.includes(query.name)) continue;
      if (!query.numbers.every((test) => test(entry.number))) continue;
      const owned = collection.byId.get(entry.id);
      if (!owned && !missing) continue;
      if (!query.filters.every((test) => test(entry))) continue;
      let printing = owned;
      for (const finish of selected) {
        if (owned?.[finish]) {
          const quantity = owned[finish];
          if (
            query.filters.length &&
            query.quantities.every((test) => test(quantity))
          )
            results.push({ printing: owned, finish, quantity });
          continue;
        }
        if (!missing || !entry.finishes.includes(finish)) continue;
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
