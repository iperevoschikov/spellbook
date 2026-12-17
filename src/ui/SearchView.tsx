import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { search, type Sort } from "../application/search";
import type { CollectionStore } from "../application/store";
import type { Printing } from "../domain/collection";

const pageSize = 50;

function Edition({ printing: p }: { printing: Printing }) {
  return (
    <div className="spellbook-edition">
      <strong>
        {p.set} #{p.collectorNumber}
      </strong>
      <span>
        {[
          p.nonfoil && `${p.nonfoil} regular`,
          p.foil && `${p.foil} foil`,
          p.etched && `${p.etched} etched`,
        ]
          .filter(Boolean)
          .join(", ")}
      </span>
    </div>
  );
}

function Card({ name, rows }: { name: string; rows: Printing[] }) {
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(pageSize);
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{name}</summary>
      {open &&
        rows
          .slice(0, limit)
          .map((p) => <Edition key={p.scryfallId} printing={p} />)}
      {open && rows.length > limit && (
        <button onClick={() => setLimit(limit + pageSize)}>
          More printings
        </button>
      )}
    </details>
  );
}

export function SearchView({
  store,
  initialGrouping,
}: {
  store: CollectionStore;
  initialGrouping: boolean;
}) {
  const state = useSyncExternalStore(store.subscribe, store.snapshot);
  const [query, setQuery] = useState("");
  const [grouped, setGrouped] = useState(initialGrouping);
  const [sort, setSort] = useState<Sort>("name");
  const [descending, setDescending] = useState(false);
  const [page, setPage] = useState(0);
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    void store.load();
  }, [store]);
  const result = useMemo(() => {
    if (state.status !== "ready") return null;
    try {
      return search(state.collection, query, grouped, sort, descending);
    } catch (error) {
      return String(error);
    }
  }, [state, query, grouped, sort, descending]);
  const rows = Array.isArray(result) ? result : [];
  const pages = Math.ceil(rows.length / pageSize);
  useEffect(() => {
    setPage(0);
  }, [result]);
  useEffect(() => {
    scroll.current?.scrollTo(0, 0);
  }, [result, page]);

  return (
    <section className="spellbook">
      <input
        type="search"
        autoFocus
        aria-label="Search collection"
        value={query}
        placeholder="Card name, s:ths, is:foil, qty>=4"
        onChange={(event) => setQuery(event.target.value)}
      />
      <div className="spellbook-controls">
        <select
          aria-label="Grouping"
          value={grouped ? "card" : "printing"}
          onChange={(event) => setGrouped(event.target.value === "card")}
        >
          <option value="card">Group by card</option>
          <option value="printing">Show individual printings</option>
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
      <div role="status">
        {(state.status === "idle" || state.status === "loading") &&
          "Loading collection…"}
        {state.status === "error" && (
          <>
            {state.message}{" "}
            <button onClick={() => void store.load(true)}>Retry</button>
          </>
        )}
        {typeof result === "string" && result}
        {Array.isArray(result) &&
          (rows.length
            ? `${rows.length} ${grouped ? "cards" : "printings"}`
            : state.status === "ready" && !state.collection.total
              ? "Collection is empty."
              : "No matches. Try a shorter name or remove a filter.")}
      </div>
      <div className="spellbook-scroll" ref={scroll}>
        {rows.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>Card</th>
                <th>Owned</th>
              </tr>
            </thead>
            <tbody>
              {rows
                .slice(page * pageSize, (page + 1) * pageSize)
                .map(({ first, quantity, printings }) => (
                  <tr key={grouped ? first.oracleId : first.scryfallId}>
                    <td>
                      {grouped ? (
                        <Card name={first.name} rows={printings} />
                      ) : (
                        <>
                          {first.name}
                          <Edition printing={first} />
                        </>
                      )}
                    </td>
                    <td>{quantity}</td>
                  </tr>
                ))}
            </tbody>
          </table>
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
}
