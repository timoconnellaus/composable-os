// The two-client suites' SQL behind the host (stage 67): a client's database and the registry, on
// a fleet on Postgres, as the part of a statement database a test calls (`prepare`, `bind`,
// `first`, `all`, `run`, `batch`): the schema's handle as `registryStatements` shapes it for the
// registry's writers (`?` placeholders numbered by the handle). Worker code: two-clients.ts keeps
// the names the vitest configs read in Node.
import type { CrmDb } from "../src/handle.ts";
import { clientDatabase, createClientSchema, registryDb } from "../src/postgres-fleet.ts";
import { migrateClientSchema, registryStatements } from "../src/postgres-operator.ts";
import { fleetConnection } from "../src/registry-kind.ts";
import type { RegistryStatements } from "../src/registry-statements.ts";
import { baseline, migrations, schemaVersion } from "./postgres-baseline.ts";

/** A schema's handle in the shape of the statements the tests write. */
export function asD1(db: CrmDb): RegistryStatements {
  return registryStatements(db);
}

/** The suite's registry, as the operator's writers take it: the `registry` schema. */
export function twoClientRegistryDb(env: object): RegistryStatements {
  return registryStatements(registryDb(fleetConnection(env)));
}

/** A client's database as the operator reaches it, never what the host's entries are given. */
export function twoClientDatabase(env: object, client: string): CrmDb {
  return clientDatabase(fleetConnection(env), client);
}

/**
 * Makes a client's database as `cos client add` does, for a client a test adds of its own: its
 * schema from the baseline and the migrations after it. Returns the schema version the operator then records
 * (`recordSchemaVersion`).
 */
export async function makeTwoClientDatabase(env: object, client: string): Promise<number> {
  await createClientSchema(fleetConnection(env), client, baseline());
  // Then the migrations after the baseline, as `cos client add` applies them.
  const report = await migrateClientSchema(
    clientDatabase(fleetConnection(env), client),
    migrations(),
    { expected: schemaVersion() },
  );
  if (report.failed) throw new Error(`migrating ${client}: ${report.failed.error}`);
  return schemaVersion();
}
