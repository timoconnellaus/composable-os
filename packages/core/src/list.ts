// Shared plumbing for `<object>.list` operations: input schema (filter, sort, cursor, limit,
// fields), keyset cursor pagination and field selection.
import { type Dialect, dialectOf } from "@composable-os/db";
import { type Kysely, type RawBuilder, type SelectQueryBuilder, type SqlBool, sql } from "kysely";
import { z } from "zod";
import { ValidationError } from "./errors.ts";
import type { FieldDefinition, ObjectDefinition } from "./fields/types.ts";
import { compileFilter, filterSchema } from "./filter.ts";
import { jsonList } from "./records/common.ts";
import { type Reader, visibleObject, visibleSource } from "./visibility/index.ts";

export const sortSchema = z.object({
  field: z.string().min(1).max(64),
  direction: z.enum(["asc", "desc"]).default("asc"),
});
export type Sort = z.infer<typeof sortSchema>;

export const LIST_MAX_LIMIT = 200;
export const LIST_DEFAULT_LIMIT = 50;

/** The input every list operation accepts. Extend it with `.extend({...})` for extra params. */
export const listInputSchema = z.object({
  filter: filterSchema
    .optional()
    .describe("Structured filter: { and | or: [...] } of { field, op, value }."),
  sort: sortSchema.optional().describe("Sort field and direction. Defaults per object."),
  cursor: z.string().max(1000).optional().describe("nextCursor from the previous page."),
  limit: z.number().int().min(1).max(LIST_MAX_LIMIT).default(LIST_DEFAULT_LIMIT),
  fields: z
    .array(z.string().min(1).max(64))
    .max(100)
    .optional()
    .describe("Return only these fields of each item (id is always included)."),
});
export type ListInput = z.infer<typeof listInputSchema>;

/** Output envelope of a list operation. */
export function pageSchema<T extends z.ZodType>(item: T) {
  return z.object({ items: z.array(item), nextCursor: z.string().nullable() });
}

interface CursorPayload {
  f: string;
  d: "asc" | "desc";
  v: string | number | null;
  id: string;
}

