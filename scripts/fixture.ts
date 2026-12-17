import type { Printing } from "../src/domain/collection";

const uuid = (id: number) =>
  `00000000-0000-4000-8000-${id.toString(16).padStart(12, "0")}`;

export function fixture(): Printing[] {
  return Array.from({ length: 30000 }, (_, i) => {
    const card = i % 10000;
    const edition = Math.floor(i / 10000);
    return {
      scryfallId: uuid(i + 1),
      oracleId: uuid(card + 50001),
      name:
        card === 0
          ? "Thoughtseize"
          : `Test ${["Dragon", "Knight", "Elf", "Wizard"][card % 4]} ${card}`,
      set:
        card === 0
          ? ["THS", "2XM", "AKR"][edition]!
          : `X${String(Math.floor(i / 300)).padStart(3, "0")}`,
      collectorNumber:
        card === 0
          ? ["107", "109", "127"][edition]!
          : String((i % 300) + 1).padStart(3, "0"),
      nonfoil: card === 0 ? [3, 1, 0][edition]! : 1 + (i % 4),
      foil: card === 0 ? 1 : i % 3 === 0 ? 1 : 0,
      etched: card !== 0 && i % 17 === 0 ? 1 : 0,
    };
  });
}
