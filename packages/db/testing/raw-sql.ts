// The shape of `rawSql` (a suite's test/database.ts), raw SQL for a test's fixtures and checks, the
// same on every database a test run can have (stage 67 step 4; core keeps its own copy in
// packages/core/test/raw-sql.ts). The apps' suites (stage 67 step 10) take it from here.

/** One statement, for `rawSql.batch`. */
export interface RawStatement {
  readonly sql: string;
  readonly params: readonly unknown[];
}

export interface RawSql {
  /** A statement to run in a batch. */
  statement(sql: string, ...params: unknown[]): RawStatement;
  /** Runs one statement; `changes` is the number of rows it wrote. */
  run(sql: string, ...params: unknown[]): Promise<{ changes: number }>;
  run(statement: RawStatement): Promise<{ changes: number }>;
  /** The first row the statement returns, or null. */
  first<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T | null>;
  /** Every row the statement returns. */
  all<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]>;
  /** Runs the statements in order as one transaction: all apply or none do. */
  batch(statements: readonly RawStatement[]): Promise<void>;
}
