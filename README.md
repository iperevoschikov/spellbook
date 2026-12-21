# Spellbook

Search a physical Magic: The Gathering collection and edit quantities offline
in Obsidian. Version 0.2.0 works without a Scryfall download, account or network.
Adding new printings, TopDecked imports and decks are on the [roadmap](ROADMAP.md).

## Try it in an isolated vault

Use Node.js 24 LTS or newer and npm in the repository root:

```sh
npm ci
npm run demo
```

This builds the plugin and creates `test-vault/` with 30,000 synthetic
printings. It refuses to overwrite an existing CSV or plugin file. For a fresh
demo, move the old test vault aside first.

1. In Obsidian choose **Open folder as vault** and select `test-vault`.
2. Under **Settings → Community plugins**, enable community plugins and switch
   on **Spellbook**. Reload Obsidian if the plugin list needs refreshing.
3. Disconnect from the network. Run **Spellbook: Search collection** or use
   the open-book ribbon icon. An empty query shows 10,000 groups, 50 per page.
4. Type `thought`. Expand **Thoughtseize**: 7 copies across 2XM (2), AKR (1)
   and THS (4). `thought qty>4` matches the group. Switch to **Show individual
   printings** and the same query returns no rows.
5. Try `s:ths is:foil qty>=4` in either mode. Expect THS #107, 3 regular and
   1 foil. Try `is:etched`, reverse the quantity sort and page through results.
6. Try `qty=-1` and `f:pioneer` to check error messages. Clear the query,
   run **Spellbook: Reload collection** and verify that results return.
7. Open the synthetic `Trades.mtgbinder`. Expand Thoughtseize, choose **Edit**
   on THS #107 and increase Regular from 3 to 4. Expect 5 total. Wait for
   **Saved**, reopen the file and verify the count. Enter 0 for Regular and
   Foil. The row disappears. Use **Undo** twice to restore it, then set
   Regular back to 3. Repeat in individual printing mode.

## Editing an existing printing

Select **Edit** beside a printing in either search mode. Use **−** / **+**
or type a nonnegative integer for Regular, Foil or Etched. Enter or leaving
the field applies the value. Escape cancels the draft. **Done** collapses
the controls. All three finishes are editable; availability checks need a
future catalog. Setting all counts to zero removes that printing.

Use **Undo** or Cmd/Ctrl+Z inside the view to revert up to 100 changes,
including deletions. Text inputs keep their own keyboard undo. History is
shared across tabs for the same binder and clears on reload or last close.
New printings cannot yet be added, so undo an accidental deletion before
closing the binder.

Edits update totals immediately. The plugin saves after 500 ms of inactivity
and flushes pending edits on close. Wait for **Saved** before quitting or
running Git operations. After a pull, use **Spellbook: Reload collection**.
If the file changed on disk, the plugin refuses to overwrite it. Keep the
tab open, review the external version, then restore the expected file and
choose **Retry save**, or undo the local changes and reload. Unsaved changes
live only in memory. Manage backups and commits separately; `test-vault/`
is ignored by this source repository.

## Open a binder from Files

Click any `.mtgbinder` in **Files**. The file contains [plain CSV](DATA_FORMAT.md).
Each tab searches its own file. In the demo vault, click
`Trades.mtgbinder` to see 4 copies of Thoughtseize;
the ribbon and **Search collection** still open the default collection with 7.
Changing the default folder leaves existing tabs attached to their files.

Spellbook registers only `.mtgbinder`. Other CSV handlers are unaffected.
If another plugin owns `.mtgbinder`, use **Open in Spellbook** from the file menu.
The search command falls back to `Collection.csv` if `Collection.mtgbinder`
is absent. Legacy CSVs are read-only. Rename a compatible CSV to `.mtgbinder` to edit it.
No data conversion is required.

### Upgrading from the original test build

The plugin ID changed to `mtg-spellbook`. Disable the old MTG plugin, then
install and enable the new one. Reapply settings and hotkeys as needed.
The ID `spellbook` is also used by a separate dictionary plugin; verify the
author and description before moving any old plugin folder.

## Manual installation

`npm run build` produces `dist/main.js`, `dist/manifest.json` and
`dist/styles.css`. Copy all three into `<vault>/.obsidian/plugins/mtg-spellbook/`
on macOS or Windows. Enable the plugin as above. Put a [compatible CSV](DATA_FORMAT.md)
at `MTG/Collection.mtgbinder`. To use another folder, set **Settings → Spellbook →
Root directory** and press **Apply**. This changes the lookup path only.
The grouping preference applies to newly opened search tabs. Assign shortcuts
under **Settings → Hotkeys**.

For iPhone, prepare a separate vault in the Obsidian iCloud Drive folder on
macOS. Copy the same plugin folder and CSV into that vault. Wait for iCloud to
download both, open the vault in Obsidian Mobile and enable Spellbook there.
If the phone uses a separate configuration folder, install the plugin in its
`plugins/mtg-spellbook/` subfolder too. Keep files downloaded for offline use.
Test the ribbon and expandable rows in portrait mode. Keyboard autofocus
depends on the mobile OS.

## Search

Combine a case-insensitive name fragment with one `s:CODE`, finish filters
(`is:foil`, `is:etched`, `is:nonfoil`) and integer conditions such as
`qty>=2 qty<5`. Operators: `=`, `!=`, `<`, `<=`, `>`, `>=`. Quote names
containing filter punctuation, e.g. `"Fire: Ice"`. Filters are combined with AND.
Finish filters select printings with that finish; the quantity counts **all**
copies of those printings. Grouped results use Oracle ID. Set and collector
number sorts use the first matching printing in collection order for a group.

## Development

- `npm run dev` watches and rebuilds into `dist/`; copy updated files to a
  test vault and reload the plugin.
- `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`
- `npm run benchmark` measures in-memory operations. See [architecture and measurements](ARCHITECTURE.md).
