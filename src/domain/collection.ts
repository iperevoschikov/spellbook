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
  const byFace = new Map<string, Printing[]>();
  const bySet = new Map<string, Printing[]>();
  let total = 0;
  for (const p of [...rows].sort(printingOrder)) {
    if (byId.has(p.scryfallId))
      throw new Error(`Duplicate Scryfall ID: ${p.scryfallId}`);
    byId.set(p.scryfallId, p);
    add(byOracle, p.oracleId, p);
    add(byName, normalize(p.name), p);
    if (p.name.includes("//"))
      for (const face of p.name.split("//")) add(byFace, normalize(face), p);
    add(bySet, p.set, p);
    total += copies(p);
    if (!Number.isSafeInteger(total))
      throw new Error("Collection total exceeds the safe integer range.");
  }
  return { byId, byOracle, byName, byFace, bySet, total };
}

export type Collection = ReturnType<typeof indexCollection>;

export const finishes = ["nonfoil", "foil", "etched"] as const;
export type Finish = (typeof finishes)[number];
export const finishLabels = {
  nonfoil: "Regular",
  foil: "Foil",
  etched: "Etched",
};

export function withQuantity(
  p: Printing,
  finish: Finish,
  count: number,
): Printing {
  if (!Number.isSafeInteger(count) || count < 0)
    throw new Error("Enter a nonnegative whole number.");
  return { ...p, [finish]: count };
}

// Keep existing result snapshots intact while updating the affected buckets.
export function replacePrinting(
  collection: Collection,
  next: Printing,
): Collection {
  const id = next.scryfallId;
  const old = collection.byId.get(id);
  const count = copies(next);
  const total = collection.total - (old ? copies(old) : 0) + count;
  if (!Number.isSafeInteger(total))
    throw new Error("Collection total exceeds the safe integer range.");
  // Undoing a deletion must also restore the original printing order.
  if (!old) return indexCollection([...collection.byId.values(), next]);
  const byId = new Map(collection.byId);
  if (count) byId.set(id, next);
  else byId.delete(id);
  function update(index: Map<string, Printing[]>, ...keys: string[]) {
    if (!keys.length) return index;
    const updated = new Map(index);
    for (const key of keys) {
      const rows = index.get(key)!;
      const bucket = count
        ? rows.map((p) => (p.scryfallId === id ? next : p))
        : rows.filter((p) => p.scryfallId !== id);
      if (bucket.length) updated.set(key, bucket);
      else updated.delete(key);
    }
    return updated;
  }
  return {
    byId,
    total,
    byName: update(collection.byName, normalize(next.name)),
    byFace: update(
      collection.byFace,
      ...(next.name.includes("//") ? next.name.split("//").map(normalize) : []),
    ),
    byOracle: update(collection.byOracle, next.oracleId),
    bySet: update(collection.bySet, next.set),
  };
}
