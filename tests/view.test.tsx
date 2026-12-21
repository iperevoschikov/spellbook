// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { CollectionStore } from "../src/application/store";
import { SearchView } from "../src/ui/SearchView";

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
    await act(async () =>
      root.render(<SearchView store={store} initialGrouping={true} />),
    );
    const details = host.querySelector("details")!;
    await act(async () => {
      details.open = true;
      details.dispatchEvent(new Event("toggle"));
    });
    await act(async () => button("Edit").click());
    await act(async () => button("+").click());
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
    expect(host.querySelector("td:last-child")?.textContent).toBe("4");
    expect(details.open).toBe(true);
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
    expect(host.querySelector("td:last-child")?.textContent).toBe("4");
    await act(async () => button("Undo").click());
    expect(host.querySelector("td:last-child")?.textContent).toBe("2");
  } finally {
    await act(async () => root.unmount());
    await store.flush();
    host.remove();
    vi.unstubAllGlobals();
  }
});
