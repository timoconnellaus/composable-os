// The Postgres baseline's files (packages/db/postgres), read at build time, and the statements that
// build a fresh schema from them in order: the generated tables, the generated seed rows, search,
// the views, then each area's triggers (README.md beside them). Used by this package's Postgres
// tests and, through `buildSchema`, by every suite that gives a test file a schema of its own
// (core's Postgres run, stage 67 step 5).
import pg from "pg";
import { assertSchemaName, EXTENSIONS_SCHEMA } from "../src/postgres.ts";
import { splitPostgresStatements } from "./postgres.ts";

export const files = import.meta.glob<string>("../postgres/**/*.{sql,tsv}", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** A file of packages/db/postgres by its path there. */
export const read = (name: string): string => {
  const text = files[`../postgres/${name}`];
  if (text === undefined) throw new Error(`packages/db/postgres/${name} is missing`);
  return text;
};

/** The trigger files, in name order. */
export const triggerFiles = Object.keys(files)
  .filter((path) => path.startsWith("../postgres/triggers/"))
  .map((path) => path.slice("../postgres/".length))
  .sort();

let statements: string[] | undefined;

/** Every statement of the baseline, in the order it applies. */
export const baselineStatements = (): string[] => {
  statements ??= [
    ...splitPostgresStatements(read("baseline.sql")),
    ...splitPostgresStatements(read("seeds.sql")),
    ...splitPostgresStatements(read("search.sql")),
    ...splitPostgresStatements(read("views.sql")),
    ...triggerFiles.flatMap((name) => splitPostgresStatements(read(name))),
  ];
  return [...statements];
};

/**
 * How many of the baseline's statements one transaction of `buildSchema` applies. A transaction
 * holds a lock on every object it makes until it commits, and the whole baseline in one makes
 * about 13,000 (2,400 for its first 300 statements): more than Postgres's shared lock table
 * (max_locks_per_transaction 64 × max_connections 100 = 6,400 slots on the local container and CI's
 * service), so two files building at once failed with 53200. Forty statements hold a few hundred.
 */
export const STATEMENTS_PER_TRANSACTION = 40;

/**
 * Makes `schema` (it must not exist) and builds the whole baseline in it: tables, seed rows,
 * search, views and triggers, and `core_meta`'s schema version as the migration runner leaves it.
 *
 * For tests: a schema only its own test file uses, so the build needs neither the client's lock nor
 * one transaction (a failed build leaves a half-built schema, which the file's `dropSchema` drops).
 * It runs over one plain connection of its own, not the handle's pipelined pool, in the simple
 * protocol: each transaction of STATEMENTS_PER_TRANSACTION statements is one message and one round
 * trip, about 40 for the whole baseline.
 */
export async function buildSchema(
  connectionString: string,
  schema: string,
  options: { schemaVersion?: number } = {},
): Promise<void> {
  const name = assertSchemaName(schema);
  const client = new pg.Client({ connectionString });
  // A connection closed under the build emits "error" as well as failing the query.
  client.on("error", () => {});
  await client.connect();
  try {
    await client.query(`CREATE SCHEMA "${name}"`);
    const all = baselineStatements();
    if (options.schemaVersion !== undefined) {
      all.push(
        `INSERT INTO core_meta (key, value) VALUES ('schema_version', '${Math.trunc(options.schemaVersion)}')`,
      );
    }
    const path = `SET LOCAL search_path TO "${name}", ${EXTENSIONS_SCHEMA}`;
    for (let i = 0; i < all.length; i += STATEMENTS_PER_TRANSACTION) {
      const chunk = all.slice(i, i + STATEMENTS_PER_TRANSACTION);
      await client.query(["BEGIN", path, ...chunk, "COMMIT"].join(";\n"));
    }
  } finally {
    await client.end().catch(() => {});
  }
}
