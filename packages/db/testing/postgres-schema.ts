// The schema an app's test file runs in on Postgres (stage 67 step 10, as packages/core's
// test/postgres/schema.ts): one per file, a fresh name each run. The setup file
// (postgres-env-db.ts) and the test's `./database.ts` (postgres-database.ts) share it: a setup file
// runs in the test file's own module graph.
import { env } from "cloudflare:workers";
import { createPostgresCrmDb, createPostgresPool } from "../src/postgres.ts";

const hyperdrive = (env as unknown as { HYPERDRIVE?: Hyperdrive }).HYPERDRIVE;
if (!hyperdrive) {
  throw new Error("A Postgres test run needs a HYPERDRIVE binding (vitest.postgres.config.ts)");
}

/** The local Postgres, through the Hyperdrive binding's local connection string. */
export const connectionString = hyperdrive.connectionString;

export const pool = createPostgresPool(connectionString, { max: 4 });

export const schema = `t_${crypto.getRandomValues(new Uint32Array(2)).join("")}`;

/** The handle the code under test is given: the file's schema on Postgres. */
export const db = createPostgresCrmDb({ connection: pool, schema });
