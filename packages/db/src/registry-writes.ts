// The operator's writes to the registry (stage 66 step 7, ADR 0618): what `cos client add`, the
// update, `export`, `import`, `remove`, `pause` and `resume` change, over any `RegistryStatements` (the
// registry's binding in a test, or the Postgres registry from `cos`).
//
// Exported as `@composable-os/db/registry-writes`, never from `@composable-os/db`: packages/core
// and the packs cannot name `@composable-os/db/registry*` (registry-unreachable), and no Worker of
// the host imports it (secrets-unreachable reads their sources for `registry-writes`). Each change
// that is more than one row is one batch, so it is all or nothing. Inputs are checked here before
// anything is written, with the same rules the registry's CHECKs and the reader hold.
import { callbackHostname } from "./callbacks.ts";
import {
  CLIENT_ENVIRONMENTS,
  type ClientEnvironmentName,
  type ClientId,
  type ClientRecord,
  type ClientStatus,
  type ClientTier,
  canonicalHostname,
  canonicalSenderDomain,
  clientIdProblem,
  HOSTNAME_SURFACES,
  type HostnameSurface,
  isClientSetting,
  operatorSettingProblem,
  type ProductDomain,
  parseFirstAdmin,
  productHostnameProblem,
  validateClientId,
} from "./registry.ts";
import type { RegistryStatements } from "./registry-statements.ts";

/** Where a client's database is created the first time it is reached (a Durable Object hint). */
export const CLIENT_LOCATION_HINTS = [
  "wnam",
  "enam",
  "sam",
  "weur",
  "eeur",
  "apac",
  "oc",
  "afr",
  "me",
] as const;

/** A client to add: its row, its hostnames (verified, each its surface's address) and settings. */
export interface NewClient {
  id: string;
  environment: ClientEnvironmentName;
  tier: ClientTier;
  repository?: string | null;
  locationHint?: string | null;
  /** Added as an imported single-client deployment (migration 0793): set now, never after. */
  imported?: boolean;
  /**
   * Its hostnames. Each is verified, and its surface's address, unless `verified: false`: a
   * hostname on the client's own domain (its web hostname, and a staff or desk hostname there,
   * stage 67 step 13) is written unverified and verified only once Cloudflare reports its custom
   * hostname active (stage 66 step 8, `verifyHostname`, `promoteHostname`). A surface has at most
   * one verified hostname here and at most one unverified one: a staff hostname on the client's
   * own domain is added beside the verified one on the fleet's, its fallback until it is verified.
   */
  hostnames: { hostname: string; surface: HostnameSurface; verified?: boolean }[];
  /** Deploy-time settings by env name (`CLIENT_SETTINGS`). */
  settings?: Record<string, string>;
}

/**
 * What is wrong with `client` as a new client of a deployment, one line each; none when it can be
 * added. The deployment's callback hostname (`COS_CALLBACK_HOSTNAME`) is no client's.
 */
