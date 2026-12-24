import { afterEach, expect, it, vi } from "vitest";
import { CollectionStore } from "../src/application/store";
import { indexCollection, type Printing } from "../src/domain/collection";
import { search } from "../src/application/search";

const card: Printing = {
  scryfallId: "a",
  oracleId: "one",
  set: "THS",
  collectorNumber: "107",
  name: "Thoughtseize",
  nonfoil: 1,
  foil: 0,
  etched: 0,
};
const other = { ...card, scryfallId: "b", set: "2XM" };

afterEach(() => {
  vi.useRealTimers();
});

it("locks edits and undo by default, on request and on reload", async () => {
  const write = vi.fn();
  const store = new CollectionStore(async () => [card], write);
  await store.load();
  store.setQuantity("a", "foil", 1);
  expect(store.pending).toBe(false);
  store.setEditing(true);
  store.setQuantity("a", "foil", 2);
  store.setEditing(false);
  store.undo();
  store.setQuantity("a", "foil", 4);
  await store.flush();
  expect(write).toHaveBeenCalledExactlyOnceWith([{ ...card, foil: 2 }]);
  store.setEditing(true);
  await store.load(true);
  expect(store.snapshot()).toMatchObject({ editing: false });
});

it("updates every index, removes empty printings and undoes across saves", async () => {
  const write = vi.fn().mockResolvedValue(undefined);
  const store = new CollectionStore(async () => [card, other], write);
  await store.load();
  store.setEditing(true);
  const before = store.snapshot();
  store.setQuantity("a", "etched", 2);
  const changed = store.snapshot();
  if (changed.status !== "ready") throw new Error("Missing collection");
  expect(changed.collection).toEqual(
    indexCollection([{ ...card, etched: 2 }, other]),
  );
  expect(
    search(changed.collection, "is:etched qty=2")[0]?.printing.scryfallId,
  ).toBe("a");
  expect(before).toMatchObject({ collection: { total: 2 } });
  store.undo();
  store.setQuantity("a", "nonfoil", 0);
  expect(store.snapshot()).toMatchObject({
    collection: indexCollection([other]),
  });
  store.setQuantity("b", "nonfoil", 0);
  await store.flush();
  expect(write).toHaveBeenLastCalledWith([]);
  expect(store.snapshot()).toMatchObject({ collection: indexCollection([]) });
  store.undo();
  store.undo();
  await store.flush();
  expect(write).toHaveBeenLastCalledWith([other, card]);
  expect(store.snapshot()).toMatchObject({
    collection: indexCollection([card, other]),
    canUndo: false,
  });
});

it("rejects unsafe and negative counts without changing history or scheduling writes", async () => {
  const write = vi.fn();
  const store = new CollectionStore(async () => [card, other], write);
  await store.load();
  store.setEditing(true);
  const initial = store.snapshot();
  for (const count of [-1, 1.3, NaN, Infinity, Number.MAX_SAFE_INTEGER]) {
    expect(() => store.setQuantity("a", "foil", count)).toThrow();
  }
  store.setQuantity("a", "foil", 0);
  store.undo();
  await store.flush();
  expect(store.snapshot()).toBe(initial);
  expect(write).not.toHaveBeenCalled();
});

it("combines quick edits into one save after 500 ms", async () => {
  vi.useFakeTimers();
  const write = vi.fn().mockResolvedValue(undefined);
  const store = new CollectionStore(async () => [card], write);
  await store.load();
  store.setEditing(true);
  store.setQuantity("a", "foil", 1);
  await vi.advanceTimersByTimeAsync(450);
  store.setQuantity("a", "foil", 2);
  await vi.advanceTimersByTimeAsync(499);
  expect(write).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(write).toHaveBeenCalledExactlyOnceWith([{ ...card, foil: 2 }]);
  expect(store.pending).toBe(false);
});

it("keeps edits made during an outstanding write", async () => {
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  const write = vi
    .fn()
    .mockReturnValueOnce(blocked)
    .mockResolvedValue(undefined);
  const store = new CollectionStore(async () => [card], write);
  await store.load();
  store.setEditing(true);
  store.setQuantity("a", "foil", 1);
  const saving = store.flush();
  store.setQuantity("a", "foil", 2);
  const closing = store.flush();
  expect(write).toHaveBeenCalledTimes(1);
  expect(store.pending).toBe(true);
  release();
  await Promise.all([saving, closing]);
  expect(write).toHaveBeenCalledTimes(2);
  expect(write).toHaveBeenLastCalledWith([{ ...card, foil: 2 }]);
  expect(store.pending).toBe(false);
});

it("retains unsaved changes on failure and refuses a destructive reload", async () => {
  const write = vi.fn().mockRejectedValue(Error("disk full"));
  const read = vi.fn().mockResolvedValue([card]);
  const store = new CollectionStore(read, write);
  await store.load();
  store.setEditing(true);
  store.setQuantity("a", "nonfoil", 7);
  await store.load(true);
  expect(read).toHaveBeenCalledTimes(1);
  expect(store.snapshot()).toMatchObject({
    pending: true,
    saveError: "Error: disk full",
    collection: { total: 7 },
  });
  write.mockResolvedValue(undefined);
  await store.flush();
  expect(store.snapshot()).toMatchObject({
    pending: false,
    saveError: undefined,
  });
});
