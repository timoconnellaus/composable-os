// Before a Postgres suite whose test files each get a database of their own (in Node, ADR 1190):
// makes the run's template database once, with the whole baseline built in its one schema
// (FILE_SCHEMA), and hands its name to the files (`inject("cosPostgresTemplate")`), each of which
// copies it (file-database.ts: CREATE DATABASE … TEMPLATE, a file copy inside Postgres, a fraction
// of a second where building the baseline took a few). After the run, every database of the run
// is dropped, with the query readers made in them.
//
// A run's databases are named for the run (postgres-template-names.ts), so two runs on one server
// (two worktrees, two packages at once) never meet. A run that was killed leaves its databases
// behind: a later run drops those of a run that began more than STALE_AFTER_MS ago.
//
// What a template does not copy is made for each copy: a query reader is a role, which is the
// server's and not the database's, and is named from the database's name; so the template's schema
// has none, and each file's database is given its own (file-database.ts). The connecting role's
// default path is the role's, set once for every database (prepareDatabase).
import pg from "pg";
import type { TestProject } from "vitest/node";
import { CORE_SCHEMA_VERSION } from "../src/generated/schema-version.ts";
import { createPostgresPool, prepareDatabase } from "../src/postgres.ts";
import { buildSchema } from "./postgres-baseline.ts";
import {
  FILE_SCHEMA,
  RUN_DATABASE_PREFIX,
  runDatabaseName,
  runOf,
  templateOf,
} from "./postgres-template-names.ts";
import { postgresUrl } from "./postgres-url.ts";

declare module "vitest" {
  interface ProvidedContext {
    /** The run's template database (postgres-template-setup.ts). */
    cosPostgresTemplate: string;
  }
}

/** A run's databases left this long after it began are a killed run's: a later run drops them. */
export const STALE_AFTER_MS = 6 * 60 * 60 * 1000;

const urlOf = (database: string) => {
  const url = new URL(postgresUrl());
  url.pathname = `/${database}`;
  return url.toString();
};

const quoted = (name: string) => `"${name.replaceAll('"', '""')}"`;

/**
 * Drops `databases` and the query readers made in them. A reader is found while its database is
 * there (the owner of each schema's query function), and dropped once the database is gone.
 */
export async function dropDatabases(server: pg.Client, databases: string[]): Promise<void> {
  for (const database of databases) {
    const readers: string[] = [];
    const allows = await server.query<{ ok: boolean }>(
      "SELECT datallowconn AS ok FROM pg_catalog.pg_database WHERE datname = $1",
      [database],
    );
    if (allows.rows[0]?.ok) {
      const own = new pg.Client({ connectionString: urlOf(database) });
      own.on("error", () => {});
      try {
        await own.connect();
        const { rows } = await own.query<{ reader: string }>(READERS_SQL);
        readers.push(...rows.map((row) => row.reader));
      } catch {
        // A database that cannot be read is dropped all the same.
      } finally {
        await own.end().catch(() => {});
      }
    }
    await server.query(`DROP DATABASE IF EXISTS ${quoted(database)} WITH (FORCE)`);
    for (const reader of readers) await server.query(`DROP ROLE IF EXISTS ${quoted(reader)}`);
  }
}

/** The query readers of a database: the owners of its schemas' query functions (query-reader.ts). */
export const READERS_SQL = `SELECT DISTINCT r.rolname AS reader FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_roles r ON r.oid = p.proowner
  WHERE p.proname = 'cos_query' AND p.prosecdef AND r.rolname LIKE 'cos\\_q\\_%'`;

export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const run = runDatabaseName();
  const template = templateOf(run);
  const server = new pg.Client({ connectionString: postgresUrl() });
  server.on("error", () => {});
  await server.connect();
  try {
    const { rows } = await server.query<{ name: string }>(
      "SELECT datname AS name FROM pg_catalog.pg_database WHERE datname LIKE $1",
      [`${RUN_DATABASE_PREFIX.replaceAll("_", "\\_")}%`],
    );
    const stale = rows
      .map((row) => row.name)
      .filter((name) => {
        const of = runOf(name);
        return of !== null && Date.now() - of.startedAt > STALE_AFTER_MS;
      });
    await dropDatabases(server, stale);
    await server.query(`CREATE DATABASE ${quoted(template)}`);
  } catch (error) {
    await server.end().catch(() => {});
    throw new Error(
      `No template database for the run: start Postgres with \`node scripts/postgres.mjs\`, or set COS_POSTGRES_URL (${(error as Error).message})`,
    );
  }
  try {
    const pool = createPostgresPool(urlOf(template), { max: 1 });
    try {
      await prepareDatabase(pool);
    } finally {
      await pool.end();
    }
    await buildSchema(urlOf(template), FILE_SCHEMA, {
      schemaVersion: CORE_SCHEMA_VERSION,
      reader: false,
    });
    // Nothing connects to it again: a copy is refused while another session is in the template,
    // and autovacuum leaves a database that takes no connections alone.
    await server.query(`ALTER DATABASE ${quoted(template)} WITH ALLOW_CONNECTIONS false`);
  } catch (error) {
    await dropDatabases(server, [template]).catch(() => {});
    await server.end().catch(() => {});
    throw error;
  }
  project.provide("cosPostgresTemplate", template);

  return async () => {
    // COS_POSTGRES_KEEP_SCHEMAS=1 (core's knob): the files' databases are kept to look at, and a
    // later run drops them once they are stale.
    if (process.env.COS_POSTGRES_KEEP_SCHEMAS === "1") {
      await server.end().catch(() => {});
      return;
    }
    try {
      const { rows } = await server.query<{ name: string }>(
        "SELECT datname AS name FROM pg_catalog.pg_database WHERE datname LIKE $1",
        [`${run.replaceAll("_", "\\_")}\\_%`],
      );
      // The files' databases first: the template cannot be dropped while one is being copied.
      const names = rows.map((row) => row.name);
      await dropDatabases(server, [...names.filter((n) => n !== template), template]);
    } finally {
      await server.end().catch(() => {});
    }
  };
}
