// A product (ADR 0400): a named composition on the platform. Its definition holds names only, and
// is the one place a name that depends on the product is written. Packages never write one: the
// release build, the deploy engine, the installer, the self-updater and the UI read them from the
// definition (hosts/<id>/host.ts).

import { PRODUCT_THEMES, type ProductTheme } from "./themes.ts";

export { PRODUCT_THEMES, type ProductTheme };

export interface HostDefinition {
  /** Names the product in release manifests, release files and `--host`. Lowercase. */
  id: string;
  /** The product's name as people read it. */
  label: string;
  /** What a deployment of this product is called in a Cloudflare account. */
  names: {
    /** The app Worker (UI, `/mcp`, the operations registry). */
    app: string;
    /** The runner Worker (extension code, automations, Workflows). */
    runner: string;
    /** Gatekeeper Workers are this plus the gatekeeper's short name. */
    gatekeeperPrefix: string;
    /** The database (its Hyperdrive configuration's name). */
    database: string;
    /** Buckets, queues, KV namespaces, Vectorize indexes and Workflows are this plus their name. */
    resourcePrefix: string;
  };
  /**
   * The packs the product includes, by id (`packs/<id>`, stage 24). A pack is a shipped extension
   * plus its client hooks and blocks; only the packs listed here are in the product's release and
   * installed in its deployments. Empty: a host with base records only.
   */
  packs: string[];
  /** GitHub `owner/repo` its releases are published from and updates are read from. */
  updateRepository: string;
  /** Where a hosted plan is changed. Shown when a plan's limit is reached. */
  billingUrl: string;
  /**
   * The builder's monthly allowance of model use per client, in US dollars (stage 87 step 7, ADR
   * 1090): what a client's model role `build` may cost in a calendar month (UTC), priced at the
   * role's model's peak rates, when the operator has set no `COS_BUILD_MONTHLY_USD` for it. Left
   * out, a client the operator has set none for has no limit. Zero: the builder takes no turn.
   */
  buildMonthlyUsd?: number;
  /** What the UI, emails and model instructions call the product. */
  strings: {
    name: string;
  };
  /**
   * The product a single-client deployment of this host runs when its `COS_PRODUCT` var is unset
   * (stage 81 step 6, ADR 1002): the id of one of the release's products (`gym`, `crm`;
   * `@composable-os/products`, checked by core's tests). Its packs are what the deployment's
   * `COS_PACKS="*"` installs, and its menu is the deployment's. Left out, no product: the menu is
   * built from the packs' suggestions and `*` is the host's `packs`. A host of many clients never
   * reads it: each client names its own (`COS_PRODUCT`).
   */
  defaultProduct?: string;
  /** What `defaultProduct` was called before stage 81 step 6 (a preset): read for one release. */
  preset?: string;
}

const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const PREFIX = /^[a-z0-9]+(-[a-z0-9]+)*-$/;

/**
 * The location hints R2 (`locationHint`) accept when a
 * database or a bucket is created, as Cloudflare's API reference listed them on 2026-11-23 (ADR
 * 0580). A hint is a preference Cloudflare follows best effort, only at creation: never a
 * guarantee of where data is kept. A jurisdiction (eu, us, fedramp) is a different setting and is
 * not offered.
 */
export const LOCATION_HINTS = {
  wnam: "Western North America",
  enam: "Eastern North America",
  weur: "Western Europe",
  eeur: "Eastern Europe",
  apac: "Asia-Pacific",
  oc: "Oceania",
} as const;

export type LocationHint = keyof typeof LOCATION_HINTS;

export function isLocationHint(value: unknown): value is LocationHint {
  return typeof value === "string" && Object.hasOwn(LOCATION_HINTS, value);
}

