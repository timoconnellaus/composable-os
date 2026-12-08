// Before each Postgres test file: a fresh schema with the fixture's tables; after it, the schema is
// dropped. A setup file runs in the test file's own module graph, so it shares test/postgres/schema.ts
// (the schema's name and the handle) with the helpers the test imports.
import { createSchema, dropSchema } from "@composable-os/db/postgres";
import { afterAll, beforeAll } from "vitest";
import { applyFixture } from "./fixture.ts";
import { db, pool, schema } from "./schema.ts";

beforeAll(async () => {
  await createSchema(pool, schema);
  await applyFixture(db);
});

afterAll(async () => {
  await dropSchema(pool, schema);
});
