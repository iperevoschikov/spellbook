import { useId, useMemo, useRef, useState } from "react";
import { SearchHelp } from "./SearchHelp";
import { colorNames, formats, rarities } from "../application/query";
import { finishes, normalize } from "../domain/collection";

const choices: Record<string, readonly string[]> = {
  r: rarities,
  f: formats,
  is: finishes,
  c: Object.keys(colorNames),
  id: Object.keys(colorNames),
  t: [
    "creature",
    "instant",
    "sorcery",
    "artifact",
    "enchantment",
    "land",
    "planeswalker",
    "battle",
  ],
};

function suggestions(prefix: string, sets: ReadonlyMap<string, string>) {
  const match =
    /(?:^|\s)(s|r|f|c|id|t|is):([^\s"]*|"[^"]*)$/i.exec(prefix) ??
    /(?:^|\s)(s):([^\s"]+\s+[^"<>!=:]+)$/i.exec(prefix);
  if (!match) return;
  const key = match[1]!.toLowerCase();
  const term = normalize(match[2]!.replace(/^"/, ""));
  const start = prefix.length - match[2]!.length;
  if (
    key === "s" &&
    term.includes(" ") &&
    sets.has(term.split(" ")[0]!.toUpperCase())
  )
    return;
  const items =
    key === "s"
      ? Array.from(sets, ([code, name]) => ({
          value: code.toLowerCase(),
          label: name ? `${code} · ${name}` : code,
          name: normalize(name),
        }))
      : (choices[key] ?? []).map((value) => ({
          value,
          label:
            key === "c" || key === "id"
              ? `${value.toUpperCase()} · ${colorNames[value]}`
              : value,
          name: "",
        }));
  const rank = ({ value, name }: { value: string; name: string }) =>
    value === term
      ? 0
      : value.startsWith(term)
        ? 1
        : name.startsWith(term)
          ? 2
          : 3;
  const matches = items
    .filter((item) => normalize(item.label).includes(term))
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (term ? a.name.length - b.name.length : 0) ||
        a.label.localeCompare(b.label),
    )
    .slice(0, 8);
  return { start, matches };
}

export function SearchBox({
  value,
  onChange,
  sets,
}: {
  value: string;
  onChange: (text: string) => void;
  sets: ReadonlyMap<string, string>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const list = useId();
  const [caret, setCaret] = useState<number>();
  const [active, setActive] = useState(0);
  const options = useMemo(
    () =>
      caret === undefined
        ? undefined
        : suggestions(value.slice(0, caret), sets),
    [caret, value, sets],
  );
  const items = options?.matches ?? [];
  const open = items.length > 0;
  const selected = active < items.length ? active : 0;
  function choose(index: number) {
    if (!options || caret === undefined) return;
    const prefix = value.slice(0, options.start) + items[index]!.value + " ";
    const suffix = value.slice(caret).replace(/^[^\s]*\s*/, "");
    onChange(prefix + suffix);
    setCaret(undefined);
    const el = input.current!;
    el.focus();
    el.ownerDocument.defaultView?.requestAnimationFrame(() =>
      el.setSelectionRange(prefix.length, prefix.length),
    );
  }
  function refresh(el: HTMLInputElement) {
    setCaret(el.selectionStart ?? el.value.length);
    setActive(0);
  }
  return (
    <div className="spellbook-search">
      <input
        ref={input}
        type="search"
        autoFocus
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        enterKeyHint="search"
        spellCheck={false}
        role="combobox"
        aria-label="Search collection"
        aria-autocomplete="list"
        aria-controls={open ? list : undefined}
        aria-expanded={open}
        aria-activedescendant={open ? `${list}-${selected}` : undefined}
        value={value}
        placeholder="Card name, s:dmu cn:107"
        onBlur={() => setCaret(undefined)}
        onClick={(e) => refresh(e.currentTarget)}
        onInput={(e) => {
          onChange(e.currentTarget.value);
          refresh(e.currentTarget);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (
            !open &&
            e.key === "Enter" &&
            e.currentTarget.closest(".is-mobile")
          ) {
            e.preventDefault();
            e.currentTarget.blur();
            return;
          }
          if (
            !open ||
            !["ArrowDown", "ArrowUp", "Enter", "Escape"].includes(e.key)
          ) {
            if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key))
              setCaret(undefined);
            return;
          }
          e.preventDefault();
          e.stopPropagation();
          if (e.key === "Escape") setCaret(undefined);
          else if (e.key === "Enter") choose(selected);
          else {
            const next =
              (selected + (e.key === "ArrowDown" ? 1 : -1) + items.length) %
              items.length;
            setActive(next);
            e.currentTarget.ownerDocument
              .getElementById(`${list}-${next}`)
              ?.scrollIntoView?.({ block: "nearest" });
          }
        }}
      />
      <SearchHelp
        insertNumber={() => {
          const next = `${value.trimEnd()} cn:107`.trimStart();
          onChange(next);
          setCaret(undefined);
          const el = input.current!;
          el.focus();
          el.ownerDocument.defaultView?.requestAnimationFrame(() =>
            el.setSelectionRange(next.length - 3, next.length),
          );
        }}
      />
      {open && (
        <div
          className="spellbook-suggestions"
          role="listbox"
          id={list}
          aria-label="Filter suggestions"
        >
          {items.map(({ label, value }, i) => (
            <div
              id={`${list}-${i}`}
              key={value}
              role="option"
              aria-selected={i === selected}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(i)}
            >
              {label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
