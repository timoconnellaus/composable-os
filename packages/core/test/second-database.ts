// A second client's database for a test (stage 67 step 5): a second schema beside the test file's
// own in the file's database, built from the whole baseline and dropped with that database
// (test/postgres/schema-per-file.ts).
// `secondDatabase(name)` is exported by test/database.ts.
import type { CrmDb } from "@composable-os/db";
import type { RawSql } from "./raw-sql.ts";

/**
 * Which second database: `other-client` (a second client in the isolate: client-scope,
 * stream-creator, the isolation and two-client suites), `draft-copy` (the builder's preview copy).
 */
export type SecondDatabaseName = "other-client" | "draft-copy";

export interface SecondDatabase {
  /** Its handle, for `context(user, { db })` and the code under test. */
  readonly db: CrmDb;
  /** Raw SQL against it, as test/database.ts's `rawSql` against the run's own. */
  readonly rawSql: RawSql;
  /**
   * The database a client scope names for it (`ClientScope.database`): `databaseOf(db)`, the same
   * object for every handle of it in the isolate.
   */
  readonly database: object;
  /** Its name in the run: the Postgres schema's. */
  readonly name: string;
  /**
   * Makes it ready, once per test file however often it is called: built from the
   * baseline (Postgres); with `{ empty: true }`, left with no tables (a copy's target). Call it in a
   * `beforeAll` or before the first use.
   */
  ready(): Promise<void>;
  /**
   * Makes it a copy of the run's own database, as the builder's preview copy is filled (
   * `fillCopy`, unheld; on Postgres `copySchema`, the schema copied inside Postgres): what
   * `draft-copy` is for.
   */
  copyOfRun(): Promise<{ filledAt: string; method: string }>;
  /** Throws the copy away, as Discard does: no tables left (on Postgres, no schema). */
  throwAway(): Promise<void>;
}

export interface SecondDatabaseOptions {
  /** No tables: neither migrated nor built (the builder's copy is filled by the code under test). */
  empty?: boolean;
}
