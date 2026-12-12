// The error normal form (stage 67 step 2): what a failed statement meant, decoded once beside the
// handle, so that code above it decides by a kind, a rule code, a table and its columns, and never
// by a driver's message text.
//
//   rule           a trigger refused the write: `code` is the rule code it raised (the first word
//                  of its message; Postgres: RAISE EXCEPTION, SQLSTATE P0001), `detail` the rest
//                  (a JSON payload, such as `core_capacity_refused {…}`'s)
//   unique         a unique index or key (23505): its table and columns, in the index's order
//   foreign_key    a reference to a row that is not there (23503)
//   check          a CHECK (23514): its constraint's name
//   not_null       a NOT NULL column given nothing (23502)
//   serialization  a serialization failure or a deadlock (40001, 40P01): nothing was kept, and the
//                  same unit may be run again
//   timeout        the statement was cancelled (57014): by its statement timeout (query SQL's,
//                  stage 67 step 8), or by a cancel request; nothing was kept
//   connection     the connection failed or the server went away: the unit may or may not have
//                  been applied if it was a COMMIT that was lost
//   unknown        anything else
//
// The Postgres handle (postgres.ts) throws a `DatabaseError` that carries its failure, with a
// unique index's columns read once from the catalogue and cached. An error that is neither (a
// message carried through another layer) is read for a rule code and nothing else.
//
// This module imports nothing: core's errors.ts, which client bundles import, reads it.

export type DatabaseFailureKind =
  | "rule"
  | "unique"
  | "foreign_key"
  | "check"
  | "not_null"
  | "serialization"
  | "timeout"
  | "connection"
  | "unknown";

interface FailureBase {
  /** Postgres's SQLSTATE, when the failure came from Postgres. */
  sqlState?: string;
  /** The database's own words, without a driver's prefix: for logs and a query's author only. */
  message: string;
}

export type DatabaseFailure = FailureBase &
  (
    | { kind: "rule"; code: string; detail: string }
    | { kind: "unique"; table?: string; columns: string[]; constraint?: string }
    | { kind: "foreign_key"; table?: string; constraint?: string }
    | { kind: "check"; table?: string; constraint?: string }
    | { kind: "not_null"; table?: string; column?: string }
    | { kind: "serialization" }
    | { kind: "timeout" }
    | { kind: "connection" }
    | { kind: "unknown" }
  );

/** A database failure in its normal form; its message is the database's own. */
export class DatabaseError extends Error {
  override name = "DatabaseError";
  readonly failure: DatabaseFailure;
  /**
   * The text of the statement that failed, where the handle knows it (the Postgres handle), for
   * finding the query; never its parameters, and never shown to a person.
   */
  readonly statement: string | undefined;
  constructor(failure: DatabaseFailure, options?: { cause?: unknown; statement?: string }) {
    super(failure.message, options);
    this.failure = failure;
    this.statement = options?.statement;
  }
}

/** The fields of a `pg` error (pg-protocol's DatabaseError) the decoder reads. */
export interface PostgresErrorFields {
  code?: unknown;
  message?: unknown;
  table?: unknown;
  column?: unknown;
  constraint?: unknown;
  schema?: unknown;
}

const text = (value: unknown): string | undefined =>
  typeof value === "string" && value !== "" ? value : undefined;

/** Whether `error` carries a SQLSTATE: an error Postgres itself sent. */
export function isPostgresError(error: unknown): error is PostgresErrorFields & { code: string } {
  return (
    typeof error === "object" &&
    error !== null &&
    typeof (error as { code?: unknown }).code === "string" &&
    /^[0-9A-Z]{5}$/.test((error as { code: string }).code) &&
    "severity" in error
  );
}

/** A rule's message split into its code (the first word) and the rest. */
function rule(message: string): { code: string; detail: string } {
  const at = message.search(/\s/);
  return at === -1
    ? { code: message, detail: "" }
    : { code: message.slice(0, at), detail: message.slice(at + 1).trim() };
}

/**
 * The normal form of an error Postgres sent. A unique failure's `columns` are the index's, which
 * the error does not carry: the handle reads them from the catalogue and passes them in.
 */
export function decodePostgresError(
  error: PostgresErrorFields & { code: string },
  columns: string[] = [],
): DatabaseFailure {
  const sqlState = error.code;
  const message = text(error.message) ?? "";
  const table = text(error.table);
  const constraint = text(error.constraint);
  const base = { sqlState, message };
  switch (sqlState) {
    case "P0001":
      return { ...base, kind: "rule", ...rule(message) };
    case "23505":
      return { ...base, kind: "unique", table, columns, constraint };
    case "23503":
      return { ...base, kind: "foreign_key", table, constraint };
    case "23514":
      return { ...base, kind: "check", table, constraint };
    case "23502":
      return { ...base, kind: "not_null", table, column: text(error.column) };
    case "40001":
    case "40P01":
      return { ...base, kind: "serialization" };
    case "57014":
      return { ...base, kind: "timeout" };
  }
  // Class 08 (connection exception), an administrator's or a crash's shutdown, the server not yet
  // taking connections, too many of them.
  if (sqlState.startsWith("08") || /^57P0[123]$/.test(sqlState) || sqlState === "53300") {
    return { ...base, kind: "connection" };
  }
  return { ...base, kind: "unknown" };
}

/**
 * A unique index's column as the catalogue writes it (`pg_get_indexdef`), as the code names it: a
 * quoted name unquoted, and `lower(name)` (the baseline's stand-in for SQLite's COLLATE NOCASE)
 * as `name`. Any other expression stays as written.
 */
export function indexColumnName(definition: string): string {
  const lower = /^lower\((.+)\)$/.exec(definition);
  const inner = lower?.[1] ?? definition;
  const quoted = /^"((?:[^"]|"")+)"$/.exec(inner);
  if (quoted?.[1]) return quoted[1].replace(/""/g, '"');
  return /^[a-z_][a-z0-9_$]*$/.test(inner) ? inner : definition;
}

// ---------------------------------------------------------------------------------------------
// A message carried without its error (a wrapper's): a rule code anywhere in it, else unknown.

const RULE_CODE = /\b(core_[a-z0-9_]+)\b/;

function carriedFailure(message: string): DatabaseFailure {
  const found = RULE_CODE.exec(message);
  if (!found?.[1]) return { message, kind: "unknown" };
  return {
    message,
    kind: "rule",
    code: found[1],
    detail: message.slice(found.index + found[1].length).trim(),
  };
}

/**
 * The normal form of any failed statement: a `DatabaseError`'s own, a `pg` error decoded (with no
 * unique columns: the handle adds them), or a carried message's rule code.
 */
export function databaseFailure(error: unknown): DatabaseFailure {
  if (error instanceof DatabaseError) return error.failure;
  if (isPostgresError(error)) return decodePostgresError(error);
  // A DatabaseError from another copy of this module (a second bundle) is known by its shape.
  if (
    error instanceof Error &&
    error.name === "DatabaseError" &&
    typeof (error as { failure?: { kind?: unknown } }).failure?.kind === "string"
  ) {
    return (error as DatabaseError).failure;
  }
  return carriedFailure(error instanceof Error ? error.message : String(error));
}

/** The rule code a failure raised, or undefined when it was not a rule. */
export function ruleCode(error: unknown): string | undefined {
  const failure = databaseFailure(error);
  return failure.kind === "rule" ? failure.code : undefined;
}