export function newClientProblems(
  client: NewClient,
  deployment: {
    callbackHostname?: string | null;
    fleetDomain?: string | null;
    /** The products a client may name: the release's (`SettingContext.products`). */
    products?: readonly string[];
    /** The products' domains (`readProductDomains`). */
    productDomains?: readonly string[];
  } = {},
): string[] {
  const problems: string[] = [];
  const idProblem = clientIdProblem(client.id);
  if (idProblem) problems.push(`the id: ${idProblem}`);
  if (!CLIENT_ENVIRONMENTS.includes(client.environment)) {
    problems.push("the environment is live or staging");
  }
  if (client.tier !== "standard" && client.tier !== "bespoke") {
    problems.push("the tier is standard or bespoke");
  }
  if (client.repository != null && !/^[\w.-]+\/[\w.-]+$/.test(client.repository)) {
    problems.push("the repository is owner/name");
  }
  if (
    client.locationHint != null &&
    !(CLIENT_LOCATION_HINTS as readonly string[]).includes(client.locationHint)
  ) {
    problems.push(`the location hint is one of ${CLIENT_LOCATION_HINTS.join(", ")}`);
  }
  const callback = deployment.callbackHostname
    ? callbackHostname({ COS_CALLBACK_HOSTNAME: deployment.callbackHostname })
    : null;
  const seen = new Set<string>();
  const surfaces = new Set<string>();
  const pending = new Set<string>();
  for (const { hostname, surface, verified } of client.hostnames) {
    const canonical = canonicalHostname(hostname);
    if (canonical !== hostname) problems.push(`${hostname} is not a canonical hostname`);
    if (!HOSTNAME_SURFACES.includes(surface)) {
      problems.push(`${hostname}: the surface is ${HOSTNAME_SURFACES.join(", ")}`);
    }
    const misplaced = productHostnameProblem(
      hostname,
      client.id,
      surface,
      deployment.productDomains ?? [],
    );
    if (misplaced) problems.push(`${hostname}: ${misplaced}`);
    if (callback && hostname === callback) {
      problems.push(`${hostname} is the deployment's callback hostname, no client's`);
    }
    if (seen.has(hostname)) problems.push(`${hostname} is named twice`);
    const counted = verified === false ? pending : surfaces;
    if (counted.has(surface)) {
      problems.push(`two ${verified === false ? "unverified " : ""}${surface} hostnames: name one`);
    }
    seen.add(hostname);
    counted.add(surface);
  }
  if (!surfaces.has("staff")) problems.push("a client needs a staff hostname");
  // The operator's settings only, each checked (stage 66 step 9): the same list and checks as a
  // running client's (`setClientSetting`).
  const ownHostnames = client.hostnames.map((h) => h.hostname);
  const appHostnames = client.hostnames.filter((h) => h.surface !== "web").map((h) => h.hostname);
  for (const [name, value] of Object.entries(client.settings ?? {})) {
    const problem = operatorSettingProblem(name, value, {
      ownHostnames,
      appHostnames,
      fleetDomain: deployment.fleetDomain ?? null,
      productDomains: deployment.productDomains ?? [],
      ...(deployment.products ? { products: deployment.products } : {}),
    });
    if (problem) problems.push(problem);
  }
  return problems;
}

// --- Products' domains (stage 133, ADR 1810) ------------------------------------------------

/**
 * Every product's domains, the current one of each first. None on a registry made before stage 133
 * and not upgraded since: a newer `cos` still reads it.
 */
export async function readProductDomains(registry: RegistryStatements): Promise<ProductDomain[]> {
  const made = await registry
    .prepare("SELECT to_regclass('registry_product_domains') IS NOT NULL AS made")
    .first<{ made: boolean | number }>();
  if (!made || Number(made.made) !== 1) return [];
  const { results } = await registry
    .prepare(
      "SELECT domain, product, is_current FROM registry_product_domains ORDER BY product, is_current DESC, domain",
    )
    .all<{ domain: string; product: string; is_current: boolean | number }>();
  return results.map((row) => ({
    domain: row.domain,
    product: row.product,
    current: Number(row.is_current) === 1,
  }));
}

/**
 * Makes `domain` the product's current domain, declaring it when it is new. The one before stays,
 * with its rules, until `removeProductDomain`. The registry refuses one its rows contradict.
 */
export async function setProductDomain(
  registry: RegistryStatements,
  product: string,
  domain: string,
): Promise<void> {
  if (canonicalSenderDomain(domain) !== domain) throw new RangeError(`${domain} is not a domain`);
  await registry.batch([
    registry
      .prepare(
        "UPDATE registry_product_domains SET is_current = FALSE WHERE product = ? AND is_current AND domain <> ?",
      )
      .bind(product, domain),
    registry
      .prepare(
        "INSERT INTO registry_product_domains (domain, product, is_current) VALUES (?, ?, TRUE) ON CONFLICT (domain) DO UPDATE SET is_current = TRUE",
      )
      .bind(domain, product),
  ]);
}

/** Removes a product's domain; the registry refuses while a client has a name under it. */
export async function removeProductDomain(
  registry: RegistryStatements,
  domain: string,
): Promise<void> {
  await registry
    .prepare("DELETE FROM registry_product_domains WHERE domain = ?")
    .bind(domain)
    .run();
}

