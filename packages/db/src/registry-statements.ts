// The registry's statements (stage 66, moved to Postgres in stage 67): the registry's writers and
// readers (`registry-writes.ts`, `registry-senders.ts`, `registry-sealing.ts`, `registry.ts`)
// prepare a statement, bind its values and run it, or run several as one batch. `registryStatements`
// gives them the registry's schema that way: a statement's `?` are numbered by the handle, and a
// batch is one transaction holding the registry's lock.
import { CompiledQuery } from "kysely";
import type { CrmDb } from "./handle.ts";

/** What a statement that ran reports: its rows, and how many rows it changed. */
export interface StatementResult<T = Record<string, unknown>> {
  results: T[];
  success: true;
  meta: { changes: number };
}

/** One prepared statement of the registry. */
export interface RegistryStatement {
  bind(...values: unknown[]): RegistryStatement;
  all<T = Record<string, unknown>>(): Promise<StatementResult<T>>;
  run<T = Record<string, unknown>>(): Promise<StatementResult<T>>;
  first<T = Record<string, unknown>>(column?: string): Promise<T | null>;
  raw<T = unknown[]>(): Promise<T[]>;
}

/** The registry, as its writers and readers call it. */
export interface RegistryStatements {
  prepare(sql: string): RegistryStatement;
  /** Runs the statements in order as one transaction: all apply or none do. */
  batch(statements: RegistryStatement[]): Promise<StatementResult[]>;
}

const raw = (text: string, parameters: readonly unknown[] = []) =>
  CompiledQuery.raw(text, [...parameters]);

class Statement implements RegistryStatement {
  readonly #db: CrmDb;
  readonly sql: string;
  readonly values: readonly unknown[];

  constructor(db: CrmDb, sql: string, values: readonly unknown[] = []) {
    this.#db = db;
    this.sql = sql;
    this.values = values;
  }

  bind(...values: unknown[]): Statement {
    return new Statement(this.#db, this.sql, values);
  }

  compiled(): CompiledQuery {
    return raw(this.sql, this.values.map(parameterOf));
  }

  async all<T = Record<string, unknown>>(): Promise<StatementResult<T>> {
    const result = await this.#db.query.executeQuery<T>(this.compiled());
    return {
      results: result.rows,
      success: true,
      meta: { changes: Number(result.numAffectedRows ?? 0) },
    };
  }

  run<T = Record<string, unknown>>(): Promise<StatementResult<T>> {
    return this.all<T>();
  }

  async first<T = Record<string, unknown>>(column?: string): Promise<T | null> {
    const { results } = await this.all<Record<string, unknown>>();
    const row = results[0];
    if (!row) return null;
    return (column === undefined ? row : (row[column] ?? null)) as T | null;
  }

  async raw<T = unknown[]>(): Promise<T[]> {
    const { results } = await this.all<Record<string, unknown>>();
    return results.map((row) => Object.values(row as object) as T);
  }
}

/** Bytes go to pg as a Buffer-like view; everything else as it is (the handle's conversions). */
function parameterOf(value: unknown): unknown {
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  return value;
}

/**
 * The registry's schema as its writers and readers call it: what `cos` and the operator's Worker
 * hand them. A batch is one transaction holding the registry's lock.
 */
export function registryStatements(registry: CrmDb): RegistryStatements {
  return {
    prepare: (sql: string) => new Statement(registry, sql),
    async batch(statements: RegistryStatement[]) {
      await registry.batch(
        statements.map((statement) => {
          if (!(statement instanceof Statement)) throw new TypeError("not a registry statement");
          return statement.compiled();
        }),
      );
      return statements.map(() => ({ results: [], success: true as const, meta: { changes: 0 } }));
    },
  };
}
