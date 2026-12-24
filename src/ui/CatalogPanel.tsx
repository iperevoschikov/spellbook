import { useEffect, useSyncExternalStore } from "react";
import type { Catalog } from "../application/catalog";

export function CatalogPanel({
  catalog,
  compact = false,
  gallery = false,
}: {
  catalog: Catalog;
  compact?: boolean;
  gallery?: boolean;
}) {
  const state = useSyncExternalStore(catalog.subscribe, catalog.snapshot);
  useEffect(() => {
    void catalog.init();
  }, [catalog]);
  const { installed, activity, error, progress, available } = state;
  if (!state.ready) return null;
  if (compact && installed && !available && !activity && !error)
    return gallery && !state.images ? (
      <div className="spellbook-catalog">
        Enable “Load card images” in Spellbook settings to show artwork. Select
        a card for offline details.
      </div>
    ) : null;
  return (
    <div className="spellbook-catalog">
      {!compact && installed && (
        <div>
          {installed.count.toLocaleString()} paper printings · Scryfall{" "}
          {new Date(installed.updated).toLocaleDateString()}
          <br />
          Installed {new Date(installed.installed).toLocaleString()}
        </div>
      )}
      {error && <div role="alert">{error}</div>}
      {activity ? (
        <div className="spellbook-controls" role="status">
          {activity}
          {progress !== undefined && (
            <>
              <progress max="100" value={progress} />
              {progress}%
            </>
          )}
          <button onClick={() => catalog.cancel()}>Cancel</button>
        </div>
      ) : (
        <>
          {!installed && (
            <div>
              Get offline card text and image links from Scryfall (~56 MB).
              Enable images separately in Spellbook settings.
            </div>
          )}
          {available && (
            <div>
              Available: {new Date(available.updated).toLocaleDateString()} ·{" "}
              {Math.ceil(available.size / 1e6)} MB
            </div>
          )}
          {!compact && !available && state.message && (
            <div role="status">{state.message}</div>
          )}
          <div className="spellbook-controls">
            <button onClick={() => void catalog.run("refresh")}>
              {installed ? "Refresh catalog" : "Download catalog"}
            </button>
            {!compact && (
              <>
                <button onClick={() => void catalog.run("check")}>
                  Check for updates
                </button>
                {installed && (
                  <>
                    <button onClick={() => void catalog.run("rebuild")}>
                      Rebuild catalog
                    </button>
                    <button onClick={() => void catalog.run("clear")}>
                      Clear catalog
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
