// A fleet's registry for the tests, on the local Postgres every suite reaches (stage 67, ADR 1101;
// `node scripts/postgres.mjs`, COS_POSTGRES_URL): each call makes a registry schema of its own from
// packages/db/postgres/registry.sql, dropped after the file, so test files and runs never meet.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createPostgresPool, dropSchema } from "@composable-os/db/postgres";
import {
  prepareFleetDatabase,
  readPostgresRegistry,
  registryDb,
} from "@composable-os/db/postgres-fleet";
import { type RegistryStatements, registryStatements } from "@composable-os/db/postgres-operator";
import type { RegistrySnapshot } from "@composable-os/db/registry";
import { afterAll } from "vitest";

/** The local test Postgres (scripts/postgres.mjs's URL unless COS_POSTGRES_URL says otherwise). */
export const POSTGRES_URL =
  process.env.COS_POSTGRES_URL ?? "postgres://postgres:postgres@127.0.0.1:54329/cos";

const REGISTRY_SQL = readFileSync(
  fileURLToPath(new URL("../../db/postgres/registry.sql", import.meta.url)),
  "utf8",
);

let pool: ReturnType<typeof createPostgresPool> | undefined;
const made: string[] = [];
const handles = new WeakMap<RegistryStatements, ReturnType<typeof registryDb>>();

function connection() {
  if (!pool) {
    pool = createPostgresPool(POSTGRES_URL, { max: 4 });
    afterAll(async () => {
      const open = pool;
      pool = undefined;
      if (!open) return;
      for (const schema of made.splice(0)) await dropSchema(open, schema);
      await open.end();
    });
  }
  return pool;
}

/** A new, empty registry in a schema of its own. */
export async function testRegistry(): Promise<RegistryStatements> {
  const schema = `r${crypto.getRandomValues(new Uint32Array(1))[0]}`;
  const db = connection();
  await prepareFleetDatabase(db, REGISTRY_SQL, { registrySchema: schema });
  made.push(schema);
  const handle = registryDb(db, schema);
  const registry = registryStatements(handle);
  handles.set(registry, handle);
  return registry;
}

/** The whole registry of a test's registry, as the host reads it (one consistent read). */
export function readRegistry(registry: RegistryStatements): Promise<RegistrySnapshot> {
  const handle = handles.get(registry);
  if (!handle) throw new Error("not a registry testRegistry made");
  return readPostgresRegistry(handle);
}

/**
 * `Deps.openRegistry` for `cos` run in a test: one registry per connection string, made on its
 * first opening and kept for the test's world (the fleet's and its staging's are two).
 */
export function registryOpener(): (
  url: string,
) => Promise<{ registry: RegistryStatements; end(): Promise<void> }> {
  const registries = new Map<string, Promise<RegistryStatements>>();
  return async (url) => {
    let registry = registries.get(url);
    if (!registry) {
      registry = testRegistry();
      registries.set(url, registry);
    }
    return { registry: await registry, end: async () => {} };
  };
}
