import { describe, expect, it, vi } from "vitest";
import {
  indexCollection,
  natural,
  normalize,
  type Printing,
} from "../src/domain/collection";
import {
  parseCollection,
  serializeCollection,
} from "../src/infrastructure/csv";
import { search } from "../src/application/search";
import { CollectionStore } from "../src/application/store";
import { fixture } from "../scripts/fixture";

const a: Printing = {
  scryfallId: "abcdefab-1234-4567-8000-012345678901",
  oracleId: "abcdefab-1234-4567-8000-012345678902",
  name: "Thoughtseize",
  set: "THS",
  collectorNumber: "107",
  nonfoil: 3,
  foil: 1,
  etched: 0,
};
const b = {
  ...a,
  scryfallId: "abcdefab-1234-4567-8000-012345678903",
  set: "2XM",
  collectorNumber: "109",
  nonfoil: 1,
  foil: 0,
  etched: 1,
};
const csv = serializeCollection([a]);

describe("CSV", () => {
  it("writes stable UTF-8 text with a terminal LF and fixed columns", () => {
    expect(csv).toBe(
      `scryfall_id,oracle_id,set,collector_number,name,nonfoil,foil,etched\n${a.scryfallId},${a.oracleId},THS,107,Thoughtseize,3,1,0\n`,
    );
    expect(parseCollection("\ufeff" + csv.replaceAll("\n", "\r\n"))).toEqual([
      a,
    ]);
    expect(parseCollection(serializeCollection([]))).toEqual([]);
  });
  it("round trips quoted names and literal collector numbers", () => {
    const p = { ...a, name: 'Æther, "Élan" // 火', collectorNumber: "001a★" };
    expect(parseCollection(serializeCollection([p]))).toEqual([p]);
  });
  it("orders by set, natural number, then ID independent of input order", () => {
    const c = { ...b, set: a.set, collectorNumber: "009" };
    const d = { ...a, collectorNumber: "009" };
    const e = { ...a, scryfallId: a.oracleId, collectorNumber: "10" };
    const f = { ...b, scryfallId: "00000000-0000-4000-8000-000000000001" };
    const rows = [e, d, c, f];
    expect(parseCollection(serializeCollection(rows))).toEqual([f, d, c, e]);
    expect(serializeCollection(rows)).toBe(
      serializeCollection([...rows].reverse()),
    );
    expect(["10", "2a", "2", "2★", "2b", "100"].sort(natural)).toEqual([
      "2",
      "2a",
      "2b",
      "2★",
      "10",
      "100",
    ]);
  });
  it("rejects duplicate IDs even with different casing", () => {
    const duplicate = { ...a, scryfallId: a.scryfallId.toUpperCase() };
    expect(() => serializeCollection([a, duplicate])).toThrow(/Duplicate/);
    expect(() =>
      parseCollection(
        csv +
          serializeCollection([duplicate])
            .split("\n")[1]!
            .replace(a.scryfallId, duplicate.scryfallId),
      ),
    ).toThrow(/Record 3/);
  });
  it.each(["-1", "1.1", "1e3", "NaN", "", "9007199254740992"])(
    "rejects invalid counts: %s",
    (value) => {
      expect(() => parseCollection(csv.replace(",3,", `,${value},`))).toThrow(
        /quantity/,
      );
    },
  );
  it("omits deleted rows on write but flags them on read", () => {
    expect(serializeCollection([{ ...a, nonfoil: 0, foil: 0 }])).toBe(
      serializeCollection([]),
    );
    expect(() => parseCollection(csv.replace("3,1,0", "0,0,0"))).toThrow(
      /zero/,
    );
    expect(() => serializeCollection([{ ...a, etched: -1 }])).toThrow(/etched/);
  });
  it.each([
    "",
    csv.replace("name", "price"),
    csv.replace(a.oracleId, "bad"),
    csv.replace("THS", "ths"),
    csv.replace(",107,", ",,"),
    csv.replace("3,1,0", "3"),
    csv.replace("Thought", '"Thought'),
  ])("rejects malformed input %#", (text) => {
    expect(() => parseCollection(text)).toThrow();
  });
});

