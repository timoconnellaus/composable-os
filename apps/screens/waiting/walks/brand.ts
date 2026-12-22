// The brand the members' phone is drawn in inside a click-through (design/tools/walk.mjs points
// native-base's ../brand.ts here).
import { brand as own } from "../../../../blocks/brand.ts";

export const brand = {
  ...own,
  product: { name: "Ghetto Movement" as const, mode: "dark" as const },
};
