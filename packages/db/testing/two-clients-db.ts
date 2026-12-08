// The two-client suites' SQL behind the host (stage 67 step 10), the same on either fleet: a
// client's database and the registry as the part of a `D1Database` a test calls (`prepare`,
// `bind`, `first`, `all`, `run`, `batch`). On D1 the bindings themselves; on a fleet on
// Postgres (`COS_REGISTRY = "postgres"`) the schema's handle as `registryAsD1` shapes it for the
// registry's writers (`?` placeholders numbered by the handle). The SQL a test writes is in the
// form both databases run (TRUE/FALSE, ON CONFLICT … DO UPDATE). Worker code: two-clients.ts keeps
// the names the vitest configs read in Node.
import type { ClientDb } from "../src/client-db.ts";
import { clientDatabase as clientDbOf } from "../src/client-db.ts";
import { type CrmDb, createCrmDb } from "../src/handle.ts";
import { CORE_SCHEMA_VERSION, type Migration } from "../src/migrate.ts";
import { clientDatabase, createClientSchema, registryDb } from "../src/postgres-fleet.ts";
import { registryAsD1 } from "../src/postgres-operator.ts";
import { fleetConnection, registryKind } from "../src/registry-kind.ts";
import { baseline } from "./postgres-baseline.ts";

/** A database as D1's shape: a D1 binding as it is, a Postgres handle shaped as one. */
export function asD1(db: D1Database | CrmDb): D1Database {
  return typeof (db as Partial<D1Database>).prepare === "function"
    ? (db as D1Database)
    : registryAsD1(db as CrmDb);
}

/** The suite's registry, as the operator's writers take it: REGISTRY, or the `registry` schema. */
export function twoClientRegistryDb(env: object): D1Database {
  if (registryKind(env) === "postgres") return registryAsD1(registryDb(fleetConnection(env)));
  return (env as { REGISTRY: D1Database }).REGISTRY;
}

/**
 * A client's database as the operator reaches it, never what the host's entries are given: the
 * raw namespace on D1, the client's schema on Postgres.
 */
export function twoClientDatabase(env: object, client: string): CrmDb {
  if (registryKind(env) === "postgres") return clientDatabase(fleetConnection(env), client);
  const operator = (env as { OPERATOR_CLIENT_DB: DurableObjectNamespace<ClientDb> })
    .OPERATOR_CLIENT_DB;
  return createCrmDb(clientDbOf(operator, client));
}

/**
 * Makes a client's database as `cos client add` does, for a client a test adds of its own: the
 * migrations in its cos-client-db object on D1, its schema from the baseline on Postgres. Returns
 * the schema version the operator then records (`recordSchemaVersion`).
 */
export async function makeTwoClientDatabase(env: object, client: string): Promise<number> {
  if (registryKind(env) === "postgres") {
    await createClientSchema(fleetConnection(env), client, baseline());
    return baseline().version;
  }
  const bindings = env as {
    OPERATOR_CLIENT_DB: DurableObjectNamespace<ClientDb>;
    TEST_MIGRATIONS: Migration[];
  };
  const operator = bindings.OPERATOR_CLIENT_DB;
  await operator.get(operator.idFromName(client)).migrate(bindings.TEST_MIGRATIONS);
  return CORE_SCHEMA_VERSION;
}

/** Whether the suite's host is a fleet on Postgres. */
export function onPostgresFleet(env: object): boolean {
  return registryKind(env) === "postgres";
}