describe("offline search", () => {
  const collection = indexCollection([a, b]);
  it("indexes all four keys and normalizes Unicode", () => {
    expect(normalize("  E\u0301lan  VITAL ")).toBe("élan vital");
    expect(collection.byId.get(a.scryfallId)).toBe(a);
    expect(collection.byOracle.get(a.oracleId)).toEqual([b, a]);
    expect(collection.byName.get("thoughtseize")).toEqual([b, a]);
    expect(collection.bySet.get("THS")).toEqual([a]);
    expect(collection.total).toBe(6);
  });
  it("filters and sorts each owned finish independently", () => {
    expect(search(collection, "THougHT qty>=6")).toEqual([]);
    expect(
      search(collection, "THougHT", { sort: "quantity" }).map(
        (r) => r.quantity,
      ),
    ).toEqual([1, 1, 1, 3]);
    expect(search(collection, "s:ths is:foil seize qty>4")).toEqual([]);
    expect(search(collection, "s:ths is:foil seize qty=4")).toEqual([]);
    expect(search(collection, "s:ths is:foil seize qty=1")).toEqual([
      { printing: a, finish: "foil", quantity: 1 },
    ]);
    expect(search(collection, "is:etched qty<3")).toEqual([
      { printing: b, finish: "etched", quantity: 1 },
    ]);
    expect(search(collection, "is:foil is:etched")).toEqual([]);
    expect(search(collection, "qty>4")).toEqual([]);
    expect(search(collection, "qty!=4 qty<=2")).toHaveLength(3);
    expect(search(collection, "s:zzz")).toEqual([]);
  });
  it("includes only matching missing finishes, without duplicating owned rows", () => {
    const catalog = new Map(
      [a, b].map((p) => [
        p.scryfallId,
        {
          id: p.scryfallId,
          oracleId: p.oracleId,
          set: p.set,
          number: p.collectorNumber,
          setName: p.set,
          rarity: p === a ? "rare" : "mythic",
          rules: {
            name: p.name,
            normalizedName: "thoughtseize",
            type: "sorcery",
            text: "target player reveals their hand.",
            colors: "b",
            identity: "b",
            manaValue: 1,
            formats: ["pioneer"],
          },
          finishes: ["nonfoil", "foil"],
        },
      ]),
    );
    const find = (text: string) =>
      search(collection, text, { catalog, includeMissing: true });
    expect(find("   ")).toEqual(search(collection, ""));
    expect(find("thought")).toHaveLength(5);
    expect(find("s:2xm is:foil")).toEqual([
      { printing: b, finish: "foil", quantity: 0 },
    ]);
    expect(find("s:ths qty=0")).toEqual([]);
    expect(find("qty=0")).toEqual(find("s:2xm is:foil"));
    expect(find("qty>0")).toEqual(search(collection, ""));
    expect(find("is:etched")).toEqual(search(collection, "is:etched"));
    expect(
      find(
        's:ths r:rare f:pioneer c:b id:bg mv<=1 t:Sorcery o:"REVEALS their" is:foil',
      ),
    ).toEqual([{ printing: a, finish: "foil", quantity: 1 }]);
    expect(find("r:m is:foil qty=0")).toHaveLength(1);
    expect(find("r:m is:etched qty>0")).toEqual([
      { printing: b, finish: "etched", quantity: 1 },
    ]);
    expect(find("r:m qty>=1")).toEqual(search(collection, "s:2xm"));
    expect(find("r:rare qty=0")).toEqual([]);
    const scan = vi.spyOn(catalog, "values");
    expect(search(collection, "r:m is:foil", { catalog })).toEqual([]);
    expect(find("r:m qty>0")).toHaveLength(2);
    expect(scan).not.toHaveBeenCalled();
    expect(find("id:rg")).toHaveLength(0);
    expect(find("mv>1")).toHaveLength(0);
    expect(find("c:colorless")).toHaveLength(0);
    expect(find("f:modern")).toHaveLength(0);
    expect(find("cn>=108 cn<110")).toHaveLength(3);
  });
  it("compares collector numbers offline including suffixes", () => {
    const data = indexCollection([{ ...a, collectorNumber: "001a" }, b]);
    expect(search(data, "cn:001A")).toHaveLength(2);
    expect(search(data, "cn>2 cn!=109")).toHaveLength(0);
    expect(search(data, "cn>=2")).toHaveLength(2);
  });
  it.each(["r:purple", "c:z", "mv<abc", "cn:", 'o:""', "f:potato", "t:"])(
    "rejects malformed filters %s",
    (token) => {
      expect(() => search(collection, token)).toThrow();
    },
  );
  it("supports printing sorts and keeps distinct cards with identical names", () => {
    expect(
      search(collection, "", { sort: "quantity", descending: true })[0]
        ?.printing,
    ).toBe(a);
    expect(search(collection, "", { sort: "set" })[0]?.printing).toBe(b);
    expect(search(collection, "", { sort: "number" })[0]?.printing).toBe(a);
    expect(
      search(indexCollection([a, { ...b, oracleId: b.scryfallId }]), ""),
    ).toHaveLength(4);
  });
  it.each(["xyz:1", "qty=", "qty>1.5", "qty><4", "is:rare", "s:", '"broken'])(
    "reports bad input %s",
    (text) => {
      expect(() => search(collection, text)).toThrow();
    },
  );
  it.each(['o:"draw a card"', "mv<=3", "f:pioneer", "r:rare"])(
    "explains catalog requirement for %s",
    (text) => {
      expect(() => search(collection, text)).toThrow(/catalog/);
    },
  );
  it("searches the generated vault data after a CSV round trip", () => {
    const demo = indexCollection(
      parseCollection(serializeCollection(fixture())),
    );
    expect(demo.byId.size).toBe(30000);
    expect(demo.byOracle.size).toBe(10000);
    expect(search(demo, "thoughtseize")).toHaveLength(5);
    expect(search(demo, "s:ths is:foil qty>=4")).toHaveLength(0);
  });
});

