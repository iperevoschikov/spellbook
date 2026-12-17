# Spellbook

Search a physical Magic: The Gathering collection in Obsidian, offline. Version
0.1.0 reads UTF-8 CSV collections. No Scryfall download, account or network is needed.
Editing, TopDecked imports and decks are on the [roadmap](ROADMAP.md).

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

## Open a binder from Files

Click any `.mtgbinder` in **Files**. The file contains [plain CSV](DATA_FORMAT.md).
Each tab searches its own file. In the demo vault, click
`Trades.mtgbinder` to see 4 copies of Thoughtseize;
the ribbon and **Search collection** still open the default collection with 7.
Changing the default folder leaves existing tabs attached to their files.

Spellbook registers only `.mtgbinder`. Other CSV handlers are unaffected.
If another plugin owns `.mtgbinder`, use **Open in Spellbook** from the file menu.
The search command falls back to `Collection.csv` if `Collection.mtgbinder`
is absent. Rename a compatible CSV to `.mtgbinder` to open it by clicking.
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

After an external edit or sync, run **Spellbook: Reload collection** in the
relevant tab. Outside Spellbook this targets the default collection. Automatic
change detection is planned for milestone 2. Avoid concurrent edits on
different devices: file sync may produce conflicts. Keep backups. Spellbook
does not write collection data in this release.

## Development

- `npm run dev` watches and rebuilds into `dist/`; copy updated files to a
  test vault and reload the plugin.
- `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`
- `npm run benchmark` measures in-memory operations. See [architecture and measurements](ARCHITECTURE.md).
