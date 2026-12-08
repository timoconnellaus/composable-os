// The client's environment (stage 66 step 3, ADR 0613): given the real `env` of a Worker and a
// client, an object shaped like that `env` for that client. `DB` is the client's database, its
// settings come from the registry, and each shared binding is in it only through a wrapper that
// reaches that client's part alone. Everything below an entry reads `env` as it does today.
//
// With no registry bound (no REGISTRY), the deployment serves one client, as every deployment
// did before stage 66: the client's environment IS the real `env`, `DB` is its D1 binding, and
// nothing here is read. A self-hosted install and a client in its own account run that way. On
// Postgres (`COS_DATABASE = "postgres"`, stage 67 step 12) it is the real `env` with `DB` the
// handle for its one schema (`singleClientEnv`).
//
// On a many-client host, refusal is the default: an environment is handed out only with
// `served: true`, for a client the registry has, of this deployment's environment, `active`,
// with its schema not behind the code, reached on a verified hostname. Every other answer is
// `served: false` with the reason and no environment at all.
//
// Exported as `@composable-os/db/client-environment`, never from `@composable-os/db`. Building an
// environment (client-environment-build.ts) is internal: only the directory does it.

import { callbackHostname, isCallbackHostname } from "./callbacks.ts";
import {
  buildDraftEnvironment,
  PREVIEW_COPY_NAME,
  type SchemaPreviewCopy,
} from "./client-draft.ts";
import {
  BINDING_WRAPPERS,
  type BindingWrapper,
  buildClientEnvironment,
  clientOf,
  clientStampOf,
  envNameUse,
  type HostBindings,
  hasBindingWrapper,
  keepRateLimitApart,
  withOAuthHelpers,
} from "./client-environment-build.ts";
import type { CrmDb } from "./handle.ts";
import { expectedSchemaVersion } from "./migrate.ts";
import { createPostgresCrmDb } from "./postgres.ts";
import { draftSchemaName, singleClientDraftSchema } from "./postgres-draft.ts";
import {
  clientDatabase,
  clientSchemaName,
  hyperdriveConnection,
  REGISTRY_SCHEMA,
  readPostgresRegistry,
  readPostgresRegistryStamp,
  readPostgresSecretRows,
  registryDb,
} from "./postgres-fleet.ts";
import { previewCopyOverSchema, schemaPreviewCopy } from "./postgres-preview.ts";
import {
  CLIENT_ENVIRONMENTS,
  type ClientAddresses,
  type ClientEnvironmentName,
  type ClientId,
  type ClientRecord,
  canonicalHostname,
  type HostnameSurface,
  isClientId,
  isSchemaBehind,
  type RegistrySnapshot,
  readRegistry,
  readRegistryStamp,
} from "./registry.ts";
import {
  fleetConnection,
  POSTGRES_REGISTRY,
  postgresRegistryOf,
  type RegistryKind,
  registryKind,
} from "./registry-kind.ts";
import { ROOT_KEY_VAR } from "./registry-sealing.ts";
import {
  deriveClientSecrets,
  type OpeningKeyring,
  openClientSecrets,
  openingKeyringOf,
  SECRET_ROWS_SQL,
  type SecretRow,
} from "./registry-secrets.ts";

export type { BindingWrapper, HostBindings, RegistryKind };
export {
  BINDING_WRAPPERS,
  clientOf,
  clientStampOf,
  envNameUse,
  hasBindingWrapper,
  keepRateLimitApart,
  POSTGRES_REGISTRY,
  postgresRegistryOf,
  registryKind,
  withOAuthHelpers,
};

/** One client, or many: whether REGISTRY is bound, or the registry is on Postgres. */
export type HostMode = "single" | "many";

/** The value of `COS_DATABASE` that puts a single-client deployment on Postgres. */
export const POSTGRES_DATABASE = "postgres";

/** The real env of a single-client deployment on Postgres → its env with `DB` the schema's handle. */
const singleOnPostgres = new WeakMap<object, object>();

