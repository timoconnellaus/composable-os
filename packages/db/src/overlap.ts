// Until the switch (stage 67 step 14): core runs on D1 and on Postgres alike, one code path for both
// (stage 67 step 5, packages/db/postgres/README.md, "Core during the overlap"). Everything here goes
// at the switch: `sqliteUntilSwitch` arms are deleted, `flag(x)` becomes `x`, `jsonColumn(x)` `x`.
//
// The rules, in short: write the SQL both databases run (`->>`, `coalesce`, `CAST(… AS …)`,
// `ON CONFLICT`, `FILTER (WHERE …)`, `true`/`false`, `lower(x) LIKE lower(?)`); where none
// exists, `dialectSql(db, { postgres, sqlite })`, the Postgres form first. Read a flag with `flag`,
// a JSON column with `jsonColumn`. Write a flag as a JavaScript boolean, JSON as
// `JSON.stringify(…)` (D1 takes no object; Postgres reads the text into `jsonb`).
import {
  CompiledQuery,
  InsertQueryNode,
  type Kysely,
  type KyselyPlugin,
  OnConflictNode,
  OperationNodeTransformer,
  PostgresAdapter,
  type QueryId,
  type RawBuilder,
  RawNode,
  sql,
} from "kysely";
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
// biome-ignore lint/suspicious/noExplicitAny: as JSON.parse, which every call replaced (the values codemod) returned.
export function jsonColumn<T = any>(value: unknown): T {
  return (typeof value === "string" ? JSON.parse(value) : value) as T;
}

/** A JSON column's value where the column can hold a bare string or number (`core_settings.value`). */
export function jsonColumnOf<T = unknown>(db: CrmDb | AnyKysely, value: unknown): T {
  if (onPostgres(db)) return value as T;
  return (typeof value === "string" ? JSON.parse(value) : value) as T;
}

// A list as one parameter. Core writes `x IN ${jsonList(ids)}` in 109 files: D1 caps a statement's
// parameters at 100, so a long list is never spread over many. The list is written in SQLite's
// form, and the Postgres handle's one overlap plugin (`overlapPlugin`, below) rewrites exactly
// these two fragments to Postgres's, so no call site needs the handle. At the switch `jsonList`
// writes the Postgres form and the plugin goes.

/** SQLite's form of a list of text, and of a list of numbers (`WHERE true` tells them apart). */
const LIST_OF_TEXT = ["(SELECT value FROM json_each(", "))"] as const;
const LIST_OF_NUMBERS = ["(SELECT value FROM json_each(", ") WHERE true)"] as const;

/**
 * `(SELECT value FROM json_each(?))`: an `IN` list of any length in one bound parameter. On
 * Postgres (through the handle's `overlapPlugin`) the JSON array's elements as `text`, or as
 * `bigint` when the list is of numbers.
 */
export function jsonList<T extends string | number>(values: readonly T[]): RawBuilder<T> {
  const json = JSON.stringify(values);
  // Written out, so each is one raw node of exactly LIST_OF_TEXT's or LIST_OF_NUMBERS' fragments.
  return values.some((value) => typeof value === "number")
    ? sql<T>`(SELECT value FROM json_each(${json}) WHERE true)`
    : sql<T>`(SELECT value FROM json_each(${json}))`;
}

const sameFragments = (node: RawNode, fragments: readonly string[]) =>
  node.sqlFragments.length === fragments.length &&
  node.sqlFragments.every((fragment, i) => fragment === fragments[i]);

class OverlapTransformer extends OperationNodeTransformer {
  /**
   * Kysely's `.orIgnore()` is SQLite's `INSERT OR IGNORE`; on Postgres it is
   * `ON CONFLICT DO NOTHING`, which ignores a conflict on a unique key only (SQLite's ignored a
   * NOT NULL or CHECK failure too: none of core's 14 uses relies on that).
   */
  protected override transformInsertQuery(
    node: InsertQueryNode,
    queryId?: QueryId,
  ): InsertQueryNode {
    const insert = super.transformInsertQuery(node, queryId);
    if (insert.orAction?.action !== "ignore" || insert.onConflict) return insert;
    return InsertQueryNode.cloneWith(insert, {
      orAction: undefined,
      onConflict: OnConflictNode.cloneWith(OnConflictNode.create(), { doNothing: true }),
    });
  }

