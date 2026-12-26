// The product a request runs under (stage 81, ADR 1002; stage 79 step 4 read a preset the same
// way): which kind of business it is for (`gym`, `crm`), its packs and its menu, read per request.
// `places.mine` builds the caller's menu from it.
//
// - On a host of many clients, each client's own: its environment's `COS_PRODUCT` (the registry
//   setting `cos client add --product gym` writes), carried on the client scope by the entry that
//   decided the client. Never another client's, and never the host's default. A client not yet
//   given a product (stage 81 step 5 moves it) is read from its old `COS_PRESET`.
// - On a single-client deployment (stage 81 step 6):
//   - a bespoke product, when the deployment pins one: `COS_PRODUCT_DEFINITION`, the sha256 of
//     `product-definitions/<sha256>.json` in BLOBS, which `cos deploy` writes from a client
//     repository's `product.ts` with a `menu` (checked there first). Read once per isolate, checked
//     against the hash and its shape; anything else is refused (`setDeployedProduct` rejects) and
//     the deployment runs with no product, never with one it was not given;
//   - else the deployment's `COS_PRODUCT` var (its old `COS_PRESET` still read);
//   - else its host's default product (`defaultProduct` in `hosts/<id>/host.ts`, `crm` for the CRM).
//
// Unset means no product: the menu is built from the packs' suggestions. A value the release has
// no product for is none too; the registry refuses one when it is written.

import { host } from "@composable-os/hosts/active";
import {
  ACCESS_PAGES,
  isPlatformPageId,
  isProductTheme,
  PRODUCT_THEMES,
  type Product,
  type ProductTheme,
  platformProblems,
  SETUP_REQUIREMENTS,
} from "@composable-os/products";
import { productById } from "@composable-os/products/built";
import { applyGlossary, type Glossary, glossaryIssues, resolveGlossary } from "@composable-os/sdk";
import { clientScopesHeld, currentClientScope } from "./client-scope.ts";
import { sha256Hex } from "./digest.ts";

/** The deploy-time variable and client setting that names the product. */
export const PRODUCT_VAR = "COS_PRODUCT";

/** What named it before stage 81 step 3 (a preset): read until every client is moved. */
export const PRESET_VAR = "COS_PRESET";

/** The deploy-time variable that pins a bespoke product by hash (stage 81 step 6). */
export const PRODUCT_DEFINITION_VAR = "COS_PRODUCT_DEFINITION";

/** The BLOBS key of the bespoke product with this hash (beside `org-extensions/<sha256>.json`). */
export const productDefinitionKey = (sha256: string) => `product-definitions/${sha256}.json`;

