import "fake-indexeddb/auto";
import { gzipSync } from "node:zlib";
import { afterEach, expect, it, vi } from "vitest";
import { Catalog } from "../src/application/catalog";
import { LocalCatalog } from "../src/infrastructure/catalog-cache";
import {
  compactCard,
  decodeCards,
  latest,
  download,
} from "../src/infrastructure/scryfall";
import type { CatalogCard } from "../src/domain/catalog";

const raw = {
  name: "Æther",
  id: "first",
  oracle_id: "oracle",
  set: "abc",
  set_name: "First",
  collector_number: "001a",
  rarity: "rare",
  finishes: ["nonfoil"],
  color_identity: ["B"],
  games: ["paper"],
  legalities: { pioneer: "legal" },
  oracle_text: "Draw a card.",
  cmc: 2,
};
const card = compactCard(raw)!;
const version = {
  updated: "2026-12-01T00:00:00Z",
  size: 1,
  url: "https://data.scryfall.io/default-cards/default-cards-20261201000000.jsonl.gz",
};
const cache = new LocalCatalog();
const signal = new AbortController().signal;
async function* batches() {
  yield [card];
}
afterEach(async () => {
  vi.unstubAllGlobals();
  await cache.clear();
  cache.close();
});

it("uses art crops and preserves full previews for new and existing catalogs", async () => {
  const cdn = "https://cards.scryfall.io/";
  const image = {
    thumb: cdn + "thumb/front/card.webp?42",
    grid: cdn + "grid/front/card.webp?42",
    display: cdn + "display/front/card.webp?42",
  };
  const art = cdn + "art/front/card.webp?42";
  const current = compactCard({ ...raw, image_uris: { ...image, art } })!;
  expect(current.printing.images[0]?.art).toBe(art);
  const legacy = { ...card, printing: { ...card.printing, images: [image] } };
  const installed = await cache.install(
    version,
    (async function* () {
      yield [legacy];
    })(),
    signal,
  );
  const found = await cache.lookup(installed.generation, [raw.id]);
  expect(found.get(raw.id)?.printing.images[0]).toMatchObject({
    art,
    grid: image.grid,
    display: image.display,
  });
});

it("keeps English rules and paper printing metadata, excluding unrelated fields", () => {
  expect(compactCard({ ...raw, games: ["arena"] })).toBeUndefined();
  expect(card.printing).toMatchObject({
    id: "first",
    number: "001a",
    set: "ABC",
    images: [],
    paper: true,
  });
  expect(card.rules).toMatchObject({
    name: "Æther",
    text: "Draw a card.",
    manaValue: 2,
    identity: ["B"],
  });
  const uri = "https://cards.scryfall.io/";
  const faces = ["front", "back"].map((name) => ({
    name,
    oracle_id: "oracle",
    image_uris: { small: uri + name, normal: uri + name, large: uri + name },
  }));
  const reversible = compactCard({
    ...raw,
    oracle_id: undefined,
    card_faces: faces,
  });
  expect(reversible?.printing.images.map((i) => i.grid)).toEqual([
    uri + "front",
    uri + "back",
  ]);
  expect(reversible?.rules.faces).toHaveLength(2);
  expect(
    compactCard({
      ...raw,
      image_uris: { art: uri, display: uri, grid: "https://other.invalid/" },
    })?.printing.images,
  ).toEqual([]);
});

it("streams gzip across chunk boundaries, skips digital cards and checks the download size", async () => {
  const compressed = gzipSync(
    [JSON.stringify({ ...raw, games: ["mtgo"] }), JSON.stringify(raw)].join(
      "\r\n",
    ),
  );
  const progress = vi.fn();
  async function decode(size: number) {
    const stream = new ReadableStream<Uint8Array<ArrayBuffer>>({
      start(controller) {
        for (let i = 0; i < compressed.length; i += 7)
          controller.enqueue(new Uint8Array(compressed.subarray(i, i + 7)));
        controller.close();
      },
    });
    const rows = [];
    for await (const batch of decodeCards(stream, size, signal, progress))
      rows.push(...batch);
    return rows;
  }
  expect(await decode(compressed.length)).toEqual([card]);
  expect(progress).toHaveBeenLastCalledWith(99);
  await expect(decode(compressed.length + 1)).rejects.toThrow("Incomplete");
});

