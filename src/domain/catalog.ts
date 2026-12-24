export type Face = {
  name: string;
  mana?: string;
  type?: string;
  text?: string;
  colors?: string[];
};

export type Rules = Face & {
  identity: string[];
  manaValue?: number;
  legalities: Record<string, string>;
  faces?: Face[];
};

export type Artwork = { art?: string; grid: string; display: string };
export type CatalogPrinting = {
  id: string;
  oracleId: string;
  set: string;
  setName: string;
  number: string;
  finishes: string[];
  rarity: string;
  images: Artwork[];
  paper: true;
};
export type CatalogCard = { printing: CatalogPrinting; rules: Rules };
export type SearchRules = {
  name: string;
  normalizedName: string;
  type: string;
  text: string;
  colors: string;
  identity: string;
  manaValue?: number;
  formats: string[];
};
export type CatalogEntry = Pick<
  CatalogPrinting,
  "id" | "oracleId" | "set" | "setName" | "rarity" | "number" | "finishes"
> & { rules: SearchRules };
export type CatalogIndex = ReadonlyMap<string, CatalogEntry>;
export type CatalogVersion = { updated: string; size: number; url: string };
export type Installed = {
  generation: string;
  updated: string;
  installed: number;
  count: number;
};

export interface CatalogCache {
  searchIndex(generation: string): Promise<CatalogIndex>;
  current(): Promise<Installed | undefined>;
  lookup(generation: string, ids: string[]): Promise<Map<string, CatalogCard>>;
  install(
    version: CatalogVersion,
    batches: AsyncIterable<CatalogCard[]>,
    signal: AbortSignal,
  ): Promise<Installed>;
  clear(): Promise<void>;
  close(): void;
}
