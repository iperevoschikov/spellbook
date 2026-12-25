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
- [x] 2.3.1 Measure real Scryfall bulk conversion, size and memory.
- [x] 2.3.2 Add a streamed local catalog, manual refresh and weekly version checks.
- [x] 2.3.3 Add opt-in thumbnails, hover preview, offline rules and face switching.
- [x] 2.3.4 Add Gallery with the same filters, pagination and editing as Table.
- [x] Show individual printings throughout the collection and remove the grouping preference.
- [x] Split results by finish and share a read/edit lock across each binder's tabs.
- [x] Check finish editing, artwork, full previews and offline text in isolated Chromium and WebKit sessions.
- [ ] Complete the [manual checks](README.md) in Obsidian desktop and on iPhone, including offline reopen and the shared edit lock.
- [x] 2.4.1 Add missing printings and finishes through filtered Table and Gallery views.
- [x] 2.4.2 Browse sets with `s:CODE`, sort by collector number and filter owned or missing finishes with `qty`.
- [x] 2.4.3 Suggest sets by name or code and filter by collector number, rarity, colors, identity, mana value, type, Oracle text and format.
- [x] Share query parsing and result rendering, and benchmark owned searches against a prepared catalog.
- [x] Add offline search syntax help with collector number examples and insertion.
- [x] Keep search results visible while typing in short mobile panes.
- [x] Remove duplicate keyboard space from the mobile binder view's bottom padding.

## 3. Decks — in progress

- [x] Import a pasted decklist with About / Name, preview totals and save a Markdown note.
- [x] Render `mtg-deck` in Table and Gallery, compare both boards and copy full or missing lists.
- [x] Benchmark collection matching across 200 decks.
- [ ] Check the deck workflow in Obsidian desktop and on iPhone.
- [ ] Browse deck notes.

## Later milestones

4. Shopping list, mobile tuning and final documentation.

## Backlog

- Keyboard navigation between collection rows and fast sequential quantity entry (formerly 2.4.4).
- TopDecked import with preview and integrity checks (formerly 2.5).
