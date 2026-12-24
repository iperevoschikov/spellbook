import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { needsCatalog, search, type Sort } from "../application/search";
import { SearchBox } from "./SearchBox";
import type { CollectionStore } from "../application/store";
import { Edition, Quantity } from "./Edition";
import type { Catalog } from "../application/catalog";
import { CardImage, CardName, MediaProvider } from "./CardMedia";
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
  const expanded = editing && !!query.trim() && !!catalogState?.installed;
  const advanced = needsCatalog(query);
  const loadIndex = expanded || advanced || /(?:^|\s)s:/i.test(query);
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
  const result = useMemo(() => {
    if (!collection) return null;
    if (advanced && catalogState?.installed && !index) return null;
    try {
      return search(collection, query, sort, descending, index, expanded);
    } catch (error) {
      return String(error);
    }
  }, [
    collection,
    query,
    sort,
    descending,
    index,
    expanded,
    advanced,
    catalogState?.installed,
  ]);
  const rows = Array.isArray(result) ? result : [];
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
      className="spellbook"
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
        <div role="status">
          {(state.status === "idle" || state.status === "loading") &&
            "Loading collection…"}
          {state.status === "error" && (
            <>
              {state.message}{" "}
              <button onClick={() => void store.load(true)}>Retry</button>
            </>
          )}
          {preparing
            ? "Preparing catalog search…"
            : typeof result === "string"
              ? result
              : Array.isArray(result) &&
                (rows.length
                  ? `${rows.length} printing${rows.length === 1 ? "" : "s"}${expanded && index ? " · Collection + catalog" : ""}`
                  : !index &&
                      state.status === "ready" &&
                      !state.collection.total
                    ? "Collection is empty."
                    : "No matches. Try a shorter name or remove a filter.")}
        </div>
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
        {gallery ? (
          <div className="spellbook-gallery">
            {visible.map(({ printing: p, finish }) => (
              <article
                key={`${p.scryfallId}:${finish}`}
                className={p[finish] ? undefined : "spellbook-missing"}
              >
                <CardImage printing={p} tile />
                <div className="spellbook-caption">
                  <strong>{p.name}</strong>
                  {!editing && <span>×{p[finish]}</span>}
                </div>
                <div className="spellbook-tile-meta">
                  <Edition
                    printing={p}
                    finish={finish}
                    store={store}
                    editing={editing && !expanded}
                  />
                </div>
                {editing && (
                  <Quantity printing={p} finish={finish} store={store} />
                )}
              </article>
            ))}
          </div>
        ) : (
          rows.length > 0 && (
            <table>
              <thead>
                <tr>
                  <th>Card</th>
                  <th>Owned</th>
                </tr>
              </thead>
              <tbody>
                {visible.map(({ printing: p, finish }) => (
                  <tr
                    key={`${p.scryfallId}:${finish}`}
                    className={p[finish] ? undefined : "spellbook-missing"}
                  >
                    <td>
                      <div className="spellbook-edition">
                        <CardImage printing={p} />
                        <div className="spellbook-printing-data">
                          <CardName printing={p} />
                          <Edition
                            printing={p}
                            finish={finish}
                            store={store}
                            editing={editing && !expanded}
                          />
                        </div>
                      </div>
                    </td>
                    <td>
                      {editing ? (
                        <Quantity printing={p} finish={finish} store={store} />
                      ) : (
                        <span className="spellbook-owned">{p[finish]}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        )}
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
    <MediaProvider catalog={catalog}>{content}</MediaProvider>
  ) : (
    content
  );
}