  protected override transformRaw(node: RawNode, queryId?: QueryId): RawNode {
    const raw = super.transformRaw(node, queryId);
    if (raw.parameters.length !== 1) return raw;
    if (sameFragments(raw, LIST_OF_TEXT)) {
      return RawNode.create(
        ["(SELECT v FROM jsonb_array_elements_text(CAST(", " AS jsonb)) AS v)"],
        raw.parameters,
      );
    }
    if (sameFragments(raw, LIST_OF_NUMBERS)) {
      return RawNode.create(
        ["(SELECT CAST(v AS bigint) FROM jsonb_array_elements_text(CAST(", " AS jsonb)) AS v)"],
        raw.parameters,
      );
    }
    return raw;
  }
}

/**
 * The Postgres handle's plugin for the overlap: rewrites `jsonList`'s SQLite form and Kysely's
 * `.orIgnore()`, and nothing else. Goes at the switch.
 */
export const overlapPlugin: KyselyPlugin = {
  transformQuery: (args) => new OverlapTransformer().transformNode(args.node, args.queryId),
  transformResult: async (args) => args.result,
};

/**
 * The rows of a JSON array, as a `FROM` source named `alias` with the columns `value` (each
 * element) and `key` (its place, for `ORDER BY`): `SELECT j.value ->> 'id' FROM ${jsonRows(db,
 * rows)}`. `->>` reads a key (`'id'`) or an index (`0`) on both databases. `values` is the array,
 * or its JSON.
 */
export function jsonRows(db: CrmDb | AnyKysely, values: unknown, alias = "j"): RawBuilder<unknown> {
  const json = typeof values === "string" ? values : JSON.stringify(values);
  const name = sql.id(alias);
  return onPostgres(db)
    ? sql`jsonb_array_elements(CAST(${json} AS jsonb)) WITH ORDINALITY AS ${name}(value, key)`
    : sql`json_each(${json}) AS ${name}`;
}

/** Postgres's types a bound value can need naming as, where the statement does not say. */
export type CastType = "timestamptz" | "date" | "time" | "jsonb" | "boolean" | "bigint" | "text";

/**
 * A bound value of a type Postgres cannot infer (a value in a `SELECT` list that an `INSERT`
 * writes to a `timestamptz` column, say): `CAST(? AS timestamptz)` on Postgres, the bare value on
 * D1, where such a cast would give the text NUMERIC affinity (`'2026-…'` becomes `2026`).
 */
export function typed(db: CrmDb | AnyKysely, value: unknown, type: CastType): RawBuilder<unknown> {
  return onPostgres(db) ? sql`CAST(${value} AS ${sql.raw(type)})` : sql`${value}`;
}

/**
 * `sql` with SQLite's `?` and `?NNN` placeholders written as Postgres's `$N`. Quoted strings,
 * quoted names and comments are left alone.
 */
export function numberPlaceholders(text: string): string {
  let out = "";
  let next = 0;
  let i = 0;
  while (i < text.length) {
    const c = text[i] as string;
    const close =
      c === "'" || c === '"' || c === "`"
        ? c
        : c === "["
          ? "]"
          : c === "-" && text[i + 1] === "-"
            ? "\n"
            : c === "/" && text[i + 1] === "*"
              ? "*/"
              : null;
    if (close !== null) {
      const end = text.indexOf(close, i + (close === "*/" ? 2 : 1));
      const stop = end === -1 ? text.length : end + close.length;
      out += text.slice(i, stop);
      i = stop;
      continue;
    }
    if (c === "?") {
      const digits = /^\d+/.exec(text.slice(i + 1))?.[0] ?? "";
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

/**
 * A statement's text as the Postgres handle sends it during the overlap: core's raw statements
 * (`CompiledQuery.raw`, 400-odd of them) are written with SQLite's `?` placeholders, which the
 * handle numbers `$1…` here, so no call site needs the handle. Text that already has a `$N` (all
 * Kysely builds, a statement written in Postgres's form) or a `$` body is left alone. Postgres's `jsonb ?`
 * operator is therefore written `jsonb_exists(…)` until the switch, when this goes.
 */
export function overlapStatement(text: string): string {
  // `$`: a function's body (a trigger's), Postgres's own, where `?` is jsonb's operator.
  if (!text.includes("?") || /\$\d|\$\$/.test(text)) return text;
  return numberPlaceholders(text);
}

/**
 * `CompiledQuery.raw(text, parameters)` for the database `db` reaches, the text written with
 * `?` placeholders: on Postgres they are numbered `$1…`. For core's raw statements until the
 * switch, which writes them with `$N` (or as Kysely's `sql`) and drops this.
 */
export function rawQuery(
  db: CrmDb | AnyKysely,
  text: string,
  parameters: readonly unknown[] = [],
): CompiledQuery {
  return CompiledQuery.raw(onPostgres(db) ? numberPlaceholders(text) : text, [...parameters]);
}
