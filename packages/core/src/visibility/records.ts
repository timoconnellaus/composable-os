// Generic reads through the visibility seam (ADR 0402, ADR 0412): a page of the records of any
// object the caller may see, or one of them, with only the fields the caller may see. This is
// what `my.list` and `my.get` are made of. Nothing here knows who the caller is: the seam does.

import { jsonList } from "@composable-os/db";
import { type DocumentSchema, isDocumentType, redactDocument } from "@composable-os/sdk";
import { sql } from "kysely";
import { NotFoundError, OperationError } from "../errors.ts";
import { FIELD_TYPE_REGISTRY, formulaFromStorage } from "../fields/field-types.ts";
import { getObject } from "../fields/index.ts";
import type { FieldDefinition, ObjectDefinition } from "../fields/types.ts";
import { compileFilter, type Filter } from "../filter.ts";
import { type ListInput, runListQuery } from "../list.ts";
import { loadOrderCurrency } from "../orders/settings.ts";
import { viewColumnOf } from "../records/columns.ts";
import { holdsAccess } from "./access.ts";
import { type CapacityView, readCapacity } from "./capacity.ts";
import { readyCircle } from "./circle.ts";
import { type EntryOptions, type EntryView, readEntries } from "./entry.ts";
import { type GivenView, readGiven } from "./gives.ts";
import { type Family, familyOf } from "./guardians.ts";
import {
  type AnyRow,
  previewSource,
  type Reader,
  scopeOf,
  type Viewer,
  visibleObject,
  visibleSource,
} from "./index.ts";
import { readStock, type StockView } from "./stock.ts";

/** A record as its caller may see it: only the fields their scope allows. */
export interface VisibleRecord {
  object: string;
  id: string;
  values: Record<string, unknown>;
  /**
   * On a record of a sellable object (ADR 0435), or one with a price the caller reads (stage
   * 152): the deployment's currency, which every price of it is in (stage 25: one per
   * deployment), or null until an admin sets one. Absent on any other object.
   */
  currency?: string | null;
}

/**
 * The currency an object's prices are in, for a read that returns them: so no client states a
 * currency of its own beside the host's prices. Undefined for an object that is not sellable and
 * shows the caller no price (a one to one's is only quoted, stage 152). One read of the setting.
 */
async function currencyOf(
  ctx: Reader,
  object: ObjectDefinition,
): Promise<{ currency?: string | null }> {
  const priced =
    getObject(object.name)?.sellable || object.fields.some((f) => f.fieldType === "currency");
  if (!priced) return {};
  return { currency: await loadOrderCurrency(ctx.db) };
}

function fieldValue(field: FieldDefinition, row: AnyRow): unknown {
  const column = viewColumnOf(field);
  const raw = column ? (row[column] ?? null) : null;
  if (!field.extension || !field.fieldType) return raw;
  const type = field.fieldType as keyof typeof FIELD_TYPE_REGISTRY;
  return type === "formula"
    ? formulaFromStorage(field.options?.resultType, raw)
    : FIELD_TYPE_REGISTRY[type].fromStorage(raw as never);
}

/**
 * A row as the caller may see it. For a caller outside the org, a document's `private` parts
 * are removed (ADR 0445): a coach's note is not a member's to read unless it is marked so. Its
 * `holders` parts are removed too unless the record is in `held` (ADR 0477): the records the
 * caller holds access to, as `holdsAccess` answered.
 */
export function toRecord(
  object: ObjectDefinition,
  row: AnyRow,
  viewer: Viewer,
  held: ReadonlySet<string> = NONE_HELD,
): VisibleRecord {
  const outsider = viewer.principal.kind !== "staff";
  const holder = held.has(String(row.id));
  const values: Record<string, unknown> = {};
  for (const field of object.fields) {
    if (field.name === "id") continue;
    const value = fieldValue(field, row);
    const schema = field.options?.document?.schema as DocumentSchema | undefined;
    values[field.name] =
      outsider && isDocumentType(field.fieldType)
        ? schema
          ? redactDocument(schema, value, { holder })
          : null
        : value;
  }
  return { object: object.name, id: String(row.id), values };
}

const NONE_HELD: ReadonlySet<string> = new Set();

/**
 * The restricted values (ADR 0811) the caller reads of these rows: only a customer, only of the
 * records that are their own Person's (never a dependant's, nor one shared with every signed-in
 * customer), only the restricted fields `customer.read` lists. Each such row gets every one of
 * those fields, null when nothing is kept. One read for the page; nothing for anyone else.
 */
