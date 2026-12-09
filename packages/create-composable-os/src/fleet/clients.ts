// The operator's commands for a host of many clients (stage 66 step 7, ADR 0618): `cos client
// add`, `pause`, `resume`, `list`, `secret set|remove`, `export`, `import` and `remove`. Each runs
// over the registry (a `D1Database`: D1's REST API from `cos`, Node's SQLite in the tests) and the
// operator's Worker (`Operator`), so the same code is what the tests drive.
//
// Every command that changes more than one thing records where it has got to in
// `registry_operations` (registry migration 0795), and a second run of the same command for the
// same client reads it and carries on: see each command's "crash and re-run" note. Every command
// that removes or overwrites asks for the client's id to be typed (or `--yes`), and `--dry-run`
// says what it would do and does nothing.
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import type { Migration, MigrationLevel } from "@composable-os/db";
import {
  type ClientId,
  type ClientStatus,
  canonicalHostname,
  clientPacks as clientPacksOf,
  clientStamp,
  isUnder,
  registrableDomain,
  validateClientId,
} from "@composable-os/db/registry";
import {
  importedSecretProblem,
  isDerivedSecretName,
  isGivenSecretName,
  removeClientSecret,
  sealingPublicKey,
  writeClientSecret,
  writeImportedSecret,
} from "@composable-os/db/registry-sealing";
import {
  addSenderDomain,
  listSenderDomains,
  removeSenderDomain,
  unverifySenderDomain,
  verifySenderDomain,
} from "@composable-os/db/registry-senders";
import {
  addClientRows,
  addHostname,
  beginOperation,
  finishOperation,
  hostnamesTaken,
  listClients,
  listHostnames,
  type NewClient,
  newClientProblems,
  promoteHostname,
  readClient,
  recordCustomHostnameId,
  recordSchemaVersion,
  removeClientRows,
  removeHostname,
  saveOperation,
  setClientStatus,
  unfinishedOperation,
  unfinishedOperations,
  verifyHostname,
  wasRemoved,
} from "@composable-os/db/registry-writes";
import type { ExportPart } from "@composable-os/db/sql-export";
import {
  flagsProblem,
  transferPathProblem,
  transferSizeProblem,
  type WorkspaceFlags,
} from "@composable-os/db/workspace-transfer";
import { type KitProduct, kitProductLookup } from "@composable-os/products";
import { type FleetState, fleetClientTarget, isSaasNotEnabled } from "@composable-os/release";
import type { Io } from "../io.ts";
import {
  clientTxtName,
  clientTxtValue,
  type FleetEdge,
  NotOursError,
  ownDomainWorker,
  recordsFor,
  saasStep,
  type TxtLookup,
} from "./hostnames.ts";
import type { Operator } from "./operator-client.ts";

export class FleetError extends Error {}

export interface FleetContext {
  registry: D1Database;
  /**
   * The fleet's database (stage 67 step 11): `"postgres"` when the registry is the database's
   * `registry` schema and each client a schema, reached by `cos` with the fleet's connection string
   * (`COS_FLEET_DATABASE_URL`). Absent: D1, over the REST API. The operator's Worker answers the
   * same actions either way; what differs here is removal (the schema and the rows go in one
   * transaction), the views after an import (the reconciler's, step 7) and the update (no bookmark:
   * the provider's backup, and a failed client is left as it was while the others go on).
   */
  database?: "postgres";
  operator: Operator;
  fleet: FleetState;
  /** The installed release's core migrations: what a client's database is migrated with. */
  migrations: Migration[];
  /**
   * The installed release's packs and what each requires (its client kit): a new client's
   * `COS_PACKS` is checked against it. Absent or null: only presence and `*` are checked.
   */
  packs?: PackCatalogue | null;
  io: Io;
  yes: boolean;
  dryRun: boolean;
  now?: () => Date;
  /**
   * Reads a Stream video's creator (Stream's API, with the account's token): what an import checks
   * each video it names against. Absent: they are not checked, and play only if already the
   * client's.
   */
  videos?: {
    /** The video's creator now: its stamp, null for none, undefined when there is no video. */
    creatorOf(uid: string): Promise<string | null | undefined>;
  };
  /**
   * Cloudflare's edge for the client's hostnames (stage 66 step 8, hostnames.ts): its staff and
   * desk hostnames attached to cos-app, its own domain a custom hostname routed to cos-front.
   * Absent (a fleet installed before step 8, whose zone is not known): the registry is written
   * and nothing is attached, which the command says.
   */
  edge?: FleetEdge;
  /**
   * Reads a name's TXT records (DNS over HTTPS from `cos`): how `cos client hostname verify`
   * reads the `_cos-client` record that says which client a domain is for. Absent: none found.
   */
  txt?: TxtLookup;
  /**
   * Waits until a hostname answers over HTTPS (`reachable` in hostnames.ts, from `cos`); absent
   * (`--no-wait`, or the tests): the command only says a new hostname may take minutes.
   */
  reach?: (hostname: string) => Promise<{ ok: boolean; seconds: number; last: string }>;
}

/** A refreshed registry is served within this long (packages/db `REGISTRY_REFRESH_MS`). */
const REFRESH_NOTE = "A running host serves the change within 10 seconds (its registry refresh).";

function idOf(id: string | undefined): ClientId {
  if (!id) throw new FleetError("Name the client: cos client <command> <id>");
  try {
    return validateClientId(id);
  } catch (error) {
    throw new FleetError((error as Error).message);
  }
}

/**
 * Asks the operator to type the client's id before a change that removes or overwrites; `--yes`
 * answers for them, and with no terminal and no `--yes` the command stops.
 */
export async function confirmFor(ctx: FleetContext, client: string, what: string): Promise<void> {
  if (ctx.yes) return;
  if (!ctx.io.interactive) {
    throw new FleetError(`${what}: pass --yes to confirm for ${client} (or --dry-run to see it)`);
  }
  const typed = await ctx.io.ask(`${what}. Type the client's id (${client}) to confirm`);
  if (typed !== client) throw new FleetError(`Not confirmed: nothing was changed for ${client}.`);
}

/** The schema version a level reports, or a failure that names the client. */
function versionOf(client: string, level: MigrationLevel): number {
  if (level.schemaVersion === null) {
    throw new FleetError(`${client}'s database reports no schema version after migrating`);
  }
  return level.schemaVersion;
}

/** The highest migration number of a list: the schema version a release's code expects. */
export function schemaVersionOf(migrations: Migration[]): number {
  let highest = 0;
  for (const m of migrations) {
    const n = Number.parseInt(m.name.slice(0, m.name.indexOf("_")), 10);
    if (Number.isFinite(n) && n > highest) highest = n;
  }
  return highest;
}

/**
 * Refuses a command that adds a client while an update is unfinished (review of #526, F-d): the
 * new client would be migrated to one release while the update moves the rest to another.
 */
async function refuseDuringUpdate(ctx: FleetContext, what: string): Promise<void> {
  const update = await unfinishedOperation<{ from: string; to: string }>(
    ctx.registry,
    "update",
    null,
  );
  if (update) {
    throw new FleetError(
      `Cannot ${what}: an update ${update.state.from} → ${update.state.to} started ${update.startedAt} has not finished. Run cos fleet upgrade again to finish or undo it first.`,
    );
  }
}

// --- add -------------------------------------------------------------------------------------------

export interface AddInput {
  id: string;
  tier?: "standard" | "bespoke";
  repository?: string;
  locationHint?: string;
  staffHostname?: string;
  webHostname?: string;
  /** A desk hostname on the fleet's domain: `<id>-desk.<domain>` (`--desk`), or this one. */
  desk?: boolean;
  deskHostname?: string;
  /**
   * Its builder's preview hostname (stage 87 step 2, ADR 1091): `<id>-preview.<domain>` unless
   * named. Every client gets one: Build shows the business's app on its draft's copy there.
   */
  previewHostname?: string;
  settings?: Record<string, string>;
  /** For `import`: added as an imported deployment (migration 0793). */
  imported?: boolean;
}

/**
 * A domain in the registry's one form: an IDN as punycode, lowercase, no trailing dot (the form
 * `canonicalHostname` holds hostnames in), or null when it is not a hostname.
 */
export function canonicalDomain(domain: string): string | null {
  let ascii: string;
  try {
    ascii = new URL(`http://${domain.trim()}/`).hostname;
  } catch {
    return null;
  }
  return canonicalHostname(ascii);
}

/** The registrable domain of a hostname (packages/db's, also what cos-front refuses under). */
export { registrableDomain };

/** Whether a hostname is on the fleet's own domain (where `cos` attaches it to cos-app). */
export function onFleetDomain(fleet: FleetState, hostname: string): boolean {
  const domain = canonicalDomain(fleet.domain) ?? fleet.domain;
  return hostname.endsWith(`.${domain}`);
}

/**
 * Whether a client's hostname is on the client's own domain: its web hostname, and since stage 67
 * step 13 a staff or desk hostname off the fleet's domain. Each is a Cloudflare for SaaS custom
 * hostname, added unverified, its DNS records printed, served once `cos client hostname verify`
 * finds it proved and named by the client's TXT.
 */
export function onOwnDomain(fleet: FleetState, h: { hostname: string; surface: string }): boolean {
  return h.surface === "web" || !onFleetDomain(fleet, h.hostname);
}

/**
 * The registrable domain of a client's staff hostname on its own domain, or null: where its desk
 * hostname on its own domain must be too.
 */
export function ownStaffDomain(
  fleet: FleetState,
  hostnames: readonly { hostname: string; surface: string }[],
): string | null {
  const own = hostnames.find((h) => h.surface === "staff" && !onFleetDomain(fleet, h.hostname));
  return own ? registrableDomain(own.hostname) : null;
}

/**
 * The desk hostname that goes with a staff hostname on the client's own domain (`--desk`): its
 * first label replaced by `desk` (`admin.gym.example` gives `desk.gym.example`), where the
 * client's TV pairs.
 */
export function deskHostnameBeside(staff: string): string {
  return `desk.${staff.slice(staff.indexOf(".") + 1)}`;
}

/**
 * What is wrong with a hostname for this fleet on its surface, beyond the registry's own rules
 * (stage 66 step 8, ADR 0619; the owner's rule of 2026-11-27, ADR 0616 "Cookies"):
 * - a **web** hostname runs code the client controls, so it is on the client's own domain and
 *   never anywhere under the fleet domain's registrable domain, where a page could set cookies
 *   for the staff hostnames beside it (no Public Suffix listing is assumed: review of #526, S3);
 * - a **staff**, **desk** or **preview** hostname is served by cos-app (our code only), so it is on
 *   the fleet's own domain, where `cos` attaches it; or, a **staff** or **desk** hostname, on the
 *   client's own domain (stage 67 step 13, ADR 0619 amended 2026-12-09): a subdomain, never
 *   elsewhere under the fleet's registrable domain, and a desk hostname there only on the same
 *   domain as the client's staff hostname (`staffDomain`);
 * - none is the fleet's CNAME target `clients.<domain>`.
 */
export function hostnameProblem(
  fleet: FleetState,
  hostname: string,
  surface: "staff" | "web" | "desk" | "preview",
  own: { staffDomain?: string | null } = {},
): string | null {
  const domain = canonicalDomain(fleet.domain) ?? fleet.domain;
  const registrable = registrableDomain(domain);
  if (hostname === fleetClientTarget(domain)) {
    return `${hostname} is where clients' own domains point, no client's hostname`;
  }
  if (surface === "web") {
    if (isUnder(hostname, registrable)) {
      return `${hostname}: a client's web hostname is never on the fleet's domain (${registrable}), where its code could set the staff hostnames' cookies; use the client's own domain`;
    }
    // A custom hostname at a domain's apex needs a CNAME at the apex to validate and route, which
    // Cloudflare for SaaS supports only with apex proxying, "only certain customers have access to
    // this feature" (ADR 0619): a subdomain, and the bare domain redirected to it by the client.
    return registrableDomain(hostname) === hostname
      ? `${hostname} is a bare domain: use a subdomain (www.${hostname}), and redirect the bare domain to it in the client's own DNS`
      : null;
  }
  if (hostname.endsWith(`.${domain}`)) return null;
  if (surface === "preview" || isUnder(hostname, registrable)) {
    return `${hostname}: a client's ${surface} hostname is on the fleet's domain (${domain}), where cos attaches it${surface === "preview" ? "" : ", or on the client's own domain"}`;
  }
  // On the client's own domain: a subdomain, for the same reason as a web hostname (the CNAME).
  if (registrableDomain(hostname) === hostname) {
    return `${hostname} is a bare domain: use a subdomain (${surface === "staff" ? "admin" : "desk"}.${hostname})`;
  }
  if (surface === "desk") {
    if (!own.staffDomain) {
      return `${hostname}: a desk hostname on the client's own domain goes with its staff hostname there (--staff-hostname); without one it is on the fleet's domain (${domain})`;
    }
    if (registrableDomain(hostname) !== own.staffDomain) {
      return `${hostname}: a desk hostname is on the same domain as the client's staff hostname (${own.staffDomain})`;
    }
  }
  return null;
}

