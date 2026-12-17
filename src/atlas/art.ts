import overview from "../../docs/design/phase5/assets/atlas-master.svg?url";
import type { TerritoryId } from "../content/atlas/territories";

/**
 * URLs of the shipped atlas art (#109, #356). The art is decorative: the
 * map's information is in HTML markers and the directory. Imported from the
 * assets folder so the build fingerprints and caches it; it loads only on
 * atlas routes.
 */
const territoryFiles = import.meta.glob<string>("../../docs/design/phase5/assets/territories/*.svg", {
  eager: true,
  query: "?url",
  import: "default",
});

export const overviewArt: string = overview;

export function territoryArt(id: TerritoryId): string {
  const url = territoryFiles[`../../docs/design/phase5/assets/territories/${id}.svg`];
  if (!url) throw new Error(`No territory art for ${id}`);
  return url;
}
