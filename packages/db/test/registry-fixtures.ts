// The operator's writes to a registry, as the tests make them. In a deployment only `cos` writes
// the registry (stage 66 step 7); these stand in for it. Each test file that imports this has a
// registry schema of its own in the suite's Postgres database (`registrySchema`), behind the
// writers' interface (`registry`, `registryStatements`) and as the registry's handle (`registryHandle`).

import { afterAll } from "vitest";
import { CORE_SCHEMA_VERSION } from "../src/migrate.ts";
import { dropSchema } from "../src/postgres.ts";
import {
  hyperdriveConnection,
  prepareFleetDatabase,
  readPostgresRegistry,
  registryDb,
} from "../src/postgres-fleet.ts";
import { registryStatements } from "../src/postgres-operator.ts";
import type { RegistrySnapshot } from "../src/registry.ts";
import type { RegistryStatement, RegistryStatements } from "../src/registry-statements.ts";
import { env } from "../testing/env.ts";
import { read } from "../testing/postgres-baseline.ts";

export const connection = hyperdriveConnection(env.HYPERDRIVE);
const suffix = crypto.getRandomValues(new Uint32Array(1))[0] as number;
/** This file's registry schema: test-only, since the database is shared with other runs. */
export const registrySchema = `r${suffix}`;
/** The prefix of this file's clients' schemas. */
export const schemaPrefix = `c${suffix}`;
/** The prefix of this file's clients' preview copies. */
export const draftSchemaPrefix = `p${suffix}`;
export const registryHandle = registryDb(connection, registrySchema);
export const registry: RegistryStatements = registryStatements(registryHandle);

/** What a directory over this file's registry is given (`ClientDirectoryOptions`). */
export const directoryOptions = { registrySchema, schemaPrefix, draftSchemaPrefix };

/** A many-client host on Postgres, whose registry is this file's. */
export const fleetHost = {
  HYPERDRIVE: env.HYPERDRIVE,
  COS_REGISTRY: "postgres",
};

let made: Promise<unknown> | undefined;

/** Makes this file's registry schema from registry.sql, once, and drops it after the file. */
export async function migrateRegistry(): Promise<void> {
  if (!made) {
    made = prepareFleetDatabase(connection, read("registry.sql"), { registrySchema });
    afterAll(async () => {
      await dropSchema(connection, registrySchema);
    });
  }
  await made;
}

/** The registry as the directory reads it. */
export function readRegistry(): Promise<RegistrySnapshot> {
  return readPostgresRegistry(registryHandle);
}

/**
 * Every client gone (their hostnames, settings and secrets with them), and the removed ids
 * forgotten (registry migration 0794 keeps them), so a test may add the same ids again.
 */
export async function emptyRegistry(): Promise<void> {
  await registry.batch([
    registry.prepare("DELETE FROM registry_clients"),
    registry.prepare("DELETE FROM registry_removed_clients"),
    registry.prepare("DELETE FROM registry_product_domains"),
  ]);
}

export interface ClientFixture {
  id: string;
  environment?: "live" | "staging";
  status?: "active" | "paused" | "moving";
  tier?: "standard" | "bespoke";
  repository?: string | null;
  locationHint?: string | null;
  schemaVersion?: number | null;
  /** Added as an imported deployment (migration 0793). */
  imported?: boolean;
}

export function insertClient(
  registry: RegistryStatements,
  client: ClientFixture,
): RegistryStatement {
  return registry
    .prepare(
      "INSERT INTO registry_clients (id, environment, status, tier, repository, location_hint, schema_version, imported) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(
      client.id,
      client.environment ?? "live",
      client.status ?? "active",
      client.tier ?? "standard",
      client.repository ?? null,
      client.locationHint ?? null,
      client.schemaVersion === undefined ? CORE_SCHEMA_VERSION : client.schemaVersion,
      client.imported === true,
    );
}

export function insertHostname(
  registry: RegistryStatements,
  hostname: string,
  client: string,
  surface: "staff" | "web" | "desk" = "staff",
  verified = true,
  primary = false,
): RegistryStatement {
  return registry
    .prepare(
      "INSERT INTO registry_hostnames (hostname, client, surface, verified, is_primary) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(hostname, client, surface, verified, primary);
}

export function insertSetting(
  registry: RegistryStatements,
  client: string,
  name: string,
  value: string,
): RegistryStatement {
  return registry
    .prepare("INSERT INTO registry_settings (client, name, value) VALUES (?, ?, ?)")
    .bind(client, name, value);
}
