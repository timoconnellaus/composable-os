// A fleet on Postgres (stage 67 step 10, ADR 1101; stage 67 "A schema per client"): one database
// holds the registry as a schema of its own (`registry`) and every client as a schema
// (`c_<client id>`), reached through one Hyperdrive binding. This module names the schemas, makes
// the database ready, makes and drops a client's schema, opens a client's handle and reads the
// registry. Chosen by configuration
// (`COS_REGISTRY = "postgres"`, client-environment.ts).
//
// - **A schema's name is the registry's rule, never input:** `clientSchemaName` of a client id
//   `validateClientId` accepts, hyphens as underscores (an id has no underscore, so two ids never
//   give one name).
// - **The path is set by the handle, per unit** (postgres.ts): a client's handle is made for its
//   schema and nothing else, so no statement names a schema and no path is left on a connection.
// - **One connection source per binding:** a fresh pg client per unit through Hyperdrive, which
//   pools the server's connections. Nothing holds a socket between units, so one handle serves
//   every request of a client in an isolate (the Workers runtime refuses a socket opened by one
//   request to another).
//
// Exported as `@composable-os/db/postgres-fleet`, never from `@composable-os/db`.
import { CompiledQuery } from "kysely";
import type { Pool, PoolClient } from "pg";
import pg from "pg";
import type { CrmDb } from "./handle.ts";
import {
  assertSchemaName,
  createPostgresCrmDb,
  createPostgresPool,
  type PostgresConnection,
  prepareDatabase,
} from "./postgres.ts";
import type { PostgresBaseline } from "./postgres-files.ts";
import { splitPostgresStatements } from "./postgres-files.ts";
import { flag } from "./postgres-forms.ts";
import { baselineMigrationName, POSTGRES_MIGRATIONS_TABLE_SQL } from "./postgres-migrations.ts";
import { dropQueryReaderStatements, queryReaderStatements } from "./query-sql.ts";
import {
  type ClientEnvironmentName,
  type ClientId,
  type ClientRecord,
  type ClientStatus,
  type ClientTier,
  type RegistrySnapshot,
  registrySnapshotOf,
  stampOf,
  validateClientId,
} from "./registry.ts";
import { SECRET_ROWS_SQL, type SecretRow } from "./registry-secrets.ts";

/** The registry's schema in the fleet's database. */
export const REGISTRY_SCHEMA = "registry";

/** The first part of every client's schema name: `c_<client id>`. */
export const CLIENT_SCHEMA_PREFIX = "c";

const PREFIX = /^[a-z][a-z0-9]{0,15}$/;

/**
 * A client's schema: `c_` and its id with hyphens as underscores. Only a valid client id is
 * accepted; a schema is never named from anything else. `prefix` is for tests, which share one
 * database with other runs.
 */
export function clientSchemaName(client: ClientId | string, prefix = CLIENT_SCHEMA_PREFIX): string {
  const id = validateClientId(client);
  if (!PREFIX.test(prefix)) throw new RangeError(`not a schema prefix: ${JSON.stringify(prefix)}`);
  return assertSchemaName(`${prefix}_${id.replaceAll("-", "_")}`);
}

// --- Connections ------------------------------------------------------------------------------

/** What a Hyperdrive binding gives the handle (the Workers type has more). */
export interface HyperdriveLike {
  connectionString: string;
}

const connections = new WeakMap<object, PostgresConnection>();

/** The protocol's Terminate message: 'X' and its length. */
const TERMINATE = new Uint8Array([0x58, 0, 0, 0, 4]);

/** What `endServerFirst` reads of pg's client, which @types/pg does not declare. */
interface EndingClient {
  _ending?: boolean;
  _ended?: boolean;
  connection?: {
    /** pg-cloudflare's socket: `_cfSocket` is the runtime's, null once it is closed. */
    stream?: {
      write?: (data: Uint8Array) => unknown;
      _cfSocket?: { close(): Promise<void> } | null;
    };
    once?: (event: "end", listener: () => void) => unknown;
  };
}

/**
 * Ends a unit's client the way the protocol describes: Terminate, then the server closes the
 * socket and the client's side follows. pg's `end()` closes its side straight after writing
 * Terminate, and the side that closes first holds the connection's TIME_WAIT. Through Docker
 * Desktop's port proxy (the local Postgres and CI's) a client-first close at a few hundred
 * connections a second, a unit each, failed new connections with "Connection terminated
 * unexpectedly" and nothing in the server's log: 9,491 of 38,400 units in 40 s from one test file
 * (stage 67 step 9); server-first, none. Through Hyperdrive the order changes nothing the code sees.
 * A server that does not close within 5 s is closed on as before. Nothing waits for any of it.
 */
