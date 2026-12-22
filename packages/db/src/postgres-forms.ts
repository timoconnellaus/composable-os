// Postgres's forms that core's statements share (stage 67): reading flag and JSON columns, a list
// as one parameter, a JSON array's rows, a bound value Postgres cannot type, and raw statements
// written with `?` placeholders.
import { CompiledQuery, type Kysely, type RawBuilder, sql } from "kysely";
import type { CrmDb } from "./handle.ts";

// biome-ignore lint/suspicious/noExplicitAny: any Kysely, of core's tables or of none.
type AnyKysely = Kysely<any>;

/** A flag column as a boolean (null is false). */
export function flag(value: unknown): boolean {
  return value === true || value === 1 || value === "1" || value === 1n;
}

/**
 * A JSON column's value: `jsonb` as the driver parsed it, or text holding JSON parsed. Null stays
 * null. For a column holding an object or an array (all of core's JSON but the settings' values):
 * a `jsonb` holding a bare string comes back as that string, which this would parse again, so read
 * such a column with `jsonColumnOf`.
 */
// biome-ignore lint/suspicious/noExplicitAny: as JSON.parse, which every call replaced (the values codemod) returned.
export function jsonColumn<T = any>(value: unknown): T {
  return (typeof value === "string" ? JSON.parse(value) : value) as T;
}

/**
 * `jsonColumn`, or `fallback` where the column is null (or was never read) or its text is not
 * JSON. A stored JSON `null` comes back as null, not the fallback.
 */
export function jsonColumnOr<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  try {
    return jsonColumn<T>(value);
  } catch {
    return fallback;
  }
}

/** A JSON column's value where the column can hold a bare string or number (`core_settings.value`). */
export function jsonColumnOf<T = unknown>(_db: CrmDb | AnyKysely, value: unknown): T {
  return value as T;
}

/**
 * `x IN ${jsonList(ids)}`: an `IN` list of any length in one bound parameter, the JSON array's
 * elements as `text`, or as `bigint` when the list is of numbers.
 */
export function jsonList<T extends string | number>(values: readonly T[]): RawBuilder<T> {
  const json = JSON.stringify(values);
  return values.some((value) => typeof value === "number")
    ? sql<T>`(SELECT CAST(v AS bigint) FROM jsonb_array_elements_text(CAST(${json} AS jsonb)) AS v)`
    : sql<T>`(SELECT v FROM jsonb_array_elements_text(CAST(${json} AS jsonb)) AS v)`;
}

/**
 * The rows of a JSON array, as a `FROM` source named `alias` with the columns `value` (each
 * element) and `key` (its place, for `ORDER BY`): `SELECT j.value ->> 'id' FROM ${jsonRows(db,
 * rows)}`. `values` is the array, or its JSON.
 */
export function jsonRows(
  _db: CrmDb | AnyKysely,
  values: unknown,
  alias = "j",
): RawBuilder<unknown> {
  const json = typeof values === "string" ? values : JSON.stringify(values);
  return sql`jsonb_array_elements(CAST(${json} AS jsonb)) WITH ORDINALITY AS ${sql.id(alias)}(value, key)`;
}

/** Postgres's types a bound value can need naming as, where the statement does not say. */
export type CastType = "timestamptz" | "date" | "time" | "jsonb" | "boolean" | "bigint" | "text";

/**
 * A bound value of a type Postgres cannot infer (a value in a `SELECT` list that an `INSERT`
 * writes to a `timestamptz` column, say): `CAST(? AS timestamptz)`.
 */
export function typed(_db: CrmDb | AnyKysely, value: unknown, type: CastType): RawBuilder<unknown> {
  return sql`CAST(${value} AS ${sql.raw(type)})`;
}

/**
 * `sql` with `?` and `?NNN` placeholders written as Postgres's `$N`. Quoted strings, quoted
 * names and comments are left alone.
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
 * A statement's text as the handle sends it: core's raw statements (`CompiledQuery.raw`) are
 * written with `?` placeholders, which the handle numbers `$1…` here. Text that already has a
 * `$N` (all Kysely builds, a statement written with them) or a `$` body is left alone, so
 * `jsonb`'s `?` operator is written `jsonb_exists(…)`.
 */
export function placeholdersOf(text: string): string {
  // `$`: a function's body (a trigger's), where `?` is jsonb's operator.
  if (!text.includes("?") || /\$\d|\$\$/.test(text)) return text;
  return numberPlaceholders(text);
}

/** `CompiledQuery.raw(text, parameters)`, the text written with `?` placeholders. */
export function rawQuery(
  _db: CrmDb | AnyKysely,
  text: string,
  parameters: readonly unknown[] = [],
): CompiledQuery {
  return CompiledQuery.raw(numberPlaceholders(text), [...parameters]);
}
