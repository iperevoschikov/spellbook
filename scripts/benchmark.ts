import { fixture } from "./fixture";
import type { CatalogEntry } from "../src/domain/catalog";
import { search } from "../src/application/search";
import {
  indexCollection,
  replacePrinting,
  withQuantity,
} from "../src/domain/collection";
import {
  parseCollection,
  serializeCollection,
} from "../src/infrastructure/csv";

const rows = fixture();
const csv = serializeCollection(rows);
const collection = indexCollection(rows);
function measure(label: string, run: () => unknown) {
  run();
  const times = Array.from({ length: 15 }, () => {
    const start = performance.now();
    run();
    return performance.now() - start;
  }).sort((a, b) => a - b);
  console.log(
    `${label}: median ${times[7]!.toFixed(2)} ms, max ${times[14]!.toFixed(2)} ms`,
  );
}
console.log(
  `${process.version}, ${process.platform}/${process.arch}, ${rows.length} printings`,
);
measure("Parse", () => parseCollection(csv));
measure("Serialize", () => serializeCollection(rows));
measure("Index", () => indexCollection(rows));
measure("Edit quantity", () =>
  replacePrinting(collection, withQuantity(rows[0]!, "foil", 3)),
);
measure("Name", () => search(collection, "dragon"));
measure("Combined", () => search(collection, "dragon is:foil qty>=2"));
measure("All printings", () => search(collection, ""));
measure("Quantity sort", () =>
  search(collection, "", { sort: "quantity", descending: true }),
);

// A narrow binder query should not scan the full local catalog.
const rules = {
  type: "creature",
  text: "",
  colors: "b",
  identity: "b",
  manaValue: 2,
  formats: ["pioneer"],
};
const catalog = new Map<string, CatalogEntry>();
for (let i = 0; i < 110000; i++) {
  const p = rows[i % rows.length]!;
  const id = i < rows.length ? p.scryfallId : `extra-${i}`;
  catalog.set(id, {
    id,
    oracleId: p.oracleId,
    set: p.set,
    setName: p.set,
    number: p.collectorNumber,
    rarity: "rare",
    finishes: ["nonfoil", "foil"],
    rules: { ...rules, name: p.name, normalizedName: p.name.toLowerCase() },
  });
}
measure("Owned set with catalog filters", () =>
  search(collection, "s:x001 r:rare t:creature", { catalog }),
);