/**
 * A single-client deployment's environment: the real `env` unchanged on D1; on Postgres
 * (`COS_DATABASE = "postgres"`, stage 67 step 12) the real `env` with `DB` the handle for its one
 * schema (`COS_SCHEMA`) through HYPERDRIVE, the same object for every request of the isolate (auth's
 * caches are keyed by it). Fails closed on a deployment that says it is on Postgres and cannot be,
 * or that has a D1 `DB` bound too: one database, never two.
 */
export function singleClientEnv<E extends object>(env: E): E {
  const bindings = env as Partial<HostBindings> & { DB?: unknown };
  if (bindings.COS_DATABASE === undefined) return env;
  const made = singleOnPostgres.get(env);
  if (made) return made as E;
  if (bindings.COS_DATABASE !== POSTGRES_DATABASE) {
    throw new Error(
      `COS_DATABASE must be "${POSTGRES_DATABASE}" when set (got ${JSON.stringify(bindings.COS_DATABASE)})`,
    );
  }
  if (!bindings.HYPERDRIVE?.connectionString) {
    throw new Error("COS_DATABASE is postgres without a HYPERDRIVE binding: no database to reach");
  }
  if (!bindings.COS_SCHEMA) throw new Error("COS_DATABASE is postgres without COS_SCHEMA");
  if (bindings.DB !== undefined) {
    throw new Error("COS_DATABASE is postgres and a D1 DB is bound: a host has one database");
  }
  const connection = hyperdriveConnection(bindings.HYPERDRIVE, {
    onError: (error) => console.warn(`a Postgres connection ended: ${error.message}`),
  });
  const schema = bindings.COS_SCHEMA;
  // The builder's preview copy: a schema beside the deployment's (postgres-preview.ts), its draft
  // scope made over this environment when first asked for.
  const copy = previewCopyOverSchema(
    { connection, source: schema, draft: singleClientDraftSchema(schema) },
    (database) => buildDraftEnvironment(built, { database, client: null }),
  );
  // Extensible, as the real `env` the runtime gives is: the OAuth library adds its helpers to the
  // environment it is handed (`OAUTH_PROVIDER`), as it does to a single client's on D1. Its
  // database and preview copy are fixed: nothing replaces the one database.
  const built = { ...env } as E;
  for (const [name, value] of [
    ["DB", createPostgresCrmDb({ connection, schema })],
    [PREVIEW_COPY_NAME, copy],
  ] as const) {
    Object.defineProperty(built, name, {
      value,
      enumerable: true,
      writable: false,
      configurable: false,
    });
  }
  singleOnPostgres.set(env, built);
  return built;
}

export function hostMode(env: object): HostMode {
  const bindings = env as Partial<HostBindings>;
  const kind = registryKind(env);
  if (kind === null) return "single";
  if (kind === "postgres") return "many";
  // Fail closed: a registry with nowhere to open clients' databases is a broken deployment,
  // never a reason to serve every client from the one D1 database.
  if (!bindings.CLIENT_DB_QUERIES) {
    throw new Error(
      "REGISTRY is bound without CLIENT_DB_QUERIES: no client's database can be opened",
    );
  }
  return "many";
}

/** The deployment's own environment, from `COS_HOST_ENVIRONMENT`; required on a many-client host. */
export function hostEnvironment(env: object): ClientEnvironmentName {
  const value = (env as Partial<HostBindings>).COS_HOST_ENVIRONMENT;
  if (!CLIENT_ENVIRONMENTS.includes(value as ClientEnvironmentName)) {
    throw new Error(
      `COS_HOST_ENVIRONMENT must be "live" or "staging" on a host with a registry (got ${JSON.stringify(value ?? null)})`,
    );
  }
  return value as ClientEnvironmentName;
}

// --- What the directory answers ------------------------------------------------------------

/**
 * Why a client is not served. `unknown`: no such client on this deployment (or one of the other
 * environment); `unverified`: a hostname the registry holds but has not verified; `paused`;
 * `moving` (never served: writes during an export would be lost); `schema-behind` (its database
 * is behind the code: the "being updated" page). An entry answers every refusal but
 * `schema-behind` the same as an unknown hostname.
 */
export type Refusal = "unknown" | "unverified" | "paused" | "moving" | "schema-behind";

/** A client by id: its environment only when served. */
export type ClientAdmission<E> =
  | { served: true; client: ClientRecord; env: E }
  | { served: false; refused: Refusal; client: ClientRecord | null };

