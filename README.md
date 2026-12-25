# Spellbook

Search a physical Magic: The Gathering collection and edit quantities offline
in Obsidian. Spellbook 0.5.3 shows each finish separately in **Table**
and **Gallery**. Use the lock to switch between reading and editing a binder.
Basic search and editing work without an account, download or network.
Unlock a binder and search the local Scryfall catalog to add new printings.
Use **Spellbook: Import deck** to save a pasted decklist as a Markdown note.

## Try it in an isolated vault

Use Node.js 24 LTS or newer and npm in the repository root:

```sh
npm ci
npm run demo
```

This builds the plugin and creates `test-vault/` with a 30,000-row synthetic
collection, a small trades binder and a gallery sample. It refuses to
overwrite an existing binder or plugin file. For a fresh
demo, move the old test vault aside first.

1. In Obsidian choose **Open folder as vault** and select `test-vault`.
2. Under **Settings → Community plugins**, enable community plugins and switch
   on **Spellbook**. Reload Obsidian if the plugin list needs refreshing.
3. Disconnect from the network. Run **Spellbook: Search collection** or use
   the open-book ribbon icon. Expect 41,765 results, 50 per page.
4. Type `thought`. Expect five rows: Regular and Foil for 2XM and THS,
   plus AKR Foil. `thought qty>=4` returns no rows.
5. Try `s:ths is:foil qty=1`. Expect THS #107 Foil.
   Try `is:etched`, reverse the quantity sort and page through results.
6. Try `qty=-1` and `r:unknown` to check error messages. Clear the query,
   run **Spellbook: Reload collection** and verify that results return.
7. Open the synthetic `Trades.mtgbinder`. Unlock it and increase THS #107
   Regular from 3 to 4. Foil stays at 1. Wait for
   **Saved**, reopen the file, verify the count and unlock. Enter 0 for Regular and
   Foil. Each row disappears at zero. Use **Undo** twice to restore both, then set
   Regular back to 3. Repeat in Gallery.

## Import a deck

Open the command palette, run **Spellbook: Import deck** and paste the list:

```text
About
Name Test Deck

Deck
4 Plains
2 Seam Rip
3 Plains

Sideboard
2 Seam Rip
1 Spell Pierce
1 Spell Pierce
```

Check that the preview shows 9 main and 4 sideboard cards. It should include
7 Plains, 2 Spell Pierce and 2 Seam Rip in each board. Edit the name or
format (default Pioneer), then choose **Create note**. Check that
`MTG/Decks/Test Deck.md` opens in a new tab with an editable `mtg-deck`
block. The folder follows the configured root. Repeat the import to verify
that a name collision leaves the original note intact. Try a malformed
line and confirm that saving is blocked until you fix it.

Plain lists and Arena printing suffixes are supported. Without section
headings, a blank line starts the sideboard. Names are preserved without
checking the catalog. Import works offline and leaves the binder untouched.

## Check a deck against your collection

Open an imported note in Reading view. Existing `mtg-deck` blocks work
without reimport. **Table** opens first; switch to **Gallery** for cards
with counts over the artwork. Both use the catalog and image preferences
from **Settings → Spellbook**. Click the artwork for details or expand
an owned card's name to see its total and printings.

**Have** counts copies assigned to the row from the default binder.
All finishes and editions count together. Green means complete, yellow
means partial and red means no copies left for this row. **Show missing**
filters both boards. **Copy missing** combines shortages across boards;
**Copy decklist** includes both boards even when filtered.

In an isolated vault, try the example above with three Seam Rip in the
default binder. Expect two assigned to the mainboard and one to the
sideboard. Add a fourth copy in another tab and check that the shortage
disappears immediately. Undo and check both layouts again. Verify on
desktop and iPhone that editing the source still shows plain Markdown.

## Card images, details and gallery

1. In **Settings → Spellbook**, choose **Download catalog**, or use the
   prompt in a binder. Allow about 56 MB of network traffic and at least
   250 MB of free space for installation and future updates. The download
   runs once per local browser storage area. It is optional on mobile.
