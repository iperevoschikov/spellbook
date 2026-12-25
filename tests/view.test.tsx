// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { CollectionStore } from "../src/application/store";
import { parseQuery } from "../src/application/query";
import { SearchBox } from "../src/ui/SearchBox";
import { SearchView } from "../src/ui/SearchView";
import { DeckView } from "../src/ui/DeckView";
import { Catalog } from "../src/application/catalog";
import { sample } from "../scripts/sample";
import type { CatalogCard } from "../src/domain/catalog";

it("filters mobile results on input before blur, including composition events", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  host.className = "is-mobile";
  const root = createRoot(host);
  const store = new CollectionStore(async () => sample);
  try {
    await act(async () => root.render(<SearchView store={store} />));
    const field = host.querySelector<HTMLInputElement>("input[type=search]")!;
    field.focus();
    for (const [text, count] of [
      ["delver", 2],
      ["thought", 4],
      ["", 6],
    ] as const) {
      await act(async () => {
        field.value = text;
        field.dispatchEvent(
          new InputEvent("input", { bubbles: true, isComposing: true }),
        );
      });
      expect(document.activeElement).toBe(field);
      expect(host.querySelectorAll("tbody tr")).toHaveLength(count);
    }
    await act(async () => {
      field.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    });
    expect(document.activeElement).not.toBe(field);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("defaults decks to Table, copies shortages and updates filtered rows on edits", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const store = new CollectionStore(async () => sample, vi.fn());
  const catalog = new Catalog(
    {
      current: async () => undefined,
      searchIndex: vi.fn(),
      lookup: vi.fn(),
      install: vi.fn(),
      clear: vi.fn(),
      close: vi.fn(),
    },
    { latest: vi.fn(), download: vi.fn() },
  );
  const writeText = vi.fn();
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });
  const click = async (text: string) =>
    act(async () =>
      Array.from(host.querySelectorAll("button"))
        .find((b) => b.textContent === text)!
        .click(),
    );
  try {
    await catalog.init();
    await act(async () =>
      root.render(
        <DeckView
          source={"4 Thoughtseize\nSideboard\n3 Thoughtseize"}
          store={store}
          catalog={catalog}
        />,
      ),
    );
    expect(host.querySelectorAll("table")).toHaveLength(2);
    expect(host.textContent).toContain("7 cards · 1 missing");
    expect(host.textContent).not.toContain("%");
    await click("Copy missing");
    expect(writeText).toHaveBeenCalledWith("1 Thoughtseize");
    await click("Show missing");
    expect(host.querySelectorAll("tbody tr")).toHaveLength(1);
    await act(async () => {
      store.setEditing(true);
      store.setQuantity(sample[1]!, "etched", 1);
    });
    expect(host.textContent).toContain("7 cards · 0 missing");
    expect(host.querySelectorAll("tbody tr")).toHaveLength(0);
    await act(async () => store.undo());
    expect(host.querySelectorAll("tbody tr")).toHaveLength(1);
  } finally {
    await act(async () => root.unmount());
    await store.flush();
    catalog.close();
    host.remove();
    Reflect.deleteProperty(navigator, "clipboard");
    vi.unstubAllGlobals();
  }
});

