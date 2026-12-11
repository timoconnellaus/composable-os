// The schema an app's test file runs in on Postgres (stage 67 step 10, as packages/core's
// test/postgres/schema.ts): FILE_SCHEMA in the file's own database, a copy of the run's template
// (ADR 1190, file-database.ts, which points `env.HYPERDRIVE` at it when loaded). The setup file
// (postgres-env-db.ts) and the test's `./database.ts` (postgres-database.ts) share it: a setup file
// runs in the test file's own module graph.
import { env } from "cloudflare:workers";
import { createPostgresCrmDb } from "../src/postgres.ts";
import { hyperdriveConnection } from "../src/postgres-fleet.ts";
import { meterPostgres } from "./database-meter.ts";
import { FILE_SCHEMA } from "./file-database.ts";
import { retryingConnect } from "./postgres-connect-retry.ts";

const hyperdrive = (env as unknown as { HYPERDRIVE?: Hyperdrive }).HYPERDRIVE;
if (!hyperdrive) {
  throw new Error("A Postgres test run needs a HYPERDRIVE binding (vitest.postgres.config.ts)");
}

/** The local Postgres, through the Hyperdrive binding's local connection string. */
export const connectionString = hyperdrive.connectionString;

/**
 * A connection of its own for each unit of work, as a deployment's Hyperdrive connection is
 * (hyperdriveConnection), not a pool: a socket is bound to the I/O context that opened it, and the
 * Durable Objects under test (an outbox, a gatekeeper) reach the same `env.DB` from their own. A
 * connect refused while the server is busy is taken again (postgres-connect-retry.ts).
 */
export const connection = retryingConnect(hyperdriveConnection(hyperdrive));

export const schema = FILE_SCHEMA;

/**
 * Every statement run through the file's handle, counted (database-meter.ts): what
 * `statementsDuring` (postgres-database.ts) reads, as a count of what `env.DB` prepares.
 */
export const fileMeter = meterPostgres(connection, (metered) =>
  createPostgresCrmDb({ connection: metered, schema }),
);

/** The handle the code under test is given: the file's schema on Postgres. */
export const db = fileMeter.db;
