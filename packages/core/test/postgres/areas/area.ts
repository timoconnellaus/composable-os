// The shape of one area's list of test files on Postgres (stage 67 step 5, ./README.md).

/** A case that fails on Postgres until a later step, by its name, with why. */
export interface KnownFailure {
  /** The case's name as written in `it("…")`. */
  name: string;
  /** What makes it pass ("stage 67 step 7: the reconciler"); why it fails goes in a comment. */
  until: string;
}

export interface PostgresArea {
  /**
   * Test files (from packages/core, `test/x.test.ts`) that run on Postgres, every case passing
   * but the known failures.
   */
  files: string[];
  /**
   * Cases known to fail for now, by file (which is also in `files`): each is run and may fail;
   * one that passes prints "STALE KNOWN FAILURE" and is taken off the list by its area.
   */
  knownFailures: Record<string, KnownFailure[]>;
}