/** Every hostname problem of a client to add (`hostnameProblem`, one line each). */
export function fleetHostnameProblems(ctx: FleetContext, client: NewClient): string[] {
  const owned = client.hostnames.filter((h) => onOwnDomain(ctx.fleet, h));
  const own = owned.length ? ownDomainsProblem(ctx) : null;
  const staffDomain = ownStaffDomain(ctx.fleet, client.hostnames);
  const what = owned.every((h) => h.surface === "web")
    ? "a web hostname (the client's own domain)"
    : "a hostname on the client's own domain";
  return [
    ...client.hostnames
      .map((h) => hostnameProblem(ctx.fleet, h.hostname, h.surface, { staffDomain }))
      .filter((p): p is string => p !== null),
    ...(own ? [`${what}: ${own}`] : []),
  ];
}

/**
 * The packs the fleet's installed release carries and what each requires, from its client kit
 * (`packs.json`, and `contract/roles.json`'s `requires`, as `cos deploy` reads them).
 */
export interface PackCatalogue {
  carried: readonly string[];
  requires: Readonly<Record<string, readonly string[]>>;
  /**
   * Each carried pack's declared parts that switch (stage 78 step 5; `roles.json`'s `parts`), for
   * an addition's `<pack>:<part>` (stage 91 Part E). Absent: a kit from before them.
   */
  switchable?: Readonly<Record<string, readonly string[]>>;
  /**
   * The products the release carries, by id (its kit's `products.json`, stage 92 Part B): what a
   * client may name, read from the release and never from a catalogue compiled into `cos`.
   * Absent: a kit from before stage 81 step 4, which names none.
   */
  products?: Readonly<Record<string, KitProduct>>;
}

/** The ids of the products a release carries, sorted: none when its kit names none. */
export function releaseProductIds(catalogue: PackCatalogue | null | undefined): string[] {
  return Object.keys(catalogue?.products ?? {}).sort();
}

/** A product lookup (the registry's `ProductLookup`) over the products a release carries. */
export function releaseProductLookup(
  catalogue: PackCatalogue | null | undefined,
): (id: string | null | undefined) => KitProduct | null {
  return kitProductLookup(catalogue?.products);
}

/**
 * The registry's setting context for the products a release carries: its ids, so the registry
 * checks `COS_PRODUCT` against the release, never against what `cos` was built with.
 */
export function releaseProductContext(catalogue: PackCatalogue | null | undefined): {
  products: string[];
} {
  return { products: releaseProductIds(catalogue) };
}

/** A release's catalogue from its client kit, or null when the kit has no `packs.json`. */
export function packCatalogue(kit: ReadonlyMap<string, Uint8Array>): PackCatalogue | null {
  const listed = kit.get("packs.json");
  if (!listed) return null;
  const roles = kit.get("contract/roles.json");
  const parse = (bytes: Uint8Array) => JSON.parse(new TextDecoder().decode(bytes));
  const products = kit.get("products.json");
  const contract = roles
    ? (parse(roles) as {
        requires?: PackCatalogue["requires"];
        parts?: Record<string, Record<string, { switchable?: boolean }>>;
      })
    : {};
  return {
    carried: parse(listed) as string[],
    requires: contract.requires ?? {},
    ...(products ? { products: parse(products) as Record<string, KitProduct> } : {}),
    ...(roles
      ? {
          switchable: Object.fromEntries(
            Object.entries(contract.parts ?? {}).map(([pack, parts]) => [
              pack,
              Object.entries(parts)
                .filter(([, part]) => part.switchable === true)
                .map(([name]) => name),
            ]),
          ),
        }
      : {}),
  };
}

/**
 * What a release carries of products and packs (stage 81 step 4): its client kit's
 * `products.json` (by id, each product's packs and retired packs) and `packs.json`.
 */
export interface ReleaseCarries {
  /** Null for a release whose kit has no `products.json` (before stage 81 step 4). */
  products: Readonly<
    Record<string, { packs: readonly string[]; retired?: readonly string[] }>
  > | null;
  packs: readonly string[];
}

/** What a release's client kit says it carries, or null when it has no `packs.json`. */
export function releaseCarries(kit: ReadonlyMap<string, Uint8Array>): ReleaseCarries | null {
  const catalogue = packCatalogue(kit);
  if (!catalogue) return null;
  const listed = kit.get("products.json");
  return {
    products: listed
      ? (JSON.parse(new TextDecoder().decode(listed)) as ReleaseCarries["products"])
      : null,
    packs: catalogue.carried,
  };
}

/**
 * Why a release cannot run a client with these registry settings (stage 81 step 4, ADR 1002): its
 * product is not one the release carries, or one of its additions (or, for a client not yet given
 * a product, one of its `COS_PACKS`) is not a pack it carries. Empty when it can, and when the
 * release says nothing of what it carries (`carries` null: an old kit).
 */
export function releaseCarriesProblems(
  settings: Readonly<Record<string, string>>,
  carries: ReleaseCarries | null,
  version: string,
): string[] {
  if (!carries) return [];
  const problems: string[] = [];
  const product = settings.COS_PRODUCT?.trim();
  if (product) {
    if (!carries.products) {
      problems.push(`it runs the product ${product}, and ${version} carries no products`);
    } else if (!Object.hasOwn(carries.products, product)) {
      problems.push(
        `it runs the product ${product}, which ${version} does not carry (it carries ${Object.keys(carries.products).sort().join(", ") || "none"})`,
      );
    }
  }
  const lacking = (value: string | undefined) =>
    listedPackIds(value ?? "").filter(
      (id) => id !== "*" && !id.includes(":") && !carries.packs.includes(id),
    );
  const additions = lacking(settings.COS_ADDITIONS);
  if (additions.length) {
    problems.push(`it adds ${additions.join(", ")}, which ${version} does not carry`);
  }
  if (!product) {
    const packs = lacking(settings.COS_PACKS);
    if (packs.length) problems.push(`it has ${packs.join(", ")}, which ${version} does not carry`);
  }
  return problems;
}

/** The pack ids a `COS_PACKS` value lists. */
export function listedPackIds(value: string): string[] {
  return [
    ...new Set(
      value
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean),
    ),
  ];
}

/**
 * What is wrong with a client's additions (stage 81 step 3, ADR 1002), given its product's packs:
 * each a pack the release carries, none the product already has, and every pack one of them
 * requires either the product's or listed too: never added silently, since the client would then
 * have packs it was not given.
 */
export function additionsProblems(
  additions: string,
  productPacks: readonly string[],
  catalogue?: PackCatalogue | null,
  productFeatures: Readonly<Record<string, readonly string[]>> = {},
): string[] {
  const entries = listedPackIds(additions);
  const ids = entries.filter((id) => !id.includes(":"));
  const already = ids.filter((id) => productPacks.includes(id));
  if (already.length) {
    return [
      `COS_ADDITIONS names ${already.join(", ")}, which the product already has: an addition adds a pack it lacks`,
    ];
  }
  // Parts it switches on (stage 91 Part E): of a pack the client has, switchable, and not one
  // the product turns on already.
  const parts = entries.filter((id) => id.includes(":"));
  const partProblems: string[] = [];
  for (const entry of parts) {
    const [pack = "", part = ""] = entry.split(":");
    if (!productPacks.includes(pack) && !ids.includes(pack)) {
      partProblems.push(
        `COS_ADDITIONS turns on ${entry}, a part of ${pack}, which the client does not have: add the pack too`,
      );
    } else if (productFeatures[pack]?.includes(part)) {
      partProblems.push(
        `COS_ADDITIONS turns on ${entry}, which the product already turns on: an addition adds a part it lacks`,
      );
    } else if (catalogue?.switchable && !catalogue.switchable[pack]?.includes(part)) {
      const offered = catalogue.switchable[pack] ?? [];
      partProblems.push(
        `COS_ADDITIONS turns on ${entry}, which is not a switchable part of ${pack} in this release (it has ${offered.length ? offered.join(", ") : "none"})`,
      );
    }
  }
  if (partProblems.length) return partProblems;
  if (!catalogue) return [];
  const unknown = ids.filter((id) => !catalogue.carried.includes(id));
  if (unknown.length) {
    return [
      `COS_ADDITIONS names ${unknown.join(", ")}, which this release does not carry (it carries ${[...catalogue.carried].sort().join(", ")})`,
    ];
  }
  const has = (id: string) => productPacks.includes(id) || ids.includes(id);
  const missing: string[] = [];
  const visit = (id: string) => {
    for (const needed of catalogue.requires[id] ?? []) {
      if (has(needed) || missing.includes(needed)) continue;
      missing.push(needed);
      visit(needed);
    }
  };
  for (const id of ids) visit(id);
  if (!missing.length) return [];
  const one = missing.length === 1;
  return [
    `COS_ADDITIONS lacks ${missing.join(", ")}, which the packs it adds require: add ${one ? "it" : "them"} (--add ${[...ids, ...missing].join(" --add ")})`,
  ];
}

/**
 * What is wrong with a new client's product and additions (stage 81 step 3, ADR 1002; review of
 * #553 for packs): a client of a fleet runs one of the release's products, named with `--product`
 * (`COS_PRODUCT`), and adds packs only through `--add` (`COS_ADDITIONS`). Its packs are derived from
 * the two, never given by hand.
 */
export function productProblems(
  client: Pick<NewClient, "settings">,
  catalogue?: PackCatalogue | null,
): string[] {
  const id = client.settings?.COS_PRODUCT;
  const ids = releaseProductIds(catalogue).join(", ") || "it names none";
  if (id === undefined) {
    return [`--product <id> is required: a client runs one of the release's products (${ids})`];
  }
  // The release's products (stage 92 Part B): its kit's products.json, never cos's own.
  if (!catalogue?.products) {
    return [
      `the installed release names no products (its client kit has no products.json): upgrade the fleet to a release that does`,
    ];
  }
  const product = releaseProductLookup(catalogue)(id);
  if (!product) return [`no product ${id} (${ids})`];
  const uncarried = catalogue ? product.packs.filter((p) => !catalogue.carried.includes(p)) : [];
  if (uncarried.length) {
    return [`the product ${id} needs ${uncarried.join(", ")}, which this release does not carry`];
  }
  return additionsProblems(
    client.settings?.COS_ADDITIONS ?? "",
    product.packs,
    catalogue,
    product.features,
  );
}

/**
 * A client's additions from the packs it has (an export made before stage 81, or a client moved by
 * step 5), given the product it is to run: the packs beyond the product's, and the product's packs
 * it lacks (which running the product would install: nothing it sees may change, so a caller
 * refuses those).
 */
export function additionsFrom(
  packs: string,
  product: string,
  catalogue: PackCatalogue | null | undefined,
): { additions: string[]; lacking: string[] } | null {
  const definition = releaseProductLookup(catalogue)(product);
  if (!definition) return null;
  const had = listedPackIds(packs);
  return {
    additions: had.filter((id) => !definition.packs.includes(id)),
    lacking: definition.packs.filter((id) => !had.includes(id)),
  };
}

/**
 * The client as it would be added: its staff hostname on the fleet's domain unless named, a desk
 * hostname there when asked for, and a web hostname (its own domain) only when one is named,
 * written **unverified**: it is served once `cos client hostname verify` finds it active.
 *
 * A staff hostname named on the client's own domain (stage 67 step 13) is written unverified too,
 * with `<id>-admin.<domain>` beside it, verified, as its staff address until it is verified (when
 * it takes over and the fallback goes). `--desk` then gives the desk hostname beside it on the
 * client's own domain (`deskHostnameBeside`), unverified, with no fallback.
 */
