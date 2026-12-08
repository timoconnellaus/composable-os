// Structured filter JSON (ADR 0016): `{ and | or: [...] }` groups of `{ field, op, value }`,
// validated against an object's field registry and compiled to parameterised SQL.
//
// Safety: field names are looked up in the registry and only registry-defined identifiers reach
// the SQL text. Every user value is a bound parameter. LIKE patterns escape `%`, `_` and `\`.
import { foldUniqueText } from "@composable-os/sdk";
import { type RawBuilder, type SqlBool, sql } from "kysely";
import { z } from "zod";
import { ValidationError } from "./errors.ts";
import type { FieldDefinition, FieldType, ObjectDefinition } from "./fields/types.ts";

/**
 * The database a filter runs on, as `dialectOf` names it (@composable-os/db's `Dialect`). Written
 * here, not imported: this file is read by packages that compile without the Workers types.
 */
export type Dialect = "sqlite" | "postgres";

export const FILTER_OPS = [
  "eq",
  "neq",
  "lt",
  "lte",
  "gt",
  "gte",
  "between",
  "in",
  "not_in",
  "contains",
  "not_contains",
  "starts_with",
  "ends_with",
  "is_null",
  "is_not_null",
] as const;
export type FilterOp = (typeof FILTER_OPS)[number];

export interface FilterCondition {
  field: string;
  op: FilterOp;
  value?: unknown;
}
export type Filter = FilterCondition | { and: Filter[] } | { or: Filter[] };

export const FILTER_LIMITS = { maxDepth: 5, maxConditions: 100, maxListValues: 500 } as const;

const conditionSchema = z
  .object({
    field: z.string().min(1).max(64),
    op: z.enum(FILTER_OPS),
    value: z.unknown().optional(),
  })
  .strict();

/** Zod schema for filter JSON. Structure only; fields and values are checked by compileFilter. */
export const filterSchema: z.ZodType<Filter> = z.lazy(() =>
  z.union([
    conditionSchema,
    z.object({ and: z.array(filterSchema).max(FILTER_LIMITS.maxConditions) }).strict(),
    z.object({ or: z.array(filterSchema).max(FILTER_LIMITS.maxConditions) }).strict(),
  ]),
) as z.ZodType<Filter>;

const COMPARABLE: FilterOp[] = ["eq", "neq", "lt", "lte", "gt", "gte", "between", "in", "not_in"];
const NULLS: FilterOp[] = ["is_null", "is_not_null"];
const TEXT: FilterOp[] = [
  "eq",
  "neq",
  "in",
  "not_in",
  "contains",
  "not_contains",
  "starts_with",
  "ends_with",
];

/** Which ops each field type supports. */
export const OPS_BY_TYPE: Record<FieldType, readonly FilterOp[]> = {
  text: [...TEXT, ...NULLS],
  number: [...COMPARABLE, ...NULLS],
  date: [...COMPARABLE, ...NULLS],
  datetime: [...COMPARABLE, ...NULLS],
  boolean: ["eq", "neq", ...NULLS],
  id: ["eq", "neq", "in", "not_in", ...NULLS],
  enum: ["eq", "neq", "in", "not_in", ...NULLS],
  json: [],
};

/** Ops a multi-valued (related) field supports: "has a value that …" and their negations. */
export const RELATED_OPS: readonly FilterOp[] = [
  "eq",
  "neq",
  "in",
  "not_in",
  "contains",
  "not_contains",
  "starts_with",
  "ends_with",
  ...NULLS,
];
const NEGATED: Partial<Record<FilterOp, FilterOp>> = {
  neq: "eq",
  not_in: "in",
  not_contains: "contains",
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME_RE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})?)?$/;

type SqlValue = string | number | null;

function fail(path: string, reason: string): never {
  throw new ValidationError(`Invalid filter at ${path}: ${reason}`, { path, reason });
}

function scalar(field: FieldDefinition, value: unknown, path: string): SqlValue {
  switch (field.type) {
    case "text":
      if (typeof value !== "string") fail(path, `${field.name} needs a string`);
      if (value.length > 1000) fail(path, "value is too long");
      return value;
    case "id":
      if (typeof value !== "string" || value.length > 100) fail(path, `${field.name} needs an id`);
      return value;
    case "number":
      if (typeof value !== "number" || !Number.isFinite(value)) {
        fail(path, `${field.name} needs a number`);
      }
      return value;
    case "boolean":
      if (typeof value !== "boolean") fail(path, `${field.name} needs true or false`);
      return value ? 1 : 0;
    case "date":
      if (typeof value !== "string" || !DATE_RE.test(value)) {
        fail(path, `${field.name} needs a YYYY-MM-DD date`);
      }
      return value;
    case "datetime":
      if (typeof value !== "string" || !DATETIME_RE.test(value)) {
        fail(path, `${field.name} needs an ISO-8601 date or timestamp`);
      }
      return value;
    case "enum":
      if (typeof value !== "string" || !field.enumValues?.includes(value)) {
        fail(path, `${field.name} must be one of ${field.enumValues?.join(", ")}`);
      }
      return value;
    case "json":
      return fail(path, `${field.name} cannot be filtered`);
  }
}