/** A client's row as the operator reads it: the reader's record and its status. */
export async function readClient(
  registry: RegistryStatements,
  id: ClientId,
): Promise<(ClientRecord & { status: ClientStatus }) | null> {
  const row = await registry
    .prepare(
      "SELECT id, environment, status, tier, repository, location_hint, schema_version, secret_generation, imported FROM registry_clients WHERE id = ?",
    )
    .bind(validateClientId(id))
    .first<{
      id: string;
      environment: ClientEnvironmentName;
      status: ClientStatus;
      tier: ClientTier;
      repository: string | null;
      location_hint: DurableObjectLocationHint | null;
      schema_version: number | null;
      secret_generation: string | null;
      imported: number;
    }>();
  if (!row) return null;
  return {
    id: row.id as ClientId,
    environment: row.environment,
    status: row.status,
    tier: row.tier,
    repository: row.repository,
    locationHint: row.location_hint,
    schemaVersion: row.schema_version === null ? null : Number(row.schema_version),
    secretGeneration: row.secret_generation,
    imported: Number(row.imported) === 1,
  };
}

/** Every client of the registry, with its status, in id order. */
export async function listClients(
  registry: RegistryStatements,
): Promise<(ClientRecord & { status: ClientStatus })[]> {
  const { results } = await registry
    .prepare("SELECT id FROM registry_clients ORDER BY id")
    .all<{ id: string }>();
  const out: (ClientRecord & { status: ClientStatus })[] = [];
  for (const { id } of results) {
    if (clientIdProblem(id)) continue;
    const client = await readClient(registry, id as ClientId);
    if (client) out.push(client);
  }
  return out;
}

/** Whether `id` was a client once and was removed: never used again (migration 0794). */
export async function wasRemoved(registry: RegistryStatements, id: string): Promise<boolean> {
  const row = await registry
    .prepare("SELECT 1 AS one FROM registry_removed_clients WHERE id = ?")
    .bind(id)
    .first();
  return row !== null;
}

/** Hostnames of `hostnames` the registry already holds, with the client that holds each. */
export async function hostnamesTaken(
  registry: RegistryStatements,
  hostnames: string[],
): Promise<{ hostname: string; client: string }[]> {
  const out: { hostname: string; client: string }[] = [];
  for (const hostname of hostnames) {
    const row = await registry
      .prepare("SELECT client FROM registry_hostnames WHERE hostname = ?")
      .bind(hostname)
      .first<{ client: string }>();
    if (row) out.push({ hostname, client: row.client });
  }
  return out;
}

/**
 * Adds a client's rows in one batch: its row **paused** with no schema version (so the host
 * serves nothing of it until its database is made and migrated, and `activateClient` turns it
 * on), its hostnames verified and each its surface's address, and its settings. The registry
 * writes its secret generation itself and refuses a removed id (migrations 0792 to 0794).
 */
export async function addClientRows(
  registry: RegistryStatements,
  client: NewClient,
  /** The fleet's registrable domain: a setting that needs it is refused without it (S-R1). */
  deployment: { fleetDomain?: string | null; products?: readonly string[] } = {},
): Promise<void> {
  const problems = newClientProblems(client, {
    ...deployment,
    productDomains: (await readProductDomains(registry)).map((d) => d.domain),
  });
  if (problems.length) throw new RangeError(`Not a client to add: ${problems.join("; ")}`);
  const id = validateClientId(client.id);
  await registry.batch([
    registry
      .prepare(
        "INSERT INTO registry_clients (id, environment, status, tier, repository, location_hint, imported) VALUES (?, ?, 'paused', ?, ?, ?, ?)",
      )
      .bind(
        id,
        client.environment,
        client.tier,
        client.repository ?? null,
        client.locationHint ?? null,
        client.imported ? 1 : 0,
      ),
    ...client.hostnames.map(({ hostname, surface, verified }) => {
      const on = verified === false ? 0 : 1;
      return registry
        .prepare(
          "INSERT INTO registry_hostnames (hostname, client, surface, verified, is_primary) VALUES (?, ?, ?, ?, ?)",
        )
        .bind(hostname, id, surface, on, on);
    }),
    ...Object.entries(client.settings ?? {}).map(([name, value]) =>
      registry
        .prepare("INSERT INTO registry_settings (client, name, value) VALUES (?, ?, ?)")
        .bind(id, name, value),
    ),
  ]);
}

