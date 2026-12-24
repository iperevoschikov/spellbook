import type {
  Artwork,
  CatalogCard,
  CatalogVersion,
  Face,
} from "../domain/catalog";

type RawFace = {
  name: string;
  mana_cost?: string;
  type_line?: string;
  oracle_text?: string;
  colors?: string[];
  image_uris?: Record<string, string>;
  oracle_id?: string;
  cmc?: number;
};
type RawCard = RawFace & {
  id: string;
  games: string[];
  set: string;
  set_name: string;
  collector_number: string;
  rarity: string;
  finishes: string[];
  color_identity: string[];
  legalities: Record<string, string>;
  card_faces?: RawFace[];
};

function face(f: RawFace): Face {
  return {
    name: f.name,
    mana: f.mana_cost,
    type: f.type_line,
    text: f.oracle_text,
    colors: f.colors,
  };
}

function artwork(f: RawFace): Artwork[] {
  const u = f.image_uris;
  if (!u) return [];
  const art = u.art ?? u.art_crop,
    grid = u.grid ?? u.normal,
    display = u.display ?? u.large ?? grid;
  if (
    !grid ||
    !display ||
    ![grid, display].every((url) =>
      url.startsWith("https://cards.scryfall.io/"),
    )
  )
    return [];
  return [
    {
      art: art?.startsWith("https://cards.scryfall.io/") ? art : undefined,
      grid,
      display,
    },
  ];
}

// Catalogs installed before 0.3.2 contain full-card thumbnail URLs.
export function legacyArtUrl(thumb: string) {
  return thumb.replace(
    /^https:\/\/cards\.scryfall\.io\/(thumb|small)\//,
    (_, size: string) =>
      `https://cards.scryfall.io/${size === "thumb" ? "art" : "art_crop"}/`,
  );
}

export function compactCard(c: RawCard): CatalogCard | undefined {
  if (!c.games.includes("paper")) return;
  const faces = c.card_faces;
  const oracleId = c.oracle_id ?? faces?.[0]?.oracle_id;
  if (
    !c.id ||
    !c.name ||
    !c.set ||
    !c.collector_number ||
    !oracleId ||
    (!c.oracle_id && faces?.some((f) => f.oracle_id !== oracleId)) ||
    !c.legalities ||
    !Array.isArray(c.finishes)
  )
    throw new Error("Invalid Scryfall printing.");
  return {
    printing: {
      id: c.id,
      oracleId,
      set: c.set.toUpperCase(),
      setName: c.set_name,
      number: c.collector_number,
      finishes: c.finishes,
      rarity: c.rarity,
      paper: true,
      images: c.image_uris ? artwork(c) : (faces?.flatMap(artwork) ?? []),
    },
    rules: {
      ...face(c),
      identity: c.color_identity,
      manaValue: c.cmc ?? faces?.[0]?.cmc,
      legalities: c.legalities,
      faces: faces?.map(face),
    },
  };
}

let retryAt = 0;
export async function latest(signal: AbortSignal): Promise<CatalogVersion> {
  if (Date.now() < retryAt)
    throw new Error("Please wait before checking Scryfall again.");
  const response = await fetch(
    "https://api.scryfall.com/bulk-data/default-cards",
    {
      signal,
      headers: { Accept: "application/json" },
      credentials: "omit",
      referrerPolicy: "no-referrer",
    },
  );
  if (response.status === 429)
    retryAt =
      Date.now() +
      Math.max(30, Number(response.headers.get("Retry-After")) || 0) * 1000;
  if (!response.ok)
    throw new Error(`Scryfall version check failed (HTTP ${response.status}).`);
  const {
    updated_at: updated,
    compressed_size: size,
    jsonl_download_uri: url,
  } = await response.json();
  if (
    !Number.isFinite(Date.parse(updated)) ||
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    !/^https:\/\/data\.scryfall\.io\/default-cards\/default-cards-\d+\.jsonl\.gz$/.test(
      url,
    )
  )
    throw new Error("Unsupported Scryfall bulk data response.");
  return { updated, size, url };
}

export async function* decodeCards(
  stream: ReadableStream<Uint8Array<ArrayBuffer>>,
  size: number,
  signal: AbortSignal,
  progress: (percent: number) => void,
) {
  let bytes = 0,
    percent = -1;
  const counter = new TransformStream<
    Uint8Array<ArrayBuffer>,
    Uint8Array<ArrayBuffer>
  >({
    transform(chunk, controller) {
      bytes += chunk.byteLength;
      const next = Math.min(99, Math.floor((bytes * 100) / size));
      if (next !== percent) progress((percent = next));
      // Bound the amount of output a single gzip transform can enqueue.
      for (let offset = 0; offset < chunk.length; offset += 16384)
        controller.enqueue(chunk.subarray(offset, offset + 16384));
    },
  });
  const reader = stream
    .pipeThrough(counter, { signal })
    .pipeThrough(new DecompressionStream("gzip"))
    .pipeThrough(new TextDecoderStream("utf-8", { fatal: true }))
    .getReader();
  let pending = "";
  let batch: CatalogCard[] = [];
  try {
    while (true) {
      signal.throwIfAborted();
      const { done, value } = await reader.read();
      const lines = (pending + (value ?? "")).split("\n");
      pending = done ? "" : lines.pop()!;
      if (pending.length > 2_000_000)
        throw new Error("Unexpected Scryfall record size.");
      for (const line of lines) {
        if (!line.trim()) continue;
        const card = compactCard(JSON.parse(line));
        if (card) batch.push(card);
        if (batch.length === 400) {
          yield batch;
          batch = [];
        }
      }
      if (done) break;
    }
    if (bytes !== size) throw new Error("Incomplete Scryfall download.");
    if (batch.length) yield batch;
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function* download(
  version: CatalogVersion,
  signal: AbortSignal,
  progress: (percent: number) => void,
) {
  if (
    typeof DecompressionStream === "undefined" ||
    typeof TextDecoderStream === "undefined"
  )
    throw new Error(
      "Streaming decompression is unavailable. Update Obsidian or the system WebView.",
    );
  const response = await fetch(version.url, {
    signal,
    credentials: "omit",
    referrerPolicy: "no-referrer",
    headers: { Accept: "application/gzip, */*" },
  });
  if (!response.ok || !response.body)
    throw new Error(`Catalog download failed (HTTP ${response.status}).`);
  yield* decodeCards(response.body, version.size, signal, progress);
}
