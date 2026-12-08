// Before each Postgres test file: a schema of its own, built from the whole baseline (tables, seed
// rows, search, views, triggers; packages/db/postgres); after it, the schema is dropped. A setup
// file runs in the test file's own module graph, so it shares test/postgres/schema.ts (the schema's
// name and the handle) with the helpers the test imports.
import { env } from "cloudflare:workers";
import { CORE_SCHEMA_VERSION } from "@composable-os/db";
import { dropSchema } from "@composable-os/db/postgres";
import { buildSchema } from "@composable-os/db/testing/postgres-baseline";
import { afterAll, beforeAll } from "vitest";
import { pool, schema } from "./schema.ts";

beforeAll(async () => {
  await buildSchema(env.HYPERDRIVE.connectionString, schema, {
    schemaVersion: CORE_SCHEMA_VERSION,
  });
});

afterAll(async () => {
  await dropSchema(pool, schema);
});
