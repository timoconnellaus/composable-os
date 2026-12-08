// The schema this test file runs in (stage 67 step 1): one per file, a fresh name each run.
import { env } from "cloudflare:workers";
import { createPostgresCrmDb, createPostgresPool } from "@composable-os/db/postgres";

export const pool = createPostgresPool(env.HYPERDRIVE.connectionString, { max: 4 });

export const schema = `t_${crypto.getRandomValues(new Uint32Array(2)).join("")}`;

/** The handle the code under test is given: the file's schema on Postgres. */
export const db = createPostgresCrmDb({ connection: pool, schema });
