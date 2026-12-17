# Spellbook development

Read `SPEC.md` and `ROADMAP.md` first. Work within the requested milestone.
Use English for code, UI and documentation; communicate with the owner in Russian.

- Keep strict TypeScript. Domain and application code must run without Obsidian,
  React, disk or network. Use injected readers and local fixtures for tests.
- Keep runtime code mobile-compatible. No Node or Electron APIs. Use Vault
  APIs for collection access. Keep UI lists bounded and indexes shared.
- Never access a real vault during development, commit private data, send
  collection contents to external services or silently discard invalid rows.
  Use `npm run demo` in an isolated checkout. Treat CSV as authoritative.
- Preserve `DATA_FORMAT.md`. Before enabling edits, implement the write queue,
  validation, conflict protection and backup requirements in SPEC section 4.4.
  The current filename is `Collection.mtgbinder` (plain CSV), superseding
  `Collection.csv` in the original spec. Register only `.mtgbinder` in Obsidian.
- Run `npm ci`, `npm run build`, `npm test`, `npm run typecheck`, `npm run lint`
  and `npm run benchmark`. Keep TypeScript within the supported
  `typescript-eslint` peer range (currently below 6.1). Update the roadmap,
  measurements and manual checks. Distinguish device tests from Node results.