it("only downloads from the public bulk endpoint and validates its response", async () => {
  const bytes = gzipSync(JSON.stringify(raw));
  const response = {
    jsonl_download_uri: version.url,
    updated_at: version.updated,
    compressed_size: bytes.length,
  };
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json(response))
    .mockResolvedValueOnce(new Response(bytes))
    .mockResolvedValueOnce(
      Response.json({
        ...response,
        jsonl_download_uri: "https://example.com/",
      }),
    );
  vi.stubGlobal("fetch", fetch);
  const catalog = new Catalog(cache, { latest, download });
  await catalog.run("refresh");
  expect(catalog.snapshot().installed?.count).toBe(1);
  expect(fetch.mock.calls.map((args) => args[0])).toEqual([
    "https://api.scryfall.com/bulk-data/default-cards",
    version.url,
  ]);
  await expect(latest(signal)).rejects.toThrow("Unsupported");
});

it("reopens the cache offline, batches lookups, skips unchanged downloads and allows rebuilding", async () => {
  const source = {
    latest: vi.fn(async () => version),
    download: vi.fn(batches),
  };
  const catalog = new Catalog(cache, source);
  await catalog.run("check");
  expect(source.download).not.toHaveBeenCalled();
  await catalog.run("refresh");
  const original = await cache.current();
  await catalog.run("refresh");
  expect(source.download).toHaveBeenCalledTimes(1);
  catalog.close();
  const next = new Catalog(cache, source);
  await next.init();
  const index = vi.spyOn(cache, "searchIndex");
  expect(index).not.toHaveBeenCalled();
  await Promise.all([next.prepareSearch(), next.prepareSearch()]);
  expect(index).toHaveBeenCalledTimes(1);
  expect(next.snapshot().index?.get("first")).toEqual({
    id: "first",
    oracleId: "oracle",
    rules: {
      name: "Æther",
      normalizedName: "æther",
      type: "",
      text: "draw a card.",
      colors: "",
      identity: "b",
      manaValue: 2,
      formats: ["pioneer"],
    },
    setName: "First",
    rarity: "rare",
    set: "ABC",
    number: "001a",
    finishes: ["nonfoil"],
  });
  index.mockRestore();
  const lookup = vi.spyOn(cache, "lookup");
  expect(
    await Promise.all([
      next.get("first"),
      next.get("missing"),
      next.get("first"),
    ]),
  ).toMatchObject([card, undefined, card]);
  expect(lookup).toHaveBeenCalledTimes(1);
  lookup.mockRestore();
  await next.run("rebuild");
  expect(next.snapshot().index).toBeUndefined();
  expect(next.snapshot().installed?.generation).not.toBe(original?.generation);
  expect((await cache.lookup(original!.generation, ["first"])).size).toBe(0);
  await next.run("clear");
  expect(await cache.current()).toBeUndefined();
  expect(await next.get("first")).toBeUndefined();
});

it("resolves repeated lookups even when a batch exceeds the memory cache", async () => {
  await cache.install(version, batches(), signal);
  const catalog = new Catalog(cache, { latest, download });
  await catalog.init();
  const first = catalog.get("first");
  const rest = Array.from({ length: 500 }, (_, i) =>
    catalog.get(`missing-${i}`),
  );
  const repeated = catalog.get("first");
  expect(await Promise.all([first, repeated])).toMatchObject([card, card]);
  expect((await Promise.all(rest)).every((v) => v === undefined)).toBe(true);
});

it("retains the previous generation on cancellation, malformed input or network failure", async () => {
  const installed = await cache.install(version, batches(), signal);
  const source = {
    latest: vi.fn(async () => version),
    download: async function* (): AsyncGenerator<CatalogCard[]> {
      yield [card];
      throw new Error("Broken download");
    },
  };
  const catalog = new Catalog(cache, source);
  await catalog.run("rebuild");
  expect(catalog.snapshot().error).toContain("Broken download");
  source.download = async function* () {
    yield [card];
    catalog.cancel();
  };
  await catalog.run("rebuild");
  expect(catalog.snapshot().message).toContain("cancelled");
  source.latest.mockRejectedValueOnce(Error("offline"));
  await catalog.run("refresh");
  expect(catalog.snapshot().error).toContain("offline");
  expect(await cache.current()).toEqual(installed);
  expect(await catalog.get("first")).toMatchObject(card);
});
