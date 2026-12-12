// The frames check's brand.ts (design/tools/frames.mjs): the platform's own (blocks/brand.ts), or the
// theme a frame is drawn in when the page's address names one (?brand=Gym&theme=dark), so a phone
// frame is drawn in its brand as the web's are (vite.config.ts points native-base's ../brand.ts here).
import { brand as own } from "../../../blocks/brand.ts";
import type { BrandName } from "../../../blocks/native-base/brands.ts";

const query = new URLSearchParams(globalThis.location?.search ?? "");
const name = query.get("brand") as BrandName | null;

export const brand = name
  ? { ...own, product: { name, mode: query.get("theme") === "dark" ? "dark" : "light" } }
  : own;