function endServerFirst(client: pg.Client): void {
  const own = client as unknown as EndingClient;
  const wire = own.connection;
  if (own._ended || !wire?.stream?.write || !wire.once) {
    void client.end().catch(() => {});
    return;
  }
  // The server's close is then the end pg expects, not "Connection terminated unexpectedly".
  own._ending = true;
  const fallback = setTimeout(() => void client.end().catch(() => {}), 5_000);
  // The server's close ends only the socket's readable side: the runtime keeps the socket open
  // until it is closed here, and a Durable Object holding one could not be evicted (the app's
  // assistant thread hung on its restart). Closing after the server is a passive close: no
  // TIME_WAIT on this side.
  const socket = wire.stream._cfSocket;
  wire.once("end", () => {
    clearTimeout(fallback);
    void socket?.close().catch(() => {});
  });
  wire.stream.write(TERMINATE);
}

/**
 * Tests only: `hyperdriveConnection(binding)` answers `connection` (a meter over the fleet's
 * connection, @composable-os/db/testing/database-meter's `meterSchemas`), so a host given that
 * binding sends every unit through it.
 */
export function useHyperdriveConnection(
  binding: HyperdriveLike,
  connection: PostgresConnection,
): void {
  connections.set(binding, connection);
}

/**
 * The Node host's database (stage 68 step 7): one pool per process, in place of Hyperdrive, and
 * the binding the code reads (`HYPERDRIVE`, the name stage 67 gave it) resolving to it, so every
 * handle made over the binding takes its connections from the pool. `max` is the pool's size, a
 * setting (stage 70 sets it for the box). `close` ends the pool's connections, at shutdown.
 */
export function pooledDatabase(
  connectionString: string,
  options: { max?: number } = {},
): { binding: HyperdriveLike; pool: Pool; close: () => Promise<void> } {
  const pool = createPostgresPool(connectionString, {
    ...(options.max === undefined ? {} : { max: options.max }),
    onError: (error) => console.warn(`a Postgres connection ended: ${error.message}`),
  });
  const binding: HyperdriveLike = Object.freeze({ connectionString });
  connections.set(binding, pool);
  return { binding, pool, close: () => pool.end() };
}

/**
 * The connection source over a Hyperdrive binding, one per binding object (so the handle's caches
 * keyed by it are one per deployment): each unit gets a pg client of its own, connected for it and
 * ended when it is released. Hyperdrive answers the connect itself (1 to 2 ms) and keeps the
 * server's connections pooled (docs/research/postgres-through-hyperdrive.md, 6). Every client
 * listens for `error`: a closed socket emits one, and an `error` nobody hears is thrown.
 */
export function hyperdriveConnection(
  binding: HyperdriveLike,
  options: { onError?: (error: Error) => void } = {},
): PostgresConnection {
  const known = connections.get(binding);
  if (known) return known;
  const connection: PostgresConnection = {
    async connect() {
      const client = new pg.Client({ connectionString: binding.connectionString });
      client.on("error", (error) => options.onError?.(error));
      try {
        await client.connect();
      } catch (error) {
        await client.end().catch(() => {});
        throw error;
      }
      const own = client as unknown as PoolClient;
      own.release = () => endServerFirst(client);
      return own;
    },
  };
  connections.set(binding, connection);
  return connection;
}

// --- The database -----------------------------------------------------------------------------

const raw = (text: string, parameters: readonly unknown[] = []) =>
  CompiledQuery.raw(text, [...parameters]);

/** SQLSTATE for a schema that is there already. */
const DUPLICATE_SCHEMA = "42P06";

/** The line of registry.sql after which every statement runs again at each upgrade (ADR 1820). */
export const REGISTRY_UPGRADE_MARK = "-- registry:upgrade";

/** The statements of registry.sql after its `REGISTRY_UPGRADE_MARK` line; none without one. */
export function registryUpgradeStatements(registrySql: string): string[] {
  const lines = registrySql.split("\n");
  const mark = lines.findIndex((line) => line.trim() === REGISTRY_UPGRADE_MARK);
  return mark === -1 ? [] : splitPostgresStatements(lines.slice(mark + 1).join("\n"));
}

/**
 * Makes the fleet's database ready before it takes traffic (idempotent): the extensions schema and
 * the role's empty default path (`prepareDatabase`), then the registry's schema from `registrySql`
 * (packages/db/postgres/registry.sql) in one batch, if it is not there. A registry that is there
 * already gets the file's upgrade part (`registryUpgradeStatements`, stage 133), so the release
 * about to start finds what it reads. Run by the operator (step 11 wires it to `cos`).
 */
