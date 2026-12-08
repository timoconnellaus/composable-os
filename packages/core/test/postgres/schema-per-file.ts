// Before each Postgres test file: a schema of its own, built from the whole baseline (tables, seed
// rows, search, views, triggers; packages/db/postgres); after it, the schema is dropped, with any
// second schema the file made (`secondDatabase`). A setup file runs in the test file's own module
// graph, so it shares test/postgres/schema.ts (the schema's name and the handle) with the helpers
// the test imports.
//
// With COS_POSTGRES_KEEP_SCHEMAS=1 (vitest.postgres.config.ts) nothing is dropped, which saves about
// a second and a half a file but grows the catalogue every later file reads: never in CI.
import { env } from "cloudflare:workers";
import { CORE_SCHEMA_VERSION } from "@composable-os/db";
import { buildSchema, dropBuiltSchema } from "@composable-os/db/testing/postgres-baseline";
import { afterAll, beforeAll } from "vitest";
import { schema, schemasToDrop } from "./schema.ts";

const keep = (env as unknown as { COS_POSTGRES_KEEP_SCHEMAS?: string }).COS_POSTGRES_KEEP_SCHEMAS;

beforeAll(async () => {
  await buildSchema(env.HYPERDRIVE.connectionString, schema, {
    schemaVersion: CORE_SCHEMA_VERSION,
  });
});

afterAll(async () => {
  if (keep === "1") return;
  for (const name of schemasToDrop()) {
    await dropBuiltSchema(env.HYPERDRIVE.connectionString, name);
  }
});