2. Enable **Load card images** in the same settings. This is off by default.
   The catalog download contains public metadata only. Images are loaded
   lazily from `cards.scryfall.io`; requests reveal which printings are
   viewed to the image server. Binder contents and queries are never uploaded.
3. Open `Gallery.mtgbinder` in the demo vault. It uses three real printing
   IDs and invented counts. The large benchmark binder uses synthetic IDs
   that have no matching images. **Table** uses landscape artwork for each
   printing. Hover a name or artwork on desktop to preview the full card.
   Click or tap the artwork for rules and a larger image. Try
   **Turn over** on Delver of Secrets. With images off, use **Info**.
4. Choose **Gallery**. Expect six tiles, including separate THS Thoughtseize
   tiles for Regular (3) and Foil (1). Both views use the same lock, search,
   sort and 50-result pages.
5. Disconnect and reopen a card. Text remains available locally; uncached
   artwork may be unavailable. Missing artwork never prevents editing.

After installation Spellbook checks the public catalog version weekly while
in use. **Spellbook: Refresh card catalog** downloads only a newer version.
Settings show the installed date, source date, progress and cancellation,
plus **Check for updates**, **Rebuild catalog** (force download) and
**Clear catalog**. Updates leave the previous version usable on failure.
Clearing the catalog affects the local cache only. Devices without IndexedDB
or streaming decompression can still use basic search and editing.

### Why do different versions show the same art?

Table shows the illustration cropped from the front face. Gallery, desktop
hover and the detail dialog show the full card, including the frame. Regular
and Foil copies of the same printing share an image. Different collector
numbers can also share an illustration. For example, *Fable of the Mirror-Breaker*
in NEO #141 and extended-art #465 uses Joseph Meehan's illustration, while
showcase #357 uses akio's. Open Gallery to compare the frames.

If the full card looks wrong, compare the binder's `scryfall_id` with the
printing on Scryfall. Spellbook looks up artwork by that ID, even when the
name, set or collector number in the binder differs.

## Add cards through search

Download the catalog once, then unlock the binder. With an empty search,
both views still show only owned cards. Type a name or filter to include
matching paper printings and finishes from the local catalog. The first
search builds a shared in-memory index; subsequent searches reuse it.

- `s:neo` shows the set. Sort by **Collector number** to enter cards in order.
- `s:neo qty=0` shows missing finishes. `qty>0` limits results to owned copies.
- `s:neo fable is:foil` shows Foil versions of Fable of the Mirror-Breaker.
  A Regular copy does not count towards the Foil quantity.

Missing results have muted artwork, a count of zero and a disabled minus
button. Click **+** or type a positive number to add that finish. With
`qty=0` active, it leaves the results immediately. Clear the query to
verify the addition, then use **Undo** to revert it. Locking the binder
restores collection-only search. Without a local catalog, existing copies
remain searchable and editable.

## Editing an existing printing

Binders open in **Read only** mode. Click the lock to enable **Editing** in
all tabs for that binder. Use **−** / **+** beside the count or type a
nonnegative integer. Enter or leaving the field applies the value. Escape
cancels the draft. With an empty search, the finish menu also lets you add
one copy of a missing finish.
The menu does not check catalog availability. Zero removes just that finish;
the last removal deletes the CSV row. Lock again to hide controls and disable
undo. Pending edits still save. Reloading the binder locks it automatically.

Use **Undo** or Cmd/Ctrl+Z inside the view to revert up to 100 changes,
including deletions. Text inputs keep their own keyboard undo. History is
shared across tabs for the same binder and clears on reload or last close.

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
Assign shortcuts under **Settings → Hotkeys**.

To upgrade, replace the same three files and reload the plugin. Keep
`data.json` and your binders. Version 0.5.3 reads existing binders and
catalogs without migration. The old grouping preference is ignored.

