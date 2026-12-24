import { Modal, Notice, type App, type Vault } from "obsidian";
import { deckNote, parseDeck } from "../application/deck";

export async function createDeck(
  vault: Vault,
  root: string,
  name: string,
  format: string,
  list: string,
) {
  const note = deckNote(name, format, list);
  const folder = `${root}/Decks`;
  const path = `${folder}/${name}.md`;
  if (vault.getAbstractFileByPath(path))
    throw new Error(`${path} already exists. Choose a different name.`);
  if (!vault.getAbstractFileByPath(folder)) await vault.createFolder(folder);
  return vault.create(path, note);
}

export class ImportDeck extends Modal {
  constructor(
    app: App,
    private root: string,
  ) {
    super(app);
  }
  onOpen() {
    this.setTitle("Import deck");
    const el = this.contentEl;
    el.addClass("spellbook-import");
    const source = el.createEl("textarea", {
      placeholder:
        "About\nName My deck\n\nDeck\n4 Plains\n\nSideboard\n2 Spell Pierce",
      attr: { "aria-label": "Decklist", rows: "8", spellcheck: "false" },
    });
    const name = el
      .createEl("label", { text: "Deck name" })
      .createEl("input", { type: "text" });
    const format = el
      .createEl("label", { text: "Format" })
      .createEl("input", { type: "text" });
    format.value = "Pioneer";
    const status = el.createDiv({ attr: { role: "status" } });
    const preview = el.createEl("pre");
    const actions = el.createDiv({ cls: "spellbook-controls" });
    const cancel = actions.createEl("button", { text: "Cancel" });
    const save = actions.createEl("button", {
      text: "Create note",
      cls: "mod-cta",
    });
    let suggested = "";
    let saving = false;
    let list = "";
    function updateSave() {
      save.disabled =
        saving || !list || !name.value.trim() || !format.value.trim();
    }
    function update() {
      list = "";
      save.disabled = true;
      preview.hidden = true;
      status.textContent =
        "Paste a decklist to preview it. Card names are kept without catalog validation.";
      if (!source.value.trim()) return;
      try {
        const deck = parseDeck(source.value);
        if (name.value === suggested) name.value = deck.name;
        suggested = deck.name;
        list = deck.list;
        preview.textContent = list;
        preview.hidden = false;
        status.textContent = `Deck: ${deck.main} · Sideboard: ${deck.side}`;
        updateSave();
      } catch (error) {
        status.textContent = String(error);
      }
    }
    source.oninput = update;
    name.oninput = format.oninput = updateSave;
    cancel.onclick = () => this.close();
    save.onclick = async () => {
      if (saving || save.disabled) return;
      saving = true;
      save.disabled = true;
      let file;
      try {
        file = await createDeck(
          this.app.vault,
          this.root,
          name.value.trim(),
          format.value,
          list,
        );
      } catch (error) {
        saving = false;
        update();
        status.textContent = String(error);
        return;
      }
      this.close();
      try {
        await this.app.workspace.getLeaf("tab").openFile(file);
      } catch {
        new Notice(`Deck saved to ${file.path}. Open it from Files.`);
      }
    };
    update();
    source.focus();
  }
  onClose() {
    this.contentEl.empty();
  }
}
