// The first setup file of an app's suite run on Postgres (stage 67 step 10,
// `vitest.postgres.config.ts`, postgres-suite.ts): `env.DB` becomes the handle for a schema of the
// test file's own, as a fleet on Postgres hands an entry its client's handle; the schema is built
// from the whole baseline before the file and dropped after it. The D1 run's setup (applying the
// SQLite migrations to `env.DB`) is not run. A test that still reaches `env.DB` as D1
// (`env.DB.prepare`) fails, as it would on a fleet.
import { env } from "cloudflare:workers";
import { afterAll, beforeAll } from "vitest";
import { POSTGRES_SCHEMA_VERSION } from "../src/index.ts";
import { buildSchema, dropBuiltSchema } from "./postgres-baseline.ts";
import { connectionString, db, schema } from "./postgres-schema.ts";

const bindings = env as unknown as { DB: unknown };
bindings.DB = db;
if (bindings.DB !== db) throw new Error("COS_TEST_DB=postgres: env.DB could not be replaced");

beforeAll(async () => {
  // As createClientSchema makes a client's: the baseline's version and its core_migrations row.
  await buildSchema(connectionString, schema, {
    schemaVersion: POSTGRES_SCHEMA_VERSION,
    recordBaseline: true,
  });
});

afterAll(async () => {
  await dropBuiltSchema(connectionString, schema);
});
