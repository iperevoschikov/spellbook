# Architecture

- `src/domain`: immutable printing values, copy totals, deterministic ordering
  and in-memory maps keyed by printing ID, Oracle ID, normalized name and set.
- `src/application`: query parsing, filtering, grouping and sorting. The
  collection store accepts an asynchronous reader and an optional writer. It loads lazily, shares a
  snapshot across subscribers and discards superseded reads on manual reload.
- `src/infrastructure`: Papa Parse with explicit validation and canonical CSV output.
- `src/obsidian`: a `FileView` binds each tab to its CSV. The plugin registers
  the extension and a file menu action. It shares a store per open `TFile`,
  releases clean stores after the last tab closes and reads through `Vault.read` on
  demand. No vault scan is required. Only `.mtgbinder` is registered, leaving
  `.csv` associations untouched. Both extensions use the same CSV parser.
- `src/ui`: React subscribes to the store. A tab owns its query, grouping, sort
  and page. Printing details mount on expansion. Lists use 50-row pages.

Search scans normalized names for substrings or starts with a set bucket.
It filters printings, groups by Oracle or printing ID, applies quantity
predicates and sorts. No query reads a file. Initial parsing and indexing
run synchronously after the read; large files can briefly occupy the UI thread.
Mobile memory and end-to-end rendering still need device tests.

## Editing

Each edit replaces a printing in the affected index buckets and updates the
total. Undo keeps the previous printing for each of the last 100 edits.
Restoring a deleted row rebuilds the indexes to preserve ordering. The store
groups rapid edits for 500 ms. A save captures a snapshot and repeats if a
newer snapshot exists when the write completes. `Vault.process` checks the
original text before replacing a binder. On failure, tabs share the unsaved
snapshot and can retry. Closing a tab flushes pending changes; plugin unload
is best effort. Git operations, backups and merging remain external.

## Benchmark

`npm run benchmark`: deterministic 30,000 printings / 10,000 Oracle IDs,
one warmup and 15 samples per operation, Node 25.2.1 on macOS arm64.
Times exclude Vault I/O and React rendering.

| Operation | Median (ms) | Max (ms) |
| --- | ---: | ---: |
| CSV parse | 25.43 | 34.18 |
| CSV serialize | 38.27 | 44.37 |
| Index including sort | 16.36 | 17.13 |
| Edit quantity and update indexes | 2.41 | 3.46 |
| `dragon` | 0.74 | 1.44 |
| `dragon is:foil qty>=2` | 0.55 | 1.00 |
| All individual printings by name | 9.16 | 9.81 |
| Oracle aggregation | 1.42 | 2.68 |

## Integration references

[Obsidian views](https://docs.obsidian.md/plugins/ui/views),
[Vault](https://docs.obsidian.md/Plugins/Vault),
[sample plugin](https://github.com/obsidianmd/obsidian-sample-plugin),
[Scryfall API](https://scryfall.com/docs/api). Recheck headers, rate limits
and bulk data formats before implementing the optional catalog in milestone 2.
