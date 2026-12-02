// Every scenario file, by its id: `<layer>/<file>` (`ui/button`, `native/row`, `app/data-table`).
import type { Layer, PartDefinition } from "./define.ts";

const files = import.meta.glob<{ default: PartDefinition }>("../scenarios/*/*.tsx");

export interface PartEntry {
  id: string;
  layer: Layer;
  load: () => Promise<PartDefinition>;
}

export const parts: PartEntry[] = Object.entries(files)
  .map(([path, load]) => {
    const id = path.replace(/^\.\.\/scenarios\//, "").replace(/\.tsx$/, "");
    return { id, layer: id.split("/")[0] as Layer, load: () => load().then((m) => m.default) };
  })
  .sort((a, b) => a.id.localeCompare(b.id));

export const partById = new Map(parts.map((p) => [p.id, p]));

/** The widths every part is drawn at; a narrow container (320) catches what a phone hides. */
export const WIDTHS = [320, 390, 768, 1280] as const;

/** The looks: web parts in the app's look (light and dark) and the client template's; native
 *  parts on a light and a dark brand. */
export const LOOKS: Record<Layer, readonly string[]> = {
  ui: ["app-light", "app-dark", "client"],
  app: ["app-light", "app-dark"],
  native: ["light", "dark"],
};
