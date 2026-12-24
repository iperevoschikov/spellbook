import { finishes, natural, normalize } from "../domain/collection";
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
export const colorNames: Record<string, string> = {
  w: "White",
  u: "Blue",
  b: "Black",
  r: "Red",
  g: "Green",
  c: "Colorless",
};

type CatalogFilter = (entry: CatalogEntry) => boolean;

function catalogFilter(key: string, value: string): CatalogFilter {
  if (!value) throw new Error(`Missing value for ${key}:`);
  switch (key) {
    case "t":
      return ({ rules }) => rules.type.includes(value);
    case "o":
      return ({ rules }) => rules.text.includes(value);
    case "r": {
      const rarity = rarities.find((r) => r === value || r[0] === value);
      if (!rarity) throw new Error(`Unknown rarity: ${value}`);
      return (entry) => entry.rarity === rarity;
    }
    case "f":
      if (!formats.includes(value)) throw new Error(`Unknown format: ${value}`);
      return ({ rules }) => rules.formats.includes(value);
    case "c":
    case "id": {
      const code =
        Object.entries(colorNames).find(
          ([, name]) => name.toLowerCase() === value,
        )?.[0] ?? value;
      if (!/^(?:[wubrg]+|c)$/.test(code))
        throw new Error("Use W, U, B, R, G or C for colorless.");
      if (code === "c")
        return ({ rules }) => !(key === "id" ? rules.identity : rules.colors);
      if (key === "id")
        return ({ rules }) =>
          [...rules.identity].every((c) => code.includes(c));
      const wanted = [...code];
      return ({ rules }) => wanted.every((c) => rules.colors.includes(c));
    }
    default:
      throw new Error(`Unknown filter: ${key}`);
  }
}

export function parseQuery(text: string) {
  const names: string[] = [];
  let selected = finishes.slice();
  const quantities: ((value: number) => boolean)[] = [];
  const numbers: ((value: string) => boolean)[] = [];
  const filters: CatalogFilter[] = [];
  let set: string | undefined;
  if ((text.match(/"/g)?.length ?? 0) % 2)
    throw new Error("Unclosed quotation mark.");
  for (const token of normalize(text).match(/(?:[^\s"]+|"[^"]*")+/g) ?? []) {
    if (/^"[^"]+"$/.test(token)) {
      names.push(token.slice(1, -1));
      continue;
    }
    const comparison = /^(mv|cn|qty)(:|!=|>=|<=|=|>|<)(.*)$/.exec(token);
    if (comparison) {
      const value = comparison[3]!;
      const op =
        comparison[2] === ":" ? "=" : (comparison[2] as keyof typeof operators);
      const test = operators[op];
      if (comparison[1] === "qty") {
        const n = Number(value);
        if (
          comparison[2] === ":" ||
          !/^\d+$/.test(value) ||
          !Number.isSafeInteger(n)
        )
          throw new Error("Use a whole quantity, e.g. qty>=4.");
        quantities.push((quantity) => test(quantity, n));
      } else if (comparison[1] === "cn") {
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
      filters.push(catalogFilter(field[1]!, (field[2] ?? field[3])!.trim()));
      continue;
    }
    if (/^s:[a-z0-9]+$/.test(token)) {
      if (set) throw new Error("Specify a single set.");
      set = token.slice(2).toUpperCase();
    } else if (token.startsWith("is:")) {
      const finish = token.slice(3);
      if (!finishes.some((f) => f === finish))
        throw new Error("Use is:nonfoil, is:foil or is:etched.");
      selected = selected.filter((f) => f === finish);
    } else if (token === "qty" || /[:<>=!]/.test(token))
      throw new Error(`Unknown or invalid filter: ${token}`);
    else names.push(token);
  }
  return {
    name: names.join(" "),
    set,
    finishes: selected,
    quantities,
    numbers,
    filters,
    matchesZero: !!text.trim() && quantities.every((test) => test(0)),
  };
}

export type Query = ReturnType<typeof parseQuery>;
