# Architecture

- `src/domain`: immutable printing values, copy totals, deterministic ordering
  and in-memory maps keyed by printing ID, Oracle ID, normalized name and set.
- `src/application`: query parsing, filtering and sorting. The
  collection store accepts an asynchronous reader and an optional writer. It loads lazily, shares a
  snapshot across subscribers and discards superseded reads on manual reload.
- `src/infrastructure`: Papa Parse with explicit validation and canonical CSV output.
- `src/obsidian`: a `FileView` binds each tab to its CSV. The plugin registers
  the extension and a file menu action. It shares a store per open `TFile`,
  releases clean stores after the last tab closes and reads through `Vault.read` on
  demand. No vault scan is required. Only `.mtgbinder` is registered, leaving
  `.csv` associations untouched. Both extensions use the same CSV parser.
- `src/ui`: React subscribes to the store. A tab owns its query, layout, sort
  and page. Both layouts show up to 50 printing and finish combinations per page.

`query.ts` parses the search text once per change. `search.ts` selects
candidates from the binder's set or name index and checks their catalog
attributes by Scryfall ID. Sorting and quantity edits reuse the parsed query.
Owned results are keyed by Scryfall ID and finish. In an unlocked binder,
a nonempty query also includes matching catalog finishes with zero copies
when the quantity predicates accept zero. CSV retains one row per owned ID.
No query reads a file. Initial parsing and indexing
run synchronously after the read; large files can briefly occupy the UI thread.
Mobile memory and end-to-end rendering still need device tests.

## Editing

The shared store starts locked on every load. It gates quantity changes and
undo while allowing pending writes to finish. Each edit replaces a printing
in the affected index buckets and updates the
total. Undo keeps the previous printing for each of the last 100 edits.
Restoring a deleted row rebuilds the indexes to preserve ordering. The store
groups rapid edits for 500 ms. A save captures a snapshot and repeats if a
newer snapshot exists when the write completes. `Vault.process` checks the
original text before replacing a binder. On failure, tabs share the unsaved
snapshot and can retry. Closing a tab flushes pending changes; plugin unload
is best effort. Git operations, backups and merging remain external.

## Local Scryfall catalog

`Catalog` receives a bulk source and a cache. Opening a binder or settings
reads the active IndexedDB generation. The first download requires an explicit
action. Weekly version checks use a local timestamp. Fetch uses the browser
user agent and explicit Accept headers; card lookups never call the API.

The importer streams gzip through `DecompressionStream` and UTF-8 decoding,
then parses one JSONL record at a time. Only paper printings enter IndexedDB,
in transactions of at most 400 printings. A separate rules store deduplicates
by Oracle ID and name to preserve alternate layouts. Reversible printings can
derive a shared Oracle ID from their faces. Only image URLs are retained.

Each import stages a fresh generation. After validation and a complete
download, a metadata transaction switches the active pointer. Failed or
cancelled imports discard staging; successful imports retire the old generation.
Clearing the cache also removes any leftovers from process termination.
The cache is shared within the same browser origin. Local storage can be
evicted and rebuilt. The application batches rendered IDs per microtask and
keeps up to 500 lookup results in memory. Image loading is independently
opt-in and uses the browser HTTP cache.

Image lookup uses the printing UUID. Table requests the front illustration
(`art`), Gallery and hover use `grid`, and details use `display` for the
selected face. For catalogs built before 0.3.2, the cache derives the art
URL from the stored thumbnail URL during lookup. No bulk rewrite is needed.

### Catalog measurements

Set suggestions, catalog filters and filtered editing share a lazy index.
The plugin reads IndexedDB in batches of 500, sharing names, normalized text, type,
colors, identity, mana value and legal formats across printings with the
same rules key. Set name, rarity and finishes come from each printing.
Changing catalog generations invalidates the ID map and set list. Only
searches that include missing finishes iterate the entire prepared map.

In 0.4.1, the first lookup from typing `fable s:kamigawa` through selecting
NEO and filtering Fable by rarity, color, type, mana value and number took
3.88 s in Chromium and 1.42 s in WebKit, including index preparation.
Both desktop browser runs used the snapshot below, a synthetic binder and
mocked image responses.

