import {
  indexCollection,
  type Collection,
  type Printing,
} from "../domain/collection";

type Snapshot =
  | { status: "idle" | "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; collection: Collection };

export class CollectionStore {
  private state: Snapshot = { status: "idle" };
  private listeners = new Set<() => void>();
  private version = 0;
  constructor(private readonly read: () => Promise<readonly Printing[]>) {}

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
    const version = ++this.version;
    this.publish({ status: "loading" });
    try {
      const rows = await this.read();
      if (version !== this.version) return;
      this.publish({ status: "ready", collection: indexCollection(rows) });
    } catch (error) {
      if (version === this.version)
        this.publish({ status: "error", message: String(error) });
    }
  };
}