describe("shared collection", () => {
  it("loads lazily once, including concurrent views, then refreshes indexes", async () => {
    const read = vi.fn().mockResolvedValueOnce([a]).mockResolvedValue([b]);
    const store = new CollectionStore(read);
    const notify = vi.fn();
    const unsubscribe = store.subscribe(notify);
    expect(read).not.toHaveBeenCalled();
    await Promise.all([store.load(), store.load()]);
    await store.load();
    expect(read).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledTimes(2);
    unsubscribe();
    await store.load(true);
    expect(notify).toHaveBeenCalledTimes(2);
    expect(store.snapshot()).toEqual({
      status: "ready",
      editing: false,
      collection: indexCollection([b]),
    });
  });
  it("reports read errors and allows retry", async () => {
    const store = new CollectionStore(
      vi.fn().mockRejectedValueOnce(Error("offline")).mockResolvedValue([a]),
    );
    await store.load();
    expect(store.snapshot()).toMatchObject({
      status: "error",
      message: "Error: offline",
    });
    await store.load(true);
    expect(store.snapshot().status).toBe("ready");
  });
  it("ignores stale reads after changing folders", async () => {
    let resolve!: (rows: Printing[]) => void;
    const slow = new Promise<Printing[]>((done) => {
      resolve = done;
    });
    const store = new CollectionStore(
      vi.fn().mockReturnValueOnce(slow).mockResolvedValue([b]),
    );
    const first = store.load();
    await store.load(true);
    resolve([a]);
    await first;
    expect(store.snapshot()).toEqual({
      status: "ready",
      editing: false,
      collection: indexCollection([b]),
    });
  });
});
