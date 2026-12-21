# Spellbook roadmap

## 1. Foundation and collection search — implemented

- [x] Set up strict TypeScript, esbuild, ESLint, Prettier and Vitest.
- [x] Validate and serialize the collection, build shared indexes and implement offline queries.
- [x] Connect a responsive React view, commands and settings to the read-only Vault API.
- [x] Open `.mtgbinder` files directly from Files, share an index per binder and retain legacy `Collection.csv` lookup.
- [x] Generate a separate 30,000-printing test vault, benchmark, verify and document installation.
- [ ] Manual acceptance on desktop and iPhone using the [README checklist](README.md).

## 2. Collection management — in progress

- 2.1 Skipped by request: dedicated sync, conflict resolution and automatic backups. Versioning is managed in Git outside the plugin.
- [x] 2.2 Edit existing printing quantities, remove empty rows, undo and autosave from search.
- [ ] 2.3 Scryfall catalog and offline cache.
- [ ] 2.4 Manage sets and add new printings.
- [ ] 2.5 TopDecked import with preview and integrity checks.

## Later milestones

3. Decks: parsing, import, rendering, comparison, browsing and deck benchmarks.
4. Shopping list and advanced search: catalog filters, mobile tuning and final documentation.
