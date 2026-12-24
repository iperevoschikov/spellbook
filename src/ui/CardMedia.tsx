import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import type { Catalog } from "../application/catalog";
import type { CatalogCard } from "../domain/catalog";
import { finishes, finishLabels, type Printing } from "../domain/collection";

type Preview = { printing: Printing; left: number; top: number; doc: Document };
type Media = {
  catalog: Catalog;
  generation: string;
  images: boolean;
  open: (printing: Printing) => void;
  preview: (target: HTMLElement, printing: Printing) => void;
  hide: () => void;
};
const Context = createContext<Media | null>(null);

function useCard(p: Printing) {
  const media = useContext(Context);
  const [record, setRecord] = useState<{ key: string; card?: CatalogCard }>();
  const key = `${media?.generation}:${p.scryfallId}`;
  const catalog = media?.catalog;
  useEffect(() => {
    if (!catalog) return;
    let active = true;
    void catalog.get(p.scryfallId).then((card) => {
      if (active) setRecord({ key, card });
    });
    return () => {
      active = false;
    };
  }, [key, catalog, p.scryfallId]);
  return {
    media,
    card: record?.key === key ? record.card : undefined,
    loading: !!media && record?.key !== key,
  };
}

function Image({
  src,
  name,
  large = false,
}: {
  src?: string;
  name: string;
  large?: boolean;
}) {
  const [failed, setFailed] = useState("");
  return src &&
    failed !== src &&
    src.startsWith("https://cards.scryfall.io/") ? (
    <img
      alt={name}
      src={src}
      loading={large ? "eager" : "lazy"}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(src)}
    />
  ) : (
    <span className="spellbook-placeholder" aria-label="Image unavailable">
      {large ? "Image unavailable" : "—"}
    </span>
  );
}

function Hover({ value }: { value: Preview }) {
  const { card } = useCard(value.printing);
  if (!card?.printing.images.length) return null;
  return createPortal(
    <div
      className="spellbook-hover"
      style={{ left: value.left, top: value.top }}
    >
      <Image
        src={card.printing.images[0]?.grid}
        name={value.printing.name}
        large
      />
    </div>,
    value.doc.body,
  );
}

function Detail({
  printing: p,
  close,
}: {
  printing: Printing;
  close: () => void;
}) {
  const { media, card, loading } = useCard(p);
  const dialog = useRef<HTMLDialogElement>(null);
  const [side, setSide] = useState(0);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const info = card?.printing;
  const rules = card?.rules;
  const faces = rules?.faces?.length ? rules.faces : rules ? [rules] : [];
  return (
    <dialog
      ref={dialog}
      className="spellbook-detail"
      aria-label={p.name}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div>
        <div className="spellbook-controls">
          <strong>{p.name}</strong>
          <button onClick={close}>Close</button>
        </div>
        <div className="spellbook-detail-body">
          {media?.images && (
            <div>
              <div className="spellbook-large">
                <Image src={info?.images[side]?.display} name={p.name} large />
              </div>
              {info && info.images.length > 1 && (
                <button
                  onClick={() => setSide((side + 1) % info.images.length)}
                >
                  Turn over
                </button>
              )}
            </div>
          )}
          <div>
            <p>
              {info?.setName} ({p.set}) #{p.collectorNumber} ·{" "}
              {finishes
                .filter((f) => p[f])
                .map((f) => `${p[f]} ${finishLabels[f]}`)
                .join(", ") || "0 owned"}
            </p>
            {loading ? (
              "Loading card…"
            ) : !rules ? (
              "No catalog entry for this printing."
            ) : (
              <>
                <p>
                  {info?.rarity} · Mana value {rules.manaValue ?? "—"}
                </p>
                {faces.map((face, i) => (
                  <div key={i}>
                    <strong>
                      {face.name} {face.mana}
                    </strong>
                    <div>{face.type}</div>
                    <p className="spellbook-oracle">{face.text}</p>
                  </div>
                ))}
                <p>
                  Pioneer:{" "}
                  {rules.legalities.pioneer?.replaceAll("_", " ") ?? "unknown"}
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}

export function MediaProvider({
  catalog,
  children,
}: {
  catalog: Catalog;
  children: ReactNode;
}) {
  const state = useSyncExternalStore(catalog.subscribe, catalog.snapshot);
  const [selected, select] = useState<Printing>();
  const [hover, setHover] = useState<Preview>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hide = () => {
    clearTimeout(timer.current);
    setHover(undefined);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  function preview(target: HTMLElement, printing: Printing) {
    if (!state.images) return;
    const doc = target.ownerDocument,
      win = doc.defaultView!;
    if (
      !win.matchMedia?.("(hover: hover)").matches ||
      win.innerWidth < 650 ||
      win.innerHeight < 400
    )
      return;
    const bounds = target.getBoundingClientRect();
    const left =
      bounds.left > 280
        ? bounds.left - 272
        : Math.min(bounds.right + 12, win.innerWidth - 272);
    const top = Math.max(8, Math.min(bounds.top - 120, win.innerHeight - 380));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (target.isConnected) setHover({ doc, printing, left, top });
    }, 240);
  }
  const value = state.installed
    ? {
        catalog,
        generation: state.installed.generation,
        images: state.images,
        open: (p: Printing) => {
          hide();
          select(p);
        },
        preview,
        hide,
      }
    : null;
  return (
    <Context.Provider value={value}>
      <div
        className="spellbook-media-root"
        onScrollCapture={hide}
        onMouseLeave={hide}
      >
        {children}
      </div>
      {value?.images && hover && <Hover value={hover} />}
      {value && selected && (
        <Detail printing={selected} close={() => select(undefined)} />
      )}
    </Context.Provider>
  );
}

export function CardName({ printing: p }: { printing: Printing }) {
  const media = useContext(Context);
  return (
    <span
      onMouseEnter={(e) => media?.preview(e.currentTarget, p)}
      onMouseLeave={media?.hide}
    >
      {p.name}
    </span>
  );
}

export function CardImage({
  printing: p,
  tile = false,
}: {
  printing: Printing;
  tile?: boolean;
}) {
  const media = useContext(Context);
  if (!media)
    return tile ? (
      <div className="spellbook-tile-art spellbook-placeholder">
        {p.set} #{p.collectorNumber}
      </div>
    ) : null;
  if (!media.images)
    return (
      <button
        className={tile ? "spellbook-tile-art" : "spellbook-info"}
        onClick={() => media.open(p)}
        aria-label={`Details for ${p.name}`}
      >
        {tile ? `${p.set} #${p.collectorNumber}` : "Info"}
      </button>
    );
  return <ArtworkButton printing={p} tile={tile} />;
}

function ArtworkButton({
  printing: p,
  tile,
}: {
  printing: Printing;
  tile: boolean;
}) {
  const { media, card } = useCard(p);
  return (
    <button
      className={tile ? "spellbook-tile-art" : "spellbook-thumb"}
      aria-label={`Details for ${p.name} ${p.set} #${p.collectorNumber}`}
      onMouseEnter={(e) => {
        if (!tile) media?.preview(e.currentTarget, p);
      }}
      onMouseLeave={media?.hide}
      onClick={() => media?.open(p)}
    >
      <Image
        name={p.name}
        src={card?.printing.images[0]?.[tile ? "grid" : "art"]}
      />
    </button>
  );
}
