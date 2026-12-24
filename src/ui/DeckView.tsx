import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { Catalog } from "../application/catalog";
import { compareDeck, type DeckRow } from "../application/compare-deck";
import { parseDeck } from "../application/deck";
import type { CollectionStore } from "../application/store";
import { finishes, finishLabels } from "../domain/collection";
import { CardImage, CardName, MediaProvider } from "./CardMedia";

function Card({ row }: { row: DeckRow }) {
  const label = row.art ? (
    <CardName printing={row.art} label={row.name} />
  ) : (
    row.name
  );
  if (!row.printings.length) return <span>{label}</span>;
  return (
    <details>
      <summary title="Owned printings">{label}</summary>
      <div>{row.owned} in collection</div>
      {row.printings.slice(0, 20).map((p) => (
        <div key={p.scryfallId}>
          {p.set} #{p.collectorNumber} ·{" "}
          {finishes
            .filter((f) => p[f])
            .map((f) => `${p[f]} ${finishLabels[f]}`)
            .join(", ")}
        </div>
      ))}
      {row.printings.length > 20 && (
        <div>+ {row.printings.length - 20} more in collection</div>
      )}
    </details>
  );
}

function Board({
  title,
  total,
  rows,
  gallery,
  onlyMissing,
  ready,
}: {
  title: string;
  total: number;
  rows: DeckRow[];
  gallery: boolean;
  onlyMissing: boolean;
  ready: boolean;
}) {
  const [page, setPage] = useState(0);
  const filtered = onlyMissing ? rows.filter((r) => r.missing) : rows;
  const last = Math.ceil(filtered.length / 50) - 1;
  const current = Math.max(0, Math.min(page, last));
  if (!total) return null;
  const items = filtered.slice(current * 50, current * 50 + 50).map((row) => {
    const state = !ready
      ? "unknown"
      : !row.missing
        ? "complete"
        : row.available
          ? "partial"
          : "absent";
    const image = row.art ? (
      <CardImage printing={row.art} tile={gallery} />
    ) : (
      gallery && (
        <div className="spellbook-tile-art spellbook-placeholder">
          No artwork
        </div>
      )
    );
    if (gallery)
      return (
        <article key={row.name} data-stock={state}>
          <div className="spellbook-deck-art">
            {image}
            <strong>
              {ready ? `${row.available}/${row.quantity}` : `×${row.quantity}`}
            </strong>
          </div>
          <Card row={row} />
          {ready && row.missing > 0 && (
            <div className="spellbook-short">Missing {row.missing}</div>
          )}
        </article>
      );
    return (
      <tr key={row.name} data-stock={state}>
        <td>
          <div className="spellbook-deck-card">
            {image}
            <Card row={row} />
          </div>
        </td>
        <td>{row.quantity}</td>
        <td>{ready ? row.available : "—"}</td>
        <td className="spellbook-short">{ready ? row.missing : "—"}</td>
      </tr>
    );
  });
  return (
    <>
      <h4>
        {title} · {total}
      </h4>
      {!items.length ? (
        "No missing cards."
      ) : gallery ? (
        <div className="spellbook-gallery">{items}</div>
      ) : (
        <table aria-label={title}>
          <thead>
            <tr>
              <th>Card</th>
              <th>Need</th>
              <th title="Copies allocated to this row, main deck first">
                Have
              </th>
              <th>Missing</th>
            </tr>
          </thead>
          <tbody>{items}</tbody>
        </table>
      )}
      {last > 0 && (
        <div className="spellbook-controls">
          <button disabled={!current} onClick={() => setPage(current - 1)}>
            Previous
          </button>
          {current + 1} / {last + 1}
          <button
            disabled={current === last}
            onClick={() => setPage(current + 1)}
          >
            Next
          </button>
        </div>
      )}
    </>
  );
}

const noStore = () => undefined;
const noSubscription = () => noStore;

export function DeckView({
  source,
  store,
  catalog,
}: {
  source: string;
  store?: CollectionStore;
  catalog: Catalog;
}) {
  const [gallery, setGallery] = useState(false);
  const [missing, setMissing] = useState(false);
  const [notice, setNotice] = useState("");
  const state = useSyncExternalStore(
    store?.subscribe ?? noSubscription,
    store?.snapshot ?? noStore,
  );
  const meta = useSyncExternalStore(catalog.subscribe, catalog.snapshot);
  const deck = useMemo(() => {
    try {
      return parseDeck(source);
    } catch (error) {
      return String(error);
    }
  }, [source]);
  useEffect(() => {
    void store?.load();
  }, [store]);
  useEffect(() => {
    if (meta.installed) void catalog.prepareSearch();
  }, [catalog, meta.installed]);
  const collection = state?.status === "ready" ? state.collection : undefined;
  const result = useMemo(
    () =>
      typeof deck === "string"
        ? undefined
        : compareDeck(deck, collection, meta.index),
    [deck, collection, meta.index],
  );
  if (typeof deck === "string" || !result)
    return (
      <div role="alert">
        {String(deck)}
        <pre>{source}</pre>
      </div>
    );
  const loading =
    !meta.ready || (meta.installed && !meta.index && !meta.indexError);
  const ready = !!collection && !loading;
  const options = { gallery, onlyMissing: ready && missing, ready };
  async function copy(button: HTMLButtonElement, text: string) {
    try {
      await button.ownerDocument.defaultView!.navigator.clipboard.writeText(
        text,
      );
      setNotice("Copied.");
    } catch {
      setNotice("Clipboard unavailable. Allow clipboard access and retry.");
    }
  }
  return (
    <section className="spellbook spellbook-deck">
      <div className="spellbook-controls">
        <strong>
          {deck.main + deck.side} cards
          {ready && ` · ${result.totalMissing} missing`}
        </strong>
        <select
          aria-label="Deck view"
          value={gallery ? "gallery" : "table"}
          onChange={(e) => setGallery(e.target.value === "gallery")}
        >
          <option value="table">Table</option>
          <option value="gallery">Gallery</option>
        </select>
        <button
          aria-pressed={options.onlyMissing}
          disabled={!ready}
          onClick={() => setMissing(!missing)}
        >
          {options.onlyMissing ? "Show all" : "Show missing"}
        </button>
        <button onClick={(e) => void copy(e.currentTarget, deck.list)}>
          Copy decklist
        </button>
        <button
          disabled={!ready || !result.totalMissing}
          onClick={(e) => void copy(e.currentTarget, result.missingList)}
        >
          Copy missing
        </button>
      </div>
      <div role="status">{notice}</div>
      {!store ? (
        <div>
          Default collection not found. Check the Spellbook root folder.
        </div>
      ) : state?.status === "error" ? (
        <div role="alert">
          {state.message}{" "}
          <button onClick={() => void store.load(true)}>Retry</button>
        </div>
      ) : (
        !ready && <div>Checking collection…</div>
      )}
      {meta.indexError && (
        <div role="alert">{meta.indexError} Matching by binder names only.</div>
      )}
      {meta.ready && (!meta.installed || !meta.images) && (
        <div className="spellbook-catalog">
          For artwork,{" "}
          {meta.installed
            ? "enable Load card images"
            : "download the catalog and enable Load card images"}{" "}
          in Spellbook settings.
        </div>
      )}
      <MediaProvider
        catalog={catalog}
        generation={meta.installed?.generation}
        images={meta.images}
      >
        <Board
          {...options}
          title="Mainboard"
          total={deck.main}
          rows={result.mainboard}
        />
        <Board
          {...options}
          title="Sideboard"
          total={deck.side}
          rows={result.sideboard}
        />
      </MediaProvider>
    </section>
  );
}
