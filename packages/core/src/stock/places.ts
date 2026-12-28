// Which place is a location's (stage 185, ADR 2452): a thing kept in several places may say at which
// of the business's locations each is (`stock.placesAt`). A sale made at a location comes off that
// location's place first, and a location is told what its own places hold.
//
// The total is the database's, as ever: no more are sold than there are. What one location has is
// what its places hold, less nothing for orders being paid for elsewhere, so it is a guide.
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, type RawBuilder, sql } from "kysely";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";

/** The places of `object` that are at a location: their view, and its columns. */
function placesOf(object: ObjectDefinition | undefined) {
  const { places, placesAt } = object?.stock ?? {};
  const of = places && placesAt ? getObject(places) : undefined;
  const column = of?.fields.find((f) => f.name === placesAt)?.column;
  return of && column ? { source: of.source, column } : null;
}

/** The location an order was made at: where staff sold it, else its own, or the main one. */
const locationOf = (orderId: string) =>
  sql`coalesce((SELECT coalesce(o.sold_at, o.location) FROM core_order o WHERE o.id = ${orderId}), (SELECT l.id FROM core_location l WHERE l.main))`;

/**
 * Where the claim `c` on a thing counted as another comes off first: a place at the order's
 * location that holds any (the one its sales come off first, if that is there), else that one. Null for a thing
 * with its own count.
 */
export function soldFromAt(orderId: string): RawBuilder<string | null> {
  const kept = listObjects().flatMap((object) => {
    const at = placesOf(object);
    return at ? [{ object: object.name, ...at }] : [];
  });
  if (!kept.length) return sql`s.sold_from`;
  const cases = kept.map(
    (k) =>
      sql`WHEN c.pool_object_type = ${k.object} THEN (SELECT p.id FROM ${sql.table(k.source)} p JOIN core_stock_level h ON h.place = p.id AND h.object_type = c.pool_object_type AND h.record_id = c.pool_record_id AND h.on_hand > 0 WHERE p.${sql.id(k.column)} = ${locationOf(orderId)} ORDER BY p.id = s.sold_from DESC, h.on_hand DESC, p.id LIMIT 1)`,
  );
  return sql`CASE WHEN s.sold_from IS NULL THEN NULL ELSE coalesce(CASE ${sql.join(cases, sql` `)} END, s.sold_from) END`;
}

/** The object kept at places that are at locations (Stock's part), if a pack has one. */
export function keptAtLocations(): { object: ObjectDefinition; places: ObjectDefinition } | null {
  for (const object of listObjects()) {
    const places = placesOf(object) && object.stock?.places && getObject(object.stock.places);
    if (places) return { object, places };
  }
  return null;
}

/** The place a location's stock is kept at, by location: its first, for each that has one. */
export async function placeByLocation(
  db: Kysely<CoreDatabase>,
  object: ObjectDefinition,
): Promise<Map<string, string>> {
  const at = placesOf(object);
  if (!at) return new Map();
  const { rows } = await sql<{ id: string; location: string }>`
    SELECT id, ${sql.id(at.column)} AS location FROM ${sql.table(at.source)}
    WHERE ${sql.id(at.column)} IS NOT NULL ORDER BY id DESC`.execute(db);
  return new Map(rows.map((row) => [row.location, row.id]));
}

/** How many of a record the places at `location` hold; null when its places are at none. */
export async function onHandAt(
  db: Kysely<CoreDatabase>,
  object: string,
  record: string,
  location: string,
): Promise<number | null> {
  const at = placesOf(getObject(object));
  if (!at) return null;
  const { rows } = await sql<{ n: unknown; places: unknown }>`
    SELECT count(*) AS places, coalesce(sum(l.on_hand), 0) AS n
    FROM ${sql.table(at.source)} p
    LEFT JOIN core_stock_level l ON l.place = p.id AND l.object_type = ${object} AND l.record_id = ${record}
    WHERE p.${sql.id(at.column)} = ${location}`.execute(db);
  const row = rows[0];
  return Number(row?.places ?? 0) ? Number(row?.n ?? 0) : null;
}

/**
 * Where one more or less of a sold thing is written: its own count, or the record it is counted as,
 * at the place its sales come off, the one at `location` first. Null when nobody counts it.
 */
export async function stockHeldAt(
  db: Kysely<CoreDatabase>,
  object: string,
  id: string,
  location: string | null,
): Promise<{ object: string; record: string; place?: string } | null> {
  const row = await db
    .selectFrom("core_capacity")
    .select(["places", "pool_object_type", "pool_record_id", "sold_from"])
    .where("object_type", "=", object)
    .where("record_id", "=", id)
    .executeTakeFirst();
  if (!row) return null;
  if (!row.sold_from || !row.pool_object_type || !row.pool_record_id) {
    return row.places === null ? null : { object, record: id };
  }
  const as = { object: row.pool_object_type, record: row.pool_record_id };
  const at = placesOf(getObject(as.object));
  const { rows } =
    at && location
      ? await sql<{ id: string }>`
        SELECT p.id FROM ${sql.table(at.source)} p JOIN core_stock_level h
          ON h.place = p.id AND h.object_type = ${as.object} AND h.record_id = ${as.record} AND h.on_hand > 0
        WHERE p.${sql.id(at.column)} = ${location}
        ORDER BY p.id = ${row.sold_from} DESC, h.on_hand DESC, p.id LIMIT 1`.execute(db)
      : { rows: [] };
  return { ...as, place: rows[0]?.id ?? row.sold_from };
}
