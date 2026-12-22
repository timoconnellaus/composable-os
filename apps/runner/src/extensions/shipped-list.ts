// The shipped extensions this deployment installs (stage 24, ADR 0422): the packs bundled with the
// release that the deployment's product lists (COS_PACKS), and the org's own extensions from its
// client repo, which `cos deploy` put in the BLOBS bucket and pinned by hash (COS_ORG_EXTENSIONS).
//
// - COS_PACKS: "*" (the default, a plain install) is the packs of the deployment's product (stage 81
//   step 6, ADR 1002): its `COS_PRODUCT` var, else its host's default product (`crm` for the CRM:
//   its three packs, as before), else the release host's own packs (PRODUCT_PACKS); otherwise a
//   comma-separated list of pack
//   ids, each of which the release must carry (it carries every pack in the repository, ADR 0420
//   as amended); "" is none, a host with base records only.
// - A listed pack the release does not carry is never dropped: it is a configuration error
//   (`UnknownPackError`), logged when the isolate starts, thrown by every read of the list (so
//   nothing is installed from a list that is wrong) and by the runner's ping, so the host's
//   /api/health says so and is degraded.
// - COS_RETIRED_PACKS (stage 81 step 4, ADR 1002): the packs a client's product dropped, derived
//   by the client's environment, never a registry row. Each is in the list as `retired`: updated
//   where the client has it, never installed anew. A pack the release does not carry is left out
//   (the release's own products name only packs it carries: products/src/check.ts).
// - COS_ORG_EXTENSIONS: the sha256 of `org-extensions/<sha256>.json` in BLOBS, or "" for none.
//   The object is read and checked against the hash, so only what the deploy set is installed;
//   anything else fails closed. Its extensions are shipped extensions: they arrived by a deploy
//   a person ran, as packs do, and install without approval (ADR 0414's `shipped` source).

import { currentProduct, productIdOf, sha256Hex } from "@composable-os/core";
import type { Bucket } from "@composable-os/db/bucket";
import { clientParts, type ProductLookup } from "@composable-os/db/registry";
import { host } from "@composable-os/hosts/active";
import { productById } from "@composable-os/products/built";
import { clientKeyOf } from "../client-scope.ts";
import { PRODUCT_PACKS, SHIPPED_EXTENSIONS } from "../generated/shipped.ts";

export type ShippedSource = (typeof SHIPPED_EXTENSIONS)[number] & {
  retired?: boolean;
  /**
   * The switchable parts the client turns on (stage 78 step 5): its product's `features` and its
   * additions' `<pack>:<part>` (stage 91 Part E, `clientParts`). Set on every pack of a client
   * with a product; absent otherwise (the install keeps those it had).
   */
  features?: readonly string[];
  /** Parts its product dropped: kept on where the client has them on (`retiredFeatures`). */
  retiredFeatures?: readonly string[];
};

export interface ShippedListEnv {
  COS_PACKS?: string;
  /** A single-client deployment's product (stage 81 step 6): what "*" installs the packs of. */
  COS_PRODUCT?: string;
  /** Its packs and parts beyond its product's (stage 81, stage 91 Part E): the parts are read here. */
  COS_ADDITIONS?: string;
  COS_RETIRED_PACKS?: string;
  COS_ORG_EXTENSIONS?: string;
  /**
   * Local development only ("1", apps/app/vite.config.ts): org extensions may hold unlisted packs'
   * ids. Ignored outside a Vite development build (`devOrgPacks`).
   */
  COS_DEV_ORG_PACKS?: string;
  BLOBS?: Bucket;
}

/** The bucket key of the org's extensions with this hash. */
export const orgExtensionsKey = (sha256: string) => `org-extensions/${sha256}.json`;

/** COS_PACKS names a pack this release does not carry: a deploy that is wrong, never ignored. */
export class UnknownPackError extends Error {
  constructor(readonly packs: string[]) {
    super(
      `COS_PACKS names ${packs.length === 1 ? "the pack" : "the packs"} ${packs.join(", ")}, which this release does not carry (it carries ${SHIPPED_EXTENSIONS.map((p) => p.id).join(", ") || "none"}). Nothing is installed from this list: deploy a release that has ${packs.length === 1 ? "it" : "them"}, or take ${packs.length === 1 ? "it" : "them"} out of the product's packs.`,
    );
    this.name = "UnknownPackError";
  }
}

