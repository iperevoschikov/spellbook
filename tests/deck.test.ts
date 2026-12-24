import { expect, it } from "vitest";
import { parseDeck } from "../src/application/deck";
import { compareDeck } from "../src/application/compare-deck";
import { indexCollection, replacePrinting } from "../src/domain/collection";
import { sample } from "../scripts/sample";

it("allocates finishes across editions once, using the mainboard first", () => {
  const collection = indexCollection(sample);
  const deck = parseDeck(
    "4 Thoughtseize\n1 Missing Card\n\nSideboard\n3 Thoughtseize\n2 Missing Card",
  );
  const result = compareDeck(deck, collection);
  expect(result.mainboard[0]).toMatchObject({ available: 4, missing: 0 });
  expect(result.sideboard[0]).toMatchObject({ available: 2, missing: 1 });
  expect(result.totalMissing).toBe(4);
  expect(result.missingList).toBe("3 Missing Card\n1 Thoughtseize");
  expect(compareDeck(deck, collection)).toEqual(result);
});

it("matches both faces offline and refreshes after edits without double counting", () => {
  const p = sample[0]!;
  const before = indexCollection([p]);
  const deck = parseDeck("2 Delver of Secrets\n2 Insectile Aberration");
  expect(compareDeck(deck, before).totalMissing).toBe(1);
  const after = replacePrinting(before, { ...p, foil: 0, nonfoil: 0 });
  expect(compareDeck(deck, after).totalMissing).toBe(4);
  expect(compareDeck(deck, before).totalMissing).toBe(1);
});

it("reads About and merges duplicates within each board in first-seen order", () => {
  const deck = parseDeck(
    `About
Name Test Deck

Deck
4 Plains
2 Example, the First

3 Plains
2 Unknown Card

Sideboard
1 Example, the First
1 Test's Charm
1 test's charm`.replaceAll("\n", "\r\n"),
  );
  expect(deck).toMatchObject({
    name: "Test Deck",
    main: 11,
    side: 3,
    list: "7 Plains\n2 Example, the First\n2 Unknown Card\n\nSideboard\n1 Example, the First\n2 Test's Charm",
  });
  expect(parseDeck(deck.list)).toEqual({ ...deck, name: "" });
});

it("accepts Arena printings and preserves split names", () => {
  expect(
    parseDeck("Mainboard\n2x Fire // Ice (MH2) 290\n1 Fire // Ice (APC) 128")
      .list,
  ).toBe("3 Fire // Ice");
  expect(parseDeck("3 Island\n\n1 Plains")).toMatchObject({ main: 3, side: 1 });
});

it.each([
  "0 Island",
  "-2 Plains",
  "Sideboard",
  "About",
  "broken",
  "9007199254740991 Plains",
])("reports a bad line instead of saving a partial list: %s", (line) => {
  expect(() => parseDeck(`Deck\n1 Island\n${line}\nSideboard\n1 Test`)).toThrow(
    /Line [34]:/,
  );
});
