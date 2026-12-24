import { normalize } from "../domain/collection";

type Board = {
  cards: Map<string, { name: string; quantity: number }>;
  total: number;
};

function board(): Board {
  return { cards: new Map(), total: 0 };
}

export function parseDeck(text: string) {
  const lines = text.split(/\r\n?|\n/).map((line) => line.trim());
  const main = board(),
    side = board();
  let current = main;
  let name = "";
  let about = false,
    header = false,
    gap = false;
  // Only headerless lists use a blank line as the sideboard separator.
  const explicit = lines.some((line) =>
    /^(deck|mainboard|sideboard)$/i.test(line),
  );
  for (const [i, line] of lines.entries()) {
    const fail = (reason: string) => new Error(`Line ${i + 1}: ${reason}`);
    if (!line) {
      if (!explicit && main.total) gap = true;
      continue;
    }
    if (/^about$/i.test(line) && !about && !header && !main.total) {
      about = true;
      continue;
    }
    if (about && !header && !name && /^name\s+/i.test(line)) {
      name = line.slice(4).trim();
      continue;
    }
    if (/^(deck|mainboard)$/i.test(line)) {
      if (about && !name) throw fail("Expected Name after About.");
      if (header || main.total) throw fail("Unexpected main deck heading.");
      header = true;
      continue;
    }
    if (about && !header) throw fail("Expected Name followed by Deck.");
    if (/^sideboard$/i.test(line)) {
      if (!main.total || current === side)
        throw fail("Unexpected Sideboard heading.");
      current = side;
      continue;
    }
    if (gap) current = side;
    const row = /^(\d+)x?\s+(.+)$/i.exec(line);
    if (!row) throw fail("Expected a quantity and card name, e.g. 4 Plains.");
    const quantity = Number(row[1]);
    if (!quantity || !Number.isSafeInteger(current.total + quantity))
      throw fail("Use a positive whole number of copies.");
    const card = row[2]!.replace(/\s+\([a-z0-9]+\)\s+[\w★†-]+$/i, "").trim();
    const key = normalize(card);
    const item = current.cards.get(key) ?? { name: card, quantity: 0 };
    item.quantity += quantity;
    current.cards.set(key, item);
    current.total += quantity;
  }
  if (!main.total) throw new Error("The main deck is empty.");
  const rows = (part: Board) =>
    Array.from(part.cards.values(), (c) => `${c.quantity} ${c.name}`).join(
      "\n",
    );
  return {
    name,
    mainboard: Array.from(main.cards.values()),
    sideboard: Array.from(side.cards.values()),
    main: main.total,
    side: side.total,
    list: rows(main) + (side.total ? `\n\nSideboard\n${rows(side)}` : ""),
  };
}
export type Deck = ReturnType<typeof parseDeck>;

export function deckNote(name: string, format: string, list: string) {
  if (!name.trim() || /^[.]|[.]$|[\\/:*?"<>|#^[\]\r\n]/.test(name))
    throw new Error(
      "Choose a valid note name without path or link characters.",
    );
  if (!format.trim()) throw new Error("Enter a format.");
  return `---\nformat: ${JSON.stringify(format.trim())}\nstatus: active\n---\n\n# ${name}\n\n\`\`\`mtg-deck\n${list}\n\`\`\`\n`;
}
