import { memo, useState } from "react";
import type { CollectionStore } from "../application/store";
import type { Finish, Printing } from "../domain/collection";

const labels = { nonfoil: "Regular", foil: "Foil", etched: "Etched" };
const finishes = Object.keys(labels) as Finish[];

type Props = { printing: Printing; store: CollectionStore };

function Quantity({ printing: p, store, finish }: Props & { finish: Finish }) {
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState("");
  const label = labels[finish];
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
      <span>{label}</span>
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

export const Edition = memo(function Edition({ printing: p, store }: Props) {
  const [editing, setEditing] = useState(false);
  return (
    <div className="spellbook-edition">
      <strong>
        {p.set} #{p.collectorNumber}
      </strong>
      <span>
        {finishes
          .filter((f) => p[f] > 0)
          .map((f) => `${p[f]} ${labels[f].toLowerCase()}`)
          .join(", ")}
      </span>
      {store.editable && (
        <button aria-expanded={editing} onClick={() => setEditing(!editing)}>
          {editing ? "Done" : "Edit"}
        </button>
      )}
      {editing && (
        <div className="spellbook-finishes">
          {finishes.map((finish) => (
            <Quantity key={finish} finish={finish} printing={p} store={store} />
          ))}
        </div>
      )}
    </div>
  );
});