For iPhone, prepare a separate vault in the Obsidian iCloud Drive folder on
macOS. Copy the same plugin folder and CSV into that vault. Wait for iCloud to
download both, open the vault in Obsidian Mobile and enable Spellbook there.
Download the optional catalog on the phone as well. iCloud syncs vault files;
the catalog and browser image cache stay on each device.
If the phone uses a separate configuration folder, install the plugin in its
`plugins/mtg-spellbook/` subfolder too. Keep files downloaded for offline use.
Test the ribbon and quantity controls in portrait mode. Keyboard autofocus
depends on the mobile OS.

## Search

On iPhone, type part of a known name without dismissing the keyboard.
Check that the list extends down to the keyboard and scrolls to the last
result. Dismiss and reopen the keyboard and check the bottom spacing again.
Check that the first card appears as you type in Table and Gallery. Try
`is:foil` and scroll the suggestions sideways. In short panes, sorting,
editing and paging controls return when the search field loses focus.
The keyboard Search key accepts an active suggestion or dismisses the keyboard.

Combine a case-insensitive name fragment with one `s:CODE`, finish filters
(`is:foil`, `is:etched`, `is:nonfoil`) and integer conditions such as
`qty>=2 qty<5`. Operators: `=`, `!=`, `<`, `<=`, `>`, `>=`. Quote names
containing filter punctuation, e.g. `"Fire: Ice"`. Filters are combined with AND.
Each owned finish appears separately. Quantity filters and sorting use only
that finish's count. For example, three Regular and one Foil produce two
results and neither matches `qty>=4`.

Open **?** beside the search field for an offline syntax reference. To check
collector number search, enter `s:dmu`, choose **? → Insert cn:107** and
type a different number over the selection. The set should stay in place.
Reopen help and dismiss it with **Close** or Escape; the query should stay unchanged.

Type `s:` followed by a set code or part of a name. For example, type
`fable s:neon dynasty` and choose **NEO · Kamigawa: Neon Dynasty** to get
`fable s:neo`. Tap a suggestion or use ↑/↓ and Enter. Escape dismisses the
list. The first eight matches are shown; type more to narrow the list.
Without a catalog, suggestions use the set codes in the binder.
`r:`, `f:`, `is:`, `c:`, `id:` and `t:` also offer suggestions.

| Filter | Example | Meaning |
| --- | --- | --- |
| Collector number | `cn:141`, `cn>=100 cn<200` | Exact number or natural range, including suffixes. Works without a catalog. |
| Rarity | `r:rare`, `r:m` | Printing rarity; the first letter also works. |
| Color | `c:b`, `c:ur`, `c:c` | Includes all specified colors, or colorless for `c:c`. |
| Color identity | `id:bg` | Only black, green, both or colorless. |
| Mana value | `mv<=3`, `mv:2` | Numeric comparison or equality. |
| Type | `t:creature`, `t:elf` | Substring of a type line, including subtypes. |
| Oracle text | `o:"draw a card"` | Case-insensitive English rules text. |
| Format | `f:pioneer` | Scryfall lists the card as legal in the format. |

Rarity and card attributes require the local catalog. Both faces contribute
to color, type and text searches. In **Read only**, filters return only owned
finishes. In **Editing**, try `s:neo r:rare cn:141 is:foil` to find the
foil printing even if it is missing. In the demo gallery, try
`s:ths f:pioneer c:b t:sorcery mv<=1 o:"reveals their hand"` in **Read only**:
both Thoughtseize finishes should match.

To check the same query after editing, unlock the binder, add `qty>0`,
change the sort and switch between Table and Gallery. Both views should
still show the same two finishes. Clear the query before testing another set.

## Development

- `npm run dev` watches and rebuilds into `dist/`; copy updated files to a
  test vault and reload the plugin.
- `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`
- `npm run benchmark` measures in-memory operations. See [architecture and measurements](ARCHITECTURE.md).
- `npm run benchmark:catalog -- /path/to/default-cards.jsonl.gz` measures
  streaming conversion of a local [Scryfall Default Cards](https://scryfall.com/docs/api/bulk-data) archive.

Card data and imagery are provided by Scryfall. Spellbook is unofficial Fan
Content permitted under the Fan Content Policy. Not approved/endorsed by
Wizards. Portions of the materials used are property of Wizards of the Coast.
© Wizards of the Coast LLC.
