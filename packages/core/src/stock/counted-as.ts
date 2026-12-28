// A thing sold counted as a record kept at places (stage 78 step 15, ADR 1930): a shop's variant
// that is one of the parts in the store and on the vans. There is one number, the part's. The
// variant's counter draws on the part's (the pool a counter may have, ADR 0430), so an order holds
// on both and the database refuses either past what there is. `sold_from` marks the tie and names
// the place its sales come off first.
//
// While it is tied the variant has no count of its own: its counter's places are null, and a
// movement written on it is refused by the database (migration 2090). Its sales are written on the
// part (`soldStatements`), and every read of its stock is of the part's counter: this file's
// `countedJoin`, and the object's view (extensions/schema.ts, `stockView`).
//
// Neither pack knows of the other: any stock object without places may be counted as any with.
import type { CoreDatabase } from "@composable-os/db";
import { CompiledQuery, type Kysely, sql } from "kysely";
import { NotFoundError, ValidationError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { visibleSource } from "../visibility/index.ts";

/** The record a thing sold is counted as, and the place its sales come off first. */
export interface CountedAs {
  object: string;
  id: string;
  soldFrom: string;
}

/**
 * The join from a record's own counter (`own`) to the one its stock is counted on (`counted`): the
 * same row, or the counter of the record it is counted as.
 */
export const countedJoin = (own: string, counted: string): string =>
  `JOIN core_capacity ${counted} ON ${counted}.object_type = coalesce(${own}.pool_object_type, ${own}.object_type) AND ${counted}.record_id = coalesce(${own}.pool_record_id, ${own}.record_id)`;

/** What a record is counted as, or null when it has its own count. */
export async function readCountedAs(
  db: Kysely<CoreDatabase>,
  object: string,
  record: string,
): Promise<CountedAs | null> {
  const row = await db
    .selectFrom("core_capacity")
    .select(["pool_object_type", "pool_record_id", "sold_from"])
    .where("object_type", "=", object)
    .where("record_id", "=", record)
    .executeTakeFirst();
  return row?.sold_from && row.pool_object_type && row.pool_record_id
    ? { object: row.pool_object_type, id: row.pool_record_id, soldFrom: row.sold_from }
    : null;
}

/** Refuses a movement by hand on a record counted as another: it is made there. */
export async function assertCountedHere(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
): Promise<void> {
  // A record kept at places is never counted as another.
  if (object.stock?.places) return;
  const as = await readCountedAs(ctx.db, object.name, id);
  if (!as) return;
  const label = getObject(as.object)?.label ?? "record";
  throw new ValidationError(
    `This ${object.label.toLowerCase()} is counted as a ${label.toLowerCase()}: change the stock there`,
    { rule: "stock", reason: "counted_as", object: object.name, record: id, countedAs: as },
  );
}

const RECORD = "object_type = ? AND record_id = ?";

/**
 * Ties a record's counter to `as`. Queue it after the movements that took what the record had on
 * hand to `as`: its places end, so it is limited by the other's count alone. It changes nothing
 * for a record with stock on hand or held, or tied to another meanwhile; `countedGuard` then
 * fails the batch.
 */
export function tieStatement(
  object: string,
  id: string,
  as: CountedAs,
  now: string,
): CompiledQuery {
  return CompiledQuery.raw(
    `UPDATE core_capacity SET places = NULL, pool_object_type = ?, pool_record_id = ?, sold_from = ?, updated_at = ? WHERE ${RECORD} AND held = 0 AND sold_from IS NULL AND coalesce(places, taken) = taken`,
    [as.object, as.id, as.soldFrom, now, object, id],
  );
}

/** Changes only the place a tied record's sales come off first. */
export function soldFromStatement(
  object: string,
  id: string,
  as: CountedAs,
  now: string,
): CompiledQuery {
  return CompiledQuery.raw(
    `UPDATE core_capacity SET sold_from = ?, updated_at = ? WHERE ${RECORD} AND pool_object_type = ? AND pool_record_id = ? AND sold_from IS NOT NULL`,
    [as.soldFrom, now, object, id, as.object, as.id],
  );
}

/** Gives a tied record its own count again, starting at none. */
export function untieStatement(object: string, id: string, now: string): CompiledQuery {
  return CompiledQuery.raw(
    `UPDATE core_capacity SET places = taken, pool_object_type = NULL, pool_record_id = NULL, sold_from = NULL, updated_at = ? WHERE ${RECORD} AND held = 0 AND sold_from IS NOT NULL`,
    [now, object, id],
  );
}

/**
 * Fails the batch when the record is not counted as `as` (null: as itself) by then: an order took
 * some, or stock moved, after it was read. An `unmoved` guard that can never hold, inserted only
 * when it is not.
 */
export function countedGuard(
  db: Kysely<CoreDatabase>,
  object: string,
  id: string,
  as: CountedAs | null,
): CompiledQuery {
  const wanted = as
    ? sql`c.pool_object_type = ${as.object} AND c.pool_record_id = ${as.id} AND c.sold_from = ${as.soldFrom}`
    : sql`c.sold_from IS NULL`;
  return sql`INSERT INTO core_write_guard (kind, object_type, record_id, expected) SELECT 'unmoved', CAST(${object} AS text), CAST(${id} AS text), -1 WHERE NOT EXISTS (SELECT 1 FROM core_capacity c WHERE c.object_type = ${object} AND c.record_id = ${id} AND ${wanted})`.compile(
    db,
  );
}

/**
 * Keeps a record out of the Trash while a thing sold is counted as it, now and at the commit: its
 * sales would come off a record nobody sees.
 */
export async function assertNothingCountedAs(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
): Promise<void> {
  if (!object.stock?.places) return;
  const row = await ctx.db
    .selectFrom("core_capacity")
    .select((eb) => [eb.fn.countAll<number>().as("n"), eb.fn.min("object_type").as("object")])
    .where("pool_object_type", "=", object.name)
    .where("pool_record_id", "=", id)
    .where("sold_from", "is not", null)
    .executeTakeFirst();
  const n = Number(row?.n ?? 0);
  if (n) {
    const sold = getObject(row?.object ?? "");
    const noun = n === 1 ? (sold?.label ?? "record") : (sold?.plural ?? "records");
    throw new ValidationError(
      `${n} ${noun.toLowerCase()} ${n === 1 ? "is" : "are"} counted as this ${object.label.toLowerCase()}: stop that first`,
      { rule: "stock", reason: "counted_as", object: object.name, record: id, count: n },
    );
  }
  ctx.write(
    sql`INSERT INTO core_write_guard (kind, object_type, record_id, expected) SELECT 'unmoved', CAST(${object.name} AS text), CAST(${id} AS text), -1 WHERE EXISTS (SELECT 1 FROM core_capacity c WHERE c.pool_object_type = ${object.name} AND c.pool_record_id = ${id} AND c.sold_from IS NOT NULL)`.compile(
      ctx.db,
    ),
  );
}

/**
 * Before an object kept at places is dropped for good: everything counted as one of its records
 * has its own count again, with nothing on hand but what unpaid orders already hold, so a sale
 * made then still goes through. What it keeps is written on its own ledger (`moved_in`), so on hand
 * stays the ledger's sum if the order is cancelled instead.
 */
export function untieAllStatement(object: string, now: string): CompiledQuery {
  const id = newId("stockMovement");
  return CompiledQuery.raw(
    `WITH tied AS (
      SELECT object_type, record_id, pool_record_id FROM core_capacity WHERE pool_object_type = ? AND sold_from IS NOT NULL FOR UPDATE
    ), untied AS (
      UPDATE core_capacity c SET places = c.held + c.taken, pool_object_type = NULL, pool_record_id = NULL, sold_from = NULL, updated_at = CAST(? AS timestamptz)
      FROM tied t WHERE c.object_type = t.object_type AND c.record_id = t.record_id
      RETURNING c.object_type, c.record_id, c.held, t.pool_record_id
    )
    INSERT INTO core_stock_movement (id, object_type, record_id, place, quantity, kind, source_type, source_id, by_user, at, note, unit_cost)
    SELECT 'stm_' || substr(CAST(? AS text), 5, 10) || upper(substr(md5(? || u.object_type || ' ' || u.record_id), 1, 16)),
      u.object_type, u.record_id, 'default', u.held, 'moved_in', ?, u.pool_record_id, NULL, CAST(? AS timestamptz), NULL, NULL
    FROM untied u WHERE u.held > 0`,
    [object, now, id, id, object, now],
  );
}

/** Fails the batch when a record something is being counted as is in the Trash by then. */
export function liveGuard(ctx: HandlerContext, object: string, id: string): CompiledQuery {
  const definition = getObject(object);
  if (!definition) throw new NotFoundError(object, id);
  return sql`INSERT INTO core_write_guard (kind, object_type, record_id, expected) SELECT 'unmoved', CAST(${object} AS text), CAST(${id} AS text), -1 WHERE NOT EXISTS (SELECT 1 FROM ${visibleSource(ctx, definition, "r")} WHERE r.id = ${id})`.compile(
    ctx.db,
  );
}

/** Whether a record of one object could be counted as a record of another here. */
export function mayShareStock(): boolean {
  const stocked = listObjects().filter((o) => o.stock);
  return stocked.some((o) => o.stock?.places) && stocked.some((o) => !o.stock?.places);
}

/**
 * Every record whose number moves with these: what each is counted as, and everything else counted
 * as that. The records given are among them.
 */
export async function sharingStock(
  db: Kysely<CoreDatabase>,
  records: readonly { object: string; id: string }[],
): Promise<{ object: string; id: string }[]> {
  if (!records.length) return [];
  const { rows } = await sql<{ object: string; id: string }>`
    WITH touched AS (
      SELECT coalesce(c.pool_object_type, c.object_type) AS o, coalesce(c.pool_record_id, c.record_id) AS r
      FROM jsonb_array_elements(CAST(${JSON.stringify(records)} AS jsonb)) AS j(value)
      JOIN core_capacity c ON c.object_type = j.value ->> 'object' AND c.record_id = j.value ->> 'id'
    )
    SELECT o AS object, r AS id FROM touched
    UNION
    SELECT c.object_type, c.record_id FROM touched t
    JOIN core_capacity c ON c.pool_object_type = t.o AND c.pool_record_id = t.r AND c.sold_from IS NOT NULL
  `.execute(db);
  return rows;
}
