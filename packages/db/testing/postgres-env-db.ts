// The first setup file of an app's suite run on Postgres (stage 67 step 10, postgres-suite.ts):
// `env.DB` becomes the handle for the test file's own schema, as a fleet on Postgres hands an entry
// its client's handle. The schema is FILE_SCHEMA in a database of the file's own, a copy of the
// run's template made before the file and dropped after it (ADR 1190, file-database.ts). The old
// setup (applying the SQLite migrations to `env.DB`) is not run. A test that still reaches `env.DB`
// as SQLite (`env.DB.prepare`) fails, as it would on a fleet.

import { afterAll, beforeAll } from "vitest";
import { buildDraftEnvironment, PREVIEW_COPY_NAME } from "../src/client-draft.ts";
import { singleClientDraftSchema } from "../src/postgres-draft.ts";
import { previewCopyOverSchema } from "../src/postgres-preview.ts";
import { env } from "./env.ts";
import { dropFileDatabase, makeFileDatabase } from "./file-database.ts";
import { closeConnections, connection, db, schema } from "./postgres-schema.ts";

const bindings = env as unknown as Record<string, unknown>;
bindings.DB = db;
if (bindings.DB !== db) throw new Error("COS_TEST_DB=postgres: env.DB could not be replaced");
// The builder's preview copy, as singleClientEnv gives a single-client deployment on Postgres: a
// schema beside the file's.
bindings[PREVIEW_COPY_NAME] = previewCopyOverSchema(
  { connection, source: schema, draft: singleClientDraftSchema(schema) },
  (database) => buildDraftEnvironment(env, { database, client: null }),
);

beforeAll(async () => {
  await makeFileDatabase();
});

afterAll(async () => {
  // The builder's preview copy, if a test filled one, goes with the database.
  await closeConnections();
  await dropFileDatabase();
});
