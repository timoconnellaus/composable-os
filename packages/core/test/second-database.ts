// A second client's database for a test (stage 67 step 5), the same on both runs of core's suite:
// on D1 a second D1 database bound to the test Worker (`DB_OTHER_CLIENT`, `DRAFT_COPY`;
// vitest.config.ts), migrated; on Postgres a second schema beside the test file's own, built from
// the whole baseline and dropped with it (test/postgres/schema-per-file.ts). `secondDatabase(name)`
// is exported by test/database.ts on either run.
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
   * object for every handle of it in the isolate (on D1 the binding itself).
   */
  readonly database: object;
  /** Its name in the run: the D1 binding's, or the Postgres schema's. */
  readonly name: string;
  /**
   * Makes it ready, once per test file however often it is called: migrated (D1) or built from the
   * baseline (Postgres); with `{ empty: true }`, left with no tables (a copy's target). Call it in a
   * `beforeAll` or before the first use.
   */
  ready(): Promise<void>;
  /**
   * Makes it a copy of the run's own database, as the builder's preview copy is filled (on D1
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