function list(field: FieldDefinition, value: unknown, path: string): SqlValue[] {
  if (!Array.isArray(value) || value.length === 0) fail(path, "needs a non-empty array");
  if (value.length > FILTER_LIMITS.maxListValues) fail(path, "too many values");
  return value.map((item, i) => scalar(field, item, `${path}[${i}]`));
}

/** `value` with LIKE's wildcards and the escape itself escaped, for `LIKE … ESCAPE '\'`. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/** The comparison itself, against a column expression `col` (trusted). */
function comparison(
  field: FieldDefinition,
  col: RawBuilder<unknown>,
  op: FilterOp,
  value: unknown,
  path: string,
  dialect: Dialect | undefined,
): RawBuilder<SqlBool> {
  // Text compares without case. D1 (the dialect named): SQLite's NOCASE, which its indexes on
  // `x COLLATE NOCASE` serve. Otherwise lower() on both sides, which both databases run (Postgres
  // has no NOCASE); SQLite's lower() and NOCASE both fold ASCII only, so a filter finds the same.
  const text = field.type === "text";
  const nocaseSqlite = text && dialect === "sqlite";
  const lowered = text && !nocaseSqlite;
  const left = lowered ? sql`lower(${col})` : col;
  const bound = (v: SqlValue) => (lowered ? sql`lower(${v})` : sql`${v}`);
  const nocase = nocaseSqlite ? sql` COLLATE NOCASE` : sql``;
  switch (op) {
    case "is_null":
      return sql<SqlBool>`${col} IS NULL`;
    case "is_not_null":
      return sql<SqlBool>`${col} IS NOT NULL`;
    case "eq":
      return sql<SqlBool>`${left} = ${bound(scalar(field, value, path))}${nocase}`;
    case "neq":
      return sql<SqlBool>`(${col} IS NULL OR ${left} <> ${bound(scalar(field, value, path))}${nocase})`;
    case "lt":
      return sql<SqlBool>`${col} < ${scalar(field, value, path)}`;
    case "lte":
      return sql<SqlBool>`${col} <= ${scalar(field, value, path)}`;
    case "gt":
      return sql<SqlBool>`${col} > ${scalar(field, value, path)}`;
    case "gte":
      return sql<SqlBool>`${col} >= ${scalar(field, value, path)}`;
    case "between": {
      if (!Array.isArray(value) || value.length !== 2) fail(path, "between needs [low, high]");
      const [low, high] = list(field, value, path);
      return sql<SqlBool>`${col} BETWEEN ${low ?? null} AND ${high ?? null}`;
    }
    case "in":
      return sql<SqlBool>`${left}${nocase} IN (${sql.join(list(field, value, path).map(bound))})`;
    case "not_in":
      return sql<SqlBool>`(${col} IS NULL OR ${left}${nocase} NOT IN (${sql.join(list(field, value, path).map(bound))}))`;
    case "contains":
    case "not_contains":
    case "starts_with":
    case "ends_with": {
      const text = scalar(field, value, path);
      if (typeof text !== "string") fail(path, `${op} needs a string`);
      const escaped = escapeLike(text);
      const pattern =
        op === "starts_with" ? `${escaped}%` : op === "ends_with" ? `%${escaped}` : `%${escaped}%`;
      // SQLite's LIKE ignores ASCII case; off D1 both sides are lowered, as Postgres's LIKE does not.
      const like =
        dialect === "sqlite"
          ? sql<SqlBool>`${col} LIKE ${pattern} ESCAPE '\\'`
          : sql<SqlBool>`lower(${col}) LIKE lower(${pattern}) ESCAPE '\\'`;
      return op === "not_contains" ? sql<SqlBool>`(${col} IS NULL OR NOT (${like}))` : like;
    }
  }
}

interface CompileState {
  conditions: number;
  /** The database the filter runs on, where the caller knows it (see `comparison`). */
  dialect?: Dialect;
}