/** Checks a definition and returns it. Throws on the first name a Cloudflare account would refuse. */
export function defineHost(definition: HostDefinition): HostDefinition {
  const fail = (what: string): never => {
    throw new Error(`product ${JSON.stringify(definition.id)}: ${what}`);
  };
  if (!NAME.test(definition.id)) fail("id must be lowercase letters, digits and single hyphens");
  if (!definition.label.trim()) fail("label is empty");
  if (!definition.strings.name.trim()) fail("strings.name is empty");
  const { app, runner, gatekeeperPrefix, database, resourcePrefix } = definition.names;
  for (const [key, value] of Object.entries({ app, runner, database })) {
    if (!NAME.test(value)) fail(`names.${key} must be lowercase letters, digits and hyphens`);
  }
  for (const [key, value] of Object.entries({ gatekeeperPrefix, resourcePrefix })) {
    if (!PREFIX.test(value)) fail(`names.${key} must end with a hyphen`);
  }
  if (app === runner) fail("names.app and names.runner are the same");
  if (!/^[\w.-]+\/[\w.-]+$/.test(definition.updateRepository)) {
    fail("updateRepository must be owner/repo");
  }
  if (!/^https:\/\//.test(definition.billingUrl)) fail("billingUrl must be an https:// URL");
  const monthly = definition.buildMonthlyUsd;
  if (monthly !== undefined && !(Number.isFinite(monthly) && monthly >= 0 && monthly <= 10_000)) {
    fail("buildMonthlyUsd must be a number of US dollars from 0 to 10000");
  }
  if (
    definition.defaultProduct !== undefined &&
    definition.preset !== undefined &&
    definition.defaultProduct !== definition.preset
  ) {
    fail("defaultProduct and preset (its old name) differ");
  }
  const defaultProduct = definition.defaultProduct ?? definition.preset;
  if (defaultProduct !== undefined && !/^[a-z][a-z0-9]*$/.test(defaultProduct)) {
    fail("defaultProduct must be a product's id (lowercase letters and digits)");
  }
  // Both names carry it for one release: code written before the rename reads `preset`.
  return defaultProduct === undefined
    ? definition
    : { ...definition, defaultProduct, preset: defaultProduct };
}

/**
 * A client repo's product (stage 24, ADR 0422): `product.ts` at the root of a company's own
 * repository. It says which platform release the host is deployed from, which of that release's
 * packs are on, and where the company's own apps are. It is the one place a client product's
 * names are written (AGENTS.md).
 *
 * The host is named for it at its first install (issue #155): its Workers and resources take the
 * names `clientNames` gives (`<id>-app`, `<id>-runner`, `<id>-gatekeeper-…`, the `<id>` database,
 * `<id>-…` resources, unless `names` overrides them), applied as deploy-time configuration (the
 * deployment state's name maps, ADR 0193), so the verified release is deployed unchanged; and
 * every surface that shows the product's name shows `label` (COS_CLIENT_NAME). A deployment that
 * exists keeps its names: nothing deployed is renamed.
 */
/** A pack role the mobile app's staff sign in with, and the grants its client also types. */
export interface MobileRole {
  /** `<pack>.<role>`, as an account holds it. */
  role: string;
  /** Grantable pack permissions (`<pack>:<name>`) whose tools the role's client also holds. */
  grants?: string[];
}

/** A `mobile.roles` entry as its role and grants (a bare string has none). */
export function mobileRole(entry: string | MobileRole): { role: string; grants: string[] } {
  return typeof entry === "string"
    ? { role: entry, grants: [] }
    : { role: entry.role, grants: [...(entry.grants ?? [])] };
}

/** One thing a tab of a bespoke menu shows (a product's `PlaceItem`, `@composable-os/products`). */
export type ClientMenuItem =
  | { screen: string }
  | { list: string; view?: string }
  | { core: string };

/** One tab of a bespoke menu's place: one item, or several parts under one label. */
export type ClientMenuTab =
  | (ClientMenuItem & { label?: string })
  | { label: string; parts: ClientMenuItem[] };

/**
 * A bespoke product's menu (stage 81 step 6): the shape of a product's `Menu`
 * (`@composable-os/products`, which this package cannot import: client repositories import this
 * one alone). The products package's check holds it to the packs.
 */
export interface ClientMenu {
  places: { key: string; label: string; icon: string; group?: string; holds: ClientMenuTab[] }[];
  menus: Record<string, string[]>;
  absorbs?: Record<string, string>;
  settings?: Record<string, { packs?: string[]; lists?: string[]; screens?: string[] }>;
  leaves?: string[];
  /** The host's own pages this kind of business does not have, by core page id (ADR 1440). */
  without?: string[];
  recordTabs?: Record<string, { key: string; label: string }[]>;
}

/**
 * A bespoke product's words for the platform's terms: the shape of a product's `Glossary`
 * (`@composable-os/sdk`, which this package cannot import). `cos deploy` holds it to the terms.
 */
export type ClientGlossary = Record<string, { one: string; other: string }>;

export interface ClientProductDefinition {
  /** The company's product, lowercase: names its Workers (`<id>-web`) and the repo. */
  id: string;
  /** The product's name as people read it. */
  label: string;
  platform: {
    /** The platform version the repo is on: the release deployed, the client kit copied from. */
    version: string;
    /** The platform product whose release is deployed as the host (`crm`). */
    release: string;
    /** GitHub `owner/repo` the platform's releases come from. */
    repository: string;
  };
  /** The release's packs that are on (`deals`, `leads`, …). Empty: base records only. */
  packs: string[];
  /**
   * A bespoke product's menu (stage 81 step 6, ADR 1002): the places, their tabs, each role's
   * menu, Settings by place and record tabs, in the shape a product's menu has
   * (`@composable-os/products`). Started with `cos product copy gym`, which writes the gym's here,
   * and changed freely. `cos deploy` checks it against the release's packs and the repository's
   * own extensions, pins it by hash beside them (COS_PRODUCT_DEFINITION) and the host builds
   * menus from it. Left out: the menu is built from the packs' suggestions.
   */
  menu?: ClientMenu;
  /**
   * The theme its staff apps wear, web and phone (ADR 1041 as amended 2026-12-11): one of
   * `PRODUCT_THEMES`. `cos product copy` writes the copied product's. On the web the host
   * wears a bespoke product's (it is pinned with the menu); on the phone `cos client generate`
   * names it in the app's `brand.ts`, over `mobile.app.colours`. Left out: the default look on
   * the web, and the app's own colours on the phone. Never the client's own brand.
   */
  theme?: ProductTheme;
  /**
   * A bespoke product's own words for the platform's terms (stage 78 step 10, ADR 1400), by term
   * key, each for one and for other: `customer: { one: "member", other: "members" }`. Every pack
   * label and message that refers to a term reads in these words. `cos product copy` writes the
   * copied product's; `cos deploy` checks it and pins it with the menu. Left out: the platform's
   * words.
   */
  glossary?: ClientGlossary;
  /**
   * Whether the business has Build (ADR 1420): the Build link, the page and the builder. Read
   * with `menu`, as part of a bespoke product: `cos product copy` writes `false` when the copied
   * product turns it off, and `true` or leaving it out turns it on. Without `menu` it is not read.
   */
  build?: boolean;
  /**
   * The web app, if the repo has one: its folder, its Worker's name, its hostname (else
   * workers.dev) and where its generated client is (default `src/client`).
   */
  web?: {
    dir: string;
    worker: string;
    hostname?: string;
    clientDir?: string;
    /**
     * "cos" (the default): `cos deploy` builds and uploads it. "own": it deploys itself, as an
     * adopted site does today, and `cos deploy` only checks it; its wrangler config binds HOST.
     */
    deploy?: "cos" | "own";
  };
  /**
   * The mobile app, if the repo has one: its folder, where its generated client is, and the pack
   * roles (ADR 0436) its staff may sign in with: `cos client generate` writes a client for each
   * (`roles/<pack>.<role>.ts`) with only that role's operations, never the whole staff client
   * (ADR 0451). The web app has none: its binding never serves staff (ADR 0421).
   *
   * A role may name grantable pack permissions its staff are given one by one (ADR 0600), as
   * `{ role: "bookings.staffmember", grants: ["rostering:roster"] }`: its client then also holds the
   * tools those grants open (stage 45 step 7: a coach who is rostered). The host still decides
   * every call: the client only types what such an account may ask.
   */
  mobile?: {
    dir: string;
    clientDir?: string;
    roles?: (string | MobileRole)[];
    /**
     * The owner's client (stage 60, ADR 0872): `cos client generate` also writes `roles/owner.ts`,
     * holding only the operations the owner's Today needs (Today, the approvals, the notice inbox,
     * who is signed in), from the release's `roles.json`. Not a pack role: any staff account may
     * sign in with it, and the host decides every call, so a coach sees only what their rights
     * allow.
     */
    owner?: boolean;
    /** The app's URL scheme (`expo.scheme` in its app config), default the product's id. */
    scheme?: string;
    /**
     * The app's identity in the phone app stores (stage 63, ADR 0900): its name, version, store
     * ids, icon, splash, colours and listing. The app's `app.config.ts` and `brand.ts` are made
     * from it, so none of it is written by hand in the app. Absent: the app is not yet published.
     */
    app?: MobileApp;
  };
  /**
   * The TV app, if the repo has one (stage 83 step 6, ADR 1032): an Android TV and Google TV shell
   * that shows the desk origin's `/screen` full screen. Its app id, its name and the address it
   * loads are made from this (`tvBuild`, written to the app's `tv.properties` by
   * `cos client generate`), so none of them is written in the app.
   */
  tv?: ClientTv;
  /**
   * The host's names, when they are not the ones derived from `id` (`clientNames`). With
   * environments, these are the live environment's (the one that keeps `<id>-app`).
   */
  names?: Partial<HostDefinition["names"]>;
  /**
   * The deployments of this product, by name (ADR 0450): at least one, usually `staging` and
   * `live`. Each is its own host (its own Workers, database, deployment state and secrets) with
   * its own addresses, deployed into one Cloudflare account side by side by
   * `cos deploy --env <name>`. Absent: one deployment, named as without environments.
   */
  environments?: Record<string, ClientEnvironment>;
  /** Gatekeepers every environment installs, and their settings (ADR 0452). */
  gatekeepers?: GatekeeperSettings;
  /**
   * A location hint for the host's R2 buckets (ADR 0580), e.g. `oc` (Oceania):
   * `cos deploy` sends it when the host is first installed and they are created. A preference
   * Cloudflare follows where it can, not a guarantee; KV, queues and Vectorize take none. A host
   * that exists is never moved by changing it. Absent: no hint.
   */
  location?: LocationHint;
}

/**
 * One environment of a client product (ADR 0450). Its names derive from the product's id and the
 * environment's name (`<id>-staging-app`, the `<id>-staging` database, `<id>-staging-…`
 * resources), except `live`, which keeps the names a product without environments has
 * (`<id>-app`), so nothing already deployed is renamed. Every name can be overridden.
 */
export interface ClientEnvironment {
  /**
   * Whether real customers and real money use it. Default true; an environment marked false
   * (staging) may use test settings a live one may not, such as the fake payment provider.
   * The environment named `live` is always live.
   */
  live?: boolean;
  /** The host's own hostname: the staff admin's address. Absent: workers.dev. */
  hostname?: string;
  /** Gatekeepers installed here and their settings, over the product's own (ADR 0452). */
  gatekeepers?: GatekeeperSettings;
  /** The web app in this environment: its hostname (else workers.dev) and its Worker's name. */
  web?: { hostname?: string; worker?: string };
  /**
   * The mobile app's build for this environment: its URL scheme, when it differs from the
   * product's (a staging build of the app installed beside the live one), for staff sign-in's
   * redirect (`<scheme>://staff-sign-in`, NATIVE_REDIRECT_URIS on the host).
   */
  mobile?: {
    scheme?: string;
    /**
     * What this environment's app changes of `mobile.app` (stage 63): a staging app installs beside
     * the live one with its own name and store ids, and may have its own icon, splash and listing.
     */
    app?: MobileAppOverride;
  };
  /** The host's names here, when they are not the derived ones. */
  names?: Partial<HostDefinition["names"]>;
  /** The location hint here, over the product's (ADR 0580); `"none"` for no hint. */
  location?: LocationHint | "none";
}

/**
 * A mobile app's identity in the phone app stores (stage 63, ADR 0900). Paths are from the root of
 * the client repo. The store ids never change once the app is published: `cos app check` and
 * `cos app record` refuse one that differs from a build already recorded.
 */
export interface MobileApp {
  /** The name under the icon, at most 30 characters. */
  name: string;
  /** The version people see (x.y.z), bumped by a pull request. */
  version: string;
  /** The iPhone app's bundle identifier and the Android app's package name, reverse-domain. */
  ids: { ios: string; android: string };
  /** A 1024 by 1024 PNG with no transparency. */
  icon: string;
  /** The launch screen: a PNG and the colour around it. */
  splash: { image: string; background: string };
  /** The app's brand (`#rrggbb`): the text colour must be readable on the background. */
  colours: { primary: string; background: string; text: string };
  /**
   * Whether the app is light or dark until the business chooses (Settings, General), for a product
   * with a `theme`, whose brand has both looks. Left out: light. `colours` alone have one look.
   */
  mode?: "light" | "dark";
  /**
   * The app can take the business's alerts (stage 148, ADR 2080): built with the phone's own
   * notifications, which the iPhone app's id needs switched on at Apple. `firebase` is the path
   * from the root to the Android app's `google-services.json`; without it alerts reach iPhones
   * only. Left out: no alerts, and the app never asks.
   */
  alerts?: { firebase?: string };
  /**
   * The app opens the business's doors (stage 190, ADR 2503): built so that it can ask where the
   * phone is, once for each press of "Open the door". Left out: it never asks, and doors open by a
   * card or a code.
   */
  doors?: boolean;
  /** The store listing's folder: one folder per locale (`en-AU/`), see `cos app check`. */
  listing: string;
  /**
   * What goes through the stores' own payment: nothing, the only value accepted. What is used in
   * person may be paid for by card in the app (ADR 2310), which a business turns on or off itself.
   */
  purchases: "none";
}

/** What one environment's app changes of the product's `mobile.app`. */
export type MobileAppOverride = Partial<
  Pick<MobileApp, "name" | "ids" | "icon" | "splash" | "listing">
>;

/**
 * The TV app (stage 83 step 6): a WebView shell on an Android TV or a Google TV, sideloaded over
 * ADB, never published to a store. It loads `https://<desk hostname>/screen`, where the screen
 * pairs by a code and then shows what it is set to (ADR 1032). The desk hostname is `desk.` before
 * the environment's own hostname (as `cos deploy` makes it on a custom domain), or `desk` here
 * when the host's desk is elsewhere (a client of the shared host: `<id>-desk.<domain>`).
 */
export interface ClientTv {
  /** Its folder (`apps/tv-android`). */
  dir: string;
  /** The name under its banner on the TV, at most 30 characters. Default: the product's label. */
  name?: string;
  /**
   * The Android package name, reverse-domain. Never change it once a TV has the app: another id is
   * another app beside it, paired again.
   */
  ids: { android: string };
  /** The desk hostname, for a product that declares no environments. */
  desk?: string;
  /**
   * What each environment's TV app changes: a staging TV app installs beside the live one with
   * its own name and id, and loads that environment's desk.
   */
  environments?: Record<string, { name?: string; ids?: { android: string }; desk?: string }>;
}

/** The TV app's build for one environment: what `tv.properties` and `cos app check` read. */
export interface TvBuild {
  /** The environment it shows; `live` for a product that declares none. */
  environment: string;
  name: string;
  ids: { android: string };
  /** `https://<desk hostname>/screen`, or null when product.ts gives no hostname to derive it. */
  url: string | null;
}

/** A hostname: labels of letters, digits and hyphens, at least two. */
const HOSTNAME =
  /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

/**
 * The TV app's build for an environment (stage 83 step 6). `environment` is required when
 * product.ts declares environments, and refused when it declares none, as `appBuild` does.
 * Throws when the product has no TV app.
 */
export function tvBuild(product: ClientProductDefinition, environment?: string): TvBuild {
  const tv = product.tv;
  if (!tv) throw new Error(`product ${product.id} has no TV app`);
  const envs = environmentNames(product);
  if (envs.length && (!environment || !envs.includes(environment))) {
    throw new Error(
      `product ${product.id}: name the TV app's environment (${envs.join(", ")}), as COS_ENV or --env${environment ? `; it has no ${environment}` : ""}`,
    );
  }
  if (!envs.length && environment && environment !== LIVE_ENVIRONMENT) {
    throw new Error(
      `product ${product.id} declares no environments, so there is no ${environment}`,
    );
  }
  const own = envs.length ? tv.environments?.[environment as string] : undefined;
  const hostname = envs.length
    ? product.environments?.[environment as string]?.hostname
    : undefined;
  const desk = (envs.length ? own?.desk : tv.desk) ?? (hostname ? `desk.${hostname}` : null);
  return {
    environment: envs.length ? (environment as string) : LIVE_ENVIRONMENT,
    name: own?.name ?? tv.name ?? product.label,
    ids: own?.ids ?? tv.ids,
    url: desk ? `https://${desk}/screen` : null,
  };
}

/** The first problem with the TV app's entry, or null (checked by defineClientProduct). */
function tvProblem(definition: ClientProductDefinition): string | null {
  const tv = definition.tv;
  if (!tv) return null;
  if (!tv.dir?.trim() || tv.dir.startsWith("/") || tv.dir.split("/").includes("..")) {
    return "tv.dir is the TV app's folder in the repo (apps/tv-android)";
  }
  const envs = environmentNames(definition);
  if (envs.length && tv.desk !== undefined) {
    return "tv.desk is for a product without environments: give environments.<name>.desk in tv instead";
  }
  for (const env of Object.keys(tv.environments ?? {})) {
    if (!envs.includes(env)) {
      return envs.length
        ? `tv.environments.${env} is not one of product.ts's environments (${envs.join(", ")})`
        : `tv.environments.${env}: product.ts declares no environments`;
    }
  }
  const seen = new Map<string, string>();
  for (const env of envs.length ? envs : [undefined]) {
    const where = env ? `environment ${env}` : "the TV app";
    const build = tvBuild(definition, env);
    if (!build.name.trim() || build.name.length > APP_NAME_MAX) {
      return `${where}: the TV app's name must be 1 to ${APP_NAME_MAX} characters`;
    }
    if (!ANDROID_ID.test(build.ids?.android ?? "")) {
      return `${where}: the TV app's id ${JSON.stringify(build.ids?.android)} is not reverse-domain with letters, digits and underscores (com.example.tv)`;
    }
    const desk = env ? tv.environments?.[env]?.desk : tv.desk;
    if (desk !== undefined && !HOSTNAME.test(desk)) {
      return `${where}: the TV app's desk ${JSON.stringify(desk)} is not a hostname (desk.example.com)`;
    }
    // Each environment's TV app installs beside the others, and is not the phone app.
    const other = seen.get(build.ids.android);
    if (other) return `${other} and ${where} have the same TV app id ${build.ids.android}`;
    seen.set(build.ids.android, where);
    const phone = definition.mobile?.app ? appBuild(definition, env).store?.ids.android : undefined;
    if (phone === build.ids.android) {
      return `${where}: the TV app's id ${phone} is the phone app's: give the TV app its own (${phone}.tv)`;
    }
  }
  return null;
}

/** One build of the mobile app, for one environment: what its app config and its checks read. */
export interface AppBuild {
  /** The environment it talks to; `live` for a product that declares none. */
  environment: string;
  name: string;
  /** The app framework's project slug: the product's id, `<id>-<env>` outside live. */
  slug: string;
  scheme: string;
  version: string;
  /** `https://<the environment's hostname>`, or null when product.ts gives it none. */
  hostUrl: string | null;
  /** The web app's account page (`https://<web hostname>/account`), or null. */
  websiteUrl: string | null;
  /** The store identity, from `mobile.app` with the environment's changes; null without it. */
  store: Omit<MobileApp, "name" | "version"> | null;
}

/** An iPhone bundle identifier: reverse-domain, letters, digits and hyphens. */
const IOS_ID = /^[A-Za-z][A-Za-z0-9-]*(\.[A-Za-z][A-Za-z0-9-]*)+$/;
/** An Android package name: reverse-domain, letters, digits and underscores. */
const ANDROID_ID = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/;
const HEX_COLOUR = /^#[0-9a-fA-F]{6}$/;
const SCHEME = /^[a-z][a-z0-9+.-]*$/;
const APP_VERSION = /^\d+\.\d+\.\d+$/;
/** The stores' limit on the name under the icon. */
export const APP_NAME_MAX = 30;
/** The lowest contrast the text colour may have on the background (WCAG AA for body text). */
export const MIN_TEXT_CONTRAST = 4.5;

/** WCAG's contrast ratio of two `#rrggbb` colours, from 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * The mobile app's build for an environment (stage 63): its name, ids, scheme and host from
 * product.ts. `environment` is required when product.ts declares environments, and refused when
 * it declares none. Throws when the product has no mobile app.
 */
export function appBuild(product: ClientProductDefinition, environment?: string): AppBuild {
  if (!product.mobile) throw new Error(`product ${product.id} has no mobile app`);
  const envs = environmentNames(product);
  if (envs.length && (!environment || !envs.includes(environment))) {
    throw new Error(
      `product ${product.id}: name the app's environment (${envs.join(", ")}), as COS_ENV or --env${environment ? `; it has no ${environment}` : ""}`,
    );
  }
  if (!envs.length && environment && environment !== LIVE_ENVIRONMENT) {
    throw new Error(
      `product ${product.id} declares no environments, so there is no ${environment}`,
    );
  }
  const env = envs.length ? product.environments?.[environment as string] : undefined;
  const live = !envs.length || environment === LIVE_ENVIRONMENT;
  const app = product.mobile.app;
  const own = env?.mobile?.app;
  const web = clientWeb(product, envs.length ? environment : undefined);
  return {
    environment: envs.length ? (environment as string) : LIVE_ENVIRONMENT,
    name: own?.name ?? app?.name ?? product.label,
    slug: live ? product.id : `${product.id}-${environment}`,
    scheme: env?.mobile?.scheme ?? product.mobile.scheme ?? product.id,
    version: app?.version ?? "1.0.0",
    hostUrl: env?.hostname ? `https://${env.hostname}` : null,
    websiteUrl: web?.hostname ? `https://${web.hostname}/account` : null,
    store: app
      ? {
          ids: own?.ids ?? app.ids,
          icon: own?.icon ?? app.icon,
          splash: own?.splash ?? app.splash,
          colours: app.colours,
          listing: own?.listing ?? app.listing,
          purchases: app.purchases,
          ...(app.alerts ? { alerts: app.alerts } : {}),
          ...(app.doors ? { doors: true } : {}),
        }
      : null,
  };
}

/** The first problem with the mobile app's identity, or null (checked by defineClientProduct). */
function mobileAppProblem(definition: ClientProductDefinition): string | null {
  const app = definition.mobile?.app;
  const envs = environmentNames(definition);
  for (const env of envs) {
    if (definition.environments?.[env]?.mobile?.app && !app) {
      return `environments.${env}.mobile.app changes mobile.app, which product.ts does not give`;
    }
  }
  if (!app) return null;
  if (!app.name?.trim() || app.name.length > APP_NAME_MAX) {
    return `mobile.app.name must be 1 to ${APP_NAME_MAX} characters`;
  }
  if (!APP_VERSION.test(app.version ?? "")) return "mobile.app.version must be x.y.z (digits only)";
  if (app.purchases !== "none") {
    return 'mobile.app.purchases must be "none": nothing goes through the stores\' own payment (ADR 2310); what is used online is bought on the website';
  }
  for (const key of ["primary", "background", "text"] as const) {
    if (!HEX_COLOUR.test(app.colours?.[key] ?? "")) {
      return `mobile.app.colours.${key} must be a colour as #rrggbb`;
    }
  }
  if (app.mode !== undefined && app.mode !== "light" && app.mode !== "dark") {
    return 'mobile.app.mode must be "light" or "dark"';
  }
  if (app.mode !== undefined && !definition.theme) {
    return "mobile.app.mode chooses between a theme's two looks, and product.ts names no theme";
  }
  const ratio = contrastRatio(app.colours.text, app.colours.background);
  if (ratio < MIN_TEXT_CONTRAST) {
    return `mobile.app.colours.text is not readable on the background: contrast ${ratio.toFixed(2)}, at least ${MIN_TEXT_CONTRAST} is needed`;
  }
  const builds = (envs.length ? envs : [undefined]).map((env) => ({
    where: env ? `environment ${env}` : "the app",
    build: appBuild(definition, env),
  }));
  const seen = { ios: new Map<string, string>(), android: new Map<string, string>() };
  const schemes = new Map<string, string>();
  for (const { where, build } of builds) {
    const store = build.store as NonNullable<AppBuild["store"]>;
    if (!store.icon?.trim() || !store.splash?.image?.trim() || !store.listing?.trim()) {
      return `${where}: mobile.app needs icon, splash.image and listing (paths in the repo)`;
    }
    if (!HEX_COLOUR.test(store.splash.background ?? "")) {
      return `${where}: mobile.app.splash.background must be a colour as #rrggbb`;
    }
    if (build.name.length > APP_NAME_MAX) {
      return `${where}: the app's name must be at most ${APP_NAME_MAX} characters`;
    }
    if (!IOS_ID.test(store.ids?.ios ?? "")) {
      return `${where}: the iPhone app's id ${JSON.stringify(store.ids?.ios)} is not reverse-domain (com.example.app)`;
    }
    if (!ANDROID_ID.test(store.ids?.android ?? "")) {
      return `${where}: the Android app's id ${JSON.stringify(store.ids?.android)} is not reverse-domain with letters, digits and underscores (com.example.app)`;
    }
    if (!SCHEME.test(build.scheme))
      return `${where}: the app's scheme ${build.scheme} is not a URL scheme`;
    // Each environment's app installs beside the others: its own ids and its own scheme.
    for (const platform of ["ios", "android"] as const) {
      const other = seen[platform].get(store.ids[platform]);
      if (other) return `${other} and ${where} have the same ${platform} id ${store.ids[platform]}`;
      seen[platform].set(store.ids[platform], where);
    }
    const other = schemes.get(build.scheme);
    if (other) return `${other} and ${where} have the same scheme ${build.scheme}`;
    schemes.set(build.scheme, where);
  }
  return null;
}

/** The location hint a first install of an environment (or the product) is created with. */
export function clientLocation(
  product: ClientProductDefinition,
  environment?: string,
): LocationHint | undefined {
  const own = environment ? product.environments?.[environment]?.location : undefined;
  if (own === "none") return undefined;
  return own ?? product.location;
}

/**
 * The gatekeepers a client host installs and their settings (ADR 0452), by the gatekeeper's
 * short name. Each takes only the settings that gatekeeper declares in its release (`cos deploy`
 * refuses any other); secrets are never here: a person sets them as Worker secrets, and
 * `cos deploy` says which are missing. `{}` installs a gatekeeper with its defaults.
 */
export interface GatekeeperSettings {
  /** Outbound email through Amazon SES (packages/gatekeeper-email-send, stage 71). */
  "email-send"?: {
    /** Domains mail may be sent from, comma separated (`gym.example`). */
    ALLOWED_SENDER_DOMAINS?: string;
    /** The org's own domains, comma separated: mail to them is internal. */
    INTERNAL_DOMAINS?: string;
    /**
     * Limits for a Cloudflare deploy's mail binding. The gatekeeper has sent through SES since
     * stage 71 and has no such binding; stage 97 deletes this with the Cloudflare deploy.
     */
    sendEmail?: {
      allowedSenderAddresses?: string[];
      destinationAddress?: string;
      allowedDestinationAddresses?: string[];
    };
  };
  /** Payments (packages/gatekeeper-payments). Its webhook address, BASE_URL, is derived. */
  payments?: {
    /** A Stripe Connect account to act for (`acct_…`), if any. */
    STRIPE_ACCOUNT?: string;
    /** The fake provider instead of Stripe: only in an environment marked `live: false`. */
    PAYMENTS_FAKE_PROVIDER?: boolean;
  };
  /**
   * Text messages (packages/gatekeeper-text, ADR 0672), through the business's own text provider
   * account. Its webhook address, BASE_URL, is derived; the provider's keys are Worker secrets.
   */
  text?: {
    /** The provider module texts go through; `fake` only in an environment marked `live: false`. */
    TEXT_PROVIDER?: string;
    /** The business's own sender number, in international form (`+61…`). */
    TEXT_SENDER_NUMBER?: string;
  };
  /**
   * Alerts to phones (packages/gatekeeper-push, ADR 2080), with the business's own Apple and
   * Google keys. The keys are secrets of the connections process, set by a person, never here.
   */
  push?: {
    /** `direct` for Apple and Google; `fake` only in an environment marked `live: false`. */
    PUSH_PROVIDER?: string;
  };
  /**
   * The business's own doors (packages/gatekeeper-doors, ADR 2500), with its own key to its lock
   * company. The key is a secret of the connections process, set by a person, never here.
   */
  doors?: {
    /** The lock company's module; `fake` only in an environment marked `live: false`. */
    DOORS_PROVIDER?: string;
  };
}

/** Whether `settings` turn on a fake provider (payments', texts', alerts' or doors'), which a live host may not. */
export function turnsOnFakeProvider(settings: GatekeeperSettings): string | null {
  if (settings.payments?.PAYMENTS_FAKE_PROVIDER === true) return "the fake payment provider";
  if (settings.text?.TEXT_PROVIDER === "fake") return "the fake text provider";
  if (settings.push?.PUSH_PROVIDER === "fake") return "the fake alerts provider";
  if (settings.doors?.DOORS_PROVIDER === "fake") return "the made-up doors";
  return null;
}

/** Whether an environment of `product` (or the product without environments) is live. */
export function isLiveEnvironment(product: ClientProductDefinition, environment?: string): boolean {
  if (environment === undefined || environment === LIVE_ENVIRONMENT) return true;
  return product.environments?.[environment]?.live !== false;
}

/** The gatekeepers and settings a deploy of `environment` applies: the product's, then its own. */
export function gatekeeperSettings(
  product: ClientProductDefinition,
  environment?: string,
): GatekeeperSettings {
  const base = product.gatekeepers ?? {};
  const own = (environment ? product.environments?.[environment]?.gatekeepers : undefined) ?? {};
  const out: Record<string, Record<string, unknown>> = {};
  for (const name of new Set([...Object.keys(base), ...Object.keys(own)])) {
    out[name] = {
      ...(base as Record<string, Record<string, unknown>>)[name],
      ...(own as Record<string, Record<string, unknown>>)[name],
    };
  }
  return out as GatekeeperSettings;
}

/** The environment that keeps a product's undecorated names (`<id>-app`). */
export const LIVE_ENVIRONMENT = "live";

/** The names of a product's environments, sorted; empty when it declares none. */
export function environmentNames(product: ClientProductDefinition): string[] {
  return Object.keys(product.environments ?? {}).sort();
}

/**
 * The names a client product's host is deployed with: derived from its id (and, for an
 * environment other than `live`, the environment's name), or as it says.
 */
export function clientNames(
  product: ClientProductDefinition,
  environment?: string,
): HostDefinition["names"] {
  if (environment === undefined || environment === LIVE_ENVIRONMENT) {
    return {
      app: `${product.id}-app`,
      runner: `${product.id}-runner`,
      gatekeeperPrefix: `${product.id}-gatekeeper-`,
      database: product.id,
      resourcePrefix: `${product.id}-`,
      ...product.names,
      ...(environment ? product.environments?.[environment]?.names : {}),
    };
  }
  const base = `${product.id}-${environment}`;
  return {
    app: `${base}-app`,
    runner: `${base}-runner`,
    gatekeeperPrefix: `${base}-gatekeeper-`,
    database: base,
    resourcePrefix: `${base}-`,
    ...product.environments?.[environment]?.names,
  };
}

/**
 * The web app's Worker name and hostname in an environment: as the environment says, else the
 * product's `web` for `live` (or no environment), else `<web.worker>-<environment>`.
 */
export function clientWeb(
  product: ClientProductDefinition,
  environment?: string,
): { worker: string; hostname?: string } | null {
  if (!product.web) return null;
  const env = environment ? product.environments?.[environment] : undefined;
  const live = environment === undefined || environment === LIVE_ENVIRONMENT;
  const worker =
    env?.web?.worker ?? (live ? product.web.worker : `${product.web.worker}-${environment}`);
  const hostname = env?.web?.hostname ?? (live ? product.web.hostname : undefined);
  return { worker, ...(hostname ? { hostname } : {}) };
}

/**
 * The deployed name of each of a release's Worker and resource names, for a client product: the
 * release's product's names replaced by the client's (`crm-app` → `gym-app`, the `crm` database →
 * `gym`). Only names that differ are listed, and no Durable Object class. What the deployment
 * state's `workerNames` and `resourceNames` hold (ADR 0193).
 */
export function clientNameMaps(
  release: HostDefinition,
  client: HostDefinition["names"],
  manifest: { workers: { name: string }[]; resources: { name: string; type?: string }[] },
): { workers: Record<string, string>; resources: Record<string, string> } {
  const rename = (name: string): string => {
    const r = release.names;
    if (name === r.app) return client.app;
    if (name === r.runner) return client.runner;
    if (name === r.database) return client.database;
    if (name.startsWith(r.gatekeeperPrefix)) {
      return `${client.gatekeeperPrefix}${name.slice(r.gatekeeperPrefix.length)}`;
    }
    if (name.startsWith(r.resourcePrefix)) {
      return `${client.resourcePrefix}${name.slice(r.resourcePrefix.length)}`;
    }
    return name;
  };
  const map = (names: string[]) =>
    Object.fromEntries(
      names.map((name) => [name, rename(name)] as const).filter(([from, to]) => from !== to),
    );
  return {
    workers: map(manifest.workers.map((w) => w.name)),
    // A Durable Object class (`<worker>:<Class>` in the manifest) is not a named resource of the
    // account: it belongs to its Worker, which the workers map renames. Listing it here made the
    // installer refuse the names (`--names`), so no client product could be installed.
    resources: map(
      manifest.resources.filter((r) => r.type !== "durable_object").map((r) => r.name),
    ),
  };
}

/**
 * The variable that holds the client's own name (`cos deploy` sets it on the app and the runner;
 * on a host of many clients it is the client setting). Every surface that shows the product's
 * name reads it through `productName`. Renamed by stage 81 step 3 (ADR 1002).
 */
export const CLIENT_NAME_VAR = "COS_CLIENT_NAME";

/** Its name before stage 81 step 3, still read (and written by `cos deploy`) for one release. */
export const RENAMED_CLIENT_NAME_VAR = "COS_PRODUCT_LABEL";

/** An environment's client name: `COS_CLIENT_NAME`, else its old name, trimmed; null when unset. */
export function clientNameOf(env: object): string | null {
  const vars = env as Record<string, unknown>;
  for (const name of [CLIENT_NAME_VAR, RENAMED_CLIENT_NAME_VAR]) {
    const value = vars[name];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

let deployedLabel: string | null = null;

/** Called once per isolate by a Worker's entry, with its client name (unset: none). */
export function setProductLabel(value: string | null | undefined): void {
  deployedLabel = typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * On a host of many clients (stage 66 step 9): the label of the client the code now runs for, from
 * its environment's `COS_CLIENT_NAME` (its own setting, else the deployment's), or null outside
 * any client's scope. Given once at load by a host Worker that serves many clients.
 */
let clientLabel: (() => string | null | undefined) | null = null;

/** Gives `productName` the current client's label (a many-client host's Workers, at load). */
export function setClientLabelSource(source: (() => string | null | undefined) | null): void {
  clientLabel = source;
}

/**
 * The product's name as people read it: on a host of many clients the current client's label;
 * else the deployment's label when one is set; else the build's. Never another client's: the
 * client's label is read from the scope the code runs in, and outside every client's scope it is
 * the deployment's.
 */
export function productName(product: Pick<HostDefinition, "strings">): string {
  const own = clientLabel?.();
  if (typeof own === "string" && own.trim()) return own.trim();
  return deployedLabel ?? product.strings.name;
}

const VERSION = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

/** Checks a client repo's product and returns it. Throws on the first problem. */
export function defineClientProduct(definition: ClientProductDefinition): ClientProductDefinition {
  const fail = (what: string): never => {
    throw new Error(`product ${JSON.stringify(definition.id)}: ${what}`);
  };
  if (!NAME.test(definition.id)) fail("id must be lowercase letters, digits and single hyphens");
  if (!definition.label.trim()) fail("label is empty");
  if (!VERSION.test(definition.platform.version)) fail("platform.version must be x.y.z");
  if (!NAME.test(definition.platform.release)) fail("platform.release must be a product id");
  if (!/^[\w.-]+\/[\w.-]+$/.test(definition.platform.repository)) {
    fail("platform.repository must be owner/repo");
  }
  for (const pack of definition.packs) if (!NAME.test(pack)) fail(`pack ${pack} is not an id`);
  if (new Set(definition.packs).size !== definition.packs.length) fail("a pack is listed twice");
  if (definition.web && !NAME.test(definition.web.worker)) fail("web.worker must be a Worker name");
  if (
    definition.theme !== undefined &&
    !(PRODUCT_THEMES as readonly string[]).includes(definition.theme)
  ) {
    fail(`theme is a product theme (${PRODUCT_THEMES.join(", ")}), never a client's own brand`);
  }
  if (definition.glossary !== undefined) {
    // Its shape only: cos deploy holds it to the platform's terms.
    const glossary: unknown = definition.glossary;
    if (typeof glossary !== "object" || glossary === null || Array.isArray(glossary)) {
      fail("glossary is a map of terms, each with its words for one and for other");
    }
    for (const [term, forms] of Object.entries(glossary as Record<string, unknown>)) {
      const words = forms as { one?: unknown; other?: unknown } | null;
      if (typeof words?.one !== "string" || typeof words.other !== "string") {
        fail(`glossary.${term} needs its words for one and for other`);
      }
    }
  }
  if (definition.build !== undefined && typeof definition.build !== "boolean") {
    fail("build is true or false");
  }
  if (definition.menu !== undefined) {
    // Its shape only: cos deploy holds it to the release's packs and the own extensions.
    const { places, menus } = definition.menu as Partial<ClientMenu>;
    if (!Array.isArray(places) || places.length === 0) fail("menu.places has at least one place");
    if (typeof menus !== "object" || menus === null || Array.isArray(menus)) {
      fail("menu.menus gives each role its places");
    }
  }
  const seenRoles = new Set<string>();
  for (const entry of definition.mobile?.roles ?? []) {
    const { role, grants } = mobileRole(entry);
    const [pack, local] = role.split(".");
    if (!pack || !local || role.split(".").length !== 2) {
      fail(`mobile.roles: ${role} is not <pack>.<role>`);
    }
    if (!definition.packs.includes(pack as string)) {
      fail(`mobile.roles: ${role} is a role of ${pack}, which packs does not list`);
    }
    if (seenRoles.has(role)) fail(`mobile.roles: ${role} is listed twice`);
    seenRoles.add(role);
    for (const grant of grants) {
      const [grantPack, name] = grant.split(":");
      if (!grantPack || !name || grant.split(":").length !== 2) {
        fail(`mobile.roles: ${role}'s grant ${grant} is not <pack>:<permission>`);
      }
      if (!definition.packs.includes(grantPack as string)) {
        fail(
          `mobile.roles: ${role}'s grant ${grant} is of ${grantPack}, which packs does not list`,
        );
      }
    }
  }
  const names = clientNames(definition);
  for (const key of ["app", "runner", "database"] as const) {
    if (!NAME.test(names[key])) fail(`names.${key} must be lowercase letters, digits and hyphens`);
  }
  for (const key of ["gatekeeperPrefix", "resourcePrefix"] as const) {
    if (!PREFIX.test(names[key])) fail(`names.${key} must end with a hyphen`);
  }
  if (names.app === names.runner) fail("names.app and names.runner are the same");
  if (definition.web && [names.app, names.runner].includes(definition.web.worker)) {
    fail("web.worker is one of the host's Workers");
  }
  const hints = Object.keys(LOCATION_HINTS).join(", ");
  if (definition.location !== undefined && !isLocationHint(definition.location)) {
    fail(`location is a location hint (${hints})`);
  }
  for (const [env, settings] of Object.entries(definition.environments ?? {})) {
    if (
      settings.location !== undefined &&
      settings.location !== "none" &&
      !isLocationHint(settings.location)
    ) {
      fail(`environments.${env}.location is none or a location hint (${hints})`);
    }
  }
  const appProblem = mobileAppProblem(definition) ?? tvProblem(definition);
  if (appProblem) fail(appProblem);
  if (definition.environments?.[LIVE_ENVIRONMENT]?.live === false) {
    fail("the live environment cannot be marked live: false");
  }
  const deployments = environmentNames(definition);
  for (const env of deployments.length ? deployments : [undefined]) {
    const fake = turnsOnFakeProvider(gatekeeperSettings(definition, env));
    if (fake && isLiveEnvironment(definition, env)) {
      fail(
        `${env ? `environment ${env}` : "the product"} is live and turns on ${fake}: only an environment marked live: false may`,
      );
    }
  }
  if (definition.environments) {
    const envs = environmentNames(definition);
    if (!envs.length) fail("environments is empty: leave it out for one deployment");
    const taken = new Map<string, string>();
    for (const env of envs) {
      if (!NAME.test(env)) fail(`environment ${env} must be lowercase letters, digits and hyphens`);
      const n = clientNames(definition, env);
      for (const key of ["app", "runner", "database"] as const) {
        if (!NAME.test(n[key])) fail(`environments.${env}.names.${key} is not a name`);
      }
      for (const key of ["gatekeeperPrefix", "resourcePrefix"] as const) {
        if (!PREFIX.test(n[key])) fail(`environments.${env}.names.${key} must end with a hyphen`);
      }
      const web = clientWeb(definition, env);
      if (web && !NAME.test(web.worker))
        fail(`environments.${env}.web.worker is not a Worker name`);
      // Two environments in one account never share a Worker, a database or a prefix.
      for (const name of [
        n.app,
        n.runner,
        n.database,
        n.resourcePrefix,
        n.gatekeeperPrefix,
        web?.worker,
      ]) {
        if (!name) continue;
        const other = taken.get(name);
        if (other) fail(`environments ${other} and ${env} both use the name ${name}`);
        taken.set(name, env);
      }
    }
  }
  return definition;
}

/**
 * The prefix packages use for Workers and resources in their own configuration (wrangler.jsonc,
 * deploy-inputs.json) and in local development: `cos-app`, the database `cos`. It belongs to the
 * platform. A release replaces it with the product's names (`deployedName`).
 */
export const LOCAL_PREFIX = "cos";

/**
 * The name a Worker or resource has in a deployment of `product`, from the name a package gives
 * it. Names that do not start with the platform's prefix are left alone.
 */
export function deployedName(product: HostDefinition, localName: string): string {
  if (localName === LOCAL_PREFIX) return product.names.database;
  if (!localName.startsWith(`${LOCAL_PREFIX}-`)) return localName;
  const rest = localName.slice(LOCAL_PREFIX.length + 1);
  if (rest === "app") return product.names.app;
  if (rest === "runner") return product.names.runner;
  if (rest.startsWith("gatekeeper-")) {
    return `${product.names.gatekeeperPrefix}${rest.slice("gatekeeper-".length)}`;
  }
  return `${product.names.resourcePrefix}${rest}`;
}

/** `deployedName` over a comma-separated list of names (a var that lists Workers). */
export function deployedNameList(product: HostDefinition, list: string): string {
  return list
    .split(",")
    .map((name) => deployedName(product, name.trim()))
    .join(",");
}

/** What a product's release files start with: `composable-os-<product>-<version>.tar.gz`. */
export function releaseFilePrefix(productId: string): string {
  return `composable-os-${productId}`;
}
