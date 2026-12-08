// Until the switch (stage 67 step 14): core runs on D1 and on Postgres alike, one code path for both
// (stage 67 step 5, packages/db/postgres/README.md, "Core during the overlap"). Everything here goes
// at the switch: `sqliteUntilSwitch` arms are deleted, `flag(x)` becomes `x`, `jsonColumn(x)` `x`.
//
// The rules, in short: write the SQL both databases run (`->>`, `coalesce`, `CAST(… AS …)`,
// `ON CONFLICT`, `FILTER (WHERE …)`, `true`/`false`, `lower(x) LIKE lower(?)`); where none
// exists, `dialectSql(db, { postgres, sqlite })`, the Postgres form first. Read a flag with `flag`,
// a JSON column with `jsonColumn`. Write a flag as a JavaScript boolean, JSON as
// `JSON.stringify(…)` (D1 takes no object; Postgres reads the text into `jsonb`).
import { type Kysely, PostgresAdapter, type RawBuilder } from "kysely";
import type { CrmDb } from "./handle.ts";

/** Which database a handle reaches. */
export type Dialect = "sqlite" | "postgres";

// biome-ignore lint/suspicious/noExplicitAny: any Kysely, of core's tables or of none.
type AnyKysely = Kysely<any>;

/** The database a handle (a `CrmDb`, its `query`, or any Kysely) reaches. */
export function dialectOf(db: CrmDb | AnyKysely): Dialect {
  const kysely = "batch" in db ? db.query : db;
  return kysely.getExecutor().adapter instanceof PostgresAdapter ? "postgres" : "sqlite";
}

/** Whether a handle reaches Postgres. */
export function onPostgres(db: CrmDb | AnyKysely): boolean {
  return dialectOf(db) === "postgres";
}

/**
 * The form of a statement (or a part of one) for the database `db` reaches, where no form runs on
 * both: `postgres` is the one that stays; `sqlite` is deleted at the switch. Each is a function, so
 * only the one used is built.
 */
export function dialectSql<T>(
  db: CrmDb | AnyKysely,
  forms: { postgres: () => RawBuilder<T>; sqlite: () => RawBuilder<T> },
): RawBuilder<T> {
  return onPostgres(db) ? forms.postgres() : forms.sqlite();
}

/** Any value chosen by the database `db` reaches (a SQL string, a constant), Postgres's first. */
export function dialectValue<T>(db: CrmDb | AnyKysely, forms: { postgres: T; sqlite: T }): T {
  return onPostgres(db) ? forms.postgres : forms.sqlite;
}

/** A flag column as a boolean: SQLite's `0`/`1` or Postgres's `false`/`true` (null is false). */
export function flag(value: unknown): boolean {
  return value === true || value === 1 || value === "1" || value === 1n;
}

/**
 * A JSON column's value: SQLite's text parsed, or Postgres's `jsonb` as the driver already parsed
 * it. Null stays null. For a column holding an object or an array (all of core's JSON but the
 * settings' values): a `jsonb` that holds a bare string comes back from Postgres as that string,
 * which this would parse again, so read such a column with `jsonColumnOf(db, value)`.
 */
export function jsonColumn<T = unknown>(value: unknown): T {
  return (typeof value === "string" ? JSON.parse(value) : value) as T;
}

/** A JSON column's value where the column can hold a bare string or number (`core_settings.value`). */
export function jsonColumnOf<T = unknown>(db: CrmDb | AnyKysely, value: unknown): T {
  if (onPostgres(db)) return value as T;
  return (typeof value === "string" ? JSON.parse(value) : value) as T;
}