function compileNode(
  object: ObjectDefinition,
  node: Filter,
  alias: string,
  path: string,
  depth: number,
  state: CompileState,
): RawBuilder<SqlBool> {
  if (depth > FILTER_LIMITS.maxDepth) fail(path, "filter is nested too deeply");
  if ("and" in node || "or" in node) {
    const isAnd = "and" in node;
    const children = isAnd ? (node as { and: Filter[] }).and : (node as { or: Filter[] }).or;
    const key = isAnd ? "and" : "or";
    if (children.length === 0) return isAnd ? sql<SqlBool>`1 = 1` : sql<SqlBool>`1 = 0`;
    const parts = children.map((child, i) =>
      compileNode(object, child, alias, `${path}.${key}[${i}]`, depth + 1, state),
    );
    return sql<SqlBool>`(${sql.join(parts, sql.raw(isAnd ? " AND " : " OR "))})`;
  }

  state.conditions += 1;
  if (state.conditions > FILTER_LIMITS.maxConditions) fail(path, "too many conditions");
  const { field: name, op, value } = node;
  const field = object.fields.find((f) => f.name === name);
  if (!field) fail(path, `unknown field "${name}" on ${object.name}`);
  if (!field.filterable) fail(path, `${object.name}.${name} is not filterable`);

  if (field.related) {
    if (!RELATED_OPS.includes(op) || !OPS_BY_TYPE[field.type].includes(op)) {
      fail(path, `${op} is not supported on ${object.name}.${name}`);
    }
    const r = field.related;
    const extra = r.where ? sql` AND ${sql.raw(r.where)}` : sql``;
    // A JSON array column: SQLite's `json_each` (r.from), Postgres's `jsonb_array_elements_text`,
    // where the caller named the database (a filter compiled without one is SQLite's, as before).
    const from =
      r.values && state.dialect === "postgres"
        ? `${r.values.source} r2, jsonb_array_elements_text(r2.${r.values.column}) AS r(value)`
        : r.from;
    const exists = (condition: RawBuilder<SqlBool> | null) =>
      sql<SqlBool>`EXISTS (SELECT 1 FROM ${sql.raw(from)} WHERE ${sql.raw(r.link)} = ${sql.ref(`${alias}.id`)}${extra}${condition ? sql` AND ${condition}` : sql``})`;
    if (op === "is_not_null") return exists(null);
    if (op === "is_null") return sql<SqlBool>`NOT ${exists(null)}`;
    const positive = NEGATED[op];
    const col = sql.raw(r.column);
    if (positive) {
      return sql<SqlBool>`NOT ${exists(comparison(field, col, positive, value, path, state.dialect))}`;
    }
    return exists(comparison(field, col, op, value, path, state.dialect));
  }

  if (!OPS_BY_TYPE[field.type].includes(op)) {
    fail(path, `${op} is not supported on ${field.type} field ${object.name}.${name}`);
  }
  if (!field.column) fail(path, `${object.name}.${name} has no column`);
  if (!NULLS.includes(op) && value === undefined) fail(path, `${op} needs a value`);
  return comparison(
    field,
    sql.ref(`${alias}.${field.column}`),
    op,
    foldedValue(object, name, op, value),
    path,
    state.dialect,
  );
}

/**
 * The value a filter compares a folded unique field with (ADR 0864): folded as the host keeps
 * the field, so ` tm-03 ` finds `TM-03`. Other fields and other operators as given.
 */
function foldedValue(object: ObjectDefinition, name: string, op: string, value: unknown): unknown {
  if (!["eq", "neq", "in", "not_in"].includes(op)) return value;
  if (!(object.unique ?? []).some((rule) => rule.fold && rule.fields.includes(name))) return value;
  const fold = (v: unknown) => (typeof v === "string" ? foldUniqueText(v) : v);
  return Array.isArray(value) ? value.map(fold) : fold(value);
}

/**
 * Validates `filter` against `object`'s field registry and compiles it to a parameterised SQL
 * condition over the object's list source (aliased `alias`, default the source name). Throws
 * ValidationError on unknown fields, unsupported ops, bad values or oversized filters. `dialect`
 * (`dialectOf(db)`), where the caller knows it, lets D1 compare text through its NOCASE indexes;
 * without it the condition is the form both databases run.
 */
export function compileFilter(
  object: ObjectDefinition,
  filter: Filter,
  alias: string = object.source,
  dialect?: Dialect,
): RawBuilder<SqlBool> {
  const parsed = filterSchema.safeParse(filter);
  if (!parsed.success) {
    throw new ValidationError("Invalid filter", { issues: parsed.error.issues });
  }
  return compileNode(object, parsed.data, alias, "filter", 1, { conditions: 0, dialect });
}
