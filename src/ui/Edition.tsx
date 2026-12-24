import { useState } from "react";
import type { CollectionStore } from "../application/store";
import {
  finishes,
  finishLabels,
  type Finish,
  type Printing,
} from "../domain/collection";

type Props = {
  printing: Printing;
  finish: Finish;
  store: CollectionStore;
  editing: boolean;
};

export function Quantity({
  printing: p,
  store,
  finish,
}: Omit<Props, "editing">) {
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState("");
  const label = finishLabels[finish];
  const value = p[finish];
  const description = `${label} for ${p.name} ${p.set} #${p.collectorNumber}`;
  function commit(count: number) {
    setDraft(undefined);
    try {
      store.setQuantity(p.scryfallId, finish, count);
      setError("");
    } catch (error) {
      setError(String(error));
    }
  }
  function step(delta: number) {
    // A blur may have committed a typed value before this click.
    const state = store.snapshot();
    if (state.status !== "ready") return;
    const current = state.collection.byId.get(p.scryfallId);
    if (current) commit(Math.max(0, current[finish] + delta));
  }
  return (
    <div className="spellbook-quantity">
      <div>
        <button
          aria-label={`Decrease ${description}`}
          disabled={!value}
          onClick={() => step(-1)}
        >
          −
        </button>
        <input
          type="text"
          inputMode="numeric"
          aria-label={description}
          value={draft ?? String(value)}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            setDraft(e.target.value);
            setError("");
          }}
          onBlur={() => {
            if (draft !== undefined)
              commit(/^\d+$/.test(draft) ? Number(draft) : NaN);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              setDraft(undefined);
              setError("");
            } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.stopPropagation();
              e.currentTarget
                .closest("section")
                ?.focus({ preventScroll: true });
            }
          }}
        />
        <button aria-label={`Increase ${description}`} onClick={() => step(1)}>
          +
        </button>
      </div>
      {error && <span role="alert">{error}</span>}
    </div>
  );
}

export function Edition({ printing: p, finish, store, editing }: Props) {
  const missing = finishes.filter((f) => !p[f]);
  const [error, setError] = useState("");
  return (
    <>
      <strong>
        {p.set} #{p.collectorNumber}
      </strong>
      <span>
        {editing && missing.length ? (
          <select
            aria-label={`Add finish for ${p.name} ${p.set} #${p.collectorNumber}`}
            value=""
            onChange={(e) => {
              const next = missing.find((f) => f === e.target.value);
              if (!next) return;
              try {
                store.setQuantity(p.scryfallId, next, 1);
                setError("");
              } catch (err) {
                setError(String(err));
              }
            }}
          >
            <option value="" disabled>
              {finishLabels[finish]}
            </option>
            {missing.map((f) => (
              <option key={f} value={f}>
                Add {finishLabels[f]}
              </option>
            ))}
          </select>
        ) : (
          finishLabels[finish]
        )}
        {error && <span role="alert">{error}</span>}
      </span>
    </>
  );
}