export function plannedClient(ctx: FleetContext, input: AddInput): NewClient {
  const id = input.id;
  const fallback = `${id}-admin.${ctx.fleet.domain}`;
  const staff = input.staffHostname ?? fallback;
  const ownStaff = !onFleetDomain(ctx.fleet, staff);
  const desk =
    input.deskHostname ??
    (input.desk ? (ownStaff ? deskHostnameBeside(staff) : `${id}-desk.${ctx.fleet.domain}`) : null);
  return {
    id,
    environment: ctx.fleet.environment,
    tier: input.tier ?? "standard",
    repository: input.repository ?? null,
    locationHint: input.locationHint ?? null,
    imported: input.imported ?? false,
    hostnames: [
      ...(ownStaff
        ? [
            { hostname: staff, surface: "staff" as const, verified: false },
            { hostname: fallback, surface: "staff" as const },
          ]
        : [{ hostname: staff, surface: "staff" as const }]),
      ...(desk
        ? [
            {
              hostname: desk,
              surface: "desk" as const,
              ...(onFleetDomain(ctx.fleet, desk) ? {} : { verified: false }),
            },
          ]
        : []),
      {
        hostname: input.previewHostname ?? previewHostnameOf(ctx, id),
        surface: "preview" as const,
      },
      ...(input.webHostname
        ? [{ hostname: input.webHostname, surface: "web" as const, verified: false }]
        : []),
    ],
    settings: input.settings ?? {},
  };
}

/** A client's preview hostname on the fleet's domain (stage 87 step 2): `<id>-preview.<domain>`. */
export function previewHostnameOf(ctx: FleetContext, id: string): string {
  return `${id}-preview.${ctx.fleet.domain}`;
}

/**
 * `cos client preview <id>` (stage 87 step 2, ADR 1091): gives a client made before stage 87 its
 * builder's preview hostname, `<id>-preview.<domain>` (or `--preview-hostname`), as `cos client
 * add` gives every new one: written verified (it is the fleet's own name, served by cos-app) and
 * attached. A client that has one already has it attached again, so a re-run converges.
 */
export async function previewHostnameCommand(
  ctx: FleetContext,
  raw: string,
  named?: string,
): Promise<number> {
  const id = idOf(raw);
  if (!(await readClient(ctx.registry, id))) throw new FleetError(`No client ${id}`);
  const rows = await listHostnames(ctx.registry, id);
  const had = rows.find((h) => h.surface === "preview");
  const hostname = had?.hostname ?? canonicalDomain(named ?? previewHostnameOf(ctx, id));
  if (!hostname) throw new FleetError(`${named} is not a hostname`);
  if (named && had && had.hostname !== canonicalDomain(named)) {
    throw new FleetError(`${id}'s preview hostname is ${had.hostname} already`);
  }
  const problem = hostnameProblem(ctx.fleet, hostname, "preview");
  if (problem) throw new FleetError(`Cannot add ${hostname}: ${problem}`);
  if (!had) {
    const taken = await hostnamesTaken(ctx.registry, [hostname]);
    if (taken.length) throw new FleetError(`Taken: ${hostname} (${taken[0]?.client})`);
  }
  if (ctx.dryRun) {
    ctx.io.out(
      `Would ${had ? "attach" : "add and attach"} ${hostname} as ${id}'s preview hostname. Nothing was changed (--dry-run).`,
    );
    return 0;
  }
  if (!had) {
    await addHostname(ctx.registry, id, hostname, "preview", {
      callbackHostname: ctx.fleet.callbackHostname,
    });
  }
  if (!had?.verified) await verifyHostname(ctx.registry, id, hostname);
  if (ctx.edge) {
    try {
      ctx.io.out(`  ${await ctx.edge.attachFleetHostname(hostname)}`);
    } catch (error) {
      if (error instanceof NotOursError) throw new FleetError(error.message);
      throw error;
    }
  } else {
    ctx.io.err(
      "  hostnames: not attached (this fleet's zone is not known: run cos fleet install again to learn it)",
    );
  }
  ctx.io.out(`${id}'s preview: https://${hostname}. ${REFRESH_NOTE}`);
  return 0;
}

/**
 * The lines that tell the operator what the client adds to its DNS for a hostname on its own
 * domain (a web hostname; a staff or desk hostname, stage 67 step 13). We never write the client's
 * zone: the client adds them.
 */
export function dnsInstructions(
  ctx: FleetContext,
  id: string,
  hostname: string,
  surface: string = "web",
): string[] {
  const target = fleetClientTarget(canonicalDomain(ctx.fleet.domain) ?? ctx.fleet.domain);
  return [
    `  ${hostname}: unverified, served nowhere yet. The client adds, at its DNS provider:`,
    ...recordsFor(hostname, target, ctx.fleet.environment, id).map(
      (r) => `    ${r.type.padEnd(5)} ${r.name}  ${r.value}    (${r.why})`,
    ),
    ...(surface === "staff"
      ? [
          "  The CNAME must stay DNS only: a proxied one carries no WebSockets, and the staff app's assistant uses one.",
          `  Once verified it is ${id}'s staff address (a passkey is bound to the hostname it is made on): send the first admin's setup link for it only then.`,
        ]
      : surface === "desk"
        ? [`  Once verified it is ${id}'s desk hostname, where its TV pairs.`]
        : []),
    `  then: cos client hostname verify ${id} ${hostname}`,
  ];
}

/**
 * Why this fleet cannot take a client's own domain now, or null: its zone must be known and have
 * Cloudflare for SaaS set up (`FleetState.clientDomains`, ADR 0619).
 */
export function ownDomainsProblem(ctx: FleetContext): string | null {
  if (!ctx.edge) {
    return "this fleet's zone is not known: run cos fleet install again to learn it";
  }
  if (!ctx.edge.clientDomains) {
    return `this fleet's zone cannot serve clients' own domains yet: ${saasStep(ctx.fleet.zone?.name ?? ctx.fleet.domain)}`;
  }
  return null;
}

/**
 * A client's own domain as this deployment's custom hostname: the one its registry row records,
 * or a new one whose id is recorded at once (registry migration 0799). One already on the zone
 * that this deployment did not make is refused, never adopted, unless `adopt` (the operator's word,
 * after a crash between making it and recording its id).
 */
/**
 * A zone left with no fallback origin (a throwaway run's teardown after live installed) is set
 * back to `clients.<domain>` by the next `hostname add` or `verify`, and said (review of #543, F1).
 */
async function repairFallback(ctx: FleetContext): Promise<void> {
  try {
    const done = await (ctx.edge as FleetEdge).repairFallbackOrigin();
    if (done) ctx.io.out(`  ${done}`);
  } catch (error) {
    if (isSaasNotEnabled(error)) {
      throw new FleetError(
        `Cloudflare for SaaS is not enabled on ${ctx.fleet.zone?.name ?? "the fleet's zone"}: ${saasStep(ctx.fleet.zone?.name ?? ctx.fleet.domain)}`,
      );
    }
    throw error;
  }
}

async function ownCustomHostname(
  ctx: FleetContext,
  id: ClientId,
  hostname: string,
  adopt = false,
): Promise<void> {
  const edge = ctx.edge as FleetEdge;
  const row = (await listHostnames(ctx.registry, id)).find((h) => h.hostname === hostname);
  try {
    const made = await edge.addCustomHostname(hostname, row?.customHostnameId ?? null, adopt);
    if (made.id !== row?.customHostnameId) {
      await recordCustomHostnameId(ctx.registry, id, hostname, made.id);
    }
  } catch (error) {
    if (error instanceof NotOursError) throw new FleetError(error.message);
    if (isSaasNotEnabled(error)) {
      throw new FleetError(
        `Cloudflare for SaaS is not enabled on ${ctx.fleet.zone?.name ?? "the fleet's zone"}: ${saasStep(ctx.fleet.zone?.name ?? ctx.fleet.domain)}`,
      );
    }
    throw error;
  }
}

/**
 * Attaches a client's hostnames on Cloudflare (each call finds before it makes, so a re-run
 * converges): staff and desk to cos-app, a web hostname as a custom hostname whose DNS records
 * are printed. With no edge (no zone known), says so and attaches nothing.
 */
async function attachHostnames(ctx: FleetContext, id: string, client: NewClient): Promise<void> {
  if (!ctx.edge) {
    ctx.io.err(
      "  hostnames: not attached (this fleet's zone is not known: run cos fleet install again to learn it)",
    );
    return;
  }
  for (const h of client.hostnames) {
    if (onOwnDomain(ctx.fleet, h)) {
      await ownCustomHostname(ctx, id as ClientId, h.hostname);
      for (const line of dnsInstructions(ctx, id, h.hostname, h.surface)) ctx.io.out(line);
    } else {
      try {
        ctx.io.out(`  ${await ctx.edge.attachFleetHostname(h.hostname)}`);
      } catch (error) {
        if (error instanceof NotOursError) throw new FleetError(error.message);
        throw error;
      }
    }
  }
}

interface AddState {
  step: "rows" | "database" | "done";
  hostnames: string[];
}

/**
 * `cos client add <id>`: the registry's rows (the client paused, with no schema version), its
 * database placed and migrated inside the object, its schema version recorded, then the client
 * served. No Worker is uploaded. Its packs are its product's and its additions (`COS_PRODUCT`,
 * required, and `COS_ADDITIONS`; `productProblems`, stage 81); its own extensions come with its
 * repository's `cos deploy` (step 8).
 *
 * Crash and re-run: after the operation's row and before the client's rows, a re-run writes the
 * rows; after the rows, the client is paused and has no schema version, so the host serves
 * nothing of it, and a re-run places and migrates its database (both resume: migrations apply
 * only what is missing) and turns it on. A finished add is "already a client".
 */
export async function addClient(ctx: FleetContext, input: AddInput): Promise<number> {
  const started = Date.now();
  const id = idOf(input.id);
  if (!ctx.dryRun) await ctx.operator.claim?.();
  const client = plannedClient(ctx, { ...input, id });
  const problems = [
    ...newClientProblems(client, {
      callbackHostname: ctx.fleet.callbackHostname,
      ...releaseProductContext(ctx.packs),
    }),
    ...fleetHostnameProblems(ctx, client),
    ...productProblems(client, ctx.packs),
  ];
  if (problems.length) throw new FleetError(`Cannot add ${id}: ${problems.join("; ")}`);
  await refuseDuringUpdate(ctx, `add ${id}`);
  const unfinished = await unfinishedOperation<AddState>(ctx.registry, "add", id);
  const existing = await readClient(ctx.registry, id);
  if (!unfinished) {
    if (existing) throw new FleetError(`${id} is already a client of this deployment`);
    if (await wasRemoved(ctx.registry, id)) {
      throw new FleetError(`${id} was a client once and was removed: an id is never used again`);
    }
    const taken = await hostnamesTaken(
      ctx.registry,
      client.hostnames.map((h) => h.hostname),
    );
    if (taken.length) {
      throw new FleetError(`Taken: ${taken.map((t) => `${t.hostname} (${t.client})`).join(", ")}`);
    }
    await refuseSharedDomain(ctx, id, client);
  }
  const hostnames = client.hostnames.map(
    (h) => `${h.surface} https://${h.hostname}${h.verified === false ? " (unverified)" : ""}`,
  );
  if (ctx.dryRun) {
    ctx.io.out(`Would add ${id} (${ctx.fleet.environment}, ${client.tier}):`);
    for (const line of hostnames) ctx.io.out(`  ${line}`);
    ctx.io.out(
      `  its database migrated to schema ${schemaVersionOf(ctx.migrations)}${client.locationHint ? `, placed with hint ${client.locationHint}` : ""}; settings: ${Object.keys(client.settings ?? {}).join(", ") || "the deployment's"}`,
    );
    ctx.io.out("Nothing was changed (--dry-run).");
    return 0;
  }
  const op =
    unfinished ??
    (await beginOperation<AddState>(ctx.registry, "add", id, {
      step: "rows",
      hostnames: client.hostnames.map((h) => h.hostname),
    }));
  if (unfinished) ctx.io.out(`Carrying on the add of ${id} started ${unfinished.startedAt}.`);
  if (!(await readClient(ctx.registry, id))) {
    await addClientRows(ctx.registry, client, {
      fleetDomain: registrableDomain(ctx.fleet.domain),
      ...releaseProductContext(ctx.packs),
    });
    ctx.io.out(`  registry: ${id} added, paused until its database is ready`);
  }
  await saveOperation(ctx.registry, op.id, { ...op.state, step: "database" });
  // Its hostnames on Cloudflare: the client is still paused, so an attached hostname answers
  // "being updated" until the database is ready.
  await attachHostnames(ctx, id, client);
  if (client.locationHint) await ctx.operator.op("place", { client: id });
  const report = await ctx.operator.op<{
    applied: string[];
    failed: { name: string; error: string } | null;
    level: MigrationLevel;
  }>("migrate", { client: id, migrations: ctx.migrations });
  if (report.failed) {
    throw new FleetError(
      `${id}'s database stopped at migration ${report.failed.name} (${report.failed.error}); it stays paused. Run the same command again once that is fixed.`,
    );
  }
  ctx.io.out(`  database: ${report.applied.length} migrations applied`);
  await recordSchemaVersion(ctx.registry, id, versionOf(id, report.level));
  await setClientStatus(ctx.registry, id, "active", ["paused"]);
  await finishOperation(ctx.registry, op.id, "succeeded", { ...op.state, step: "done" });
  ctx.io.out(
    `\nAdded ${id} in ${((Date.now() - started) / 1000).toFixed(1)} s, with no Worker uploaded:`,
  );
  for (const line of hostnames) ctx.io.out(`  ${line}`);
  ctx.io.out(REFRESH_NOTE);
  await awaitReachable(
    ctx,
    client.hostnames.filter((h) => !onOwnDomain(ctx.fleet, h)).map((h) => h.hostname),
  );
  return 0;
}