export async function prepareFleetDatabase(
  connection: PostgresConnection,
  registrySql: string,
  options: { registrySchema?: string } = {},
): Promise<{ registry: "made" | "there" }> {
  await prepareDatabase(connection);
  const schema = assertSchemaName(options.registrySchema ?? REGISTRY_SCHEMA);
  const db = registryDb(connection, schema);
  const upgrade = async () => {
    const statements = registryUpgradeStatements(registrySql);
    if (statements.length) await db.batch(statements.map((statement) => raw(statement)));
    return { registry: "there" as const };
  };
  if (await registryIsMade(db)) return upgrade();
  try {
    await db.batch([
      raw(`CREATE SCHEMA "${schema}"`),
      ...splitPostgresStatements(registrySql).map((statement) => raw(statement)),
    ]);
  } catch (error) {
    // Two operators at once: the second waited for the lock and found the schema made.
    if (sqlStateOf(error) === DUPLICATE_SCHEMA && (await registryIsMade(db))) return upgrade();
    throw error;
  }
  return { registry: "made" };
}

async function registryIsMade(db: CrmDb): Promise<boolean> {
  const result = await db.query.executeQuery<{ made: boolean }>(
    raw("SELECT to_regclass('registry_meta') IS NOT NULL AS made"),
  );
  return result.rows[0]?.made === true;
}

function sqlStateOf(error: unknown): string | undefined {
  const failure = (error as { failure?: { sqlState?: string } } | null)?.failure;
  return failure?.sqlState;
}

/**
 * Makes a client's schema: the schema, the baseline (tables, seed rows, search, views, triggers;
 * README.md, "The order a schema is built in"), `core_migrations` with the baseline's own
 * name recorded (`baselineMigrationName`: the files after it are pending by name,
 * postgres-operator.ts), its schema version in `core_meta`, and its query
 * reader (query-sql.ts: the role query SQL runs as, which may read only this schema's rec_* views),
 * all in one batch holding the client's lock. All or nothing: a failure anywhere leaves no schema
 * and no reader, and a schema that is there already is refused, never added to. Returns the
 * schema's name. The connecting role needs CREATEROLE, for the reader.
 */
export async function createClientSchema(
  connection: PostgresConnection,
  client: ClientId | string,
  baseline: PostgresBaseline,
  options: { prefix?: string } = {},
): Promise<string> {
  const schema = clientSchemaName(client, options.prefix);
  await createPostgresCrmDb({ connection, schema }).batch([
    raw(`CREATE SCHEMA "${schema}"`),
    ...baseline.statements.map((statement) => raw(statement)),
    raw(POSTGRES_MIGRATIONS_TABLE_SQL),
    raw("INSERT INTO core_migrations (name) VALUES ($1)", [
      baselineMigrationName(baseline.version),
    ]),
    raw("INSERT INTO core_meta (key, value) VALUES ('schema_version', $1)", [
      String(baseline.version),
    ]),
    ...queryReaderStatements(schema).map((statement) => raw(statement)),
  ]);
  return schema;
}

/**
 * Drops a client's schema, everything in it and its query reader, as one batch holding its lock;
 * nothing when it is not there.
 */
