// The schema this test file runs in (stage 67 step 1): FILE_SCHEMA in the file's own database, a
// copy of the run's template (ADR 1190, @composable-os/db/testing/file-database, which points
// `env.HYPERDRIVE` at the file's database when it loads, so before this module makes the pool).

import { createPostgresCrmDb, createPostgresPool } from "@composable-os/db/postgres";
import { env } from "@composable-os/db/testing/env";
import { FILE_SCHEMA } from "@composable-os/db/testing/file-database";

export const pool = createPostgresPool(env.HYPERDRIVE.connectionString, { max: 4 });

export const schema = FILE_SCHEMA;

/** The handle the code under test is given: the file's schema on Postgres. */
export const db = createPostgresCrmDb({ connection: pool, schema });