/** How long `awaitReachable` waits for a new hostname by default: several times the 155 s seen. */
export const REACHABLE_WAIT_MS = 15 * 60 * 1000;

/**
 * The line, one per hostname, a command prints when a hostname it waited for still does not
 * answer: for a program reading cos's output (the operator's workflow, scripts/fleet-operate.mjs),
 * which then says so first, never "succeeded" alone. Its shape is fixed: `<marker> <hostname>`.
 */
export const NOT_ANSWERING_MARKER = "cos-status: hostname-not-answering";

/**
 * Says that a hostname just attached may take minutes to answer (a new Custom Domain's DNS and
 * certificate reach Cloudflare's edges one by one: the staging check's callback hostname took
 * about 155 s, and a second client's staff hostname answered once and then failed again on its
 * next request), and waits until each answers over HTTPS several times running, when the
 * command has a way to ask (`ctx.reach`; `--no-wait` gives none). A hostname that does not answer
 * in time is said plainly; the command still succeeds: only its reachability is pending.
 */
export async function awaitReachable(ctx: FleetContext, hostnames: string[]): Promise<void> {
  if (!ctx.edge || hostnames.length === 0) return;
  if (!ctx.reach) {
    ctx.io.out(
      `  ${hostnames.map((h) => `https://${h}`).join(", ")}: a new hostname can take a few minutes to answer (its DNS and certificate)`,
    );
    return;
  }
  for (const hostname of hostnames) {
    ctx.io.out(
      `  waiting for https://${hostname} to answer (a new hostname's DNS and certificate can take a few minutes; --no-wait skips this)…`,
    );
    const reached = await ctx.reach(hostname);
    ctx.io.out(
      reached.ok
        ? `  https://${hostname} answers (after ${reached.seconds.toFixed(0)} s)`
        : `  https://${hostname} does not answer yet after ${reached.seconds.toFixed(0)} s: its DNS or certificate is still on its way. Nothing else is needed; try it again in a few minutes (last: ${reached.last}).`,
    );
    if (!reached.ok) ctx.io.out(`${NOT_ANSWERING_MARKER} ${hostname}`);
  }
}

/**
 * Refuses a hostname on the client's own domain (web, staff or desk) whose registrable domain
 * another client already has a hostname under: whoever holds a domain's DNS holds every name under
 * it, so one domain is one client's.
 */
async function refuseSharedDomain(
  ctx: FleetContext,
  id: string,
  client: Pick<NewClient, "hostnames">,
) {
  for (const h of client.hostnames) {
    if (!onOwnDomain(ctx.fleet, h)) continue;
    const domain = registrableDomain(h.hostname);
    const { results } = await ctx.registry
      .prepare(
        "SELECT hostname, client FROM registry_hostnames WHERE client != ? AND (hostname = ? OR hostname LIKE ?)",
      )
      .bind(id, domain, `%.${domain}`)
      .all<{ hostname: string; client: string }>();
    const other = results.find((r) => isUnder(r.hostname, domain));
    if (other) {
      throw new FleetError(
        `${h.hostname}: ${domain} is ${other.client}'s (${other.hostname}); a domain is one client's`,
      );
    }
  }
}

// --- a client's own domain (stage 66 step 8; staff and desk, stage 67 step 13) -----------------

/** The surfaces a hostname on a client's own domain is added for. */
export type OwnDomainSurface = "web" | "staff" | "desk";

const OWN_DOMAIN_SURFACES: readonly OwnDomainSurface[] = ["web", "staff", "desk"];

/**
 * `cos client hostname add|verify|remove|list <id> [<hostname>] [--surface web|staff|desk]`: a
 * hostname on a client's own domain. Its web hostname (stage 66 step 8), served by cos-front; or a
 * staff or desk hostname there (stage 67 step 13, ADR 0619 amended 2026-12-09), served by cos-app.
 * - **add**: the registry records it unverified, and the fleet's zone gets a custom hostname for
 *   it; the command prints the DNS records the client adds (a DNS-only CNAME to the fleet's target
 *   and the TXT naming the client). Refused anywhere under the fleet's registrable domain (a staff
 *   or desk hostname on the fleet's domain is `cos client add`'s), on a domain another client has,
 *   as a second one of its surface, and for a fleet whose zone is not known. `--surface` is given
 *   at add only: verify and remove read the surface from the registry's row.
 * - **verify**: only when Cloudflare reports the custom hostname and its certificate active and
 *   the TXT names this client of this environment: then its route (cos-front for web, cos-app for
 *   staff and desk), then the registry's mark. A staff or desk hostname becomes the surface's
 *   address at once, and the one on the fleet's domain it replaces is detached and removed. Until
 *   then it says what is pending, and changes nothing.
 * - **remove**: asks for the id; its route and custom hostname, then the registry's row. The
 *   client's staff address is never removed.
 * Each finds before it makes, so a re-run converges.
 */
export async function hostnameCommand(
  ctx: FleetContext,
  verb: string,
  raw: string,
  name?: string,
  { adopt = false, surface: given }: { adopt?: boolean; surface?: string } = {},
): Promise<number> {
  const id = idOf(raw);
  if (!(await readClient(ctx.registry, id))) throw new FleetError(`No client ${id}`);
  if (verb === "list") {
    for (const h of await listHostnames(ctx.registry, id)) {
      ctx.io.out(
        `  ${h.surface.padEnd(5)} ${h.hostname}  ${h.verified ? "verified" : "unverified"}${h.primary ? ", its address" : ""}`,
      );
    }
    return 0;
  }
  if (!["add", "verify", "remove"].includes(verb) || !name) {
    throw new FleetError(
      "cos client hostname add|verify|remove <id> <hostname> [--surface web|staff|desk] | list <id>",
    );
  }
  if (given !== undefined && verb !== "add") {
    throw new FleetError(`--surface is given at add only: ${verb} reads it from the registry`);
  }
  const surface = (given ?? "web") as OwnDomainSurface;
  if (!OWN_DOMAIN_SURFACES.includes(surface)) {
    throw new FleetError(`--surface is ${OWN_DOMAIN_SURFACES.join(", ")}`);
  }
  const hostname = canonicalDomain(name);
  if (!hostname) throw new FleetError(`${name} is not a hostname`);
  const rows = await listHostnames(ctx.registry, id);
  const row = rows.find((h) => h.hostname === hostname);
  if (verb === "add") {
    if (surface !== "web" && onFleetDomain(ctx.fleet, hostname)) {
      throw new FleetError(
        `Cannot add ${hostname}: a ${surface} hostname on the fleet's domain is attached by cos client add; this adds one on the client's own domain`,
      );
    }
    const problem = hostnameProblem(ctx.fleet, hostname, surface, {
      staffDomain: ownStaffDomain(ctx.fleet, rows),
    });
    if (problem) throw new FleetError(`Cannot add ${hostname}: ${problem}`);
    if (row && row.surface !== surface) {
      throw new FleetError(`${hostname} is ${id}'s ${row.surface} hostname already`);
    }
    const others = rows.filter(
      (h) => h.surface === surface && h.hostname !== hostname && onOwnDomain(ctx.fleet, h),
    );
    if (others.length) {
      throw new FleetError(
        surface === "web"
          ? `${id} has a web hostname already (${others.map((h) => h.hostname).join(", ")}): remove it first`
          : `${id} has a ${surface} hostname on its own domain already (${others.map((h) => h.hostname).join(", ")}): remove it first`,
      );
    }
    const taken = await hostnamesTaken(ctx.registry, [hostname]);
    if (taken.some((t) => t.client !== id)) {
      throw new FleetError(`Taken: ${hostname} (${taken[0]?.client})`);
    }
    await refuseSharedDomain(ctx, id, { hostnames: [{ hostname, surface }] });
    const own = ownDomainsProblem(ctx);
    if (own) throw new FleetError(`Cannot add ${hostname}: ${own}`);
    if (ctx.dryRun) {
      ctx.io.out(
        `Would add ${hostname} to ${id} as its ${surface} hostname, unverified. Nothing was changed (--dry-run).`,
      );
      return 0;
    }
    if (adopt) {
      // Adopting takes a custom hostname whose id this registry lost, never another deployment's
      // (review of #543, N1): the domain's own TXT must already name this environment's client,
      // and no other Worker (another deployment's cos-front or cos-app) may hold its route.
      const edge = ctx.edge as FleetEdge;
      const mine = clientTxtValue(ctx.fleet.environment, id);
      let named: string[];
      try {
        named = await (ctx.txt ?? (async () => []))(clientTxtName(hostname));
      } catch (error) {
        throw new FleetError(
          `Could not read ${clientTxtName(hostname)}: ${(error as Error).message}. Nothing was changed.`,
        );
      }
      if (!named.includes(mine) || named.some((v) => v.startsWith("cos-client=") && v !== mine)) {
        throw new FleetError(
          `Cannot adopt ${hostname}: its TXT ${clientTxtName(hostname)} does not say only ${mine} (${named.join(", ") || "none"}), so it may be another deployment's. Nothing was changed.`,
        );
      }
      const other = await edge.otherRouteWorker(hostname, ownDomainWorker(surface));
      if (other) {
        throw new FleetError(
          `Cannot adopt ${hostname}: its route is ${other}'s, not this deployment's ${surface === "web" ? "cos-front" : "cos-app"}, so it is another deployment's. Nothing was changed.`,
        );
      }
      await confirmFor(
        ctx,
        id,
        `This adopts the custom hostname ${hostname} already on the zone as the one this deployment made for ${id} (only after a crash lost its id)`,
      );
    }
    await addHostname(ctx.registry, id, hostname, surface, {
      callbackHostname: ctx.fleet.callbackHostname,
    });
    try {
      await ownCustomHostname(ctx, id, hostname, adopt);
    } catch (error) {
      // A row this command wrote, for a custom hostname it could not make or take: not kept.
      if (!row) await removeHostname(ctx.registry, id, hostname);
      throw error;
    }
    await repairFallback(ctx);
    ctx.io.out(
      `Added ${hostname} to ${id}${surface === "web" ? "" : ` as its ${surface} hostname`}:`,
    );
    for (const line of dnsInstructions(ctx, id, hostname, surface)) ctx.io.out(line);
    const replaced = rows.find(
      (h) => h.surface === surface && h.primary && onFleetDomain(ctx.fleet, h.hostname),
    );
    if (replaced && surface === "staff") {
      ctx.io.out(
        `  Once verified it replaces ${replaced.hostname}, which is then detached: a passkey made on ${replaced.hostname} stops working, and ${id}'s staff sign in at ${hostname} and add one again.`,
      );
    } else if (replaced) {
      ctx.io.out(
        `  Once verified it replaces ${replaced.hostname}, which is then detached: a TV paired there pairs again at ${hostname}.`,
      );
    }
    return 0;
  }
  if (!ctx.edge)
    throw new FleetError("This fleet's zone is not known: run cos fleet install again");
  const edge = ctx.edge;
  if (!row || !onOwnDomain(ctx.fleet, row)) {
    throw new FleetError(
      `${hostname} is not a web hostname of ${id}, nor a staff or desk hostname on its own domain`,
    );
  }
  const worker = ownDomainWorker(row.surface);
  const ours = row.customHostnameId;
  if (verb === "verify") {
    if (!ours) {
      throw new FleetError(
        `${hostname} has no custom hostname this deployment made: run cos client hostname add ${id} ${hostname} again`,
      );
    }
    let state: Awaited<ReturnType<FleetEdge["customHostnameState"]>>;
    try {
      state = await edge.customHostnameState(hostname, ours);
    } catch (error) {
      if (error instanceof NotOursError) throw new FleetError(error.message);
      throw error;
    }
    if (!state) {
      throw new FleetError(
        `${hostname} has no custom hostname on the fleet's zone: run cos client hostname add ${id} ${hostname} again`,
      );
    }
    // Which client, of which environment, the domain is for, in the domain's own DNS (ADR 0619):
    // Cloudflare's real-time validation proves only that the hostname points at the fleet.
    const mine = clientTxtValue(ctx.fleet.environment, id);
    const txt = ctx.txt ?? (async () => []);
    let named: string[];
    try {
      named = await txt(clientTxtName(hostname));
    } catch (error) {
      throw new FleetError(
        `Could not read ${clientTxtName(hostname)}: ${(error as Error).message}`,
      );
    }
    const others = named.filter((v) => v.startsWith("cos-client=") && v !== mine);
    if (others.length) {
      throw new FleetError(
        `${clientTxtName(hostname)} names another client or environment (${others.join(", ")}): ${hostname} is not ${ctx.fleet.environment}:${id}'s. Nothing was changed.`,
      );
    }
    const missing = [
      ...(state.active
        ? []
        : [
            `Cloudflare has not proved it (hostname ${state.status}, certificate ${state.certificate})`,
          ]),
      ...(named.includes(mine) ? [] : [`its TXT ${clientTxtName(hostname)} does not say ${mine}`]),
    ];
    if (missing.length) {
      ctx.io.out(`${hostname} is not verified: ${missing.join("; ")}. Nothing was changed.`);
      for (const line of dnsInstructions(ctx, id, hostname, row.surface)) ctx.io.out(line);
      return 1;
    }
    if (ctx.dryRun) {
      ctx.io.out(`Would verify ${hostname} for ${id}. Nothing was changed (--dry-run).`);
      return 0;
    }
    await repairFallback(ctx);
    // The route first, the mark last: a hostname marked verified is one its Worker is reached on.
    // A route of it that is another Worker's (another deployment's) is refused, never re-pointed.
    try {
      if (worker === "front") await edge.routeToFront(hostname);
      else await edge.routeToApp(hostname);
    } catch (error) {
      if (error instanceof NotOursError)
        throw new FleetError(`${error.message}. Nothing was changed.`);
      throw error;
    }
    if (worker === "front") {
      await verifyHostname(ctx.registry, id, hostname);
      ctx.io.out(`Verified ${hostname} for ${id}: cos-front serves it. ${REFRESH_NOTE}`);
      await awaitReachable(ctx, [hostname]);
      return 0;
    }
    // A staff or desk hostname on the client's own domain is the surface's address at once (its
    // sign-in links and mail, its passkeys, its TV's pairing), and the one on the fleet's domain it
    // replaces goes: detached first, then its row, so a re-run after a crash finishes it.
    await promoteHostname(ctx.registry, id, hostname);
    ctx.io.out(
      `Verified ${hostname} for ${id}: cos-app serves it as its ${row.surface} hostname, its address. ${REFRESH_NOTE}`,
    );
    for (const old of rows) {
      if (old.surface !== row.surface || old.hostname === hostname) continue;
      if (!onFleetDomain(ctx.fleet, old.hostname)) continue;
      try {
        ctx.io.out(`  ${await edge.detachFleetHostname(old.hostname)}`);
      } catch (error) {
        if (error instanceof NotOursError) throw new FleetError(error.message);
        throw error;
      }
      await removeHostname(ctx.registry, id, old.hostname);
      ctx.io.out(`  ${old.hostname}: removed, replaced by ${hostname}`);
    }
    await awaitReachable(ctx, [hostname]);
    return 0;
  }
  if (row.surface === "staff" && row.primary) {
    throw new FleetError(
      `${hostname} is ${id}'s staff address: it stays (a client needs one, and its staff's passkeys are bound to it)`,
    );
  }
  if (ctx.dryRun) {
    ctx.io.out(`Would remove ${hostname} from ${id}. Nothing was changed (--dry-run).`);
    return 0;
  }
  await confirmFor(ctx, id, `This removes ${hostname} from ${id}`);
  // Cloudflare's side first, only what this deployment made (its Worker's route, the custom
  // hostname whose id it recorded), while the row still says which; then the row. A re-run after
  // a crash between the two finds nothing left and removes the row.
  ctx.io.out(`  ${await edge.removeCustomHostname(hostname, ours, worker)}`);
  await removeHostname(ctx.registry, id, hostname);
  ctx.io.out(`Removed ${hostname} from ${id}. ${REFRESH_NOTE}`);
  return 0;
}