async function withAuthorValues(
  ctx: Reader,
  object: string | ObjectDefinition,
  records: VisibleRecord[],
): Promise<VisibleRecord[]> {
  const definition = getObject(typeof object === "string" ? object : object.name);
  if (ctx.principal.kind !== "customer" || !definition?.restricted?.length || !records.length) {
    return records;
  }
  const scope = scopeOf(ctx.principal, definition);
  if (scope.kind !== "customer") return records;
  const readable = definition.restricted
    .map((f) => f.name)
    .filter((name) => scope.declaration.read.includes(name));
  if (!readable.length) return records;
  const ids = records.map((r) => r.id);
  const { rows } = await sql<{ id: string; field: string | null; value: string | null }>`
    SELECT o.id AS id, v.field AS field, v.value AS value
    FROM ${sql.table(definition.source)} o
    LEFT JOIN core_restricted_value v ON v.object_type = ${definition.name} AND v.record_id = o.id
      AND v.field IN ${jsonList(readable)}
    WHERE o.id IN ${jsonList(ids)}
      AND ${sql.ref(scope.column)} = ${scope.personId}
  `.execute(ctx.db);
  const own = new Map<string, Record<string, string | null>>();
  for (const row of rows) {
    const values = own.get(row.id) ?? Object.fromEntries(readable.map((name) => [name, null]));
    if (row.field) values[row.field] = row.value;
    own.set(row.id, values);
  }
  return records.map((record) => {
    const values = own.get(record.id);
    return values ? { ...record, values: { ...record.values, ...values } } : record;
  });
}

/**
 * Which of these rows the caller holds access to (ADR 0477): asked only of a caller outside the
 * org, on an object that declares access, when the rows carry a document (else nothing is
 * redacted by it). One question for the whole page.
 */
async function heldOf(ctx: Reader, object: ObjectDefinition, rows: AnyRow[]) {
  const definition = getObject(object.name) ?? object;
  if (ctx.principal.kind === "staff" || !definition.access || !rows.length) return NONE_HELD;
  if (!object.fields.some((f) => isDocumentType(f.fieldType))) return NONE_HELD;
  return holdsAccess(
    ctx,
    definition,
    rows.map((row) => String(row.id)),
  );
}

/** One page of the caller's records of `object`. Filter and sort see only visible fields. */
export async function listVisible(
  ctx: Reader,
  object: string | ObjectDefinition,
  input: Pick<ListInput, "filter" | "sort" | "cursor" | "limit">,
): Promise<{ items: VisibleRecord[]; nextCursor: string | null; currency?: string | null }> {
  const visible = visibleObject(ctx, object);
  await readyCircle(ctx, visible);
  const page = await runListQuery<AnyRow & { id: string }>(ctx, visible, input);
  const held = await heldOf(ctx, visible, page.rows);
  return {
    items: await withAuthorValues(
      ctx,
      visible,
      page.rows.map((row) => toRecord(visible, row, ctx, held)),
    ),
    nextCursor: page.nextCursor,
    ...(await currencyOf(ctx, visible)),
  };
}

/** One of the caller's records. A record they may not see is a record that is not there. */
export async function getVisible(
  ctx: Reader,
  object: string | ObjectDefinition,
  id: string,
): Promise<VisibleRecord> {
  const visible = visibleObject(ctx, object);
  await readyCircle(ctx, visible);
  // biome-ignore lint/suspicious/noExplicitAny: the source is a registry-driven view, not a key of the typed schema.
  const row = await (ctx.db as any)
    .selectFrom(visibleSource(ctx, visible))
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row) throw new NotFoundError(visible.name, id);
  const held = await heldOf(ctx, visible, [row as AnyRow]);
  const [record] = await withAuthorValues(ctx, visible, [
    toRecord(visible, row as AnyRow, ctx, held),
  ]);
  return {
    ...(record as VisibleRecord),
    ...(await currencyOf(ctx, visible)),
  };
}

/**
 * A preview of one record's working copy (stage 28, ADR 0443): the fields the public may read of
 * it, as the reader (an outsider) is shown them, whatever its state; null when it is not a live
 * record. Only for a record a preview link names: the caller checks the link first.
 */
export async function previewVisible(
  ctx: Reader,
  object: ObjectDefinition,
  id: string,
): Promise<VisibleRecord | null> {
  const visible = visibleObject(ctx, object);
  // biome-ignore lint/suspicious/noExplicitAny: the source is a registry-driven view, not a key of the typed schema.
  const row = await (ctx.db as any)
    .selectFrom(previewSource(object, id))
    .selectAll()
    .executeTakeFirst();
  return row ? toRecord(visible, row as AnyRow, ctx) : null;
}

