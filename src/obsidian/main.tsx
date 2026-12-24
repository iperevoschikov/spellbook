import {
  FileView,
  MarkdownRenderChild,
  TFile,
  Notice,
  Plugin,
  PluginSettingTab,
  Setting,
  normalizePath,
  type WorkspaceLeaf,
  type Vault,
} from "obsidian";
import { createRoot, type Root } from "react-dom/client";
import { CollectionStore } from "../application/store";
import { parseCollection, serializeCollection } from "../infrastructure/csv";
import { SearchView } from "../ui/SearchView";
import { Catalog } from "../application/catalog";
import { LocalCatalog } from "../infrastructure/catalog-cache";
import * as scryfall from "../infrastructure/scryfall";
import { CatalogPanel } from "../ui/CatalogPanel";
import { ImportDeck } from "./import-deck";
import { DeckView } from "../ui/DeckView";

const viewType = "spellbook-search";
const extension = "mtgbinder";
const defaults: { root: string; images?: boolean } = {
  root: "MTG",
  images: false,
};

function directory(value: string) {
  const path = value.trim().replaceAll("\\", "/");
  if (
    path
      .split("/")
      .some(
        (part) =>
          !part.trim() || part.startsWith(".") || /[:*?"<>|]/.test(part),
      )
  )
    throw new Error("Enter a vault-relative folder such as MTG or Games/MTG.");
  return normalizePath(path);
}

function binderStore(vault: Vault, file: TFile) {
  let original: string;
  let readVersion = 0;
  async function read() {
    const version = ++readVersion;
    const text = await vault.read(file);
    if (version === readVersion) original = text;
    return parseCollection(text);
  }
  if (file.extension?.toLowerCase() !== extension)
    return new CollectionStore(read);
  return new CollectionStore(read, async (rows) => {
    const text = serializeCollection(rows);
    if (text === original) return;
    if (file.extension.toLowerCase() !== extension)
      throw new Error("File extension changed. Save cancelled.");
    await vault.process(file, (current) => {
      if (current !== original)
        throw new Error(
          "File changed on disk. Undo your edits and reload, or restore the original file and retry.",
        );
      return text;
    });
    original = text;
  });
}

export default class Spellbook extends Plugin {
  settings = defaults;
  readonly catalog = new Catalog(new LocalCatalog(), scryfall);
  private weeklyTimer?: number;
  private disposed = false;

  async useCatalog() {
    await this.catalog.init();
    if (this.disposed || this.weeklyTimer !== undefined) return;
    const check = () => {
      const { installed, activity } = this.catalog.snapshot();
      if (!installed || activity) return;
      const key = "mtg-spellbook.catalog-check";
      try {
        const last = Math.max(
          installed.installed,
          Number(window.localStorage.getItem(key)) || 0,
        );
        if (Date.now() - last < 7 * 86400000) return;
        window.localStorage.setItem(key, String(Date.now()));
        void this.catalog.run("check");
      } catch {
        /* Manual refresh remains available when local storage is disabled. */
      }
    };
    check();
    this.weeklyTimer = window.setInterval(check, 86400000);
  }
  private stores = new Map<TFile, { store: CollectionStore; views: number }>();

  defaultFile() {
    const base = `${directory(this.settings.root)}/Collection`;
    return (
      this.app.vault.getFileByPath(`${base}.${extension}`) ??
      this.app.vault.getFileByPath(`${base}.csv`)
    );
  }

  defaultSnapshot() {
    const file = this.defaultFile();
    return file ? this.stores.get(file)?.store.snapshot() : undefined;
  }

  attach(file: TFile) {
    let entry = this.stores.get(file);
    if (!entry) {
      entry = { store: binderStore(this.app.vault, file), views: 0 };
      this.stores.set(file, entry);
    }
    entry.views++;
    return entry.store;
  }

  async detach(file: TFile) {
    const entry = this.stores.get(file);
    if (!entry) return;
    entry.views--;
    if (entry.store.pending) await entry.store.flush();
    if (entry.views === 0 && this.stores.get(file) === entry) {
      if (entry.store.pending)
        new Notice(
          `Unsaved edits in ${file.path}. Reopen the binder and retry before quitting.`,
          0,
        );
      else this.stores.delete(file);
    }
  }

  onunload() {
    this.disposed = true;
    window.clearInterval(this.weeklyTimer);
    this.catalog.close();
    for (const { store } of this.stores.values()) void store.flush();
  }

  async onload() {
    const saved: Partial<typeof defaults> | null = await this.loadData();
    this.settings = {
      root: saved?.root ?? defaults.root,
      images: saved?.images === true,
    };
    this.catalog.setImages(this.settings.images === true);
    this.registerMarkdownCodeBlockProcessor("mtg-deck", (source, el, ctx) => {
      const child = new MarkdownRenderChild(el);
      const file = this.defaultFile();
      const store = file ? this.attach(file) : undefined;
      const root = createRoot(el);
      child.register(() => {
        root.unmount();
        if (file) void this.detach(file);
      });
      ctx.addChild(child);
      void this.useCatalog();
      root.render(
        <DeckView source={source} store={store} catalog={this.catalog} />,
      );
    });
    this.addCommand({
      id: "import-deck",
      name: "Import deck",
      callback: () =>
        new ImportDeck(this.app, directory(this.settings.root)).open(),
    });
    this.addCommand({
      id: "refresh-card-catalog",
      name: "Refresh card catalog",
      callback: async () => {
        await this.catalog.run("refresh");
        const status = this.catalog.snapshot();
        new Notice(
          status.error ?? status.activity ?? status.message ?? "Catalog ready.",
        );
      },
    });
    this.registerView(viewType, (leaf) => new CollectionView(leaf, this));
    try {
      this.registerExtensions([extension], viewType);
    } catch {
      new Notice(
        "Spellbook could not register .mtgbinder files. Use the file menu to open a collection in Spellbook.",
      );
    }
    const open = (file?: TFile) =>
      this.openSearch(file).catch((error) => {
        new Notice(String(error));
      });
    this.registerEvent(
      this.app.workspace.on("file-menu", (menu, file) => {
        if (
          file instanceof TFile &&
          file.extension.toLowerCase() === extension
        ) {
          menu.addItem((item) =>
            item
              .setTitle("Open in Spellbook")
              .setIcon("book-open")
              .onClick(() => open(file)),
          );
        }
      }),
    );
    this.addCommand({
      id: "search-collection",
      name: "Search collection",
      callback: () => open(),
    });
    this.addRibbonIcon("book-open", "Search collection", () => open());
    this.addCommand({
      id: "reload-collection",
      name: "Reload collection",
      callback: async () => {
        const file =
          this.app.workspace.getActiveViewOfType(CollectionView)?.file ??
          this.defaultFile();
        const store = file && this.stores.get(file)?.store;
        if (!store) return open();
        await store.load(true);
        const state = store.snapshot();
        if (state.status === "ready")
          new Notice(
            state.saveError ?? `Loaded ${state.collection.total} copies.`,
          );
        if (state.status === "error") new Notice(state.message);
      },
    });
    this.addSettingTab(new Settings(this));
  }

  private async openSearch(file = this.defaultFile()) {
    if (!file) {
      new Notice(
        `Missing ${this.settings.root}/Collection.mtgbinder. Choose a binder in Files or change the root directory in Spellbook settings.`,
      );
      return;
    }
    const workspace = this.app.workspace;
    let leaf = workspace
      .getLeavesOfType(viewType)
      .find((candidate) => candidate.getViewState().state?.file === file.path);
    if (!leaf) {
      leaf = workspace.getLeaf("tab");
      await leaf.setViewState({
        type: viewType,
        state: { file: file.path },
        active: true,
      });
    }
    await workspace.revealLeaf(leaf);
    if (leaf.view instanceof CollectionView) leaf.view.focusSearch();
  }
}

class CollectionView extends FileView {
  private root?: Root;
  private attached?: TFile;
  constructor(
    leaf: WorkspaceLeaf,
    private plugin: Spellbook,
  ) {
    super(leaf);
  }
  getViewType() {
    return viewType;
  }
  canAcceptExtension(value: string) {
    return value.toLowerCase() === extension;
  }
  getIcon() {
    return "book-open";
  }
  focusSearch() {
    this.contentEl.querySelector("input")?.focus();
  }
  async onLoadFile(file: TFile) {
    await this.release();
    this.attached = file;
    const store = this.plugin.attach(file);
    void this.plugin.useCatalog();
    this.root = createRoot(this.contentEl);
    this.root.render(
      <SearchView store={store} catalog={this.plugin.catalog} />,
    );
  }
  private async release() {
    const file = this.attached;
    this.attached = undefined;
    this.contentEl
      .querySelector<HTMLInputElement>(".spellbook-quantity input:focus")
      ?.blur();
    this.root?.unmount();
    this.root = undefined;
    if (file) await this.plugin.detach(file);
  }
  async onUnloadFile() {
    await this.release();
  }
  async onClose() {
    await this.release();
    await super.onClose();
  }
}

class Settings extends PluginSettingTab {
  private panel?: Root;
  hide() {
    this.panel?.unmount();
    this.panel = undefined;
  }
  constructor(private plugin: Spellbook) {
    super(plugin.app, plugin);
  }
  display() {
    this.hide();
    const { containerEl, plugin } = this;
    containerEl.empty();
    let path = plugin.settings.root;
    new Setting(containerEl)
      .setName("Root directory")
      .setDesc(
        "Folder containing Collection.mtgbinder or a legacy Collection.csv. Open tabs stay linked to their files.",
      )
      .addText((field) =>
        field.setValue(path).onChange((value) => {
          path = value;
        }),
      )
      .addButton((button) =>
        button.setButtonText("Apply").onClick(async () => {
          try {
            const settings = { ...plugin.settings, root: directory(path) };
            await plugin.saveData(settings);
            plugin.settings = settings;
            this.display();
          } catch (error) {
            new Notice(String(error));
          }
        }),
      );
    const state = plugin.defaultSnapshot();
    if (state?.status === "ready")
      containerEl.createEl("p", {
        text: `${state.collection.byId.size} Scryfall IDs · ${state.collection.total} copies`,
      });
    new Setting(containerEl).setName("Scryfall catalog").setHeading();
    new Setting(containerEl)
      .setName("Load card images")
      .setDesc(
        "Load visible card images from cards.scryfall.io. The image server receives requests for those printings. Offline text stays available.",
      )
      .addToggle((toggle) =>
        toggle
          .setValue(plugin.settings.images === true)
          .onChange(async (images) => {
            const settings = { ...plugin.settings, images };
            try {
              await plugin.saveData(settings);
              plugin.settings = settings;
              plugin.catalog.setImages(images);
            } catch (error) {
              toggle.setValue(plugin.settings.images === true);
              new Notice(String(error));
            }
          }),
      );
    void plugin.useCatalog();
    this.panel = createRoot(containerEl.createDiv());
    this.panel.render(<CatalogPanel catalog={plugin.catalog} />);
  }
}
