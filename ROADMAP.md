# Spellbook roadmap

## 1. Foundation and collection search — implemented

- [x] Set up strict TypeScript, esbuild, ESLint, Prettier and Vitest.
- [x] Validate and serialize the collection, build shared indexes and implement offline queries.
- [x] Connect a responsive React view, commands and settings to the read-only Vault API.
- [x] Open `.mtgbinder` files directly from Files, share an index per binder and retain legacy `Collection.csv` lookup.
- [x] Generate a separate 30,000-printing test vault, benchmark, verify and document installation.
- [ ] Manual acceptance on desktop and iPhone using the [README checklist](README.md).

## Later milestones

2. Collection management: safe writes, external changes, Scryfall cache, set and card editing, TopDecked migration.
3. Decks: parsing, import, rendering, comparison, browsing and deck benchmarks.
4. Shopping list and advanced search: catalog filters, mobile tuning and final documentation.
