// test/database.ts for the Postgres run (stage 67 step 4, vitest.postgres.config.ts): the same
// exports over the test file's schema on the Postgres handle. `rawSql` takes the SQL a test wrote
// for D1, with `?` and `?NNN` placeholders, and numbers them `$1…` for Postgres; the SQL itself is
// not translated (stage 67 step 5 and the baseline make it run).
import { CompiledQuery } from "kysely";
import type { RawSql, RawStatement } from "../raw-sql.ts";
import { db } from "./schema.ts";

export type { RawSql, RawStatement } from "../raw-sql.ts";
export { db };

/**
 * `sql` with SQLite's `?` and `?NNN` placeholders written as Postgres's `$N`. Quoted strings,
 * quoted names and comments are left alone.
 */
export function numberPlaceholders(sql: string): string {
  let out = "";
  let next = 0;
  let i = 0;
  while (i < sql.length) {
    const c = sql[i] as string;
    const close =
      c === "'" || c === '"' || c === "`"
        ? c
        : c === "["
          ? "]"
          : c === "-" && sql[i + 1] === "-"
            ? "\n"
            : c === "/" && sql[i + 1] === "*"
              ? "*/"
              : null;
    if (close !== null) {
      const end = sql.indexOf(close, i + (close === "*/" ? 2 : 1));
      const stop = end === -1 ? sql.length : end + close.length;
      out += sql.slice(i, stop);
      i = stop;
      continue;
    }
    if (c === "?") {
      const digits = /^\d+/.exec(sql.slice(i + 1))?.[0] ?? "";
      next = digits ? Number(digits) : next + 1;
      out += `$${next}`;
      i += 1 + digits.length;
      continue;
    }
    out += c;
    i += 1;
  }
  return out;
}

function compile({ sql, params }: RawStatement): CompiledQuery {
  return CompiledQuery.raw(numberPlaceholders(sql), [...params]);
}

export const rawSql: RawSql = {
  statement: (sql, ...params) => ({ sql, params }),
  async run(sql: string | RawStatement, ...params: unknown[]) {
    const statement = typeof sql === "string" ? { sql, params } : sql;
    const result = await db.query.executeQuery(compile(statement));
    return { changes: Number(result.numAffectedRows ?? 0n) };
  },
  async first<T>(sql: string, ...params: unknown[]) {
    const { rows } = await db.query.executeQuery<T>(compile({ sql, params }));
    return rows[0] ?? null;
  },
  async all<T>(sql: string, ...params: unknown[]) {
    const { rows } = await db.query.executeQuery<T>(compile({ sql, params }));
    return [...rows];
  },
  async batch(statements) {
    if (statements.length === 0) return;
    await db.batch(statements.map(compile));
  },
};
