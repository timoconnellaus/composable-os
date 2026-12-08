// The first setup file of an app's suite run on Postgres (stage 67 step 10,
// `vitest.postgres.config.ts`, postgres-suite.ts): `env.DB` becomes the handle for a schema of the
// test file's own, as a fleet on Postgres hands an entry its client's handle; the schema is built
// from the whole baseline before the file and dropped after it. The D1 run's setup (applying the
// SQLite migrations to `env.DB`) is not run. A test that still reaches `env.DB` as D1
// (`env.DB.prepare`) fails, as it would on a fleet.
import { env } from "cloudflare:workers";
import { afterAll, beforeAll } from "vitest";
import { buildDraftEnvironment, PREVIEW_COPY_NAME } from "../src/client-draft.ts";
import { POSTGRES_SCHEMA_VERSION } from "../src/index.ts";
import { dropSchemaCopy, singleClientDraftSchema } from "../src/postgres-draft.ts";
import { previewCopyOverSchema } from "../src/postgres-preview.ts";
import { buildSchema, dropBuiltSchema } from "./postgres-baseline.ts";
import { connection, connectionString, db, schema } from "./postgres-schema.ts";

const bindings = env as unknown as Record<string, unknown>;
bindings.DB = db;
if (bindings.DB !== db) throw new Error("COS_TEST_DB=postgres: env.DB could not be replaced");
// The builder's preview copy, as singleClientEnv gives a single-client deployment on Postgres: a
// schema beside the file's (in place of the D1 run's DRAFT_DB).
bindings[PREVIEW_COPY_NAME] = previewCopyOverSchema(
  { connection, source: schema, draft: singleClientDraftSchema(schema) },
  (database) => buildDraftEnvironment(env, { database, client: null }),
);

beforeAll(async () => {
  // As createClientSchema makes a client's: the baseline's version (buildSchema records its
  // core_migrations row).
  await buildSchema(connectionString, schema, { schemaVersion: POSTGRES_SCHEMA_VERSION });
});

afterAll(async () => {
  // The builder's preview copy, if a test filled one (previewCopyOf: a schema beside the file's).
  await dropSchemaCopy(connection, singleClientDraftSchema(schema));
  await dropBuiltSchema(connectionString, schema);
});
