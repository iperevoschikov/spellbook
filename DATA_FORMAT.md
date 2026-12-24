# Collection format

`MTG/Collection.mtgbinder` is the default collection. Each binder is a standalone
CSV. To use one in a spreadsheet, import as CSV or rename a copy to `.csv`.
The search command reads a legacy `Collection.csv` only when the default binder
is missing. Files are never merged or renamed automatically. The folder is
configurable. Use UTF-8 with a comma delimiter, double-quoted fields where
needed and doubled quotes inside quoted fields. The header order is fixed:

```csv
scryfall_id,oracle_id,set,collector_number,name,nonfoil,foil,etched
00000000-0000-4000-8000-000000000001,00000000-0000-4000-8000-000000000002,THS,107,Thoughtseize,3,1,0
```

IDs in this example and the large benchmark fixture are synthetic.
`Gallery.mtgbinder` uses real public IDs with invented counts. For a real collection use
Scryfall's printing UUID and the shared Oracle UUID. IDs are compared in
lowercase. Each printing occurs once, including variants within a set.
Use uppercase alphanumeric set codes, literal collector numbers (`001a`, `2★`)
and full English names. Keep collector numbers as text in spreadsheet tools.

Keep all finishes of a printing on **one CSV row**. The example above appears
as two results in both views: Regular ×3 (`nonfoil`) and Foil ×1 (`foil`).
Setting Foil to zero leaves the Regular result and writes `3,0,0` to the
same row. Removing the last Regular copy removes the row. The edit lock is
shared by open tabs and is never written to the file.

Zero-count catalog results exist only in the search view. Adding a first
copy creates a row with the catalog's printing UUID, Oracle UUID, set,
collector number and English name. Adding another finish updates that row.

Counts are nonnegative decimal integers within JavaScript's safe integer
range, including totals. A header alone represents an empty collection.
The reader skips empty lines and rejects invalid records, duplicates and
all-zero rows with an error. Correct the source and retry; no partial collection
is shown. The serializer omits all-zero rows, orders by set, natural collector
number and printing UUID, and emits LF with a final newline. Quantity edits
rewrite the binder in this canonical format. The legacy `.csv` fallback is
read-only. A deleted printing can be restored with Undo while the binder is open.

Do not add prices, totals, card attributes or deck usage to this file.
Obsidian stores plugin preferences separately in the plugin's `data.json`.
Scryfall metadata lives in the local `mtg-spellbook-catalog` IndexedDB
database. Images use the browser cache. Neither changes the binder format.