/**
 * Records the schema version the operator's command saw on a client's database (ADR 0613): what
 * the host compares with its code (`isSchemaBehind`).
 */
export async function recordSchemaVersion(
  registry: RegistryStatements,
  id: ClientId,
  version: number | null,
): Promise<void> {
  if (version !== null && (!Number.isInteger(version) || version < 0)) {
    throw new RangeError("A schema version is a whole number");
  }
  await registry
    .prepare(
      "UPDATE registry_clients SET schema_version = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    )
    .bind(version, validateClientId(id))
    .run();
}

/**
 * Sets a client's status, only from one of `from` (every status when left out). Returns whether
 * it changed: false when the client is not in one of `from`, or not there at all.
 */
export async function setClientStatus(
  registry: RegistryStatements,
  id: ClientId,
  status: ClientStatus,
  from?: readonly ClientStatus[],
): Promise<boolean> {
  const client = validateClientId(id);
  const allowed: readonly ClientStatus[] = from ?? ["active", "paused", "moving"];
  const row = await registry
    .prepare("SELECT status FROM registry_clients WHERE id = ?")
    .bind(client)
    .first<{ status: ClientStatus }>();
  if (!row || row.status === status || !allowed.includes(row.status)) return false;
  // Only from the status just read: a change made meanwhile is not overwritten.
  await registry
    .prepare(
      "UPDATE registry_clients SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = ?",
    )
    .bind(status, client, row.status)
    .run();
  const after = await registry
    .prepare("SELECT status FROM registry_clients WHERE id = ?")
    .bind(client)
    .first<{ status: ClientStatus }>();
  return after?.status === status;
}

/**
 * A client's hostnames as a setting is checked against them: its verified ones (what a setting
 * may name as the client's own) and every one cos-app serves, verified or not (staff, desk and
 * preview: never an allowed origin, stage 67 step 13).
 */
async function hostnamesOf(
  registry: RegistryStatements,
  client: ClientId,
): Promise<{ ownHostnames: string[]; appHostnames: string[] }> {
  const { results } = await registry
    .prepare("SELECT hostname, surface, verified FROM registry_hostnames WHERE client = ?")
    .bind(client)
    .all<{ hostname: string; surface: string; verified: number | boolean }>();
  return {
    ownHostnames: results
      .filter((r) => r.verified === true || Number(r.verified) === 1)
      .map((r) => r.hostname),
    appHostnames: results.filter((r) => r.surface !== "web").map((r) => r.hostname),
  };
}

/**
 * Sets one of the operator's settings of a client (`OPERATOR_SETTINGS`), or removes it with null,
 * refusing any other name and any value its check refuses (stage 66 step 9): the allowlist is
 * here, where the write is, whoever calls it. `COS_FIRST_ADMIN` is written only by
 * `setFirstAdmin`. `fleetDomain` is the fleet's registrable domain, for the checks of origins.
 */
export async function setClientSetting(
  registry: RegistryStatements,
  id: ClientId,
  name: string,
  value: string | null,
  deployment: { fleetDomain?: string | null; products?: readonly string[] } = {},
): Promise<void> {
  const client = validateClientId(id);
  const problem = operatorSettingProblem(name, value, {
    ...(value === null
      ? { ownHostnames: [], appHostnames: [] }
      : {
          ...(await hostnamesOf(registry, client)),
          productDomains: (await readProductDomains(registry)).map((d) => d.domain),
        }),
    fleetDomain: deployment.fleetDomain ?? null,
    ...(deployment.products ? { products: deployment.products } : {}),
  });
  if (problem) throw new RangeError(problem);
  await writeSetting(registry, client, name, value);
}

/**
 * Gives a client its product (stage 81 step 5, ADR 1002), in one registry write: `COS_PRODUCT` and
 * `COS_ADDITIONS` (none: its row removed) set, and its old `COS_PACKS` and `COS_PRESET` rows
 * removed, so no request reads half of it. Each value is checked as `setClientSetting` checks it.
 * `cos client product set` calls it once it has shown that nothing the client sees changes.
 */
export async function setClientProduct(
  registry: RegistryStatements,
  id: ClientId,
  product: string,
  additions: readonly string[],
  /** The products a client may name: the release's (`SettingContext.products`). */
  release: { products?: readonly string[] } = {},
): Promise<void> {
  const client = validateClientId(id);
  const added = additions.join(",");
  for (const [name, value] of [
    ["COS_PRODUCT", product],
    ["COS_ADDITIONS", added],
  ] as const) {
    const problem = operatorSettingProblem(
      name,
      value,
      release.products ? { products: release.products } : {},
    );
    if (problem) throw new RangeError(problem);
  }
  const put = (name: string, value: string) =>
    registry
      .prepare(
        "INSERT INTO registry_settings (client, name, value) VALUES (?, ?, ?) ON CONFLICT (client, name) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP",
      )
      .bind(client, name, value);
  const drop = (name: string) =>
    registry
      .prepare("DELETE FROM registry_settings WHERE client = ? AND name = ?")
      .bind(client, name);
  await registry.batch([
    put("COS_PRODUCT", product),
    added ? put("COS_ADDITIONS", added) : drop("COS_ADDITIONS"),
    drop("COS_PACKS"),
    drop("COS_PRESET"),
  ]);
}

/**
 * Names a client's first admin (`COS_FIRST_ADMIN`, `firstAdminValue`): the one write of it, by
 * `cos client add --admin` and `cos client first-admin`. A value that does not read is refused.
 */
export async function setFirstAdmin(
  registry: RegistryStatements,
  id: ClientId,
  value: string,
): Promise<void> {
  if (!parseFirstAdmin(value)) throw new RangeError("COS_FIRST_ADMIN does not read");
  await writeSetting(registry, validateClientId(id), "COS_FIRST_ADMIN", value);
}

async function writeSetting(
  registry: RegistryStatements,
  client: ClientId,
  name: string,
  value: string | null,
): Promise<void> {
  if (!isClientSetting(name)) throw new RangeError(`${name} is not a client setting`);
  if (value === null) {
    await registry
      .prepare("DELETE FROM registry_settings WHERE client = ? AND name = ?")
      .bind(client, name)
      .run();
    return;
  }
  await registry
    .prepare(
      "INSERT INTO registry_settings (client, name, value) VALUES (?, ?, ?) ON CONFLICT (client, name) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP",
    )
    .bind(client, name, value)
    .run();
}

/**
 * Removes a client's rows in one batch: its secrets, settings and hostnames, then its row, whose
 * DELETE trigger keeps its id in `registry_removed_clients` for good (migration 0794). The host
 * stops serving it within `REGISTRY_REFRESH_MS`.
 */
export async function removeClientRows(registry: RegistryStatements, id: ClientId): Promise<void> {
  const client = validateClientId(id);
  await registry.batch(
    [
      "DELETE FROM registry_secrets WHERE client = ?",
      "DELETE FROM registry_settings WHERE client = ?",
      "DELETE FROM registry_hostnames WHERE client = ?",
      "DELETE FROM registry_clients WHERE id = ?",
    ].map((sql) => registry.prepare(sql).bind(client)),
  );
}

// --- A client's hostnames (stage 66 step 8, ADR 0619) --------------------------------------------

export interface HostnameRow {
  hostname: string;
  surface: HostnameSurface;
  verified: boolean;
  primary: boolean;
  /** The Cloudflare custom hostname this deployment made for it (migration 0799), or null. */
  customHostnameId: string | null;
}

/** A client's hostnames, verified or not, in hostname order. */
export async function listHostnames(
  registry: RegistryStatements,
  id: ClientId,
): Promise<HostnameRow[]> {
  const { results } = await registry
    .prepare(
      "SELECT hostname, surface, verified, is_primary, custom_hostname_id FROM registry_hostnames WHERE client = ? ORDER BY hostname",
    )
    .bind(validateClientId(id))
    .all<{
      hostname: string;
      surface: HostnameSurface;
      verified: number;
      is_primary: number;
      custom_hostname_id: string | null;
    }>();
  return results.map((r) => ({
    hostname: r.hostname,
    surface: r.surface,
    verified: Number(r.verified) === 1,
    primary: Number(r.is_primary) === 1,
    customHostnameId: r.custom_hostname_id ?? null,
  }));
}

/**
 * Records the custom hostname this deployment made for a client's hostname (migration 0799):
 * what makes it this deployment's, so no other deployment's on the same zone is ever acted on.
 */
export async function recordCustomHostnameId(
  registry: RegistryStatements,
  id: ClientId,
  hostname: string,
  customHostnameId: string,
): Promise<void> {
  await registry
    .prepare(
      "UPDATE registry_hostnames SET custom_hostname_id = ? WHERE hostname = ? AND client = ?",
    )
    .bind(customHostnameId, hostname, validateClientId(id))
    .run();
}

/**
 * Adds a hostname to a client, **unverified** (served nowhere until `verifyHostname`). Refused
 * when it is not canonical, when another client holds it (the primary key: a hostname is one
 * client's), or when it is the deployment's callback hostname.
 */
export async function addHostname(
  registry: RegistryStatements,
  id: ClientId,
  hostname: string,
  surface: HostnameSurface,
  deployment: { callbackHostname?: string | null } = {},
): Promise<void> {
  const client = validateClientId(id);
  if (canonicalHostname(hostname) !== hostname) {
    throw new RangeError(`${hostname} is not a canonical hostname`);
  }
  const callback = deployment.callbackHostname
    ? callbackHostname({ COS_CALLBACK_HOSTNAME: deployment.callbackHostname })
    : null;
  if (callback && hostname === callback) {
    throw new RangeError(`${hostname} is the deployment's callback hostname, no client's`);
  }
  const held = await registry
    .prepare("SELECT client FROM registry_hostnames WHERE hostname = ?")
    .bind(hostname)
    .first<{ client: string }>();
  if (held) {
    if (held.client === client) return;
    throw new RangeError(`${hostname} is ${held.client}'s`);
  }
  const misplaced = productHostnameProblem(
    hostname,
    client,
    surface,
    (await readProductDomains(registry)).map((d) => d.domain),
  );
  if (misplaced) throw new RangeError(misplaced);
  await registry
    .prepare(
      "INSERT INTO registry_hostnames (hostname, client, surface, verified, is_primary) VALUES (?, ?, ?, FALSE, FALSE)",
    )
    .bind(hostname, client, surface)
    .run();
}

/**
 * Marks a client's hostname verified, and its surface's address when the surface has none marked
 * yet. Only the operator's command calls it, once Cloudflare reports the hostname's custom
 * hostname and certificate active.
 */
export async function verifyHostname(
  registry: RegistryStatements,
  id: ClientId,
  hostname: string,
): Promise<void> {
  const client = validateClientId(id);
  const row = await registry
    .prepare("SELECT surface FROM registry_hostnames WHERE hostname = ? AND client = ?")
    .bind(hostname, client)
    .first<{ surface: string }>();
  if (!row) throw new RangeError(`${hostname} is not ${client}'s`);
  await registry.batch([
    registry
      .prepare("UPDATE registry_hostnames SET verified = TRUE WHERE hostname = ? AND client = ?")
      .bind(hostname, client),
    registry
      .prepare(
        "UPDATE registry_hostnames SET is_primary = TRUE WHERE hostname = ? AND client = ? AND NOT EXISTS (SELECT 1 FROM registry_hostnames WHERE client = ? AND surface = ? AND is_primary = TRUE)",
      )
      .bind(hostname, client, client, row.surface),
  ]);
}

/**
 * Makes a client's hostname verified and its surface's address, in one batch: the mark taken off
 * the surface's other hostnames first (one marked a surface, migration 0791). For a staff or desk
 * hostname on the client's own domain once Cloudflare reports it active (stage 67 step 13): it
 * takes over from the one on the fleet's domain at once, since a passkey is bound to the hostname
 * it is made on and the sign-in mail and links must name the one that stays.
 */
export async function promoteHostname(
  registry: RegistryStatements,
  id: ClientId,
  hostname: string,
): Promise<void> {
  const client = validateClientId(id);
  const row = await registry
    .prepare("SELECT surface FROM registry_hostnames WHERE hostname = ? AND client = ?")
    .bind(hostname, client)
    .first<{ surface: string }>();
  if (!row) throw new RangeError(`${hostname} is not ${client}'s`);
  await registry.batch([
    registry
      .prepare(
        "UPDATE registry_hostnames SET is_primary = FALSE WHERE client = ? AND surface = ? AND hostname <> ?",
      )
      .bind(client, row.surface, hostname),
    registry
      .prepare(
        "UPDATE registry_hostnames SET verified = TRUE, is_primary = TRUE WHERE hostname = ? AND client = ?",
      )
      .bind(hostname, client),
  ]);
}

/**
 * Removes a client's hostname (its mark first: only a verified hostname may be marked). A
 * client's staff address is never removed this way: a client needs one. A staff hostname that is
 * not its address goes when another is (an unverified one on the client's own domain, or the
 * fleet's one it took over from, stage 67 step 13).
 */
export async function removeHostname(
  registry: RegistryStatements,
  id: ClientId,
  hostname: string,
): Promise<boolean> {
  const client = validateClientId(id);
  const row = await registry
    .prepare("SELECT surface, is_primary FROM registry_hostnames WHERE hostname = ? AND client = ?")
    .bind(hostname, client)
    .first<{ surface: string; is_primary: number | boolean }>();
  if (!row) return false;
  if (row.surface === "staff") {
    const marked = row.is_primary === true || Number(row.is_primary) === 1;
    const other = await registry
      .prepare(
        "SELECT hostname FROM registry_hostnames WHERE client = ? AND surface = 'staff' AND is_primary = TRUE AND hostname <> ?",
      )
      .bind(client, hostname)
      .first<{ hostname: string }>();
    if (marked || !other) throw new RangeError("a client's staff hostname stays");
  }
  await registry
    .prepare("DELETE FROM registry_hostnames WHERE hostname = ? AND client = ?")
    .bind(hostname, client)
    .run();
  return true;
}

// --- Operations: a command's progress, so a re-run carries on (migration 0795) -------------------

export type OperationKind = "add" | "update" | "export" | "import" | "remove";
export type OperationOutcome = "succeeded" | "undone" | "failed";

export interface Operation<S> {
  id: string;
  kind: OperationKind;
  client: string | null;
  state: S;
  startedAt: string;
}

function operationId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return `op-${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/** The unfinished run of `kind` for `client` (null: an update), or null when there is none. */
export async function unfinishedOperation<S>(
  registry: RegistryStatements,
  kind: OperationKind,
  client: string | null,
): Promise<Operation<S> | null> {
  const row = await registry
    .prepare(
      "SELECT id, kind, client, state, started_at FROM registry_operations WHERE kind = ? AND coalesce(client, '') = ? AND finished_at IS NULL",
    )
    .bind(kind, client ?? "")
    .first<{
      id: string;
      kind: OperationKind;
      client: string | null;
      state: string;
      started_at: string;
    }>();
  if (!row) return null;
  return {
    id: row.id,
    kind: row.kind,
    client: row.client,
    // Parsed already (`jsonb`), or text from an older reader.
    state: (typeof row.state === "string" ? JSON.parse(row.state) : row.state) as S,
    startedAt: row.started_at,
  };
}

/** Every unfinished run, of any kind: what `cos client list` shows. */
export async function unfinishedOperations(
  registry: RegistryStatements,
): Promise<{ id: string; kind: OperationKind; client: string | null; startedAt: string }[]> {
  const { results } = await registry
    .prepare(
      "SELECT id, kind, client, started_at FROM registry_operations WHERE finished_at IS NULL ORDER BY started_at",
    )
    .all<{ id: string; kind: OperationKind; client: string | null; started_at: string }>();
  return results.map((r) => ({
    id: r.id,
    kind: r.kind,
    client: r.client,
    startedAt: r.started_at,
  }));
}

/** Starts a run; refused (the unique index) while another run of the kind for it is unfinished. */
export async function beginOperation<S>(
  registry: RegistryStatements,
  kind: OperationKind,
  client: string | null,
  state: S,
): Promise<Operation<S>> {
  const id = operationId();
  await registry
    .prepare("INSERT INTO registry_operations (id, kind, client, state) VALUES (?, ?, ?, ?)")
    .bind(id, kind, client, JSON.stringify(state))
    .run();
  return { id, kind, client, state, startedAt: new Date().toISOString() };
}

/** Records where a run has got to. */
export async function saveOperation<S>(
  registry: RegistryStatements,
  id: string,
  state: S,
): Promise<void> {
  await registry
    .prepare(
      "UPDATE registry_operations SET state = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND finished_at IS NULL",
    )
    .bind(JSON.stringify(state), id)
    .run();
}

/** Ends a run, with its outcome and its last state. */
export async function finishOperation<S>(
  registry: RegistryStatements,
  id: string,
  outcome: OperationOutcome,
  state: S,
): Promise<void> {
  await registry
    .prepare(
      "UPDATE registry_operations SET state = ?, outcome = ?, finished_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND finished_at IS NULL",
    )
    .bind(JSON.stringify(state), outcome, id)
    .run();
}

// --- The operator's Worker, one command at a time (migration 0795; review of #526, S1) -----------

/** Who holds the operator's Worker now, when another command does. */
export interface OperatorSessionHeld {
  command: string;
  until: number;
}

/**
 * Takes the operator's Worker for one command's run (`holder`), until `now + ttlMs`: refused while
 * another run holds it and its time has not run out, unless `takeOver` (the operator's deliberate
 * choice, when a command was killed). The run that holds it renews it with the same call.
 */
export async function takeOperatorSession(
  registry: RegistryStatements,
  holder: string,
  command: string,
  ttlMs: number,
  options: { now?: number; takeOver?: boolean } = {},
): Promise<{ taken: true } | { taken: false; held: OperatorSessionHeld }> {
  const now = options.now ?? Date.now();
  await registry
    .prepare(
      `INSERT INTO registry_operator_session (id, holder, command, until) VALUES ('operator', ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET holder = excluded.holder, command = excluded.command, until = excluded.until
       WHERE registry_operator_session.holder = excluded.holder OR registry_operator_session.until < ? OR ? = TRUE`,
    )
    .bind(holder, command, now + ttlMs, now, options.takeOver === true)
    .run();
  const row = await registry
    .prepare("SELECT holder, command, until FROM registry_operator_session WHERE id = 'operator'")
    .first<{ holder: string; command: string; until: number }>();
  if (row?.holder === holder) return { taken: true };
  return {
    taken: false,
    held: { command: row?.command ?? "another command", until: Number(row?.until ?? 0) },
  };
}

/** Whether `holder` holds the operator's Worker now. */
export async function holdsOperatorSession(
  registry: RegistryStatements,
  holder: string,
): Promise<boolean> {
  const row = await registry
    .prepare("SELECT holder FROM registry_operator_session WHERE id = 'operator'")
    .first<{ holder: string }>();
  return row?.holder === holder;
}

/** Gives the operator's Worker back, if `holder` still holds it. */
export async function releaseOperatorSession(
  registry: RegistryStatements,
  holder: string,
): Promise<void> {
  await registry
    .prepare("DELETE FROM registry_operator_session WHERE id = 'operator' AND holder = ?")
    .bind(holder)
    .run();
}

// --- A client's settings, read back (stage 66 step 9, `cos client setting list`) -----------------

/** A client's own settings rows, by name (none: every setting inherited or empty). */
export async function readClientSettings(
  registry: RegistryStatements,
  id: ClientId,
): Promise<Record<string, string>> {
  const { results } = await registry
    .prepare("SELECT name, value FROM registry_settings WHERE client = ? ORDER BY name")
    .bind(validateClientId(id))
    .all<{ name: string; value: string }>();
  return Object.fromEntries(results.map((r) => [r.name, r.value]));
}

/** A client's staff hostname: its marked verified one, else any verified one, else null. */
export async function staffHostnameOf(
  registry: RegistryStatements,
  id: ClientId,
): Promise<string | null> {
  const row = await registry
    .prepare(
      "SELECT hostname FROM registry_hostnames WHERE client = ? AND surface = 'staff' AND verified = TRUE ORDER BY is_primary DESC, hostname LIMIT 1",
    )
    .bind(validateClientId(id))
    .first<{ hostname: string }>();
  return row?.hostname ?? null;
}
