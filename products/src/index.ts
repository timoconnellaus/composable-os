// Products (stage 81, ADR 1002): what one kind of business runs, in code: its packs, its menu
// (stage 79, ADR 1000; its slices, stage 86, ADR 1080) and its words (its glossary and messages).
// The host reads a client's product per request (its `COS_PRODUCT`, stage 81 step 3); the app
// renders what `places.mine` gives it. Nothing here is stored per client.
import { crm } from "../crm/product.ts";
import { gym } from "../gym/product.ts";
import type { Product } from "./product.ts";

export { type Catalog, catalogOf, type PackFacts, packFacts } from "./catalog.ts";
export {
  checkHistory,
  checkProduct,
  MAX_MENU_PLACES,
  PART_OF_IN_SETTINGS_FOR_NOW,
  type ProductIssue,
  type ReleasedPacks,
} from "./check.ts";
export {
  CORE_PAGES,
  CORE_RECORD_SECTIONS,
  CORE_ROLE_KEYS,
  CORE_SCREEN_KEYS,
  CORE_SCREEN_PACK,
  type CorePageId,
  type CoreRecordSection,
  coreRecordSections,
  HOST_TODAY_ITEMS,
} from "./core-pages.ts";
export {
  defineProduct,
  itemRef,
  type Menu,
  type MenuPlace,
  type MenuPlaceSettings,
  type MenuRecordTab,
  type MenuSlice,
  type MenuSliceHome,
  type PlaceItem,
  type PlaceTab,
  type Product,
  placeForSuggestion,
  type RoleMenu,
  sliceForSuggestion,
  tabItems,
} from "./product.ts";
export {
  ACROSS,
  objectSlices,
  packSlices,
  roleOf,
  type SuggestedSpot,
  sliceOfPlace,
  suggestedSpot,
} from "./slices.ts";
export { crm, gym };

/** Every product the release ships, by id: what a client may name. */
export const PRODUCTS: Readonly<Record<string, Product>> = Object.freeze({
  [gym.id]: gym,
  [crm.id]: crm,
});

/** The ids a client may name, sorted. */
export const PRODUCT_IDS: readonly string[] = Object.keys(PRODUCTS).sort();

/** The product `id` names, or null when no product has that id. */
export function productById(id: string | null | undefined): Product | null {
  return id && Object.hasOwn(PRODUCTS, id) ? (PRODUCTS[id] as Product) : null;
}

/**
 * What a release says of each product it carries, for the operator's checks (`products.json` in
 * the client kit, stage 81 step 4): its packs and its retired packs, by id.
 */
export function releasedProducts(): Record<string, { packs: string[]; retired: string[] }> {
  return Object.fromEntries(
    PRODUCT_IDS.map((id) => {
      const p = PRODUCTS[id] as Product;
      return [id, { packs: [...p.packs], retired: [...(p.retired ?? [])] }];
    }),
  );
}