/** The most rows one count reads (as record.count). */
export const VISIBLE_COUNT_CAP = 10_000;

/** How many of the caller's records of `object` match `filter`, capped. */
export async function countVisible(
  ctx: Reader,
  object: string | ObjectDefinition,
  filter?: Filter,
): Promise<{ count: number; capped: boolean }> {
  const visible = visibleObject(ctx, object);
  await readyCircle(ctx, visible);
  // biome-ignore lint/suspicious/noExplicitAny: the source is a registry-driven view, not a key of the typed schema.
  const db = ctx.db as any;
  let matching = db.selectFrom(visibleSource(ctx, visible)).select(sql<number>`1`.as("one"));
  if (filter) matching = matching.where(compileFilter(visible, filter, visible.source));
  const row = await db
    .selectFrom(matching.limit(VISIBLE_COUNT_CAP + 1).as("matching"))
    .select(sql<number>`count(*)`.as("n"))
    .executeTakeFirstOrThrow();
  const n = Number(row.n);
  return n > VISIBLE_COUNT_CAP
    ? { count: VISIBLE_COUNT_CAP, capped: true }
    : { count: n, capped: false };
}

/**
 * The record helpers a handler is given as `ctx.records`: reads of what the caller may see, and
 * (set by the pipeline for a customer's call) writes of what they may change.
 */
export interface RecordAccess {
  list(
    object: string,
    input?: Partial<Pick<ListInput, "filter" | "sort" | "cursor" | "limit">>,
  ): Promise<{ items: VisibleRecord[]; nextCursor: string | null; currency?: string | null }>;
  get(object: string, id: string): Promise<VisibleRecord>;
  count(object: string, filter?: Filter): Promise<{ count: number; capped: boolean }>;
  /** A record's places: the real numbers for staff, what the object's `show` allows otherwise. */
  capacity(object: string, id: string): Promise<CapacityView>;
  /** What the caller is given for one record of their own at `now` (my.given, ADR 2141). */
  given(object: string, id: string, key: string, now: string): Promise<GivenView>;
  /** When the caller (or whoever they may ask about) may take a place, and the limits it passes. */
  entries(object: string, ids: readonly string[], options: EntryOptions): Promise<EntryView[]>;
  /** A record's stock: the numbers for staff, what the object's `show` allows otherwise. */
  stock(object: string, id: string, location?: string): Promise<StockView>;
  /**
   * Creates a record that belongs to the caller, or to a live dependant of theirs named by
   * `forPersonId` where the object lets guardians write (ADR 0540). Customers only.
   */
  create(
    object: string,
    values: Record<string, unknown>,
    options?: { forPersonId?: string | undefined },
  ): Promise<{ id: string }>;
  /** Changes one of the caller's own records. Customers only. */
  update(
    object: string,
    id: string,
    values: Record<string, unknown>,
    /** Move only from this state, as `record.update`'s `from` (ADR 0437). */
    options?: { from?: string | undefined },
  ): Promise<void>;
  /**
   * Moves one of the caller's own records to Trash, where the object lets its customer remove
   * their own (`customer.delete`, ADR 0414, amended). Customers only.
   */
  delete(object: string, id: string): Promise<void>;
  /**
   * The caller's family (ADR 0540): the dependants they act for and the guardians who act for
   * them, by name. Empty for anyone but a customer.
   */
  family(): Promise<Family>;
}

/** `ctx.records` over `reader`, with the given writes (none: reads only). */
export function recordAccess(
  reader: Reader,
  writes?: Pick<RecordAccess, "create" | "update" | "delete">,
): RecordAccess {
  const none = (): never => {
    throw new OperationError(
      "internal",
      "ctx.records writes are for a customer's call; staff use the record operations",
    );
  };
  return {
    list: (object, input = {}) =>
      listVisible(reader, object, { ...input, limit: input.limit ?? 50 }),
    get: (object, id) => getVisible(reader, object, id),
    count: (object, filter) => countVisible(reader, object, filter),
    capacity: (object, id) => readCapacity(reader, object, id),
    given: (object, id, key, now) => readGiven(reader, object, id, key, now),
    entries: (object, ids, options) => readEntries(reader, object, ids, options),
    stock: (object, id, location) => readStock(reader, object, id, location),
    create: writes?.create ?? none,
    update: writes?.update ?? none,
    delete: writes?.delete ?? none,
    family: () => familyOf(reader),
  };
}
