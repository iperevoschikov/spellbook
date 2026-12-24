import { createReadStream, statSync } from "node:fs";
import { Readable } from "node:stream";
import { createGzip } from "node:zlib";
import { once } from "node:events";
import { decodeCards } from "../src/infrastructure/scryfall";
import { rulesKey } from "../src/infrastructure/catalog-cache";

const file = process.argv[2];
if (!file)
  throw new Error("Pass the local Scryfall Default Cards .jsonl.gz path.");
const size = statSync(file).size;
const input = Readable.toWeb(createReadStream(file)) as ReadableStream<
  Uint8Array<ArrayBuffer>
>;
const gzip = createGzip();
const seen = new Set<string>();
const start = performance.now();
const baseline = process.memoryUsage().rss;
let raw = 0,
  compressed = 0,
  count = 0,
  images = 0,
  heap = 0;
gzip.on("data", (chunk) => {
  compressed += chunk.length;
});
for await (const batch of decodeCards(
  input,
  size,
  new AbortController().signal,
  () => {},
)) {
  const lines = [];
  for (const card of batch) {
    const rule = rulesKey(card);
    if (!seen.has(rule)) {
      seen.add(rule);
      lines.push(JSON.stringify([rule, card.rules]));
    }
    lines.push(JSON.stringify({ ...card.printing, rule }));
    if (card.printing.images.length) images++;
    count++;
  }
  const text = lines.join("\n") + "\n";
  raw += Buffer.byteLength(text);
  if (!gzip.write(text)) await once(gzip, "drain");
  heap = Math.max(heap, process.memoryUsage().heapUsed);
}
gzip.end();
await once(gzip, "end");
console.log({
  size,
  count,
  images,
  rules: seen.size,
  raw,
  compressed,
  baseline,
  peakRSS: process.resourceUsage().maxRSS * 1024,
  heap,
  seconds: (performance.now() - start) / 1000,
});
