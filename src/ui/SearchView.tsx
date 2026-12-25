import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { parseQuery } from "../application/query";
import { search, type Sort } from "../application/search";
import { SearchBox } from "./SearchBox";
import type { CollectionStore } from "../application/store";
import { Results } from "./Results";
import type { Catalog } from "../application/catalog";
import { MediaProvider } from "./CardMedia";
import { CatalogPanel } from "./CatalogPanel";

const pageSize = 50;
const noCatalog = () => undefined;
const noSubscription = () => noCatalog;

export function SearchView({
  store,
  catalog,
}: {
  store: CollectionStore;
  catalog?: Catalog;
}) {
  const state = useSyncExternalStore(store.subscribe, store.snapshot);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("name");
  const [descending, setDescending] = useState(false);
  const [page, setPage] = useState(0);
  const [gallery, setGallery] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const section = useRef<HTMLElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  const collection = state.status === "ready" ? state.collection : undefined;
  const editing = state.status === "ready" && state.editing;
  const catalogState = useSyncExternalStore(
    catalog?.subscribe ?? noSubscription,
    catalog?.snapshot ?? noCatalog,
  );
  const parsed = useMemo(() => {
    try {
      return parseQuery(query);
    } catch (error) {
      return String(error);
    }
  }, [query]);
  const valid = typeof parsed !== "string";
  const advanced = valid && parsed.filters.length > 0;
  const expanded = editing && !!query.trim() && !!catalogState?.installed;
  // Set completion also needs the catalog while the user is still typing "s:".
  const loadIndex =
    (expanded && valid && parsed.matchesZero) ||
    advanced ||
    /(?:^|\s)s:/i.test(query);
  const preparing =
    loadIndex &&
    catalogState?.installed &&
    !catalogState.index &&
    !catalogState.indexError;
  const index = expanded || advanced ? catalogState?.index : undefined;
  const sets = useMemo(() => {
    const options = new Map(catalogState?.sets);
    if (collection)
      for (const code of collection.bySet.keys())
        if (!options.has(code)) options.set(code, "");
    return options;
  }, [collection, catalogState?.sets]);
  useEffect(() => {
    if (loadIndex) void catalog?.prepareSearch();
  }, [loadIndex, catalog, catalogState?.installed]);
  useLayoutEffect(() => {
    // Removing the focused printing should leave keyboard undo available.
    const root = section.current;
    if (
      root &&
      lastFocus.current &&
      (!lastFocus.current.isConnected ||
        lastFocus.current.matches(":disabled")) &&
      root.ownerDocument.activeElement === root.ownerDocument.body
    )
      root.focus({ preventScroll: true });
  }, [collection]);
  useEffect(() => {
    void store.load();
  }, [store]);
  const rows = useMemo(() => {
    if (!collection || !valid || (advanced && !index)) return [];
    return search(collection, parsed, {
      sort,
      descending,
      catalog: index,
      includeMissing: expanded,
    });
  }, [collection, parsed, valid, advanced, index, expanded, sort, descending]);
  function status() {
    if (state.status === "error")
      return (
        <>
          {state.message}{" "}
          <button onClick={() => void store.load(true)}>Retry</button>
        </>
      );
    if (!collection) return "Loading collection…";
    if (preparing) return "Preparing catalog search…";
    if (!valid) return parsed;
    if (advanced && !index)
      return catalogState?.installed
        ? null
        : "Download the Scryfall catalog to use this filter.";
    if (!rows.length) {
      if (!index && !collection.total) return "Collection is empty.";
      return "No matches. Try a shorter name or remove a filter.";
    }
    return `${rows.length} printing${rows.length === 1 ? "" : "s"}${expanded && index && parsed.matchesZero ? " · Collection + catalog" : ""}`;
  }
  const pages = Math.ceil(rows.length / pageSize);
  const visible = rows.slice(page * pageSize, (page + 1) * pageSize);
  useEffect(() => {
    setPage(0);
  }, [query, sort, descending, expanded]);
  useEffect(() => {
    if (collection && page >= pages) setPage(Math.max(0, pages - 1));
  }, [collection, page, pages]);
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0;
  }, [query, sort, descending, page, gallery, expanded]);

  const content = (
    <section
      className="spellbook spellbook-collection"
      tabIndex={-1}
      ref={section}
      onFocus={(event) => {
        lastFocus.current = event.target;
      }}
      onKeyDown={(event) => {
        if (
          state.status !== "ready" ||
          !editing ||
          !state.canUndo ||
          (event.key.toLowerCase() !== "z" && event.code !== "KeyZ") ||
          !(event.ctrlKey || event.metaKey) ||
          event.shiftKey ||
          event.altKey ||
          (event.target as HTMLElement).closest(
            "input,textarea,[contenteditable=true]",
          )
        )
          return;
        event.preventDefault();
        event.stopPropagation();
        store.undo();
      }}
    >
      <SearchBox value={query} onChange={setQuery} sets={sets} />
      <div className="spellbook-controls">
        <select
          aria-label="View"
          value={gallery ? "gallery" : "table"}
          onChange={(e) => setGallery(e.target.value === "gallery")}
        >
          <option value="table">Table</option>
          <option value="gallery">Gallery</option>
        </select>
        <select
          aria-label="Sort by"
          value={sort}
          onChange={(event) => setSort(event.target.value as Sort)}
        >
          <option value="name">Name</option>
          <option value="quantity">Quantity</option>
          <option value="set">Set</option>
          <option value="number">Collector number</option>
        </select>
        <button
          aria-label={descending ? "Sort ascending" : "Sort descending"}
          onClick={() => setDescending(!descending)}
        >
          {descending ? "↓" : "↑"}
        </button>
      </div>
      <div className="spellbook-controls">
        <div role="status">{status()}</div>
        {state.status === "ready" &&
          (store.editable ? (
            <>
              <span>
                {state.saveError
                  ? "Unsaved changes"
                  : state.pending
                    ? "Saving…"
                    : state.pending === false
                      ? "Saved"
                      : ""}
              </span>
              {editing && (
                <button disabled={!state.canUndo} onClick={() => store.undo()}>
                  Undo
                </button>
              )}
              <button
                aria-label={editing ? "Lock collection" : "Unlock collection"}
                title={editing ? "Lock collection" : "Unlock collection"}
                onClick={() => store.setEditing(!editing)}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <rect x="4" y="10" width="16" height="12" rx="2" />
                  <path
                    d={
                      editing
                        ? "M7 10V7a5 5 0 0 1 10 0"
                        : "M7 10V7a5 5 0 0 1 10 0v3"
                    }
                  />
                </svg>
                {editing ? "Editing" : "Read only"}
              </button>
            </>
          ) : (
            <span>Read-only CSV</span>
          ))}
      </div>
      {state.status === "ready" && state.saveError && (
        <div role="alert">
          {state.saveError}{" "}
          <button onClick={() => void store.flush()}>Retry save</button>
        </div>
      )}
      <div className="spellbook-scroll" ref={scroll}>
        {catalog && (
          <CatalogPanel catalog={catalog} compact gallery={gallery} />
        )}
        {editing &&
          query.trim() &&
          catalogState?.ready &&
          !catalogState.installed && (
            <div className="spellbook-catalog">
              Searching owned cards only. Download the catalog to add new
              printings.
            </div>
          )}
        {loadIndex && catalogState?.indexError && (
          <div role="alert">
            {advanced
              ? "Catalog filters unavailable."
              : "Showing owned cards only."}{" "}
            {catalogState.indexError}{" "}
            <button onClick={() => void catalog?.prepareSearch()}>Retry</button>
          </div>
        )}
        <Results
          rows={visible}
          store={store}
          gallery={gallery}
          editing={editing}
          expanded={expanded}
        />
      </div>
      {pages > 1 && (
        <div className="spellbook-controls">
          <button disabled={!page} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <span>
            {page + 1} / {pages}
          </span>
          <button
            disabled={page + 1 >= pages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
  return catalog ? (
    <MediaProvider
      catalog={catalog}
      generation={catalogState?.installed?.generation}
      images={!!catalogState?.images}
    >
      {content}
    </MediaProvider>
  ) : (
    content
  );
}