it("shows valid search examples and appends a collector number to the query", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const change = vi.fn();
  try {
    await act(async () =>
      root.render(
        <SearchBox value="s:dmu " onChange={change} sets={new Map()} />,
      ),
    );
    const dialog = host.querySelector("dialog")!;
    dialog.showModal = vi.fn();
    dialog.close = vi.fn();
    host.querySelector<HTMLButtonElement>('[aria-haspopup="dialog"]')!.click();
    expect(dialog.showModal).toHaveBeenCalledOnce();
    expect(change).not.toHaveBeenCalled();
    const examples = Array.from(
      dialog.querySelectorAll("dt code"),
      (e) => e.textContent!,
    );
    expect(examples).toContain("s:dmu cn:107");
    for (const example of examples)
      expect(() => parseQuery(example)).not.toThrow();
    await act(async () =>
      dialog.querySelector<HTMLButtonElement>("dl + button")!.click(),
    );
    expect(dialog.close).toHaveBeenCalledOnce();
    expect(change).toHaveBeenCalledWith("s:dmu cn:107");
    expect(document.activeElement).toBe(host.querySelector("input"));
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("keeps image loading opt-in and uses the selected printing in both layouts", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const store = new CollectionStore(async () => sample);
  const cards = new Map<string, CatalogCard>();
  for (const p of sample) {
    const url = `https://cards.scryfall.io/${p.scryfallId}`;
    cards.set(p.scryfallId, {
      printing: {
        id: p.scryfallId,
        oracleId: p.oracleId,
        set: p.set,
        setName: "Demo",
        number: p.collectorNumber,
        finishes: ["foil"],
        rarity: "rare",
        paper: true,
        images: [
          {
            art: url + "/art",
            grid: url + "/grid",
            display: url + "/display",
          },
        ],
      },
      rules: { name: p.name, identity: [], legalities: { pioneer: "legal" } },
    });
  }
  const lookup = vi.fn(async () => cards);
  const catalog = new Catalog(
    {
      current: async () => ({
        installed: 1,
        generation: "demo",
        updated: "2026-01-01",
        count: 3,
      }),
      lookup,
      searchIndex: vi.fn(),
      install: vi.fn(),
      clear: vi.fn(),
      close: vi.fn(),
    },
    { latest: vi.fn(), download: vi.fn() },
  );
  async function select(label: string, value: string) {
    const element = host.querySelector<HTMLSelectElement>(
      `select[aria-label="${label}"]`,
    )!;
    await act(async () => {
      element.value = value;
      element.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }
  try {
    await act(async () =>
      root.render(<SearchView store={store} catalog={catalog} />),
    );
    expect(host.querySelectorAll("img")).toHaveLength(0);
    await act(async () => catalog.setImages(true));
    expect(host.querySelector('[aria-label="Grouping"]')).toBeNull();
    expect(host.querySelectorAll("tbody tr")).toHaveLength(6);
    expect(host.querySelector('[aria-label="Unlock collection"]')).toBeNull();
    expect(host.querySelector("[role=status]")?.textContent).toBe(
      "6 printings",
    );
    expect(
      host.querySelectorAll('.spellbook-thumb img[src$="/art"]'),
    ).toHaveLength(6);
    expect(lookup).toHaveBeenCalledTimes(1);
    await select("View", "gallery");
    expect(host.querySelectorAll("article")).toHaveLength(6);
    expect(host.textContent).toContain("×3");
    expect(host.textContent).toContain("×2");
    const images = Array.from(host.querySelectorAll("article img"), (img) =>
      img.getAttribute("src"),
    );
    expect(images.sort()).toEqual(
      sample
        .flatMap((p) =>
          Array(2).fill(`https://cards.scryfall.io/${p.scryfallId}/grid`),
        )
        .sort(),
    );
    await act(async () => {
      host.querySelector("img")!.dispatchEvent(new Event("error"));
    });
    expect(host.querySelectorAll("img")).toHaveLength(5);
    await act(async () => catalog.setImages(false));
    expect(host.querySelectorAll("img")).toHaveLength(0);
    await act(async () => catalog.run("clear"));
    expect(host.querySelectorAll("article")).toHaveLength(6);
    expect(host.textContent).toContain("Download catalog");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("adds a catalog printing from an unlocked filtered view and undoes it after saving", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const write = vi.fn().mockResolvedValue(undefined);
  const p = sample[1]!;
  const store = new CollectionStore(async () => [], write);
  const searchIndex = vi.fn(
    async () =>
      new Map([
        [
          p.scryfallId,
          {
            id: p.scryfallId,
            oracleId: p.oracleId,
            setName: "Theros",
            rarity: "rare",
            rules: {
              name: p.name,
              normalizedName: p.name.toLowerCase(),
              type: "sorcery",
              text: "",
              colors: "b",
              identity: "b",
              manaValue: 1,
              formats: ["pioneer"],
            },
            set: p.set,
            number: p.collectorNumber,
            finishes: ["nonfoil", "foil"],
          },
        ],
      ]),
  );
  const catalog = new Catalog(
    {
      current: async () => ({
        generation: "demo",
        installed: 1,
        updated: "2026-01-01",
        count: 1,
      }),
      lookup: vi.fn(),
      searchIndex,
      install: vi.fn(),
      clear: vi.fn(),
      close: vi.fn(),
    },
    { latest: vi.fn(), download: vi.fn() },
  );
  const query = async (text: string) =>
    act(async () => {
      const field = host.querySelector("input[type=search]")!;
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(field, text);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
  try {
    await act(async () =>
      root.render(<SearchView store={store} catalog={catalog} />),
    );
    await query("thought");
    expect(searchIndex).not.toHaveBeenCalled();
    await query("thought s:ther");
    const option = host.querySelector<HTMLElement>('[role="option"]')!;
    expect(option.textContent).toContain("THS · Theros");
    await act(async () => option.click());
    expect(
      host.querySelector<HTMLInputElement>("input[type=search]")!.value,
    ).toBe("thought s:ths ");
    await query("thought r:rare");
    expect(host.querySelectorAll("tbody tr")).toHaveLength(0);
    await act(async () => store.setEditing(true));
    expect(host.querySelectorAll("tr.spellbook-missing")).toHaveLength(2);
    expect(store.pending).toBe(false);
    await act(async () =>
      host
        .querySelector<HTMLButtonElement>(
          'button[aria-label^="Increase Foil"]',
        )!
        .click(),
    );
    expect(host.querySelectorAll("tr.spellbook-missing")).toHaveLength(1);
    await act(async () => store.flush());
    expect(write).toHaveBeenCalledWith([{ ...p, nonfoil: 0, foil: 1 }]);
    await act(async () => store.setEditing(false));
    expect(host.querySelectorAll("tbody tr")).toHaveLength(1);
    await act(async () => store.setEditing(true));
    await query("");
    expect(host.querySelectorAll("tbody tr")).toHaveLength(1);
    await act(async () => store.undo());
    await act(async () => store.flush());
    expect(write).toHaveBeenLastCalledWith([]);
    expect(host.querySelectorAll("tbody tr")).toHaveLength(0);
  } finally {
    await act(async () => root.unmount());
    await store.flush();
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("shares the lock across views and adds or removes only the chosen finish", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const write = vi.fn().mockResolvedValue(undefined);
  const p = sample[0]!;
  const store = new CollectionStore(async () => [p], write);
  try {
    await act(async () =>
      root.render(
        <>
          <SearchView store={store} />
          <SearchView store={store} />
        </>,
      ),
    );
    const click = async (label: string) =>
      act(async () =>
        host
          .querySelector<HTMLButtonElement>(`button[aria-label^="${label}"]`)!
          .click(),
      );
    await click("Unlock collection");
    expect(host.querySelectorAll(".spellbook-quantity")).toHaveLength(4);
    await click("Decrease Foil");
    expect(host.querySelectorAll("tbody tr")).toHaveLength(2);
    await act(async () => {
      const select = host.querySelector<HTMLSelectElement>("tbody select")!;
      select.value = "etched";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await click("Lock collection");
    expect(host.querySelectorAll(".spellbook-quantity")).toHaveLength(0);
    expect(host.querySelectorAll("tbody tr")).toHaveLength(4);
    await act(async () => store.flush());
    expect(write).toHaveBeenLastCalledWith([{ ...p, foil: 0, etched: 1 }]);
  } finally {
    await act(async () => root.unmount());
    await store.flush();
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("edits a printing in place, validates typing, deletes the last copy and supports scoped undo", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const write = vi.fn().mockResolvedValue(undefined);
  const store = new CollectionStore(
    async () => [
      {
        scryfallId: "id",
        oracleId: "oracle",
        name: "Test",
        set: "THS",
        collectorNumber: "107",
        nonfoil: 1,
        foil: 0,
        etched: 0,
      },
    ],
    write,
  );
  const button = (label: string) =>
    Array.from(host.querySelectorAll("button")).find(
      (el) => el.textContent === label,
    )!;
  const field = () =>
    host.querySelector<HTMLInputElement>(".spellbook-quantity input")!;
  const key = (el: Element, key: string, ctrlKey = false) =>
    el.dispatchEvent(
      new KeyboardEvent("keydown", {
        key,
        ctrlKey,
        bubbles: true,
        cancelable: true,
      }),
    );
  async function type(value: string) {
    await act(async () => {
      const el = field();
      el.focus();
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  try {
    await act(async () => root.render(<SearchView store={store} />));
    expect(host.querySelector("tbody details")).toBeNull();
    expect(field()).toBeNull();
    await act(async () => button("Read only").click());
    await act(async () => button("+").click());
    await act(async () => button("Editing").click());
    expect(field()).toBeNull();
    await act(async () => {
      key(host.querySelector("section")!, "z", true);
    });
    expect(host.querySelector("td:last-child")?.textContent).toBe("2");
    await act(async () => button("Read only").click());
    expect(field().value).toBe("2");
    await type("-5");
    await act(async () => {
      key(field(), "Enter");
    });
    expect(host.querySelector("[role=alert]")?.textContent).toContain(
      "whole number",
    );
    expect(field().value).toBe("2");
    await type("12");
    await act(async () => {
      key(field(), "Escape");
    });
    expect(field().value).toBe("2");
    await type("4");
    await act(async () => {
      key(field(), "Enter");
    });
    expect(field().value).toBe("4");
    await act(async () => {
      key(host.querySelector("input[type=search]")!, "z", true);
    });
    expect(field().value).toBe("4");
    await type("0");
    await act(async () => {
      key(field(), "Enter");
    });
    expect(host.textContent).toContain("Collection is empty");
    await act(async () => {
      key(document.activeElement!, "z", true);
    });
    expect(field().value).toBe("4");
    await act(async () => button("Undo").click());
    expect(field().value).toBe("2");
  } finally {
    await act(async () => root.unmount());
    await store.flush();
    host.remove();
    vi.unstubAllGlobals();
  }
});
