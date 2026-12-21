import { fixture } from "./fixture";
import { aggregate, search } from "../src/application/search";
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
measure("All printings", () => search(collection, "", false));
measure("Oracle aggregation", () => aggregate(collection.byId.values(), true));