/** Detaches every hostname of a client from Cloudflare (`cos client remove`). */
async function detachHostnames(ctx: FleetContext, id: ClientId): Promise<void> {
  if (!ctx.edge) {
    ctx.io.err("  hostnames: this fleet's zone is not known; none detached");
    return;
  }
  for (const h of await listHostnames(ctx.registry, id)) {
    if (onOwnDomain(ctx.fleet, h)) {
      // Only what this deployment made: its Worker's route, the custom hostname it recorded.
      ctx.io.out(
        `  ${await ctx.edge.removeCustomHostname(h.hostname, h.customHostnameId, ownDomainWorker(h.surface))}`,
      );
    } else {
      ctx.io.out(`  ${await ctx.edge.detachFleetHostname(h.hostname)}`);
    }
  }
}

// --- pause, resume, list ---------------------------------------------------------------------------

/** `cos client pause <id>`: the host refuses it ("being updated") and parks its messages. */
export async function pauseClient(ctx: FleetContext, raw: string): Promise<number> {
  const id = idOf(raw);
  const client = await readClient(ctx.registry, id);
  if (!client) throw new FleetError(`No client ${id}`);
  // An update resumes every client it paused at its end: a pause made meanwhile would be undone
  // without a word (review of #526, N2), so none is taken then.
  const update = await unfinishedOperation<{ from: string; to: string }>(
    ctx.registry,
    "update",
    null,
  );
  if (update) {
    throw new FleetError(
      `Cannot pause ${id} while an update ${update.state.from} → ${update.state.to} (started ${update.startedAt}) is unfinished: it would resume ${id} at its end. Nothing was changed. Pause it once the update has finished, or once a run of cos fleet upgrade has finished or undone a stopped one.`,
    );
  }
  if (ctx.dryRun) {
    ctx.io.out(`Would pause ${id} (now ${client.status}). Nothing was changed (--dry-run).`);
    return 0;
  }
  const changed = await setClientStatus(ctx.registry, id, "paused", ["active"]);
  ctx.io.out(changed ? `Paused ${id}. ${REFRESH_NOTE}` : `${id} is ${client.status}: not changed.`);
  return 0;
}

/** `cos client resume <id>`: served again, unless a command of the operator's is part-way. */
export async function resumeClient(ctx: FleetContext, raw: string): Promise<number> {
  const id = idOf(raw);
  const client = await readClient(ctx.registry, id);
  if (!client) throw new FleetError(`No client ${id}`);
  const busy = (await unfinishedOperations(ctx.registry)).filter(
    (op) => op.client === id || op.kind === "update",
  );
  if (busy.length) {
    throw new FleetError(
      `${id} is part-way through ${busy.map((b) => `${b.kind} (${b.startedAt})`).join(", ")}: run that command again to finish it`,
    );
  }
  if (client.schemaVersion === null) {
    throw new FleetError(
      `${id}'s database has no schema version recorded: run cos client add ${id}`,
    );
  }
  if (ctx.dryRun) {
    ctx.io.out(`Would resume ${id} (now ${client.status}). Nothing was changed (--dry-run).`);
    return 0;
  }
  const changed = await setClientStatus(ctx.registry, id, "active", ["paused", "moving"]);
  ctx.io.out(
    changed ? `Resumed ${id}. ${REFRESH_NOTE}` : `${id} is ${client.status}: not changed.`,
  );
  return 0;
}

/** `cos client list`: every client, its status and schema, and any command part-way. */
export async function listClientsCommand(ctx: FleetContext): Promise<number> {
  const clients = await listClients(ctx.registry);
  const code = schemaVersionOf(ctx.migrations);
  ctx.io.out(
    `${clients.length} client${clients.length === 1 ? "" : "s"} (${ctx.fleet.environment}):`,
  );
  for (const c of clients) {
    const behind = c.schemaVersion === null || c.schemaVersion < code ? " (schema behind)" : "";
    ctx.io.out(
      `  ${c.id}  ${c.status}  ${c.tier}${c.imported ? "  imported" : ""}  schema ${c.schemaVersion ?? "none"}${behind}`,
    );
  }
  for (const op of await unfinishedOperations(ctx.registry)) {
    ctx.io.out(`  part-way: ${op.kind}${op.client ? ` ${op.client}` : ""} since ${op.startedAt}`);
  }
  return 0;
}

// --- secrets ---------------------------------------------------------------------------------------

/**
 * `cos client secret set <id> <NAME>`: a given secret, sealed to the host's public key, so this
 * command can write it and never read it. The value is asked for (hidden) or read from
 * `--value-file`, never from the command line. Replacing a stored value asks first.
 */
export async function setSecret(
  ctx: FleetContext,
  raw: string,
  name: string,
  value: string,
): Promise<number> {
  const id = idOf(raw);
  const client = await readClient(ctx.registry, id);
  if (!client) throw new FleetError(`No client ${id}`);
  if (!isGivenSecretName(name)) {
    throw new FleetError(
      isDerivedSecretName(name)
        ? `${name} is derived for each client, never stored (ADR 0616)`
        : `${name} is not a secret a client gives`,
    );
  }
  const stored = await ctx.registry
    .prepare("SELECT kind FROM registry_secrets WHERE client = ? AND name = ?")
    .bind(id, name)
    .first<{ kind: string }>();
  if (ctx.dryRun) {
    ctx.io.out(
      `Would ${stored ? "replace" : "store"} ${name} for ${id}, sealed. Nothing was changed (--dry-run).`,
    );
    return 0;
  }
  if (stored) await confirmFor(ctx, id, `This replaces ${id}'s ${name}`);
  await writeClientSecret(
    ctx.registry,
    await sealingPublicKey(ctx.fleet.secretsPublicKey),
    { environment: client.environment, client: id, name },
    value,
  );
  ctx.io.out(`Stored ${name} for ${id}, sealed to the host. ${REFRESH_NOTE}`);
  return 0;
}

/** `cos client secret remove <id> <NAME>`. */
export async function removeSecret(ctx: FleetContext, raw: string, name: string): Promise<number> {
  const id = idOf(raw);
  if (!(await readClient(ctx.registry, id))) throw new FleetError(`No client ${id}`);
  if (ctx.dryRun) {
    ctx.io.out(`Would remove ${name} of ${id}. Nothing was changed (--dry-run).`);
    return 0;
  }
  await confirmFor(ctx, id, `This removes ${id}'s ${name}`);
  await removeClientSecret(ctx.registry, id, name);
  ctx.io.out(`Removed ${name} of ${id}. ${REFRESH_NOTE}`);
  return 0;
}

// --- sender domains (issue #529) -------------------------------------------------------------------

/** The fleet's own registrable domain, which no client sends as. */
function fleetRegistrable(ctx: FleetContext): string {
  return registrableDomain(canonicalDomain(ctx.fleet.domain) ?? ctx.fleet.domain);
}

/**
 * `cos client sender add|verify|unverify|remove <id> <domain>`: a client's sender domains
 * (`@composable-os/db/registry-senders`). Added unverified. Verifying is the operator's own
 * confirmation that the domain is onboarded to Email Sending in this deployment's Cloudflare
 * account with its sending records valid (nothing checks it automatically), so it is asked for by
 * the client's id; removing asks too.
 */
