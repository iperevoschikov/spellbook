export type Printing = Readonly<{
  scryfallId: string;
  oracleId: string;
  set: string;
  collectorNumber: string;
  name: string;
  nonfoil: number;
  foil: number;
  etched: number;
}>;

export const copies = (p: Printing) => p.nonfoil + p.foil + p.etched;
export const normalize = (text: string) =>
  text.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
export const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// Compare digit runs without rounding long numbers or depending on the host locale.
export function natural(a: string, b: string) {
  const left = a.match(/\d+|\D+/g) ?? [];
  const right = b.match(/\d+|\D+/g) ?? [];
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    let x = left[i]!,
      y = right[i]!;
    if (/^\d/.test(x) && /^\d/.test(y)) {
      x = x.replace(/^0+(?=\d)/, "");
      y = y.replace(/^0+(?=\d)/, "");
      if (x.length !== y.length) return x.length - y.length;
    }
    if (x !== y) return compare(x, y);
  }
  return left.length - right.length || compare(a, b);
}

export function printingOrder(a: Printing, b: Printing) {
  return (
    compare(a.set, b.set) ||
    natural(a.collectorNumber, b.collectorNumber) ||
    compare(a.scryfallId, b.scryfallId)
  );
}

function add(index: Map<string, Printing[]>, key: string, p: Printing) {
  const group = index.get(key);
  if (group) group.push(p);
  else index.set(key, [p]);
}

export function indexCollection(rows: readonly Printing[]) {
  const byId = new Map<string, Printing>();
  const byOracle = new Map<string, Printing[]>();
  const byName = new Map<string, Printing[]>();
  const bySet = new Map<string, Printing[]>();
  let total = 0;
  for (const p of [...rows].sort(printingOrder)) {
    if (byId.has(p.scryfallId))
      throw new Error(`Duplicate Scryfall ID: ${p.scryfallId}`);
    byId.set(p.scryfallId, p);
    add(byOracle, p.oracleId, p);
    add(byName, normalize(p.name), p);
    add(bySet, p.set, p);
    total += copies(p);
    if (!Number.isSafeInteger(total))
      throw new Error("Collection total exceeds the safe integer range.");
  }
  return { byId, byOracle, byName, bySet, total };
}

export type Collection = ReturnType<typeof indexCollection>;
