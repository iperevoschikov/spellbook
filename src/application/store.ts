import {
  indexCollection,
  replacePrinting,
  withQuantity,
  type Finish,
  type Collection,
  type Printing,
} from "../domain/collection";

type Snapshot =
  | { status: "idle" | "loading" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      collection: Collection;
      editing: boolean;
      pending?: boolean;
      saveError?: string;
      canUndo?: boolean;
    };

export class CollectionStore {
  private state: Snapshot = { status: "idle" };
  private listeners = new Set<() => void>();
  private version = 0;
  private history: Printing[] = [];
  private timer?: ReturnType<typeof setTimeout>;
  private saving?: Promise<void>;
  constructor(
    private readonly read: () => Promise<readonly Printing[]>,
    private readonly write?: (rows: readonly Printing[]) => Promise<void>,
  ) {}

  get editable() {
    return !!this.write;
  }
  get pending() {
    return this.state.status === "ready" && !!this.state.pending;
  }

  setEditing(editing: boolean) {
    if (!this.write || this.state.status !== "ready") return;
    this.publish({ ...this.state, editing });
  }

  setQuantity(target: string | Printing, finish: Finish, count: number) {
    if (this.state.status !== "ready" || !this.state.editing) return;
    const id = typeof target === "string" ? target : target.scryfallId;
    const previous =
      this.state.collection.byId.get(id) ??
      (typeof target === "string"
        ? undefined
        : { ...target, nonfoil: 0, foil: 0, etched: 0 });
    if (!previous || previous[finish] === count) return;
    const next = replacePrinting(
      this.state.collection,
      withQuantity(previous, finish, count),
    );
    this.history.push(previous);
    if (this.history.length > 100) this.history.shift();
    this.changed(next);
  }

  undo() {
    if (this.state.status !== "ready" || !this.state.editing) return;
    const previous = this.history.pop();
    if (previous)
      this.changed(replacePrinting(this.state.collection, previous));
  }

  private changed(collection: Collection) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), 500);
    this.publish({
      status: "ready",
      collection,
      editing: true,
      pending: true,
      canUndo: this.history.length > 0,
    });
  }

  async flush(): Promise<void> {
    clearTimeout(this.timer);
    if (this.saving) return this.saving;
    if (!this.pending) return;
    this.saving = this.saveChanges();
    try {
      await this.saving;
    } finally {
      this.saving = undefined;
    }
  }

  private async saveChanges() {
    while (this.write && this.state.status === "ready" && this.state.pending) {
      const { collection } = this.state;
      try {
        await this.write([...collection.byId.values()]);
      } catch (error) {
        clearTimeout(this.timer);
        this.publish({ ...this.state, saveError: String(error) });
        return;
      }
      if (this.state.collection === collection) {
        this.publish({ ...this.state, pending: false, saveError: undefined });
        return;
      }
    }
  }

  snapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private publish(state: Snapshot) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  }
  load = async (force = false) => {
    if (!force && this.state.status !== "idle") return;
    if (this.pending) {
      await this.flush();
      if (this.pending) return;
    }
    this.history = [];
    const version = ++this.version;
    this.publish({ status: "loading" });
    try {
      const rows = await this.read();
      if (version !== this.version) return;
      this.publish({
        status: "ready",
        collection: indexCollection(rows),
        editing: false,
      });
    } catch (error) {
      if (version === this.version)
        this.publish({ status: "error", message: String(error) });
    }
  };
}