export async function senderCommand(
  ctx: FleetContext,
  verb: string,
  raw: string,
  domain: string,
): Promise<number> {
  const id = idOf(raw);
  if (!(await readClient(ctx.registry, id))) throw new FleetError(`No client ${id}`);
  if (!["add", "verify", "unverify", "remove"].includes(verb)) {
    throw new FleetError("cos client sender add|verify|unverify|remove <id> <domain>");
  }
  if (ctx.dryRun) {
    ctx.io.out(
      `Would ${verb} the sender domain ${domain} of ${id}. Nothing was changed (--dry-run).`,
    );
    return 0;
  }
  if (verb === "add") {
    await addSenderDomain(ctx.registry, id, domain, { fleetDomain: fleetRegistrable(ctx) });
    ctx.io.out(
      `Added ${domain} to ${id}'s sender domains, unverified: it sends nothing from it yet.`,
    );
  } else if (verb === "verify") {
    await confirmFor(
      ctx,
      id,
      `This confirms that ${domain} is onboarded to Email Sending in this deployment's Cloudflare account, with its sending records valid, and lets ${id} send as it`,
    );
    await verifySenderDomain(ctx.registry, id, domain);
    ctx.io.out(`Verified ${domain} for ${id}. ${REFRESH_NOTE}`);
  } else if (verb === "unverify") {
    await unverifySenderDomain(ctx.registry, id, domain);
    ctx.io.out(`${id} no longer sends from ${domain}. ${REFRESH_NOTE}`);
  } else {
    await confirmFor(ctx, id, `This removes ${domain} from ${id}'s sender domains`);
    await removeSenderDomain(ctx.registry, id, domain);
    ctx.io.out(`Removed ${domain} from ${id}'s sender domains. ${REFRESH_NOTE}`);
  }
  return 0;
}

// --- export ----------------------------------------------------------------------------------------

export const EXPORT_FORMAT = "cos-client-export/1";

/** What an export holds, as its `manifest.json` says (the secrets are never in it). */
export interface ExportManifest {
  format: typeof EXPORT_FORMAT;
  client: string;
  environment: string;
  generation: string;
  exportedAt: string;
  schemaVersion: number | null;
  database: {
    parts: { path: string; sha256: string; statements: number }[];
    counts: Record<string, number>;
  };
  files: { key: string; size: number; sha256: string }[];
  /** Videos are not in an export yet: see the spec's Status (#522 stamps the creator). */
  videos: "not exported";
  /**
   * The client's sender domains (issue #529): an import adds them unverified, for the operator to
   * verify again where the client now sends from. Absent in an export made before.
   */
  senderDomains?: string[];
  /**
   * The client's product and additions (stage 81 step 3): an import gives the new client the
   * same. Absent in an export made before: the import then names its product (`--product`), and
   * its additions are the packs it had (`packs`) beyond the product's.
   */
  product?: string;
  additions?: string;
  /**
   * The client's packs (review of #553), as its environment derives them: what an export made
   * before stage 81 carries in place of a product.
   */
  packs?: string;
  /**
   * The client's extension workspace (stage 87 step 11): each file under `workspace/` (its
   * extensions' git repositories and working copies, `extensions/<id>/…`) and which extensions
   * were ejected and edited since their last commit. Absent in an export made before: an import
   * then brings no workspace, as before.
   */
  workspace?: {
    files: { path: string; size: number; sha256: string }[];
    flags: WorkspaceFlags;
  };
}

interface ExportState {
  exportKey: string;
  previousStatus: ClientStatus;
  step: "database" | "files" | "workspace" | "manifest" | "done";
  cursor: unknown;
  parts: ExportManifest["database"]["parts"];
  counts: Record<string, number>;
  fileCursor: string | null;
  files: ExportManifest["files"];
  schemaVersion: number | null;
  /** The workspace's pages so far (absent in an operation begun before stage 87 step 11). */
  workspaceCursor?: string | null;
  workspace?: NonNullable<ExportManifest["workspace"]>;
}

function stampOf(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** A path inside `dir` for an export's `relative` path, refused if it would leave it. */
function inside(dir: string, relative: string): string {
  const root = resolve(dir);
  const path = resolve(root, relative);
  if (path !== root && !path.startsWith(`${root}${sep}`)) {
    throw new FleetError(`an export path leaves its folder: ${relative}`);
  }
  return path;
}

export interface ExportInput {
  id: string;
  /** Also download the export, and the client's secrets, to this folder. */
  out?: string;
  /** The client is leaving: it stays `moving` (served nowhere) after the export. */
  leaving?: boolean;
}

/**
 * `cos client export <id>`: the client's database as SQL parts, its files and its extension
 * workspace (stage 87 step 11), into the exports bucket under `<client>/<generation>/<stamp>/`,
 * with a manifest of every part's and file's sha256 and the database's row counts; with `--out`, downloaded and checked, and the client's
 * secrets (derived, imported and given, opened by the operator's Worker) written beside it as
 * `secrets.json` (mode 0600; never in the bucket and never printed). The client is `moving` while
 * it runs (the host serves it nowhere, so no write is lost) and goes back to what it was unless
 * `--leaving`.
 *
 * Crash and re-run: the client stays `moving`; a re-run reads the operation and carries on from
 * the last part or page recorded (a database part whose hold lapsed starts the database again),
 * then puts the client back.
 */
export async function exportClient(ctx: FleetContext, input: ExportInput): Promise<number> {
  const id = idOf(input.id);
  if (!ctx.dryRun) await ctx.operator.claim?.();
  const client = await readClient(ctx.registry, id);
  if (!client) throw new FleetError(`No client ${id}`);
  if (!client.secretGeneration) throw new FleetError(`${id} has no secret generation`);
  if (input.out && existsSync(join(input.out, "manifest.json"))) {
    throw new FleetError(`${input.out} already holds an export: name an empty folder`);
  }
  let op = await unfinishedOperation<ExportState>(ctx.registry, "export", id);
  if (ctx.dryRun) {
    ctx.io.out(
      `Would export ${id}: set it moving (now ${client.status}), its database, files and extension workspace into the exports bucket${input.out ? `, and down to ${input.out} with its secrets` : ""}, then ${input.leaving ? "leave it moving" : "put it back"}. Nothing was changed (--dry-run).`,
    );
    return 0;
  }
  if (!op) {
    op = await beginOperation<ExportState>(ctx.registry, "export", id, {
      exportKey: `${id}/${client.secretGeneration}/${stampOf((ctx.now ?? (() => new Date()))())}`,
      previousStatus: client.status,
      step: "database",
      cursor: null,
      parts: [],
      counts: {},
      fileCursor: null,
      files: [],
      schemaVersion: null,
    });
  } else {
    ctx.io.out(`Carrying on the export of ${id} started ${op.startedAt}.`);
  }
  const state = op.state;
  await setClientStatus(ctx.registry, id, "moving", ["active", "paused"]);
  if (state.step === "database") {
    const level = await ctx.operator.op<MigrationLevel>("level", { client: id });
    state.schemaVersion = level.schemaVersion;
    for (;;) {
      let step: {
        index: number;
        last: boolean;
        statements: number;
        sha256: string;
        path: string;
        next: unknown;
        counts?: Record<string, number>;
      };
      try {
        step = await ctx.operator.op("export-db-part", {
          client: id,
          exportKey: state.exportKey,
          cursor: state.cursor,
        });
      } catch (error) {
        if (state.cursor === null) throw error;
        // A resumed export whose hold lapsed: the database is taken again from its start.
        ctx.io.out(`  database: starting again (${(error as Error).message})`);
        state.cursor = null;
        state.parts = [];
        continue;
      }
      state.parts = [
        ...state.parts.filter((p) => p.path !== step.path),
        { path: step.path, sha256: step.sha256, statements: step.statements },
      ];
      if (step.counts) state.counts = step.counts;
      state.cursor = step.next;
      await saveOperation(ctx.registry, op.id, state);
      if (!step.next) break;
    }
    ctx.io.out(
      `  database: ${state.parts.length} parts, ${Object.keys(state.counts).length} tables`,
    );
    state.step = "files";
    await saveOperation(ctx.registry, op.id, state);
  }
  if (state.step === "files") {
    for (;;) {
      const page = await ctx.operator.op<{ files: ExportManifest["files"]; next: string | null }>(
        "export-files-page",
        {
          client: id,
          exportKey: state.exportKey,
          ...(state.fileCursor ? { cursor: state.fileCursor } : {}),
        },
      );
      const seen = new Set(page.files.map((f) => f.key));
      state.files = [...state.files.filter((f) => !seen.has(f.key)), ...page.files];
      state.fileCursor = page.next;
      await saveOperation(ctx.registry, op.id, state);
      if (!page.next) break;
    }
    ctx.io.out(`  files: ${state.files.length}`);
    state.step = "workspace";
    await saveOperation(ctx.registry, op.id, state);
  }
  if (state.step === "workspace") {
    // The extension workspace (stage 87 step 11): the runner reads it while the client is moving.
    state.workspace ??= { files: [], flags: { ejected: {}, dirty: {} } };
    const workspace = state.workspace;
    for (;;) {
      const page = await ctx.operator.op<{
        files: NonNullable<ExportManifest["workspace"]>["files"];
        next: string | null;
        flags?: WorkspaceFlags;
      }>("export-workspace-page", {
        client: id,
        exportKey: state.exportKey,
        ...(state.workspaceCursor ? { cursor: state.workspaceCursor } : {}),
      });
      const seen = new Set(page.files.map((f) => f.path));
      workspace.files = [...workspace.files.filter((f) => !seen.has(f.path)), ...page.files];
      if (page.flags) workspace.flags = page.flags;
      state.workspaceCursor = page.next;
      await saveOperation(ctx.registry, op.id, state);
      if (!page.next) break;
    }
    ctx.io.out(
      `  extension workspace: ${workspace.files.length} files of ${workspaceExtensions(workspace.files).length} extensions`,
    );
    state.step = "manifest";
    await saveOperation(ctx.registry, op.id, state);
  }
  const manifest: ExportManifest = {
    format: EXPORT_FORMAT,
    client: id,
    environment: client.environment,
    generation: client.secretGeneration,
    exportedAt: op.startedAt,
    schemaVersion: state.schemaVersion,
    database: {
      parts: [...state.parts].sort((a, b) => a.path.localeCompare(b.path)),
      counts: state.counts,
    },
    files: [...state.files].sort((a, b) => a.key.localeCompare(b.key)),
    videos: "not exported",
    senderDomains: (await listSenderDomains(ctx.registry, id)).map((d) => d.domain),
    ...(await exportedPacks(ctx.registry, id, ctx.packs)),
    ...(state.workspace
      ? {
          workspace: {
            files: [...state.workspace.files].sort((a, b) => a.path.localeCompare(b.path)),
            flags: state.workspace.flags,
          },
        }
      : {}),
  };
  await ctx.operator.op("export-manifest", { client: id, exportKey: state.exportKey, manifest });
  if (input.out) await downloadExport(ctx, id, state.exportKey, manifest, input.out);
  if (!input.leaving) {
    await setClientStatus(ctx.registry, id, state.previousStatus, ["moving"]);
  }
  state.step = "done";
  await finishOperation(ctx.registry, op.id, "succeeded", state);
  ctx.io.out(
    `\nExported ${id}: ${state.exportKey} in the exports bucket (kept 90 days)${input.out ? `, and ${input.out}` : ""}. ${input.leaving ? `${id} stays moving: served nowhere.` : `${id} is ${state.previousStatus} again.`}`,
  );
  return 0;
}

/** Downloads an export to `out`, checking each part's and file's hash, and the secrets beside. */
async function downloadExport(
  ctx: FleetContext,
  id: string,
  exportKey: string,
  manifest: ExportManifest,
  out: string,
): Promise<void> {
  mkdirSync(out, { recursive: true });
  for (const part of manifest.database.parts) {
    const bytes = await ctx.operator.getExport(part.path);
    if (sha256(bytes) !== part.sha256) throw new FleetError(`${part.path} did not download whole`);
    const path = inside(out, part.path.slice(exportKey.length + 1));
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, bytes);
  }
  for (const file of manifest.files) {
    const bytes = await ctx.operator.getExport(`${exportKey}/files/${file.key}`);
    if (sha256(bytes) !== file.sha256)
      throw new FleetError(`file ${file.key} did not download whole`);
    const path = inside(out, join("files", file.key));
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, bytes);
  }
  for (const file of manifest.workspace?.files ?? []) {
    const bytes = await ctx.operator.getExport(`${exportKey}/workspace/${file.path}`);
    if (sha256(bytes) !== file.sha256) {
      throw new FleetError(`workspace file ${file.path} did not download whole`);
    }
    const path = inside(out, join("workspace", file.path));
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, bytes);
  }
  const local = {
    ...manifest,
    database: {
      ...manifest.database,
      parts: manifest.database.parts.map((p) => ({
        ...p,
        path: p.path.slice(exportKey.length + 1),
      })),
    },
  };
  writeFileSync(join(out, "manifest.json"), `${JSON.stringify(local, null, 2)}\n`);
  const secrets = await ctx.operator.op<{
    derived: Record<string, string>;
    given: Record<string, string>;
    problems: string[];
  }>("secrets-export", { client: id });
  const secretsPath = join(out, "secrets.json");
  writeFileSync(
    secretsPath,
    `${JSON.stringify({ client: id, derived: secrets.derived, given: secrets.given }, null, 2)}\n`,
    { mode: 0o600 },
  );
  chmodSync(secretsPath, 0o600);
  for (const problem of secrets.problems) ctx.io.err(`  secrets: ${problem}`);
  ctx.io.out(
    `  downloaded to ${out}; secrets.json (mode 0600) holds ${Object.keys(secrets.derived).length + Object.keys(secrets.given).length} secrets by name: keep it as you keep a password`,
  );
}

