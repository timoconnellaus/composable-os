// A setting's or a field's value at one location (stage 168, ADR 2280). The usual value stays
// where it always was (the extension's settings, the record's own column); a location that differs
// has a row in `core_location_value`. What may differ says so in its manifest (`byLocation`).
//
// Rules read these through `pathReader` (records/windows.ts), so a class at a location is judged by
// that location's numbers wherever the rule is asked: a member's booking, the desk's, an AI
// client's, the waiting list's. The order, first found wins: the record's value at the location,
// the record's own, the setting's value at the location, the setting's own.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";

type Db = Kysely<CoreDatabase>;

/** One plain value a location has of its own. */
export type LocationValue = string | number | boolean;

/** Whose value it is: a setting's extension (no record), or a record of an object. */
export interface ValueOwner {
  owner: string;
  record: string;
}

/** The names of the fields of an object that can differ at a location. */
export function byLocationFields(object: ObjectDefinition): string[] {
  return object.fields.filter((f) => f.options?.byLocation === true).map((f) => f.name);
}

/** What one location has of its own, by field. Nothing there: the usual values. */
export async function valuesAt(
  db: Db,
  { owner, record }: ValueOwner,
  location: string | null,
): Promise<Record<string, LocationValue>> {
  if (!location) return {};
  const rows = await db
    .selectFrom("core_location_value")
    .select(["field", "value"])
    .where("owner", "=", owner)
    .where("record_id", "=", record)
    .where("location_id", "=", location)
    .execute();
  return Object.fromEntries(rows.map((r) => [r.field, r.value as unknown as LocationValue]));
}

/** A record's values with what one location has of its own put over them. */
export async function recordAt(
  db: Db,
  object: ObjectDefinition,
  id: string,
  values: Record<string, unknown>,
  location: string | null,
): Promise<Record<string, unknown>> {
  if (!location || !byLocationFields(object).length) return values;
  return { ...values, ...(await valuesAt(db, { owner: object.name, record: id }, location)) };
}

/** One value at one location. */
export interface ValueAt {
  location: string;
  record: string;
  field: string;
  value: LocationValue;
}

/** Every location's own values of some records (or, with no records given, of a setting). */
export async function everyValue(
  db: Db,
  owner: string,
  records: readonly string[],
): Promise<ValueAt[]> {
  if (!records.length) return [];
  const rows = await db
    .selectFrom("core_location_value")
    .select(["location_id", "record_id", "field", "value"])
    .where("owner", "=", owner)
    .where("record_id", "in", jsonList(records))
    .orderBy("location_id")
    .execute();
  return rows.map((r) => ({
    location: r.location_id,
    record: r.record_id,
    field: r.field,
    value: r.value as unknown as LocationValue,
  }));
}

/** The largest number any location has of its own for a field, of any record (null: none). */
export async function largestAt(db: Db, owner: string, field: string): Promise<number | null> {
  const rows = await db
    .selectFrom("core_location_value")
    .select("value")
    .where("owner", "=", owner)
    .where("field", "=", field)
    .execute();
  const numbers = rows
    .map((r) => Number(r.value as unknown as LocationValue))
    .filter((n) => Number.isFinite(n));
  return numbers.length ? Math.max(...numbers) : null;
}

/** Queues one location's own value, or with null puts it back to the usual one. */
export function writeValueAt(
  ctx: Pick<HandlerContext, "db" | "write" | "now" | "user">,
  { owner, record }: ValueOwner,
  field: string,
  location: string,
  value: LocationValue | null,
): void {
  if (value === null) {
    ctx.write(
      ctx.db
        .deleteFrom("core_location_value")
        .where("owner", "=", owner)
        .where("record_id", "=", record)
        .where("field", "=", field)
        .where("location_id", "=", location),
    );
    return;
  }
  const set = { value: JSON.stringify(value), set_at: ctx.now, set_by: ctx.user.id };
  ctx.write(
    ctx.db
      .insertInto("core_location_value")
      .values({ owner, record_id: record, field, location_id: location, ...set })
      .onConflict((oc) =>
        oc.columns(["owner", "record_id", "field", "location_id"]).doUpdateSet(set),
      ),
  );
}
