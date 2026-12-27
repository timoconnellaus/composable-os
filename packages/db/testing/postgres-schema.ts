// The schema an app's test file runs in on Postgres (stage 67 step 10, as packages/core's
// test/postgres/schema.ts): FILE_SCHEMA in the file's own database, a copy of the run's template
// (ADR 1190, file-database.ts, which points `env.HYPERDRIVE` at it when loaded). The setup file
// (postgres-env-db.ts) and the test's `./database.ts` (postgres-database.ts) share it: a setup file
// runs in the test file's own module graph.

import { createPostgresCrmDb, createPostgresPool } from "../src/postgres.ts";
import { hyperdriveConnection, useHyperdriveConnection } from "../src/postgres-fleet.ts";
import { meterPostgres } from "./database-meter.ts";
import { env } from "./env.ts";
import { FILE_SCHEMA } from "./file-database.ts";
import { retryingConnect } from "./postgres-connect-retry.ts";

const hyperdrive = (env as unknown as { HYPERDRIVE?: Hyperdrive }).HYPERDRIVE;
if (!hyperdrive) {
  throw new Error("A Postgres test run needs a HYPERDRIVE binding (vitest.postgres.config.ts)");
}

/** The local Postgres, through the Hyperdrive binding's local connection string. */
export const connectionString = hyperdrive.connectionString;

/** Whether this file runs in workerd (the two-client suites' pool), not in Node. */
const inWorkerd =
  (globalThis as { navigator?: { userAgent?: string } }).navigator?.userAgent ===
  "Cloudflare-Workers";

/**
 * The file's connections kept open between units, in Node: what the Node host's own pool does
 * (pooledDatabase), and core's suite (packages/core/test/postgres/schema.ts). Every handle the code
 * makes over `env.HYPERDRIVE` takes its connections here too. Opening one per unit, as these suites
 * did until December 2026, was most of a slow test's time: each is a new server process and a
 * password check. As many at once as a test's races ask for, up to 20.
 *
 * In workerd, a connection of its own for each unit of work: a socket is bound to the I/O context
 * that opened it.
 */
const pool = inWorkerd ? null : createPostgresPool(connectionString, { max: 20 });
if (pool) useHyperdriveConnection(hyperdrive, pool);

/** Ends the file's kept connections, before its database is dropped. */
export async function closeConnections(): Promise<void> {
  await pool?.end();
}

/**
 * The file's connections. A connect refused while the server is busy is taken again
 * (postgres-connect-retry.ts).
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