/** The extension ids a workspace's files are of (`extensions/<id>/…`), sorted. */
function workspaceExtensions(files: { path: string }[]): string[] {
  return [...new Set(files.map((f) => f.path.split("/")[1] as string))].sort();
}

/** A client's own setting row, or undefined with none. */
async function clientSetting(
  registry: FleetContext["registry"],
  id: ClientId,
  name: string,
): Promise<string | undefined> {
  const row = await registry
    .prepare("SELECT value FROM registry_settings WHERE client = ? AND name = ?")
    .bind(id, name)
    .first<{ value: string }>();
  return row?.value;
}

/**
 * What an export says of a client's packs: its product and additions, or (a client not yet given a
 * product) its `COS_PACKS` row, "" with none (none is no pack: registry `CLIENT_SETTINGS`).
 */
async function exportedPacks(
  registry: FleetContext["registry"],
  id: ClientId,
  catalogue: PackCatalogue | null | undefined,
): Promise<Pick<ExportManifest, "product" | "additions" | "packs">> {
  const product = await clientSetting(registry, id, "COS_PRODUCT");
  if (product !== undefined) {
    const additions = (await clientSetting(registry, id, "COS_ADDITIONS")) ?? "";
    // With the packs its environment derives from them, for a reader of the export (an import
    // reads the product and additions).
    return {
      product,
      additions,
      packs: (clientPacksOf(product, additions, releaseProductLookup(catalogue)) ?? []).join(","),
    };
  }
  return { packs: (await clientSetting(registry, id, "COS_PACKS")) ?? "" };
}

// --- import ----------------------------------------------------------------------------------------

/** An export folder as `cos client import` and `cos install --import` read it: checked whole first. */
export function readExportFolder(dir: string): {
  manifest: ExportManifest;
  parts: ExportPart[];
  files: { key: string; bytes: Uint8Array }[];
  workspace: { files: { path: string; bytes: Uint8Array }[]; flags: WorkspaceFlags } | null;
  secrets: { derived: Record<string, string>; given: Record<string, string> } | null;
} {
  const manifestPath = join(dir, "manifest.json");
  if (!existsSync(manifestPath)) throw new FleetError(`${dir} holds no manifest.json`);
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as ExportManifest;
  for (const field of ["packs", "product", "additions"] as const) {
    if (manifest[field] !== undefined && typeof manifest[field] !== "string") {
      throw new FleetError(`${dir}/manifest.json: ${field} is not a setting's value`);
    }
  }
  if (manifest.format !== EXPORT_FORMAT) {
    throw new FleetError(`${dir} is not a ${EXPORT_FORMAT} export`);
  }
  const parts: ExportPart[] = [];
  for (const part of manifest.database.parts) {
    const bytes = new Uint8Array(readFileSync(inside(dir, part.path)));
    if (sha256(bytes) !== part.sha256)
      throw new FleetError(`${part.path} is not what was exported`);
    parts.push(JSON.parse(Buffer.from(bytes).toString("utf8")) as ExportPart);
  }
  if (!parts.at(-1)?.last) throw new FleetError(`${dir}'s database ends before its last part`);
  const files = manifest.files.map((file) => {
    const bytes = new Uint8Array(readFileSync(inside(dir, join("files", file.key))));
    if (sha256(bytes) !== file.sha256)
      throw new FleetError(`file ${file.key} is not what was exported`);
    return { key: file.key, bytes };
  });
  let workspace: { files: { path: string; bytes: Uint8Array }[]; flags: WorkspaceFlags } | null =
    null;
  if (manifest.workspace !== undefined) {
    const flagsWrong = flagsProblem(manifest.workspace?.flags);
    if (flagsWrong || !Array.isArray(manifest.workspace.files)) {
      throw new FleetError(
        `${dir}/manifest.json: its workspace is not one (${flagsWrong ?? "files"})`,
      );
    }
    workspace = {
      flags: manifest.workspace.flags,
      files: manifest.workspace.files.map((file) => {
        const problem = transferPathProblem(file.path);
        if (problem) throw new FleetError(`${dir}/manifest.json: workspace ${problem}`);
        const bytes = new Uint8Array(readFileSync(inside(dir, join("workspace", file.path))));
        if (sha256(bytes) !== file.sha256) {
          throw new FleetError(`workspace file ${file.path} is not what was exported`);
        }
        const tooLarge = transferSizeProblem(file.path, bytes.byteLength);
        if (tooLarge) throw new FleetError(`Cannot import: ${tooLarge}`);
        return { path: file.path, bytes };
      }),
    };
  }
  const secretsPath = join(dir, "secrets.json");
  const secrets = existsSync(secretsPath)
    ? (JSON.parse(readFileSync(secretsPath, "utf8")) as {
        derived: Record<string, string>;
        given: Record<string, string>;
      })
    : null;
  return { manifest, parts, files, workspace, secrets };
}

interface ImportState {
  step: "rows" | "database" | "views" | "files" | "workspace" | "secrets" | "done";
  partsDone: number;
  filesDone: number;
  /** Workspace files written so far (absent in an operation begun before stage 87 step 11). */
  workspaceDone?: number;
}

export interface ImportInput extends Omit<AddInput, "imported"> {
  from: string;
  /** Leave the export's secrets out: every secret of the client is derived (a planned sign-out). */
  withoutSecrets?: boolean;
}

/** A workspace import's call: at most this many files, and about this many bytes before base64. */
const WORKSPACE_IMPORT_FILES = 200;
const WORKSPACE_IMPORT_BYTES = 4 * 1024 * 1024;

/**
 * Checks the videos an imported database names against Stream, before the client is served
 * (review of #552: M-S1, then the third check's M1 and S1). An import re-stamps nothing: a video id
 * is no secret (every playback token names it), and live and staging are separate deployments on
 * one Stream account, so neither "no creator yet" nor a stamp of another place proves a video is
 * this client's to take. Accepted: a video already this client's (`creator`), and one this account
 * does not hold (returned, to be named). Anything else (no creator, any other creator, a read that
 * failed) refuses the import, naming each video and its stamp; the client stays paused and is
 * never served. Moving a client's videos between deployments is not built.
 */
async function checkImportedVideos(
  ctx: FleetContext,
  id: ClientId,
  creator: string,
  uids: readonly string[],
): Promise<string[]> {
  const videos = ctx.videos as NonNullable<FleetContext["videos"]>;
  const missing: string[] = [];
  const refused: string[] = [];
  for (const uid of uids) {
    let now: string | null | undefined;
    try {
      now = await videos.creatorOf(uid);
    } catch (error) {
      refused.push(`${uid} (its creator could not be read: ${(error as Error).message})`);
      continue;
    }
    if (now === undefined) missing.push(uid);
    else if (now !== creator) refused.push(`${uid} (${now === null ? "no creator" : now})`);
  }
  if (refused.length) {
    throw new FleetError(
      `Not imported further: the database names ${refused.length} video${refused.length > 1 ? "s" : ""} that ${refused.length > 1 ? "are" : "is"} not ${id}'s: ${refused.join(", ")}. An import re-stamps no video: moving a client's videos between deployments is not built yet. ${id} is left paused, never served; cos client remove ${id} drops it.`,
    );
  }
  return missing;
}

/**
 * `cos client import <id> --from <folder>`: an export (of this host's client, or of a single-client
 * deployment in the same format) brought in as a new client added as `imported`: its database
 * imported part by part (each part one transaction, the schema then checked against this code's
 * migrations, the row counts against the export's), its files, its extension workspace (stage 87
 * step 11: each extension's git repository and working copy, while the client is paused), and its
 * own secrets stored sealed
 * as `imported` rows so its sessions, cards, PINs, app codes and desk enrolments carry on (given
 * secrets as given ones), then migrated to this release, its search index queued for rebuilding,
 * and served. Its videos are not copied and none is re-stamped: each its records name must already
 * be the client's (`clientStamp`, `<environment>:<client>`, step 5) or not be in this account
 * (named; issue #525); any other refuses the import (`checkImportedVideos`, review of #552).
 *
 * Crash and re-run: the client is paused until the end; a re-run carries on from the operation's
 * step (an unfinished database import resumes from its next part, files from the next one not
 * written, secrets are written again, which overwrites them with the same values).
 */