/** A request's client by hostname: its environment only when served. */
export type HostnameAdmission<E> =
  | { served: true; client: ClientRecord; surface: HostnameSurface; env: E }
  | { served: false; refused: Refusal; client: ClientRecord | null };

// --- The directory: the registry as a host reads it ----------------------------------------

/** How a directory reads its registry, on D1 or on Postgres. */
interface RegistryReader {
  stamp(): Promise<string>;
  snapshot(): Promise<RegistrySnapshot>;
  secretRows(client: ClientId): Promise<readonly SecretRow[]>;
  /** The client's database, on Postgres (its schema's handle); null on D1 (cos-client-db). */
  database(client: ClientId): CrmDb | null;
  /** Its preview copy, a schema beside its own, on Postgres; null on D1 (cos-client-db's). */
  copy(client: ClientId): SchemaPreviewCopy | null;
}

function d1Registry(registry: D1Database): RegistryReader {
  return {
    stamp: () => readRegistryStamp(registry),
    snapshot: () => readRegistry(registry),
    secretRows: async (client) =>
      (await registry.prepare(SECRET_ROWS_SQL).bind(client).all<SecretRow>()).results,
    database: () => null,
    copy: () => null,
  };
}

function postgresRegistry(env: HostBindings, options: ClientDirectoryOptions): RegistryReader {
  const connection = fleetConnection(env);
  const registry = registryDb(connection, options.registrySchema ?? REGISTRY_SCHEMA);
  const prefix = options.schemaPrefix ? { prefix: options.schemaPrefix } : {};
  return {
    stamp: () => readPostgresRegistryStamp(registry),
    snapshot: () => readPostgresRegistry(registry),
    secretRows: (client) => readPostgresSecretRows(registry, client),
    database: (client) => clientDatabase(connection, client, prefix),
    copy: (client) =>
      schemaPreviewCopy({
        connection,
        source: clientSchemaName(client, options.schemaPrefix),
        draft: draftSchemaName(client, options.draftSchemaPrefix),
      }),
  };
}

/** How often, at most, a directory reads the registry's version stamp. */
export const REGISTRY_REFRESH_MS = 10_000;

export interface ClientDirectoryOptions {
  /** How long a read of the registry is used before its stamp is read again. */
  refreshMs?: number;
  now?: () => number;
  /**
   * The schema version this code expects (tests). By default the registry's database's: on
   * Postgres the baseline's until the switch (`expectedSchemaVersion`), on D1 `CORE_SCHEMA_VERSION`.
   */
  codeSchemaVersion?: number;
  /** On Postgres: the registry's schema (tests; a deployment's is `registry`). */
  registrySchema?: string;
  /** On Postgres: the first part of each client's schema name (tests; a deployment's is `c`). */
  schemaPrefix?: string;
  /** On Postgres: the first part of each preview copy's schema name (tests; a deployment's is `d`). */
  draftSchemaPrefix?: string;
}

/**
 * The registry as one isolate of a many-client host reads it: the whole registry held in memory,
 * read again only when its stamp has changed, and the stamp read at most once every
 * `refreshMs`. A hostname is matched exactly, in memory, so an unknown hostname costs the
 * registry nothing. Each served client's environment is built once per stamp and is then the
 * same frozen object for every request (auth's caches are keyed by the `env` object).
 *
 * What it holds is keyed by client id (environments) or by exact hostname (the match): nothing
 * of one client is ever answered for another. Only clients of the deployment's environment
 * (`COS_HOST_ENVIRONMENT`) are found.
 *
 * A failed read of the registry fails the call: the directory never serves a stale copy, so a
 * registry outage stops every client of the deployment (ADR 0613, "Availability").
 */
export class ClientDirectory<E extends HostBindings = HostBindings> {
  readonly #env: E;
  readonly #registry: RegistryReader;
  readonly #environment: ClientEnvironmentName;
  readonly #refreshMs: number;
  readonly #now: () => number;
  readonly #codeSchemaVersion: number;
  #snapshot: RegistrySnapshot | null = null;
  #checkedAt = Number.NEGATIVE_INFINITY;
  /** Each refresh takes a ticket; a refresh older than the last one applied is discarded. */
  #tickets = 0;
  #applied = 0;
  readonly #environments = new Map<ClientId, E>();
  /** The sealing keys, imported once (non-extractable `CryptoKey`s). */
  #keyring: OpeningKeyring | null | undefined;
  #warnedNoRoot = false;