export async function dropClientSchema(
  connection: PostgresConnection,
  client: ClientId | string,
  options: { prefix?: string } = {},
): Promise<void> {
  const schema = clientSchemaName(client, options.prefix);
  const reader = dropQueryReaderStatements(schema);
  await createPostgresCrmDb({ connection, schema }).batch([
    raw(reader.before),
    raw(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`),
    raw(reader.after),
  ]);
}

/** The handle for a client's schema: what its environment's `DB` is on a fleet on Postgres. */
export function clientDatabase(
  connection: PostgresConnection,
  client: ClientId | string,
  options: { prefix?: string } = {},
): CrmDb {
  return createPostgresCrmDb({ connection, schema: clientSchemaName(client, options.prefix) });
}

// --- The registry -----------------------------------------------------------------------------

/** The handle for the registry's schema: the directory's and the operator's only. */
export function registryDb(connection: PostgresConnection, schema = REGISTRY_SCHEMA): CrmDb {
  return createPostgresCrmDb({ connection, schema: assertSchemaName(schema) });
}

const STAMP = "SELECT value, nonce FROM registry_meta WHERE key = 'version'";

/**
 * The registry's six reads as one statement, so one snapshot (a statement's subqueries share it
 * at READ COMMITTED) and one round trip, whatever the number of clients.
 */
const SNAPSHOT = `SELECT
  (SELECT jsonb_build_object('value', value, 'nonce', nonce) FROM registry_meta WHERE key = 'version') AS meta,
  (SELECT coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) FROM (SELECT id, environment, status, tier, repository, location_hint, schema_version, secret_generation, imported FROM registry_clients) r) AS clients,
  (SELECT coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) FROM (SELECT client, name, value FROM registry_settings) r) AS settings,
  (SELECT coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) FROM (SELECT hostname, client, surface, verified, is_primary FROM registry_hostnames) r) AS hostnames,
  (SELECT coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) FROM (SELECT domain, client, verified FROM registry_sender_domains) r) AS senders,
  (SELECT coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) FROM (SELECT domain, product, is_current FROM registry_product_domains) r) AS "productDomains"`;

/** The registry's stamp (`RegistrySnapshot.stamp`): one row read. */
export async function readPostgresRegistryStamp(registry: CrmDb): Promise<string> {
  const result = await registry.query.executeQuery<{ value: number; nonce: string }>(raw(STAMP));
  return stampOf(result.rows[0]).stamp;
}

/** The whole registry, as one consistent read. */
export async function readPostgresRegistry(registry: CrmDb): Promise<RegistrySnapshot> {
  const result = await registry.query.executeQuery<{
    meta: { value: number; nonce: string } | null;
    clients: unknown[];
    settings: unknown[];
    hostnames: unknown[];
    senders: unknown[];
    productDomains: unknown[];
  }>(raw(SNAPSHOT));
  const row = result.rows[0];
  return registrySnapshotOf({
    meta: row?.meta,
    clients: row?.clients ?? [],
    settings: row?.settings ?? [],
    hostnames: row?.hostnames ?? [],
    senders: row?.senders ?? [],
    productDomains: row?.productDomains ?? [],
  });
}

/** A client's sealed secret rows (`openClientSecrets` opens them). */
export async function readPostgresSecretRows(
  registry: CrmDb,
  client: ClientId,
): Promise<SecretRow[]> {
  const result = await registry.query.executeQuery<SecretRow>(
    raw(SECRET_ROWS_SQL.replace("?", "$1"), [validateClientId(client)]),
  );
  return result.rows;
}

// --- The registry's other readers on a request's path ------------------------------------------

/** What cos-front reads of a web hostname: its client, that client's environment and status. */
export interface WebHostnameRow {
  client: string;
  environment: string;
  status: string;
}

/**
 * The client a verified `web` hostname is of (cos-front's one exact lookup), or null. Never one
 * under a product's domain: no client's own pages are served there (ADR 1820), whatever the row says.
 */
export async function readPostgresWebHostname(
  registry: CrmDb,
  hostname: string,
): Promise<WebHostnameRow | null> {
  const result = await registry.query.executeQuery<WebHostnameRow>(
    raw(
      "SELECT h.client AS client, c.environment AS environment, c.status AS status FROM registry_hostnames h JOIN registry_clients c ON c.id = h.client WHERE h.hostname = $1 AND h.surface = 'web' AND h.verified AND NOT EXISTS (SELECT 1 FROM registry_product_domains p WHERE h.hostname = p.domain OR right(h.hostname, length(p.domain) + 1) = '.' || p.domain)",
      [hostname],
    ),
  );
  return result.rows[0] ?? null;
}

/** A client's record and status, as `readClient` (registry-writes.ts) reads it; null when none. */
export async function readPostgresClient(
  registry: CrmDb,
  id: ClientId,
): Promise<(ClientRecord & { status: ClientStatus }) | null> {
  const result = await registry.query.executeQuery<{
    id: string;
    environment: ClientEnvironmentName;
    status: ClientStatus;
    tier: ClientTier;
    repository: string | null;
    location_hint: DurableObjectLocationHint | null;
    schema_version: number | string | null;
    secret_generation: string | null;
    imported: boolean;
  }>(
    raw(
      "SELECT id, environment, status, tier, repository, location_hint, schema_version, secret_generation, imported FROM registry_clients WHERE id = $1",
      [validateClientId(id)],
    ),
  );
  const row = result.rows[0];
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
    imported: flag(row.imported),
  };
}

/**
 * Whether a client has ever been served (`first_served_at` set): `null` when there is no such
 * client, so a caller fails closed on it as on a served one.
 */
export async function readPostgresFirstServed(
  registry: CrmDb,
  id: ClientId,
): Promise<{ served: boolean } | null> {
  const result = await registry.query.executeQuery<{ served: boolean }>(
    raw("SELECT first_served_at IS NOT NULL AS served FROM registry_clients WHERE id = $1", [
      validateClientId(id),
    ]),
  );
  const row = result.rows[0];
  return row ? { served: flag(row.served) } : null;
}

/** Whether a run of `kind` for `client` (null: of the fleet) is unfinished. */
export async function hasPostgresUnfinishedOperation(
  registry: CrmDb,
  kind: string,
  client: string | null,
): Promise<boolean> {
  const result = await registry.query.executeQuery<{ id: string }>(
    raw(
      "SELECT id FROM registry_operations WHERE kind = $1 AND coalesce(client, '') = $2 AND finished_at IS NULL",
      [kind, client ?? ""],
    ),
  );
  return result.rows.length > 0;
}