function base64UrlEncode(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(text: string): string {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
}

export function encodeCursor(payload: CursorPayload): string {
  return base64UrlEncode(JSON.stringify(payload));
}

const cursorSchema = z.object({
  f: z.string(),
  d: z.enum(["asc", "desc"]),
  v: z.union([z.string(), z.number(), z.null()]),
  id: z.string(),
});

export function decodeCursor(cursor: string, sort: Sort): CursorPayload {
  let payload: CursorPayload;
  try {
    payload = cursorSchema.parse(JSON.parse(base64UrlDecode(cursor)));
  } catch {
    throw new ValidationError("Invalid cursor");
  }
  if (payload.f !== sort.field || payload.d !== sort.direction) {
    throw new ValidationError("Cursor was issued for a different sort; start from the first page");
  }
  return payload;
}

/** Resolves and validates the sort for `object`. */
export function resolveSort(
  object: ObjectDefinition,
  sort: Sort | undefined,
): {
  sort: Sort;
  field: FieldDefinition & { column: string };
} {
  const resolved = sort ?? object.defaultSort;
  const field = object.fields.find((f) => f.name === resolved.field);
  if (!field) throw new ValidationError(`Unknown sort field "${resolved.field}"`);
  if (!field.sortable || !field.column) {
    throw new ValidationError(`${object.name}.${resolved.field} is not sortable`);
  }
  return { sort: resolved, field: field as FieldDefinition & { column: string } };
}

/**
 * The sort column: text without case. On D1 (the dialect named) SQLite's NOCASE, so the page walks
 * the column's NOCASE index; otherwise lower(), which both run (Postgres has no NOCASE; core's
 * columns are `COLLATE "C"` there, so lower() orders as SQLite's NOCASE does, by code unit).
 */
export function sortExpression(
  field: FieldDefinition & { column: string },
  alias: string,
  dialect?: Dialect,
): RawBuilder<unknown> {
  const ref = sql.ref(`${alias}.${field.column}`);
  if (field.type !== "text") return sql`${ref}`;
  return dialect === "sqlite" ? sql`${ref} COLLATE NOCASE` : sql`lower(${ref})`;
}

/** A cursor's value as `sortExpression` compares it. */
function sortValue(
  field: FieldDefinition & { column: string },
  value: string | number,
  dialect?: Dialect,
): RawBuilder<unknown> {
  return field.type === "text" && dialect !== "sqlite" ? sql`lower(${value})` : sql`${value}`;
}

/** Keyset condition for "rows after the cursor" in (sort column, id) order. SQLite sorts NULLs
 * first ascending and last descending; the conditions follow that. */
function afterCursor(
  field: FieldDefinition & { column: string },
  alias: string,
  cursor: CursorPayload,
  dialect?: Dialect,
): RawBuilder<SqlBool> {
  const col = sortExpression(field, alias, dialect);
  const v = cursor.v === null ? null : sortValue(field, cursor.v, dialect);
  const raw = sql.ref(`${alias}.${field.column}`);
  const id = sql.ref(`${alias}.id`);
  if (field.name === "id") {
    return cursor.d === "asc"
      ? sql<SqlBool>`${id} > ${cursor.id}`
      : sql<SqlBool>`${id} < ${cursor.id}`;
  }
  if (cursor.d === "asc") {
    return cursor.v === null
      ? sql<SqlBool>`((${raw} IS NULL AND ${id} > ${cursor.id}) OR ${raw} IS NOT NULL)`
      : sql<SqlBool>`(${col} > ${v} OR (${col} = ${v} AND ${id} > ${cursor.id}))`;
  }
  return cursor.v === null
    ? sql<SqlBool>`(${raw} IS NULL AND ${id} < ${cursor.id})`
    : sql<SqlBool>`(${col} < ${v} OR ${raw} IS NULL OR (${col} = ${v} AND ${id} < ${cursor.id}))`;
}

export interface ListPage<Row> {
  rows: Row[];
  nextCursor: string | null;
}

/**
 * Whether the page can stream in index order. The default sort of every core object (and `id`)
 * has an index, so SQLite walks it and computes the view's columns only for the rows it returns.
 */
function indexOrdered(object: ObjectDefinition, field: FieldDefinition): boolean {
  return field.name === "id" || field.name === object.defaultSort.field;
}

/**
 * Any other sort needs a temp B-tree, and SQLite computes every selected column (the rec_*
 * views' correlated subqueries: emails, phones, tags, counts) for every matching row before
 * sorting. Here it sorts ids alone, then loads the page's rows by primary key. For person.list
 * sorted by createdAt on 20k people, that cuts rows read from about 180k to about 20k
 * (docs/research/cloudflare-cost-audit.md).
 */
async function pageByIds<DB, TB extends keyof DB, Row extends { id: string }>(
  base: SelectQueryBuilder<DB, TB, Row>,
  ordered: SelectQueryBuilder<DB, TB, Row>,
  alias: string,
  column: string,
  take: number,
): Promise<Row[]> {
  const keys = (await ordered
    .clearSelect()
    .select([sql.ref(`${alias}.id`).as("id"), sql.ref(`${alias}.${column}`).as("sort_value")])
    .limit(take)
    .execute()) as unknown as { id: string }[];
  if (!keys.length) return [];
  const ids = keys.map((k) => k.id);
  const rows = await base
    .where(sql<SqlBool>`${sql.ref(`${alias}.id`)} IN ${jsonList(ids)}`)
    .execute();
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.flatMap((id) => {
    const row = byId.get(id);
    return row ? [row] : [];
  });
}

/**
 * One page of the records of `object` the caller may see: filter, cursor, sort and limit over
 * the object's source from the visibility seam (`visibleSource`). Every `<object>.list` reads
 * through here. `Row` is the view's row type (`Selectable<CoreDatabase["rec_person"]>`, …).
 */
export async function runListQuery<Row extends { id: string }>(
  ctx: Reader,
  object: ObjectDefinition,
  input: Pick<ListInput, "filter" | "sort" | "cursor" | "limit">,
  /** A condition the platform adds over the source (a pack role's limit, ADR 0889), never a caller's. */
  where?: RawBuilder<SqlBool>,
): Promise<ListPage<Row>> {
  // biome-ignore lint/suspicious/noExplicitAny: the source is a registry-driven view, not a key of the typed schema; callers name the row type.
  const source = (ctx.db as Kysely<any>)
    .selectFrom(visibleSource(ctx, object))
    .selectAll() as unknown as SelectQueryBuilder<Record<string, Row>, string, Row>;
  const query = where ? source.where(where) : source;
  // Filter and sort against the fields the caller may see: for a customer, a field the object
  // does not list is an unknown field here.
  return pageQuery(query, visibleObject(ctx, object), input, object.source, dialectOf(ctx.db));
}

/**
 * Applies filter, cursor, sort and limit to `query` (a select aliased `alias`), runs it and
 * returns one page. The query must select the `id` column and the sort field's column under their
 * own names. For lists of things that are not records (users); records go through `runListQuery`.
 * `dialect` (`dialectOf(db)`), where the caller knows it, lets D1 sort and filter text through its
 * NOCASE indexes; without it, the forms both databases run.
 */
export async function pageQuery<DB, TB extends keyof DB, Row extends { id: string }>(
  query: SelectQueryBuilder<DB, TB, Row>,
  object: ObjectDefinition,
  input: Pick<ListInput, "filter" | "sort" | "cursor" | "limit">,
  alias: string = object.source,
  dialect?: Dialect,
): Promise<ListPage<Row>> {
  const { sort, field } = resolveSort(object, input.sort);
  let q = query;
  if (input.filter) q = q.where(compileFilter(object, input.filter, alias, dialect));
  if (input.cursor) {
    q = q.where(afterCursor(field, alias, decodeCursor(input.cursor, sort), dialect));
  }
  const direction = sql.raw(sort.direction === "asc" ? "ASC" : "DESC");
  if (field.name !== "id") {
    // SQLite's NULL order (first ascending, last descending), which the cursor follows, said
    // outright where it is not the default (Postgres sorts NULLs last ascending). D1 keeps the
    // bare form, so its index walk is unchanged.
    const nulls =
      dialect === "sqlite"
        ? sql``
        : sql.raw(sort.direction === "asc" ? " NULLS FIRST" : " NULLS LAST");
    q = q.orderBy(sql`${sortExpression(field, alias, dialect)} ${direction}${nulls}`);
  }
  q = q.orderBy(sql`${sql.ref(`${alias}.id`)} ${direction}`);

  const limit = input.limit ?? LIST_DEFAULT_LIMIT;
  const rows = indexOrdered(object, field)
    ? await q.limit(limit + 1).execute()
    : await pageByIds(query, q, alias, field.column, limit + 1);
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  let nextCursor: string | null = null;
  if (rows.length > limit && last) {
    const value = (last as Record<string, unknown>)[field.column];
    nextCursor = encodeCursor({
      f: sort.field,
      d: sort.direction,
      v: typeof value === "string" || typeof value === "number" ? value : null,
      id: last.id,
    });
  }
  return { rows: page, nextCursor };
}

/**
 * Field selection: returns `item` with only `fields` (plus `id`). Throws on unknown names, which
 * are checked against `allowed` (normally the output item schema's keys).
 */
export function selectFields<T extends { id: string }>(
  items: T[],
  fields: string[] | undefined,
  allowed: readonly string[],
): (Partial<T> & { id: string })[] {
  if (!fields) return items;
  const unknown = fields.filter((name) => !allowed.includes(name));
  if (unknown.length) throw new ValidationError(`Unknown fields: ${unknown.join(", ")}`);
  const keep = new Set(["id", ...fields]);
  return items.map(
    (item) =>
      Object.fromEntries(Object.entries(item).filter(([key]) => keep.has(key))) as Partial<T> & {
        id: string;
      },
  );
}