/** An environment's product id, `COS_PRODUCT` else `COS_PRESET`, trimmed; null when unset. */
export function productIdOf(env: object): string | null {
  const vars = env as Record<string, unknown>;
  for (const name of [PRODUCT_VAR, PRESET_VAR]) {
    const value = vars[name];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

/**
 * The client setting that gives a business's staff the one side menu (ADR 2700). It is the
 * operator's, per client (`cos client setting set <id> COS_SIDE_MENU on`), or a single-client
 * deployment's environment; no operation changes it.
 */
export const SIDE_MENU_VAR = "COS_SIDE_MENU";

/** Whether an environment's switch is on: "on" and nothing else, so a typo leaves today's menu. */
export function sideMenuSwitch(env: object): boolean {
  return (env as Record<string, unknown>)[SIDE_MENU_VAR] === "on";
}

/** The hash an environment pins its bespoke product by, trimmed; null when unset. */
export function productDefinitionOf(env: object): string | null {
  const value = (env as Record<string, unknown>)[PRODUCT_DEFINITION_VAR];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isStrings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((v) => typeof v === "string");

/**
 * The bespoke product in a pinned definition, or why it is refused. `cos deploy` writes the
 * product (`id`, `label`, `packs`, `menu`); a definition may also be `{ product }`. Its menu was
 * held to the release's packs and the repository's own extensions by the deploy's check; here its
 * shape is checked, and `places.mine` shows of it only what is installed and the caller may open.
 */
export function parseBespokeProduct(value: unknown): Product | string {
  const product = isRecord(value) && isRecord(value.product) ? value.product : value;
  if (!isRecord(product)) return "it is not a product";
  if (typeof product.id !== "string" || !/^[a-z][a-z0-9-]*$/.test(product.id)) {
    return "its id is not a product id";
  }
  if (typeof product.label !== "string" || !product.label.trim()) return "it has no label";
  if (!isStrings(product.packs)) return "its packs are not a list of pack ids";
  const menu = product.menu;
  if (!isRecord(menu)) return "it has no menu";
  if (!Array.isArray(menu.places) || menu.places.length === 0) return "its menu has no place";
  for (const place of menu.places) {
    if (
      !isRecord(place) ||
      typeof place.key !== "string" ||
      typeof place.label !== "string" ||
      typeof place.icon !== "string" ||
      !Array.isArray(place.holds)
    ) {
      return "a place of its menu is not a place (key, label, icon, holds)";
    }
  }
  if (!isRecord(menu.menus) || !Object.values(menu.menus).every(isStrings)) {
    return "its menu's role menus are not lists of place keys";
  }
  for (const key of ["absorbs", "settings", "recordTabs"] as const) {
    if (menu[key] !== undefined && !isRecord(menu[key])) return `its menu's ${key} is not a map`;
  }
  if (menu.leaves !== undefined && !isStrings(menu.leaves))
    return "its menu's leaves is not a list";
  if (menu.without !== undefined && !isStrings(menu.without))
    return "its menu's without is not a list";
  if (menu.sideMenu !== undefined && !isSideMenu(menu.sideMenu)) {
    return "its menu's sideMenu is not a side menu (areas, roles, settings)";
  }
  const platform = platformProblems(menu.platform);
  if (platform[0]) return `its menu's platform: ${platform[0]}`;
  if (product.words !== undefined && !isRecord(product.words)) return "its words are not a map";
  // Its glossary gives words only for the platform's terms (stage 78 step 10, ADR 1400).
  const glossaryIssue = glossaryIssues(product.glossary)[0];
  if (glossaryIssue) return `its glossary is refused: ${glossaryIssue}`;
  // Its theme, when it names one, is a product theme: never a client's brand (ADR 1041).
  if (product.theme !== undefined && !isProductTheme(product.theme)) {
    return `its theme is not a product theme (${PRODUCT_THEMES.join(", ")})`;
  }
  if (
    product.setupRequires !== undefined &&
    !(
      isStrings(product.setupRequires) &&
      product.setupRequires.every((r) => (SETUP_REQUIREMENTS as readonly string[]).includes(r))
    )
  ) {
    return `its setupRequires is not a list of ${SETUP_REQUIREMENTS.join(", ")}`;
  }
  // Whether it has Build (ADR 1420) is yes or no; left out, it has.
  if (product.build !== undefined && typeof product.build !== "boolean") {
    return "its build is not true or false";
  }
  if (product.setupScreen !== undefined && !isSetupScreen(product.setupScreen)) {
    return "its setupScreen is not a setup screen (title, nameLabel, nameMissing, getStarted)";
  }
  return product as unknown as Product;
}

/** A side menu's shape (`SideMenu`), as far as arranging it needs. */
function isSideMenu(value: unknown): boolean {
  const text = (v: unknown) => typeof v === "string" && v.trim().length > 0;
  const list = (v: unknown, each: (entry: Record<string, unknown>) => boolean) =>
    Array.isArray(v) && v.every((entry) => isRecord(entry) && each(entry));
  const optionalStrings = (v: unknown) => v === undefined || isStrings(v);
  const item = (v: unknown) =>
    isRecord(v) && [v.screen, v.list, v.core].filter((ref) => text(ref)).length === 1;
  if (!isRecord(value) || !isRecord(value.roles) || !isRecord(value.settings)) return false;
  const areas = list(
    value.areas,
    (area) =>
      text(area.key) &&
      text(area.label) &&
      text(area.icon) &&
      (area.settings === undefined ||
        (isRecord(area.settings) && text(area.settings.group) && text(area.settings.label))) &&
      list(
        area.pages,
        (page) =>
          text(page.key) &&
          text(page.label) &&
          optionalStrings(page.words) &&
          list(page.holds, (tab) =>
            "parts" in tab
              ? Array.isArray(tab.parts) && tab.parts.length > 0 && tab.parts.every(item)
              : item(tab),
          ),
      ),
  );
  const roles = Object.values(value.roles).every(
    (role) =>
      isRecord(role) &&
      isStrings(role.bar) &&
      Array.isArray(role.areas) &&
      role.areas.every((a) => text(a) || (isRecord(a) && text(a.key) && isStrings(a.pages))),
  );
  const settings =
    text(value.settings.back) &&
    list(
      value.settings.groups,
      (group) =>
        text(group.label) &&
        list(
          group.items,
          (line) =>
            text(line.label) &&
            optionalStrings(line.words) &&
            (text(line.setting) ||
              text(line.group) ||
              isPlatformPageId(line.platform) ||
              (typeof line.access === "string" && Object.hasOwn(ACCESS_PAGES, line.access)) ||
              item(line.page)),
        ),
    );
  return areas && roles && settings;
}

/** A setup screen's shape (`SetupScreen`): its words, and each Get started item with what it opens. */
function isSetupScreen(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const words = (v: unknown) => typeof v === "string" && v.trim().length > 0;
  if (!words(value.title) || !words(value.nameLabel) || !words(value.nameMissing)) return false;
  if (!Array.isArray(value.getStarted)) return false;
  return value.getStarted.every((item) => {
    if (!isRecord(item) || !words(item.key) || !words(item.label) || !words(item.in)) return false;
    const opens = item.opens;
    if (!isRecord(opens)) return false;
    return (
      (typeof opens.list === "string" && /^[a-z][a-z0-9]*\.[a-z][a-z0-9]*$/.test(opens.list)) ||
      (typeof opens.screen === "string" &&
        /^[a-z][a-z0-9]*\/[a-zA-Z][a-zA-Z0-9]*$/.test(opens.screen)) ||
      opens.import === "person" ||
      opens.import === "organisation"
    );
  });
}

// Set once per isolate by the host Worker's entry: the deployment's own value, never a client's.
let deployedProduct: string | null = null;
/** The deployment's side menu switch, as `deployedProduct`. */
let deployedSideMenu = false;
/** The deployment's bespoke product, read from BLOBS; null when it pins none. */
let deployedDefinition: Product | null = null;
/** The deployment pins a bespoke product it could not read: it runs with no product. */
let definitionRefused = false;

interface DefinitionEnv {
  BLOBS?: { get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null> };
}

/**
 * Called once per isolate by a Worker's entry, with its environment (a single client's). Its
 * `COS_PRODUCT` is taken at once. When it pins a bespoke product (`COS_PRODUCT_DEFINITION`), the
 * returned promise reads it from BLOBS and checks it: it rejects when the object is missing, does
 * not match its hash or is not a product, and the deployment then runs with no product until a
 * later call reads it. A Worker reads BLOBS only inside a request, so the entry awaits this there.
 */
export async function setDeployedProduct(env: object | null): Promise<void> {
  deployedProduct = env ? productIdOf(env) : null;
  deployedSideMenu = env ? sideMenuSwitch(env) : false;
  deployedDefinition = null;
  definitionRefused = false;
  const hash = env ? productDefinitionOf(env) : null;
  if (!hash) return;
  definitionRefused = true;
  if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error(`${PRODUCT_DEFINITION_VAR} is not a sha256`);
  const blobs = (env as DefinitionEnv).BLOBS;
  if (!blobs) throw new Error(`${PRODUCT_DEFINITION_VAR} is set and there is no BLOBS bucket`);
  const object = await blobs.get(productDefinitionKey(hash));
  if (!object) throw new Error(`The product ${hash} is not in BLOBS: run cos deploy`);
  const bytes = await object.arrayBuffer();
  if ((await sha256Hex(bytes)) !== hash) {
    throw new Error(`The product in BLOBS does not match ${PRODUCT_DEFINITION_VAR}: refused`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error(`The product ${hash} in BLOBS is not JSON: refused`);
  }
  const product = parseBespokeProduct(parsed);
  if (typeof product === "string") throw new Error(`The product ${hash} is refused: ${product}`);
  deployedDefinition = product;
  definitionRefused = false;
}

/** The product a single-client deployment runs under: what `setDeployedProduct` was given. */
export function deployedProductNow(): Product | null {
  if (deployedDefinition) return deployedDefinition;
  if (definitionRefused) return null;
  return productById(deployedProduct ?? host.defaultProduct ?? host.preset);
}

/** The product the code runs under, or null for none. */
export function currentProduct(): Product | null {
  if (clientScopesHeld()) return productById(currentClientScope()?.product);
  return deployedProductNow();
}

/**
 * Whether the business the code runs for has the one side menu (ADR 2700): its switch is on and
 * its product has one. False, everything is as it was before there was a side menu.
 */
export function sideMenuOn(): boolean {
  const on = clientScopesHeld() ? currentClientScope()?.sideMenu === true : deployedSideMenu;
  return on && currentProduct()?.menu.sideMenu !== undefined;
}

/**
 * The theme the staff app wears for the product the code runs under (ADR 1041 as amended
 * 2026-12-11): the product's `theme`, a mode of the library's Brand, or null for the default look.
 * Never a client's own brand.
 */
export function currentProductTheme(): ProductTheme | null {
  const theme = currentProduct()?.theme;
  return isProductTheme(theme) ? theme : null;
}

/**
 * The words in force for the product the code runs under (stage 78 step 10, ADR 1400): the
 * platform's terms in the product's words, the platform's own where the product gives none or
 * there is no product. Read from the product per request and stored nowhere, so a change to a
 * product's glossary reaches every business of it at the next release.
 */
export function currentGlossary(): Glossary {
  return resolveGlossary(currentProduct()?.glossary);
}

/**
 * A value read for a person (an installed manifest, a list of labels) in the product's words:
 * each `{term:...}` in its strings filled from `currentGlossary`. What is stored keeps the
 * reference; only what is read out is in words. The same value when nothing refers to a term.
 */
export function inProductWords<T>(value: T): T {
  return applyGlossary(value, currentProduct()?.glossary);
}

/**
 * Whether the business the code runs under has Build (ADR 1420; the builder, ADR 1090): yes
 * unless its product says `build: false`. With no product it has. Read by the host wherever Build
 * is reached: the `build.*` operations (the pipeline), the builder's chat, the session the frame
 * draws its Build link from, and the Assistant's instructions.
 */
export function productHasBuild(): boolean {
  return currentProduct()?.build !== false;
}

/** What a caller is told when Build is off for the business's product. */
export const BUILD_OFF_MESSAGE = "Build is not part of this product";