/**
 * The product "*" stands for (stage 81 step 6): the environment's `COS_PRODUCT` (a product the
 * release does not carry is none), else the deployment's (`setDeployedProduct`: its var, else its
 * host's default). A client of a host of many clients is never given "*": its list is derived.
 */
function starProduct(env: object | undefined) {
  const id = env ? productIdOf(env) : null;
  return id ? productById(id) : currentProduct();
}

/** Whether "*" is the host's own catalogue, where `optional` packs are an admin's choice. */
function isCatalogue(value: string | undefined, env: object | undefined): boolean {
  if ((value ?? "*").trim() !== "*") return false;
  const product = starProduct(env);
  // The host's default product (the fixture host's, the fixture) is its catalogue; a product the deployment
  // names installs every pack it lists, as a client repository's do (ADR 0420, amended).
  return !product || product.id === (host.defaultProduct ?? host.preset);
}

/** The pack ids COS_PACKS names: "*" is the deployment's product's packs (`starProduct`). */
function wantedPacks(value: string | undefined, env?: object): string[] {
  const setting = (value ?? "*").trim();
  if (setting === "*") return [...(starProduct(env)?.packs ?? PRODUCT_PACKS)];
  return [
    ...new Set(
      setting
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean),
    ),
  ];
}

/**
 * The packs COS_PACKS lists, in the release's order. Throws `UnknownPackError` for one it lacks.
 * `env` is the deployment's (its `COS_PRODUCT`, for "*"); left out, the deployment's product.
 */
export function listedPacks(value: string | undefined, env?: object): readonly ShippedSource[] {
  const wanted = wantedPacks(value, env);
  const missing = wanted.filter((id) => !SHIPPED_EXTENSIONS.some((pack) => pack.id === id));
  if (missing.length) throw new UnknownPackError(missing);
  const listed = SHIPPED_EXTENSIONS.filter((pack) => wanted.includes(pack.id));
  if (isCatalogue(value, env)) return listed;
  // A pack the deployment's product names (`cos deploy` writes its packs here) is installed in
  // every deployment of it: `optional` is only for the host's own catalogue ("*"), where an admin
  // chooses (lifecycle in the CRM, ADR 0246). ADR 0420, amended 2026-11-22.
  return listed.map(({ optional: _optional, ...pack }) => pack);
}