export async function importClient(ctx: FleetContext, input: ImportInput): Promise<number> {
  const id = idOf(input.id);
  if (!ctx.dryRun) await ctx.operator.claim?.();
  const folder = readExportFolder(input.from);
  // Its product and additions: what the export carries, unless the operator names them (stage 81
  // step 3). An export made before carries packs instead: the import names its product
  // (`--product`), and the packs beyond the product's become its additions; one the product has
  // and the client did not is refused, since importing would then install it.
  const manifest = folder.manifest;
  const named = input.settings ?? {};
  const settings: Record<string, string> = {
    ...(manifest.product !== undefined ? { COS_PRODUCT: manifest.product } : {}),
    ...(manifest.additions ? { COS_ADDITIONS: manifest.additions } : {}),
    ...named,
  };
  const conversion: string[] = [];
  if (manifest.product === undefined && manifest.packs !== undefined && settings.COS_PRODUCT) {
    const from = additionsFrom(manifest.packs, settings.COS_PRODUCT, ctx.packs);
    if (from?.lacking.length) {
      conversion.push(
        `the product ${settings.COS_PRODUCT} has ${from.lacking.join(", ")}, which the exported client did not: importing it would add them`,
      );
    } else if (from && settings.COS_ADDITIONS === undefined && from.additions.length) {
      settings.COS_ADDITIONS = from.additions.join(",");
    }
  }
  const client = plannedClient(ctx, { ...input, id, imported: true, settings });
  const problems = [
    ...newClientProblems(client, {
      callbackHostname: ctx.fleet.callbackHostname,
      ...releaseProductContext(ctx.packs),
    }),
    ...fleetHostnameProblems(ctx, client),
    ...conversion,
    ...productProblems(client, ctx.packs).map((p) =>
      manifest.product === undefined && client.settings?.COS_PRODUCT === undefined
        ? `${p} (this export was made before an export carried its product: name it)`
        : p,
    ),
  ];
  if (problems.length) throw new FleetError(`Cannot import ${id}: ${problems.join("; ")}`);
  await refuseDuringUpdate(ctx, `import ${id}`);
  // Every derivable secret it brings must be strong enough to sign the client's sessions: checked
  // whole before anything is written (S5).
  if (folder.secrets && !input.withoutSecrets) {
    for (const [name, value] of Object.entries(folder.secrets.derived ?? {})) {
      if (!isDerivedSecretName(name)) continue;
      const weak = importedSecretProblem(value);
      if (weak) throw new FleetError(`Cannot import ${id}: its ${name} is too weak (${weak})`);
    }
  }
  let op = await unfinishedOperation<ImportState>(ctx.registry, "import", id);
  const existing = await readClient(ctx.registry, id);
  if (!op) {
    if (existing) {
      throw new FleetError(
        `${id} is already a client: an import only adds a new one (remove ${id} first, which keeps its id from being used again, and import under another id)`,
      );
    }
    if (await wasRemoved(ctx.registry, id)) {
      throw new FleetError(`${id} was a client once and was removed: an id is never used again`);
    }
    const taken = await hostnamesTaken(
      ctx.registry,
      client.hostnames.map((h) => h.hostname),
    );
    if (taken.length) {
      throw new FleetError(`Taken: ${taken.map((t) => `${t.hostname} (${t.client})`).join(", ")}`);
    }
    await refuseSharedDomain(ctx, id, client);
  }
  const total = Object.values(folder.manifest.database.counts).reduce((a, b) => a + b, 0);
  if (ctx.dryRun) {
    ctx.io.out(
      `Would import ${folder.manifest.client}'s export as ${id} (imported): ${folder.parts.length} database parts, ${total} rows in ${Object.keys(folder.manifest.database.counts).length} tables, ${folder.files.length} files, ${folder.workspace ? `an extension workspace of ${folder.workspace.files.length} files` : "no extension workspace"}, ${folder.secrets && !input.withoutSecrets ? "its secrets" : "no secrets (all derived)"}. Nothing was changed (--dry-run).`,
    );
    return 0;
  }
  if (!op) {
    op = await beginOperation<ImportState>(ctx.registry, "import", id, {
      step: "rows",
      partsDone: 0,
      filesDone: 0,
    });
  } else {
    ctx.io.out(`Carrying on the import of ${id} started ${op.startedAt}.`);
  }
  const state = op.state;
  if (!(await readClient(ctx.registry, id))) {
    await addClientRows(ctx.registry, client, {
      fleetDomain: registrableDomain(ctx.fleet.domain),
      ...releaseProductContext(ctx.packs),
    });
  }
  const record = await readClient(ctx.registry, id);
  if (!record?.imported) throw new FleetError(`${id} is not a client added as imported`);
  if (state.step === "rows") state.step = "database";
  if (state.step === "database") {
    for (const part of folder.parts) {
      const step = await ctx.operator.op<{ applied: boolean; done: boolean }>("import-db-part", {
        client: id,
        part,
        migrations: ctx.migrations,
      });
      state.partsDone = part.index + 1;
      await saveOperation(ctx.registry, op.id, state);
      if (step.done) break;
    }
    ctx.io.out(`  database: ${folder.parts.length} parts, ${total} rows, checked`);
    state.step = "views";
    await saveOperation(ctx.registry, op.id, state);
  }
  if (state.step === "views") {
    if (ctx.database === "postgres") {
      // On Postgres the record views are the reconciler's (stage 67 step 7), not built yet.
      ctx.io.out("  views: left to the reconciler on Postgres (stage 67 step 7)");
    } else {
      // No view came from the export: made again from the host's own definitions (N3).
      const made = await ctx.operator.op<{ views: number }>("rebuild-views", {
        client: id,
        migrations: ctx.migrations,
      });
      ctx.io.out(`  views: ${made.views} made from this host's definitions`);
    }
    state.step = "files";
    await saveOperation(ctx.registry, op.id, state);
  }
  if (state.step === "files") {
    for (const [i, file] of folder.files.entries()) {
      if (i < state.filesDone) continue;
      await ctx.operator.putFile(id, file.key, file.bytes);
      state.filesDone = i + 1;
      if (i % 20 === 19) await saveOperation(ctx.registry, op.id, state);
    }
    ctx.io.out(`  files: ${folder.files.length}`);
    state.step = "workspace";
    await saveOperation(ctx.registry, op.id, state);
  }
  if (state.step === "workspace") {
    // The extension workspace (stage 87 step 11), into the new client's while it is paused: a page
    // of files a call, then its flags. An export made before carries none.
    const workspace = folder.workspace;
    if (workspace) {
      let page: { path: string; base64: string }[] = [];
      let size = 0;
      const send = async (upTo: number) => {
        if (!page.length) return;
        await ctx.operator.op("import-workspace-page", { client: id, files: page });
        state.workspaceDone = upTo;
        await saveOperation(ctx.registry, op.id, state);
        page = [];
        size = 0;
      };
      for (const [i, file] of workspace.files.entries()) {
        if (i < (state.workspaceDone ?? 0)) continue;
        page.push({ path: file.path, base64: Buffer.from(file.bytes).toString("base64") });
        size += file.bytes.byteLength;
        if (page.length >= WORKSPACE_IMPORT_FILES || size >= WORKSPACE_IMPORT_BYTES) {
          await send(i + 1);
        }
      }
      await send(workspace.files.length);
      await ctx.operator.op("import-workspace-page", { client: id, flags: workspace.flags });
      ctx.io.out(
        `  extension workspace: ${workspace.files.length} files of ${workspaceExtensions(workspace.files).length} extensions`,
      );
    } else {
      ctx.io.out("  extension workspace: none in this export (made before exports carried it)");
    }
    state.step = "secrets";
    await saveOperation(ctx.registry, op.id, state);
  }
  if (state.step === "secrets") {
    const publicKey = await sealingPublicKey(ctx.fleet.secretsPublicKey);
    const place = { environment: record.environment, client: id };
    let n = 0;
    if (folder.secrets && !input.withoutSecrets) {
      for (const [name, value] of Object.entries(folder.secrets.derived ?? {})) {
        if (!isDerivedSecretName(name) || !value) continue;
        await writeImportedSecret(ctx.registry, publicKey, { ...place, name }, value);
        n += 1;
      }
      for (const [name, value] of Object.entries(folder.secrets.given ?? {})) {
        if (!isGivenSecretName(name) || !value) continue;
        await writeClientSecret(ctx.registry, publicKey, { ...place, name }, value);
        n += 1;
      }
    }
    ctx.io.out(
      `  secrets: ${n} stored sealed${n ? "" : " (every secret is derived: staff and customers sign in again)"}`,
    );
  }
  // Its sender domains, unverified: the operator verifies each again where it now sends from.
  for (const domain of folder.manifest.senderDomains ?? []) {
    try {
      await addSenderDomain(ctx.registry, id, domain, { fleetDomain: fleetRegistrable(ctx) });
      ctx.io.out(
        `  sender domain ${domain}: added, unverified (cos client sender verify ${id} ${domain})`,
      );
    } catch (error) {
      ctx.io.err(`  sender domain ${domain}: not added (${(error as Error).message})`);
    }
  }
  // Its videos: stamped with its creator, so the video host (step 5) serves them to this client.
  const { results: videos } = await ctx.operator.op<{ results: { stream_uid: string }[] }>(
    "query",
    {
      client: id,
      sql: "SELECT stream_uid FROM core_media WHERE kind = 'video' AND stream_uid IS NOT NULL ORDER BY stream_uid",
    },
  );
  if (videos.length) {
    const creator = clientStamp(record.environment, id);
    if (!ctx.videos) {
      ctx.io.err(
        `  videos: ${videos.length} named, not checked (no Stream access here): each plays only if it is already ${creator}'s`,
      );
    } else {
      const missing = await checkImportedVideos(
        ctx,
        id,
        creator,
        videos.map((v) => v.stream_uid),
      );
      ctx.io.out(`  videos: ${videos.length - missing.length} already ${creator}'s`);
      if (missing.length) {
        ctx.io.err(
          `  videos: ${missing.length} not in this account's Stream (they do not play here): ${missing.join(", ")}`,
        );
      }
    }
  }
  // An export from an earlier release: brought up to this one's schema.
  const report = await ctx.operator.op<{
    applied: string[];
    failed: { name: string; error: string } | null;
    level: MigrationLevel;
  }>("migrate", { client: id, migrations: ctx.migrations });
  if (report.failed) {
    throw new FleetError(
      `${id}'s database stopped at migration ${report.failed.name}: it stays paused`,
    );
  }
  await ctx.operator.op("requeue-embeddings", { client: id });
  await attachHostnames(ctx, id, client);
  await recordSchemaVersion(ctx.registry, id, versionOf(id, report.level));
  await setClientStatus(ctx.registry, id, "active", ["paused"]);
  state.step = "done";
  await finishOperation(ctx.registry, op.id, "succeeded", state);
  ctx.io.out(`\nImported ${id}. Its search index is rebuilt by the host's embeddings tick.`);
  for (const h of client.hostnames) {
    ctx.io.out(
      `  ${h.surface} https://${h.hostname}${h.verified === false ? " (unverified)" : ""}`,
    );
  }
  ctx.io.out(REFRESH_NOTE);
  await awaitReachable(
    ctx,
    client.hostnames.filter((h) => !onOwnDomain(ctx.fleet, h)).map((h) => h.hostname),
  );
  return 0;
}

// --- remove ----------------------------------------------------------------------------------------

interface RemoveState {
  step: "export" | "stores" | "hostnames" | "registry" | "done";
  exported: boolean;
}

/**
 * `cos client remove <id>`: an export kept 90 days (as `cos client export --leaving`, into the
 * exports bucket), then the client's database erased, its files, OAuth keys and search vectors
 * deleted, and last its registry rows, which keeps its id in `registry_removed_clients` for good.
 * Its Durable Objects (assistant threads, jobs, workspaces) are left as they are, unreachable: each
 * is named with the client's generation, which no later client has, and the registry never gives
 * the id again. Its parked messages are given up when they come back (the client is gone).
 *
 * Crash and re-run: before the export finished, the client is `moving` and a re-run finishes the
 * export (its own operation); after it, the client is still `moving`, served nowhere, and a re-run
 * deletes again what is left (each deletion is a page at a time and finds what is left), then
 * removes the rows. Its rows go last, so a crash never leaves stores no row speaks for.
 */
export async function removeClient(ctx: FleetContext, raw: string): Promise<number> {
  const id = idOf(raw);
  if (!ctx.dryRun) await ctx.operator.claim?.();
  const client = await readClient(ctx.registry, id);
  let op = await unfinishedOperation<RemoveState>(ctx.registry, "remove", id);
  if (!client) {
    if (op) await finishOperation(ctx.registry, op.id, "succeeded", { ...op.state, step: "done" });
    throw new FleetError(
      (await wasRemoved(ctx.registry, id)) ? `${id} is removed already` : `No client ${id}`,
    );
  }
  if (ctx.dryRun) {
    ctx.io.out(
      `Would remove ${id}: export it (kept 90 days), erase its database, delete its files, OAuth keys and search vectors, then its registry rows (its id is never used again). Nothing was changed (--dry-run).`,
    );
    return 0;
  }
  await confirmFor(ctx, id, `This removes ${id} and everything of it (an export is kept 90 days)`);
  if (!op)
    op = await beginOperation<RemoveState>(ctx.registry, "remove", id, {
      step: "export",
      exported: false,
    });
  else ctx.io.out(`Carrying on the removal of ${id} started ${op.startedAt}.`);
  const state = op.state;
  if (state.step === "export") {
    await exportClient({ ...ctx, yes: true }, { id, leaving: true });
    state.exported = true;
    state.step = "stores";
    await saveOperation(ctx.registry, op.id, state);
  }
  if (state.step === "stores") {
    const erased = await ctx.operator.op<{ ok: boolean; error?: string }>("erase-db", {
      client: id,
    });
    if (!erased.ok) throw new FleetError(`${id}'s database was not erased: ${erased.error}`);
    for (const action of ["files-delete-page", "kv-delete-page", "vectors-delete-page"]) {
      let deleted = 0;
      for (let page = 0; page < 10_000; page += 1) {
        const step = await ctx.operator.op<{ deleted: number; more: boolean }>(action, {
          client: id,
        });
        deleted += step.deleted;
        if (!step.more) break;
      }
      ctx.io.out(`  ${action.replace("-delete-page", "")}: ${deleted} deleted`);
    }
    state.step = "hostnames";
    await saveOperation(ctx.registry, op.id, state);
  }
  if (state.step === "hostnames") {
    // Its hostnames off Cloudflare (stage 66 step 8) while its rows still name them: a re-run
    // finds what is left. The client is `moving` meanwhile, served nowhere.
    await detachHostnames(ctx, id);
    state.step = "registry";
    await saveOperation(ctx.registry, op.id, state);
  }
  if (ctx.database === "postgres") {
    // Its schema and its registry rows in one transaction (stage 67 step 11): never one without
    // the other. `erase-db` above left the schema for this step.
    await ctx.operator.op("remove-client", { client: id });
  } else {
    await removeClientRows(ctx.registry, id);
  }
  state.step = "done";
  await finishOperation(ctx.registry, op.id, "succeeded", state);
  ctx.io.out(`\nRemoved ${id}. Its id is never used again. ${REFRESH_NOTE}`);
  return 0;
}
