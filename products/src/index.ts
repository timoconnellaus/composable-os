// Products (stage 81, ADR 1002): what one kind of business runs, in code: its packs, its menu
// (stage 79, ADR 1000) and its words. The host reads a client's product per request (its
// `COS_PRODUCT`, stage 81 step 3); the app renders what `places.mine` gives it. Nothing here is
// stored per client.
//
// This module is the framework every product is written in and checked by, and names no product
// (stage 92 Part A): the products a build carries are its catalogue
// (`@composable-os/products/catalogue`, a build input), read by the host through
// `@composable-os/products/built`.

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
  checkSlices,
  DEMO_PENDING,
  type ProductIssue,
  type Released,
  type ReleasedProduct,
  type ReleasedSetupEntry,
  SCENARIOS_PENDING,
  SLICE_PLACES_MAX,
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
  placedRecordSections,
} from "./core-pages.ts";
export {
  catalogFromKit,
  catalogueProblems,
  type KitCatalog,
  type KitProduct,
  kitCatalog,
  kitProductLookup,
  kitProducts,
} from "./kit.ts";
export {
  isPlatformPageId,
  PLATFORM_PAGE_IDS,
  PLATFORM_PAGES,
  type PlatformPage,
  type PlatformPageId,
  platformPagesOf,
  platformProblems,
} from "./platform-pages.ts";
export {
  defineProduct,
  GET_STARTED_SETTINGS,
  type GetStartedItem,
  isProductTheme,
  itemKey,
  itemRef,
  type Menu,
  type MenuPlace,
  type MenuPlaceSettings,
  type MenuRecordTab,
  type MenuSlice,
  type PlaceItem,
  type PlaceTab,
  PRODUCT_THEMES,
  type Product,
  type ProductTheme,
  placeForSuggestion,
  SETUP_REQUIREMENTS,
  type SetupRequirement,
  type SetupScreen,
  type SetupStart,
  type StaffRole,
  type StaffRoleWords,
  sliceOfPlace,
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
export { checkSideMenu } from "./side-check.ts";
export {
  ACCESS_PAGES,
  type AccessPageId,
  SIDE_AREAS_MAX,
  SIDE_BAR_MAX,
  SIDE_CELL_ABOUT,
  SIDE_CELL_AMOUNT,
  SIDE_CELL_KIND,
  SIDE_CELL_RECORD,
  SIDE_CELL_WHEN,
  SIDE_CREATES,
  SIDE_MANAGER,
  SIDE_PAGES_MAX,
  SIDE_ROW_PAGES,
  SIDE_SETTINGS,
  SIDE_SETTINGS_PAGE,
  type SideAdd,
  type SideArea,
  type SideCreate,
  type SideMenu,
  type SidePage,
  type SideRole,
  type SideRow,
  type SideSettingsGroup,
  type SideSettingsItem,
  type SideTab,
  type SideView,
} from "./side-menu.ts";
export { isSideMenu } from "./side-shape.ts";
