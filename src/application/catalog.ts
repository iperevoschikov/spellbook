import type {
  CatalogCache,
  CatalogEntry,
  CatalogCard,
  CatalogVersion,
  Installed,
} from "../domain/catalog";

type Source = {
  latest(signal: AbortSignal): Promise<CatalogVersion>;
  download(
    version: CatalogVersion,
    signal: AbortSignal,
    progress: (percent: number) => void,
  ): AsyncIterable<CatalogCard[]>;
};

type Status = {
  index?: CatalogEntry[];
  sets?: ReadonlyMap<string, string>;
  indexError?: string;
  ready: boolean;
  images: boolean;
  installed?: Installed;
  available?: CatalogVersion;
  activity?: string;
  progress?: number;
  message?: string;
  error?: string;
};

export class Catalog {
  private state: Status = { ready: false, images: false };
  private listeners = new Set<() => void>();
  private controller?: AbortController;
  private startup?: Promise<void>;
  private closed = false;
  private indexing?: string;
  private entries = new Map<string, Promise<CatalogCard | undefined>>();
  private queue = new Map<string, (card?: CatalogCard) => void>();

  constructor(
    private cache: CatalogCache,
    private source: Source,
  ) {}
  snapshot = () => this.state;
  subscribe = (notify: () => void) => {
    this.listeners.add(notify);
    return () => {
      this.listeners.delete(notify);
    };
  };
  private update(patch: Partial<Status>) {
    if (this.closed) return;
    if ("installed" in patch) {
      this.entries.clear();
      this.indexing = undefined;
      patch.index = undefined;
      patch.sets = undefined;
      patch.indexError = undefined;
    }
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn());
  }
  setImages(images: boolean) {
    this.update({ images });
  }
  async prepareSearch() {
    const installed = this.state.installed;
    if (!installed || this.closed || this.state.index || this.indexing) return;
    this.indexing = installed.generation;
    try {
      const index = await this.cache.searchIndex(installed.generation);
      if (this.indexing !== installed.generation) return;
      if (index.length !== installed.count)
        throw new Error(
          "Incomplete local catalog. Reopen the binder or rebuild the catalog.",
        );
      const sets = new Map<string, string>();
      for (const entry of index) sets.set(entry.set, entry.setName);
      this.update({ index, sets, indexError: undefined });
    } catch (error) {
      if (this.indexing === installed.generation)
        this.update({ indexError: String(error) });
    } finally {
      if (this.indexing === installed.generation) this.indexing = undefined;
    }
  }
  init() {
    return (this.startup ??= this.cache
      .current()
      .then((installed) => {
        this.update({ ready: true, installed });
      })
      .catch((error) =>
        this.update({
          ready: true,
          error: `Local catalog unavailable: ${String(error)}`,
        }),
      ));
  }
  async run(action: "check" | "refresh" | "rebuild" | "clear") {
    await this.init();
    if (this.closed || this.controller) return;
    const controller = (this.controller = new AbortController());
    const { signal } = controller;
    this.update({
      activity: action === "clear" ? "Clearing catalog…" : "Checking Scryfall…",
      message: undefined,
      error: undefined,
    });
    try {
      if (action === "clear") {
        await this.cache.clear();
        this.update({
          installed: undefined,
          available: undefined,
          message: "Catalog cleared.",
        });
        return;
      }
      const version = await this.source.latest(signal);
      signal.throwIfAborted();
      const current = this.state.installed;
      const newer =
        !current || Date.parse(version.updated) > Date.parse(current.updated);
      this.update({ available: newer ? version : undefined });
      if (action === "check" || (!newer && action !== "rebuild")) {
        this.update({
          message: newer
            ? "A catalog download is available."
            : "Catalog is up to date.",
        });
        return;
      }
      this.update({ activity: "Downloading and indexing…", progress: 0 });
      const batches = this.source.download(version, signal, (progress) =>
        this.update({ progress }),
      );
      const installed = await this.cache.install(version, batches, signal);
      this.update({
        installed,
        available: undefined,
        message: "Catalog updated.",
      });
    } catch (error) {
      this.update(
        signal.aborted
          ? { message: "Download cancelled." }
          : { error: `Catalog: ${String(error)}` },
      );
    } finally {
      this.controller = undefined;
      this.update({ activity: undefined, progress: undefined });
    }
  }
  cancel() {
    this.controller?.abort();
  }
  close() {
    this.closed = true;
    this.cancel();
    this.cache.close();
  }

  // React mounts a page in one turn. Combine its lookups into one transaction.
  get(id: string) {
    const generation = this.state.installed?.generation;
    if (!generation) return Promise.resolve(undefined);
    const existing = this.entries.get(id);
    if (existing) return existing;
    const result = new Promise<CatalogCard | undefined>((resolve) => {
      if (!this.queue.size) queueMicrotask(() => void this.lookup(generation));
      this.queue.set(id, resolve);
    });
    if (this.entries.size >= 500)
      this.entries.delete(this.entries.keys().next().value!);
    this.entries.set(id, result);
    return result;
  }
  private async lookup(generation: string) {
    const requests = this.queue;
    this.queue = new Map();
    try {
      const results = await this.cache.lookup(generation, [...requests.keys()]);
      requests.forEach((resolve, id) => resolve(results.get(id)));
    } catch (error) {
      requests.forEach((resolve, id) => {
        this.entries.delete(id);
        resolve();
      });
      this.update({
        error: `Could not read the catalog. Try rebuilding it. ${String(error)}`,
      });
    }
  }
}