  constructor(env: E, options: ClientDirectoryOptions = {}) {
    if (hostMode(env) !== "many") throw new Error("No REGISTRY binding: one client, no directory");
    this.#env = env;
    this.#registry =
      registryKind(env) === "postgres"
        ? postgresRegistry(env, options)
        : d1Registry(env.REGISTRY as D1Database);
    this.#environment = hostEnvironment(env);
    // One clear failure where the directory is made, not one per request: a callback hostname
    // that is not canonical (upper case, a port) is a broken deployment (step 7 checks it first).
    callbackHostname(env);
    // The fake gatekeepers keep one deployment's fake books and accept a fixed signing secret on
    // localhost: never on a host of many clients (ADR 0616).
    refuseFakeGatekeeper(env);
    // Two keys for two purposes (#515, S4): one value for both is a deployment that rotated
    // neither apart, refused where the directory is made (review of #520).
    const keys = env as { COS_BINDING_KEY?: string; COS_PROPS_KEY?: string };
    if (keys.COS_BINDING_KEY && keys.COS_BINDING_KEY === keys.COS_PROPS_KEY) {
      throw new Error("COS_PROPS_KEY must not be COS_BINDING_KEY: they sign different things");
    }
    this.#refreshMs = options.refreshMs ?? REGISTRY_REFRESH_MS;
    this.#now = options.now ?? Date.now;
    this.#codeSchemaVersion =
      options.codeSchemaVersion ??
      expectedSchemaVersion(registryKind(env) === "postgres" ? "postgres" : "d1");
  }

  /** The schema version a client's database must be at to be served (`isSchemaBehind`). */
  get codeSchemaVersion(): number {
    return this.#codeSchemaVersion;
  }

  /** The deployment's environment, the only one this directory finds clients of. */
  get environment(): ClientEnvironmentName {
    return this.#environment;
  }

