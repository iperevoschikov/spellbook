import { mkdir, copyFile, writeFile, constants } from "node:fs/promises";
import { fixture } from "./fixture";
import { sample } from "./sample";
import { serializeCollection } from "../src/infrastructure/csv";

const root = "test-vault";
const plugin = `${root}/.obsidian/plugins/mtg-spellbook`;
const rows = fixture();
await mkdir(`${root}/MTG`, { recursive: true });
await mkdir(plugin, { recursive: true });
await writeFile(`${root}/MTG/Collection.mtgbinder`, serializeCollection(rows), {
  flag: "wx",
});
await writeFile(`${root}/Gallery.mtgbinder`, serializeCollection(sample), {
  flag: "wx",
});
await writeFile(
  `${root}/Trades.mtgbinder`,
  serializeCollection(rows.slice(0, 1)),
  {
    flag: "wx",
  },
);
for (const file of ["main.js", "styles.css", "manifest.json"]) {
  await copyFile(`dist/${file}`, `${plugin}/${file}`, constants.COPYFILE_EXCL);
}
console.log(`Open ${root} as a vault and enable Spellbook.`);