Scryfall Default Cards, 2026-12-23 22:06 UTC, 120,314 records. Decimal MB.
The gzip file was 56.27 MB (658.07 MB decoded). There were 111,145 paper
printings, 110,983 with image URLs, and 38,613 distinct rules records.
`npm run benchmark:catalog` produced 101.81 MB of projected JSONL, 13.16 MB
when recompressed. Node 25.2.1 on macOS arm64 took 5.13 s including gzip
output; sampled JS heap peaked at 91.94 MB and process RSS at 351.60 MB.

In isolated headless Chrome 159, importing the archive from localhost took
4.72 s, used 102.59 MB of IndexedDB storage and reached 280.52 MB sampled
JS heap. A 50-printing lookup after reopening the database took 2.8 ms.
A separate run with V8 old space limited to 96 MB completed in 4.77 s
(146.72 MB sampled heap). These are single runs excluding internet latency.
The importer may still be heavy on phones. Obsidian and iPhone performance
remain unverified. No catalog data is bundled with the plugin.

## Deck import

`parseDeck` preserves first-seen spelling and order in separate maps for
the main deck and sideboard. Explicit section headings take precedence over
blank lines. The import modal previews the normalized list before creating
a new Markdown note through `Vault.create`. It needs no binder or network
access. The parser validates row syntax and counts, not card legality.

Each rendered `mtg-deck` block subscribes to the default binder's shared
store until Obsidian unloads its Markdown render child. A name index per
catalog generation resolves card and face names. Binder name and face
indexes also work offline without the catalog. Comparison allocates copies
by Oracle ID in mainboard then sideboard order, independently for each deck.
Each board renders up to 50 rows per page. No counts are written to the note.

## Benchmark

In simulated mobile panes in Chromium and WebKit, the first Table row
for `dragon` without a catalog moved from y=313 to y=112 CSS pixels
in a 240px-high pane. Table and Gallery showed results while focused at
190, 240 and 340px heights. These checks simulate reduced space, not an
actual iPhone keyboard.

With the Obsidian workspace wrapper and both `--keyboard-height` and
`--safe-area-inset-bottom` set to 292px, the simulated bottom gap dropped
from 292px to 8px in WebKit and Chromium. With the keyboard closed, a
34px safe area retained its full padding.

`npm run benchmark`: deterministic 30,000 Scryfall IDs / 10,000 Oracle IDs / 41,765 finish results,
one warmup and 15 samples per operation, Node 25.2.1 on macOS arm64.
Times exclude Vault I/O and React rendering.

| Operation | Median (ms) | Max (ms) |
| --- | ---: | ---: |
| CSV parse | 27.13 | 35.34 |
| CSV serialize | 42.18 | 47.89 |
| Index including sort | 19.16 | 21.12 |
| Parse one synthetic deck (60 main + 15 sideboard) | 0.06 | 0.09 |
| Compare 200 parsed 75-card decks without a catalog | 5.99 | 9.27 |
| Edit quantity and update indexes | 2.66 | 3.75 |
| `dragon` | 1.26 | 2.94 |
| `dragon is:foil qty>=2` (no matches) | 0.40 | 0.63 |
| All printings by name | 16.32 | 17.31 |
| All printings by quantity | 17.15 | 18.13 |
| Owned `s:x001 r:rare t:creature` | 0.13 | 0.21 |

The last row uses a prebuilt synthetic catalog of 110,000 entries. The
previous implementation scanned all entries (1.47 ms median, 4.42 ms max).
The ID lookup checks only candidates from the selected set. These measurements
exclude initial catalog loading and do not cover searches for missing copies.

## Integration references

[Obsidian views](https://docs.obsidian.md/plugins/ui/views),
[Vault](https://docs.obsidian.md/Plugins/Vault),
[sample plugin](https://github.com/obsidianmd/obsidian-sample-plugin),
[Scryfall API](https://scryfall.com/docs/api),
[card imagery](https://scryfall.com/docs/api/images) and
[rate limits](https://scryfall.com/docs/api/rate-limits).