  /** The registry as last read, read again when its stamp has changed. */
  async snapshot(): Promise<RegistrySnapshot> {
    const now = this.#now();
    if (this.#snapshot && now - this.#checkedAt < this.#refreshMs) return this.#snapshot;
    // Each request reads for itself: a promise of one request's I/O cannot be awaited by another
    // in the Workers runtime, so two requests arriving together each read the stamp once.
    return this.#refresh(now);
  }

  async #refresh(now: number): Promise<RegistrySnapshot> {
    const ticket = ++this.#tickets;
    const current = this.#snapshot;
    let next: RegistrySnapshot;
    if (current && (await this.#registry.stamp()) === current.stamp) {
      next = current;
    } else {
      next = await this.#registry.snapshot();
    }
    // A read that started before one already applied is older: it never replaces it (otherwise a
    // removed client could come back until the next check).
    if (ticket < this.#applied) return this.#snapshot ?? next;
    this.#applied = ticket;
    this.#checkedAt = now;
    if (next !== current) {
      this.#snapshot = next;
      // A changed registry may have changed any client's settings: every environment is rebuilt.
      this.#environments.clear();
      if (next.problems.length > 0) {
        console.warn(
          `registry ${next.stamp}: ${next.problems.length} row(s) left out: ${next.problems.join("; ")}`,
        );
      }
    }
    return next;
  }

  #ofThisDeployment(client: ClientRecord | undefined): ClientRecord | null {
    return client && client.environment === this.#environment ? client : null;
  }

  /** A client's record by id (no environment), or null when this deployment has none. */
  async client(id: string): Promise<ClientRecord | null> {
    if (!isClientId(id)) return null;
    return this.#ofThisDeployment((await this.snapshot()).clients.get(id));
  }

  async #admit(
    snapshot: RegistrySnapshot,
    record: ClientRecord | null,
  ): Promise<ClientAdmission<E>> {
    if (!record) return { served: false, refused: "unknown", client: null };
    if (record.status === "moving") return { served: false, refused: "moving", client: record };
    if (record.status !== "active") return { served: false, refused: "paused", client: record };
    if (isSchemaBehind(record, this.#codeSchemaVersion)) {
      return { served: false, refused: "schema-behind", client: record };
    }
    const cached = this.#environments.get(record.id);
    if (cached) return { served: true, client: record, env: cached };
    const database = this.#registry.database(record.id);
    const copy = this.#registry.copy(record.id);
    const built = buildClientEnvironment(this.#env, {
      client: record,
      settings: snapshot.settings.get(record.id) ?? {},
      ...(await this.#secretsOf(record)),
      ...(snapshot.addresses.has(record.id)
        ? { addresses: snapshot.addresses.get(record.id) as ClientAddresses }
        : {}),
      senderDomains: snapshot.senderDomains.get(record.id) ?? [],
      ...(database ? { database } : {}),
      ...(copy ? { copy } : {}),
    }) as E;
    // Two requests may build at once: the first one kept is every later request's. One built
    // from a registry read since replaced serves its own request and is not kept.
    const kept = this.#environments.get(record.id);
    if (kept) return { served: true, client: record, env: kept };
    if (this.#snapshot === snapshot) this.#environments.set(record.id, built);
    return { served: true, client: record, env: built };
  }

  /**
   * The client's derived and given secrets (ADR 0616). The plaintext exists only here, on its
   * way into the client's environment, and then in that frozen environment, which the directory
   * keeps until the registry's stamp changes (a secret written, changed or removed moves it).
   * The snapshot holds none of it: a client's sealed rows are read now, for that client alone.
   */
  async #secretsOf(record: ClientRecord): Promise<{
    derived?: Record<string, string>;
    given: Record<string, string>;
    imported: Record<string, string>;
  }> {
    const root = this.#env.COS_ROOT_KEY;
    if (!root && !this.#warnedNoRoot) {
      this.#warnedNoRoot = true;
      console.warn(
        `${ROOT_KEY_VAR} is not set: no client's auth or desk secret can be derived, so none can sign in`,
      );
    }
    const problems: string[] = [];
    if (root && !record.secretGeneration) {
      problems.push("it has no secret generation, so no secret of it is derived");
    }
    const derived =
      root && record.secretGeneration
        ? await deriveClientSecrets(root, {
            environment: record.environment,
            client: record.id,
            generation: record.secretGeneration,
          })
        : undefined;
    // Kept as the keys, never as a promise: one request's promise is not another's to await.
    if (this.#keyring === undefined) this.#keyring = await openingKeyringOf(this.#env);
    const opened = await openClientSecrets(
      await this.#registry.secretRows(record.id),
      this.#keyring,
      record.environment,
      record.id,
      record.imported,
    );
    problems.push(...opened.problems);
    if (problems.length > 0) console.warn(`client ${record.id}: ${problems.join("; ")}`);
    return { ...(derived ? { derived } : {}), given: opened.given, imported: opened.imported };
  }

  /**
   * The client a request is for, from its hostname (`new URL(request.url).hostname`, or a
   * hostname a web app passes): the verified hostname equal to it, once canonical. Never a
   * suffix, a pattern or a client named in the hostname. Served only as `environmentFor` serves.
   */
  async clientForHostname(host: string | null | undefined): Promise<HostnameAdmission<E>> {
    const hostname = canonicalHostname(host);
    if (!hostname) return { served: false, refused: "unknown", client: null };
    // The deployment's callback address is no client's, even if the registry named it one's.
    if (isCallbackHostname(this.#env, hostname)) {
      return { served: false, refused: "unknown", client: null };
    }
    const snapshot = await this.snapshot();
    const match = snapshot.hostnames.get(hostname);
    if (!match) {
      const refused = snapshot.unverified.has(hostname) ? "unverified" : "unknown";
      return { served: false, refused, client: null };
    }
    const admission = await this.#admit(
      snapshot,
      this.#ofThisDeployment(snapshot.clients.get(match.client)),
    );
    return admission.served ? { ...admission, surface: match.surface } : admission;
  }

  /** The client's environment, by id: the same object until the registry changes. */
  async environmentFor(id: string): Promise<ClientAdmission<E>> {
    const snapshot = await this.snapshot();
    if (!isClientId(id)) return { served: false, refused: "unknown", client: null };
    return this.#admit(snapshot, this.#ofThisDeployment(snapshot.clients.get(id)));
  }

  /** Every active client's id, for a cron's fan-out (one message per client, step 4). */
  async activeClients(): Promise<ClientId[]> {
    const snapshot = await this.snapshot();
    return [...snapshot.clients.values()]
      .filter((client) => this.#ofThisDeployment(client) && client.status === "active")
      .map((client) => client.id);
  }
}

/**
 * The fake gatekeepers keep one deployment's fake books and accept a fixed signing secret on
 * localhost: never on a host of many clients (ADR 0616). Thrown where the directory is made, and
 * at the runner's entry, where a fake gatekeeper's call may reach no directory (stage 66 step 4).
 */
export function refuseFakeGatekeeper(env: object): void {
  const flags = env as Record<string, unknown>;
  if (flags.INTEGRATIONS_FAKE_PROVIDER === "true" || flags.GATEKEEPER_FAKE !== undefined) {
    throw new Error(
      "A host of many clients cannot run the fake gatekeeper: unset INTEGRATIONS_FAKE_PROVIDER and the GATEKEEPER_FAKE binding",
    );
  }
}

/** One directory per real `env` object (one per isolate), made the first time it is asked for. */
const directories = new WeakMap<object, ClientDirectory<HostBindings>>();

/**
 * The directory of a many-client host's `env`, or null on a single-client deployment. It takes
 * no options: the deployment's environment is read from `env` itself (`COS_HOST_ENVIRONMENT`),
 * so every caller gets the same directory with the same filter.
 */
export function hostDirectory<E extends HostBindings>(env: E): ClientDirectory<E> | null {
  if (hostMode(env) === "single") return null;
  let directory = directories.get(env) as ClientDirectory<E> | undefined;
  if (!directory) {
    directory = new ClientDirectory(env);
    directories.set(env, directory as unknown as ClientDirectory<HostBindings>);
  }
  return directory;
}

// --- What the entries call (step 4) --------------------------------------------------------

/** A single-client deployment: every request is its one client's, with the real `env`. */
export interface SingleClient<E> {
  mode: "single";
  served: true;
  env: E;
}

/** Which client a request is for, and its environment only when it is served. */
export type RequestClient<E> = SingleClient<E> | ({ mode: "many" } & HostnameAdmission<E>);

/** The environment for a client an entry already knows, only when it is served. */
export type EnvironmentAdmission<E> = SingleClient<E> | ({ mode: "many" } & ClientAdmission<E>);

/**
 * The client a request is for, from its hostname, and that client's environment when it is
 * served. On a single-client deployment the hostname is not read, and `env` is the real one,
 * unchanged. On a many-client host, anything but `served: true` is refused (step 4 answers an
 * unknown hostname's 404, or for `schema-behind` the "being updated" page).
 */
export async function clientForRequest<E extends HostBindings>(
  env: E,
  hostname: string | null | undefined,
): Promise<RequestClient<E>> {
  const directory = hostDirectory(env);
  if (!directory) return { mode: "single", served: true, env: singleClientEnv(env) };
  return { mode: "many", ...(await directory.clientForHostname(hostname)) };
}

/**
 * The environment for `client`, given by an entry that already knows it (the runner called by the
 * app, a queue message's stamp, a Durable Object's name: step 4). On a single-client deployment
 * there is no client to name: `client` must be null, and the real `env` comes back unchanged. On
 * a many-client host, served only as the directory serves.
 */
export async function environmentFor<E extends HostBindings>(
  env: E,
  client: string | null,
): Promise<EnvironmentAdmission<E>> {
  const directory = hostDirectory(env);
  if (!directory) {
    if (client !== null) {
      throw new Error("A client was named on a single-client deployment, which has no registry");
    }
    return { mode: "single", served: true, env: singleClientEnv(env) };
  }
  if (client === null) throw new Error("A many-client host needs the client for its environment");
  return { mode: "many", ...(await directory.environmentFor(client)) };
}
