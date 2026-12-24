import { expect, it, vi } from "vitest";
import type { App, PluginManifest, TFile } from "obsidian";
import Spellbook from "../src/obsidian/main";
import {
  parseCollection,
  serializeCollection,
} from "../src/infrastructure/csv";

vi.mock("obsidian", () => ({
  Plugin: class {
    constructor(public app: App) {}
  },
  FileView: class {},
  PluginSettingTab: class {},
  normalizePath: (path: string) => path,
}));

const header = serializeCollection([]);
const row =
  "00000000-0000-4000-8000-000000000001,00000000-0000-4000-8000-000000000002,THS,107,Thoughtseize,3,1,0";

it("writes only binders, checks disk contents and flushes on close", async () => {
  const file = { path: "Trades.mtgbinder", extension: "mtgbinder" } as TFile;
  const legacy = { path: "Collection.csv", extension: "csv" } as TFile;
  let disk = header + row + "\n";
  const process = vi.fn(
    async (target: TFile, update: (value: string) => string) => {
      expect(target).toBe(file);
      disk = update(disk);
      return disk;
    },
  );
  const app = { vault: { read: async () => disk, process } } as unknown as App;
  const plugin = new Spellbook(app, {} as PluginManifest);
  expect(plugin.attach(legacy).editable).toBe(false);
  const store = plugin.attach(file);
  await store.load();
  store.setEditing(true);
  const id = parseCollection(disk)[0]!.scryfallId;
  store.setQuantity(id, "foil", 2);
  store.undo();
  await store.flush();
  expect(process).not.toHaveBeenCalled();
  store.setQuantity(id, "foil", 2);
  disk = header;
  await store.flush();
  expect(disk).toBe(header);
  expect(store.snapshot()).toMatchObject({
    pending: true,
    saveError: expect.stringContaining("changed on disk"),
  });
  disk = header + row + "\n";
  await plugin.detach(file);
  expect(parseCollection(disk)[0]?.foil).toBe(2);
  expect(store.pending).toBe(false);
});

it("detects the collection header including BOM, CRLF and quoted fields", () => {
  expect(
    parseCollection(
      "\ufeff" + header.replace("name", '"name"').trim() + "\r\n" + row,
    ),
  ).toMatchObject([{ name: "Thoughtseize" }]);
  expect(parseCollection(header)).toEqual([]);
  expect(() => parseCollection(header + "broken")).toThrow(/Record 2/);
});

it("prefers the binder and falls back to the legacy CSV only when missing", () => {
  const files = new Map<string, TFile>();
  const app = {
    vault: { getFileByPath: (path: string) => files.get(path) ?? null },
  } as unknown as App;
  const plugin = new Spellbook(app, {} as PluginManifest);
  plugin.settings = { root: "Games/MTG" };
  const legacy = { path: "Games/MTG/Collection.csv" } as TFile;
  const binder = { path: "Games/MTG/Collection.mtgbinder" } as TFile;
  expect(plugin.defaultFile()).toBeNull();
  files.set(legacy.path, legacy);
  expect(plugin.defaultFile()).toBe(legacy);
  files.set(binder.path, binder);
  expect(plugin.defaultFile()).toBe(binder);
});

it("registers only .mtgbinder for opening from Files", async () => {
  const app = { workspace: { on: vi.fn() } } as unknown as App;
  const plugin = Object.assign(new Spellbook(app, {} as PluginManifest), {
    loadData: vi.fn(),
    registerView: vi.fn(),
    registerExtensions: vi.fn(),
    registerEvent: vi.fn(),
    addCommand: vi.fn(),
    addRibbonIcon: vi.fn(),
    addSettingTab: vi.fn(),
  });
  await plugin.onload();
  expect(plugin.registerExtensions.mock.calls).toEqual([
    [["mtgbinder"], "spellbook-search"],
  ]);
});

it("shares reads across tabs of one file and isolates other files and reloads", async () => {
  const first = { path: "MTG/Collection.mtgbinder" } as TFile;
  const second = { path: "Trades/Spare.mtgbinder" } as TFile;
  const read = vi.fn(async (file: TFile) =>
    file === first ? header + row : header,
  );
  const app = { vault: { read, getFileByPath: () => first } } as unknown as App;
  const plugin = new Spellbook(app, {} as PluginManifest);
  const a = plugin.attach(first);
  const b = plugin.attach(second);
  const otherTab = plugin.attach(first);
  await Promise.all([a.load(), b.load(), otherTab.load()]);
  expect(read).toHaveBeenCalledTimes(2);
  expect(plugin.defaultSnapshot()).toMatchObject({ collection: { total: 4 } });
  expect(b.snapshot()).toMatchObject({ collection: { total: 0 } });
  plugin.detach(first);
  read.mockResolvedValueOnce("other,format");
  await otherTab.load(true);
  expect(a.snapshot()).toMatchObject({
    status: "error",
    message: expect.stringContaining("header"),
  });
  expect(b.snapshot()).toMatchObject({ collection: { total: 0 } });
  plugin.detach(first);
  expect(plugin.defaultSnapshot()).toBeUndefined();
});