/** The packs the client's product dropped and its list does not name, each marked `retired`. */
export function retiredPacks(
  env: Pick<ShippedListEnv, "COS_PACKS" | "COS_RETIRED_PACKS" | "COS_PRODUCT">,
) {
  const listed = new Set(wantedPacks(env.COS_PACKS, env));
  const retired = new Set(
    (env.COS_RETIRED_PACKS ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter((id) => id && !listed.has(id)),
  );
  return SHIPPED_EXTENSIONS.filter((pack) => retired.has(pack.id)).map(
    ({ optional: _optional, ...pack }): ShippedSource => ({ ...pack, retired: true }),
  );
}

/** What is wrong with this deployment's COS_PACKS, or null. Read at boot and by ping. */
export function packsProblem(value: string | undefined, env?: object): string | null {
  try {
    listedPacks(value, env);
    return null;
  } catch (error) {
    return (error as Error).message;
  }
}

/**
 * The packs with the switchable parts the client turns on (stage 91 Part E, ADR 1160): its
 * product's `features` and its additions' parts, and the parts its product retired. A client with
 * no product gets none set, so the install keeps what each pack had.
 */
export function withParts(
  packs: readonly ShippedSource[],
  env: Pick<ShippedListEnv, "COS_ADDITIONS">,
  product: (NonNullable<ReturnType<ProductLookup>> & { id: string }) | null = currentProduct(),
): ShippedSource[] {
  if (!product) return [...packs];
  const { on, retired } = clientParts(product.id, env.COS_ADDITIONS, () => product);
  return packs.map((pack) => ({
    ...pack,
    features: on[pack.id] ?? [],
    ...(retired[pack.id]?.length ? { retiredFeatures: retired[pack.id] } : {}),
  }));
}

// By environment, then content hash (stage 66 step 5, ADR 0617): a client's own extensions are
// read from its own files, and never handed to another client that names the same hash.
const orgCache = new WeakMap<object, Map<string, ShippedSource[]>>();

/** The org's own extensions this deployment pins, read from BLOBS and checked. */
export async function orgExtensions(env: ShippedListEnv): Promise<ShippedSource[]> {
  const hash = env.COS_ORG_EXTENSIONS?.trim();
  if (!hash) return [];
  const key = clientKeyOf(env);
  let byHash = orgCache.get(key);
  if (!byHash) {
    byHash = new Map();
    orgCache.set(key, byHash);
  }
  const cached = byHash.get(hash);
  if (cached) return cached;
  if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error("COS_ORG_EXTENSIONS is not a sha256");
  if (!env.BLOBS) throw new Error("COS_ORG_EXTENSIONS is set and there is no BLOBS bucket");
  const object = await env.BLOBS.get(orgExtensionsKey(hash));
  if (!object) throw new Error(`The org's extensions ${hash} are not in BLOBS: run cos deploy`);
  const bytes = await object.arrayBuffer();
  if ((await sha256Hex(bytes)) !== hash) {
    throw new Error("The org's extensions in BLOBS do not match COS_ORG_EXTENSIONS");
  }
  const parsed = JSON.parse(new TextDecoder().decode(bytes)) as {
    extensions: {
      id: string;
      version: string;
      optional?: boolean;
      files: Record<string, string>;
    }[];
  };
  // `optional`, as for a pack: installed by an admin, not at boot (ADR 0246). Local dev's box
  // office fixture is one (scripts/dev-setup.mjs).
  const list: ShippedSource[] = parsed.extensions.map((e) => ({
    id: e.id,
    version: e.version,
    ...(e.optional === true ? { optional: true } : {}),
    files: e.files,
  }));
  byHash.set(hash, list);
  return list;
}

/**
 * Whether this runner is a Vite development build: `vite dev` (apps/app's auxiliary Worker) and the
 * tests. The shipped runner is bundled into the app's production build (`vite build`, stage 68),
 * where `import.meta.env.DEV` is false, so a var set by hand on a deployment cannot turn it on.
 */
const VITE_DEV = (import.meta as { env?: { DEV?: boolean } }).env?.DEV === true;

/** Whether org extensions may hold unlisted packs' ids: the flag, and only in development. */
export function devOrgPacks(env: Pick<ShippedListEnv, "COS_DEV_ORG_PACKS">, dev = VITE_DEV) {
  return dev && env.COS_DEV_ORG_PACKS === "1";
}

/**
 * Everything this deployment installs as shipped: its product's packs, then the org's own. `dev`
 * is for the tests only: whether this is a development build.
 */
export async function shippedExtensions(
  env: ShippedListEnv,
  dev = VITE_DEV,
): Promise<ShippedSource[]> {
  const packs = withParts([...listedPacks(env.COS_PACKS, env), ...retiredPacks(env)], env);
  const own = await orgExtensions(env);
  // An org's extension never takes the id of a pack this release carries, listed or not: a
  // pack's id is what the admin's built-in screens and pack roles are keyed by (stage 47, ADR
  // 0660), so an org extension holding an unlisted pack's id could borrow them. Local development
  // alone delivers some packs as org extensions (scripts/dev-setup.mjs: optional, and Bookings'
  // test variant), which its Vite config says with COS_DEV_ORG_PACKS. The flag fails closed: it
  // counts only in a development build (`devOrgPacks`), never on a deployed Worker.
  const taken = new Set(
    devOrgPacks(env, dev) ? packs.map((p) => p.id) : SHIPPED_EXTENSIONS.map((p) => p.id),
  );
  for (const extension of own) {
    if (taken.has(extension.id)) {
      throw new Error(`The org's extension ${extension.id} has a pack's id`);
    }
  }
  return [...packs, ...own];
}
