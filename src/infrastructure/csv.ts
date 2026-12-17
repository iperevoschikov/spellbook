import Papa from "papaparse";
import { copies, printingOrder, type Printing } from "../domain/collection";

const columns = [
  "scryfall_id",
  "oracle_id",
  "set",
  "collector_number",
  "name",
  "nonfoil",
  "foil",
  "etched",
];
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function validate(p: Printing, seen: Set<string>, row: number) {
  function invalid(reason: string): never {
    throw new Error(`Record ${row}: ${reason}`);
  }
  if (!uuid.test(p.scryfallId)) invalid("Invalid Scryfall ID.");
  if (!uuid.test(p.oracleId)) invalid("Invalid Oracle ID.");
  const id = p.scryfallId.toLowerCase();
  if (seen.has(id)) invalid(`Duplicate Scryfall ID: ${id}`);
  seen.add(id);
  if (!/^[A-Z0-9]+$/.test(p.set)) invalid("Expected an uppercase set code.");
  if (!p.name.trim() || !p.collectorNumber.trim())
    invalid("Name and collector number are required.");
  for (const finish of ["nonfoil", "foil", "etched"] as const) {
    if (!Number.isSafeInteger(p[finish]) || p[finish] < 0)
      invalid(`Invalid ${finish} quantity.`);
  }
  if (!Number.isSafeInteger(copies(p)))
    invalid("Total quantity exceeds the safe integer range.");
}

const quantity = (text: string) => (/^\d+$/.test(text) ? Number(text) : NaN);

function matchesHeader(header: string[] | undefined) {
  return (
    header?.length === columns.length &&
    columns.every((c, i) => header[i] === c)
  );
}

export function parseCollection(text: string): Printing[] {
  const { data, errors } = Papa.parse<string[]>(text, {
    delimiter: ",",
    skipEmptyLines: true,
  });
  const error = errors[0];
  if (error)
    throw new Error(`CSV record ${(error.row ?? 0) + 1}: ${error.message}`);
  const header = data.shift();
  if (!matchesHeader(header))
    throw new Error(`Expected CSV header: ${columns.join(",")}`);
  const seen = new Set<string>();
  return data.map((fields, i) => {
    if (fields.length !== columns.length)
      throw new Error(`Record ${i + 2}: expected 8 fields.`);
    const [
      id = "",
      oracle = "",
      set = "",
      collectorNumber = "",
      name = "",
      normal = "",
      foil = "",
      etched = "",
    ] = fields;
    const p = {
      scryfallId: id.toLowerCase(),
      oracleId: oracle.toLowerCase(),
      set,
      collectorNumber,
      name,
      nonfoil: quantity(normal),
      foil: quantity(foil),
      etched: quantity(etched),
    };
    validate(p, seen, i + 2);
    if (!copies(p))
      throw new Error(`Record ${i + 2}: remove the zero-quantity printing.`);
    return p;
  });
}

export function serializeCollection(rows: readonly Printing[]) {
  const seen = new Set<string>();
  rows.forEach((p, i) => validate(p, seen, i + 2));
  const data = rows
    .filter((p) => copies(p) > 0)
    .sort(printingOrder)
    .map((p) => [
      p.scryfallId.toLowerCase(),
      p.oracleId.toLowerCase(),
      p.set,
      p.collectorNumber,
      p.name,
      p.nonfoil,
      p.foil,
      p.etched,
    ]);
  return Papa.unparse([columns, ...data], { newline: "\n" }) + "\n";
}
