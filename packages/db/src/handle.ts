// The database handle operations receive: typed Kysely for reads and query building, plus an
// atomic batch for writes. A unit of work is a list of compiled statements run as one batch, one
// transaction (ADR 0014); the handle is a client's schema on Postgres (postgres.ts, stage 67).
import type { Compilable, CompiledQuery, Kysely } from "kysely";
import type { CoreDatabase } from "./schema.ts";

export interface CrmDb {
  /** Typed query builder over core tables and rec_* views. Executing it runs immediately. */
  readonly query: Kysely<CoreDatabase>;
  /**
   * Runs the statements in order as one transaction: all apply or none do. Statements see the
   * effects of earlier ones in the same batch.
   */
  batch(statements: readonly (Compilable | CompiledQuery)[]): Promise<void>;
  /** The database's size in bytes, or null where the runtime does not report it. */
  size?(): Promise<number | null>;
  /**
   * Set on the handle of an open unit only (ADR 2601, open-unit.ts): several operations saved as
   * one. Everything run through such a handle is kept or undone with the rest of the unit.
   */
  readonly unit?: UnitHooks;
  /**
   * The same database, read-only: a statement that writes (insert, update, delete, replace, DDL)
   * is refused when it runs, not when it is built, and `batch` refuses. What a dry run reads with
   * (ADR 0022 amendment, 2026-11-22).
   */
  readOnly?(): CrmDb;
  /**
   * Runs one read with server settings that hold for it alone (`set_config(name, value, true)`,
   * in the read's own unit), for a read whose plan needs one: pgvector's iterative index scan
   * (issue #923). Interactive transactions are refused (ADR 0014; an open unit is the one exception, ADR 2601), so a `SET LOCAL` before the
   * read could not reach it. Left out by a handle with no server (a test's fake): the caller
   * then reads without the settings.
   */
  readWithSettings?<R>(
    settings: Readonly<Record<string, string>>,
    query: CompiledQuery,
  ): Promise<R[]>;
}

/** What an operation in an open unit hands over for when the unit ends. */
export interface UnitHooks {
  /** Statements written once the unit has ended, whether it was kept or undone (a refusal's audit). */
  apart(statements: readonly (Compilable | CompiledQuery)[]): void;
  /** Runs once the unit is kept; never when it is undone (what others are told of a change). */
  kept(run: () => void): void;
}

/**
 * Whether `sql` is one statement that only reads: after its comments, string literals and quoted
 * names are set aside, it is a single `SELECT`, `VALUES`, or `WITH … SELECT` (a `WITH` that
 * prefixes no insert, update, delete or replace). An
 * allow-list: anything else (a write, DDL, `PRAGMA`, `ATTACH`, `SAVEPOINT`,
 * `ANALYZE`, a second statement after `;`) is not a read. A read-only handle refuses the
 * rest before it runs.
 */
export function isReadOnlySql(sql: string): boolean {
  let bare = "";
  for (let i = 0; i < sql.length; ) {
    const c = sql[i] as string;
    const next = sql[i + 1];
    if (c === "-" && next === "-") {
      const end = sql.indexOf("\n", i);
      i = end < 0 ? sql.length : end + 1;
      bare += " ";
    } else if (c === "/" && next === "*") {
      const end = sql.indexOf("*/", i + 2);
      if (end < 0) return false;
      i = end + 2;
      bare += " ";
    } else if (c === "'" || c === '"' || c === "`" || c === "[") {
      const close = c === "[" ? "]" : c;
      let j = i + 1;
      for (;;) {
        const k = sql.indexOf(close, j);
        if (k < 0) return false;
        // A doubled quote is an escaped one inside the literal.
        if (close !== "]" && sql[k + 1] === close) {
          j = k + 2;
          continue;
        }
        i = k + 1;
        break;
      }
      bare += " x ";
    } else {
      bare += c;
      i += 1;
    }
  }
  const statements = bare
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean);
  if (statements.length !== 1) return false;
  const [statement] = statements as [string];
  const first = /^[a-z]+/i.exec(statement)?.[0].toLowerCase();
  if (first === "select" || first === "values") return true;
  // A CTE prefixes one statement, which may be a write: `WITH … INSERT/UPDATE/DELETE`.
  if (first === "with") return !/\b(insert|update|delete)\b|\breplace\s+into\b/i.test(statement);
  return false;
}

/** Thrown by a read-only handle; the pipeline reports it as an internal error. */
export class ReadOnlyDatabaseError extends Error {
  override name = "ReadOnlyDatabaseError";
  constructor(what: string) {
    super(
      `A dry run tried to ${what}; a call waiting for approval changes nothing until it is approved`,
    );
  }
}

/**
 * The database each handle reaches: the client's database (stage 66) it was made over. A handle is
 * made per request; the database it reaches is one object per client and isolate, so it is what a
 * cache that must never serve one client's rows to another is keyed by (`databaseOf`, stage 66
 * step 5, ADR 0617). Weak: a handle and its entry go together.
 */
const databases = new WeakMap<object, object>();

/** Records that `handle` reaches `database`. */
export function reaches<T extends object>(handle: T, database: object): T {
  databases.set(handle, databases.get(database) ?? database);
  return handle;
}

/**
 * The database a handle reaches (a `CrmDb`, its `query` or its read-only twin): the client's
 * database it was made over, the same object for every handle of one database in an isolate.
 * Anything else is its own database.
 */
export function databaseOf(handle: object): object {
  return databases.get(handle) ?? handle;
}
