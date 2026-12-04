// Products (stage 81, ADR 1002): what one kind of business runs, in code: its packs, its menu
// (stage 79, ADR 1000) and its words. The host reads a client's product per request (its
// `COS_PRODUCT`, stage 81 step 3); the app renders what `places.mine` gives it. Nothing here is
// stored per client.
import { crm } from "../crm/product.ts";
import { gym } from "../gym/product.ts";
import type { Product } from "./product.ts";

export {
  type CarriedOperation,
  type Catalog,
  catalogOf,
  type FieldFacts,
  type PackFacts,
  packFacts,
  type SettingFacts,
} from "./catalog.ts";
export {
  checkBespokeProduct,
  checkHistory,
  checkProduct,
  DEMO_PENDING,
  type ProductIssue,
  type Released,
  type ReleasedProduct,
  type ReleasedSetupEntry,
  SCENARIOS_PENDING,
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
} from "./core-pages.ts";
export {
  defineProduct,
  itemRef,
  type Menu,
  type MenuPlace,
  type MenuPlaceSettings,
  type MenuRecordTab,
  type PlaceItem,
  type PlaceTab,
  type Product,
  placeForSuggestion,
  tabItems,
} from "./product.ts";
export {
  asRef,
  asSeedRef,
  CORE_SETTINGS_NOT_SETUP,
  CORE_SETUP_SETTINGS,
  canonicalJson,
  type OperationFacts,
  productSetupHash,
  SEED_REF_RE,
  SETUP_KIND_OPERATIONS,
  SETUP_NEVER_AREAS,
  SETUP_NEVER_OPERATIONS,
  type SetupCall,
  type SetupEntry,
  type SetupKind,
  type SetupRecord,
  type SetupRef,
  type SetupSeedRef,
  type SetupSettings,
  setupEntryHash,
  setupHash,
  setupKind,
  setupPacks,
  setupReferences,
  setupRefusal,
} from "./setup.ts";
export { checkSetup } from "./setup-check.ts";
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
 * the client kit, stage 81 step 4): its packs and its retired packs, by id, and the switchable
 * parts it turns on (stage 91 Part E), by pack.
 */
export function releasedProducts(): Record<
  string,
  { packs: string[]; retired: string[]; features: Record<string, string[]> }
> {
  return Object.fromEntries(
    PRODUCT_IDS.map((id) => {
      const p = PRODUCTS[id] as Product;
      return [
        id,
        {
          packs: [...p.packs],
          retired: [...(p.retired ?? [])],
          features: Object.fromEntries(
            Object.entries(p.features ?? {}).map(([pack, parts]) => [pack, [...parts]]),
          ),
        },
      ];
    }),
  );
}
