// A visit follows what it is for (stage 181, ADR 2413). A class moved to another time or place, or a
// booking changed in place, moves its guests' visits: the door, the limits, their link and the charge
// all go by the visit. The change is written by the minute step (settle.ts); until then whoever asks
// about one guest reads where the booking is now, so nobody is judged by a time that is gone.
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { registryFieldName } from "../extensions/naming.ts";
import { getObject } from "../fields/index.ts";
import { MAIN_LOCATION_ID } from "../fields/location.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { loadRecord } from "../operations/record-shape.ts";
import { viewColumnOf } from "../records/columns.ts";
import { orgReader } from "../visibility/index.ts";
import type { GuestVisit } from "./rule.ts";
import { guestObjects, placed } from "./target.ts";

type Db = Kysely<CoreDatabase>;

/** What a visit takes from the booking it is for. */
type Place = Pick<
  GuestVisit,
  "location_id" | "day" | "starts_at" | "ends_at" | "record_id" | "thing_type" | "thing_id"
>;

/** Where a visit's booking is now: null when nothing is booked for it, or the booking is gone. */
async function placeOf(ctx: HandlerContext, visit: GuestVisit): Promise<Place | null> {
  const type = visit.booking_type ?? visit.host_type;
  const id = visit.booking_id ?? visit.host_id;
  const object = type ? getObject(type) : undefined;
  if (!object?.guests || !id) return null;
  const values = (await loadRecord(orgReader(ctx.db), object, id))?.values;
  if (!values) return null;
  const at = await placed(ctx, object, values);
  return {
    location_id: at.location,
    day: at.day,
    starts_at: at.startsAt,
    ends_at: at.endsAt,
    record_id: object.guests.place === "own" ? String(at.of) : null,
    thing_type: at.thing?.object ?? null,
    thing_id: at.thing?.id ?? null,
  };
}

const same = (visit: GuestVisit, place: Place): boolean =>
  Date.parse(visit.starts_at) === Date.parse(place.starts_at) &&
  Date.parse(visit.ends_at) === Date.parse(place.ends_at) &&
  visit.day === place.day &&
  visit.location_id === place.location_id &&
  visit.record_id === place.record_id &&
  visit.thing_type === place.thing_type &&
  visit.thing_id === place.thing_id;

/** The visit as its booking has it now; the very same one when nothing moved. */
export async function visitNow(ctx: HandlerContext, visit: GuestVisit): Promise<GuestVisit> {
  if (visit.settled_at !== null) return visit;
  const place = await placeOf(ctx, visit);
  return !place || same(visit, place) ? visit : { ...visit, ...place };
}

/** Moves a visit to where its booking is now. Its link lasts as long as the visit does. */
export function follow(ctx: HandlerContext, visit: GuestVisit): void {
  ctx.write(
    ctx.db
      .updateTable("core_guest_visit")
      .set({
        location_id: visit.location_id,
        day: visit.day,
        starts_at: visit.starts_at,
        ends_at: visit.ends_at,
        object_type: visit.object_type,
        record_id: visit.record_id,
        thing_type: visit.thing_type,
        thing_id: visit.thing_id,
        token_until: sql`CASE WHEN token_hash IS NULL THEN NULL
          ELSE CAST(${visit.ends_at} AS timestamptz) END`,
        updated_at: ctx.now,
      })
      .where("id", "=", visit.id)
      .where("settled_at", "is", null),
  );
}

/** A field's column on its object's view, or as a path's one hop reads it. */
function reads(object: ObjectDefinition, path: string) {
  const [first, second] = path.split(".") as [string, string | undefined];
  const field = object.fields.find((f) => f.name === first);
  const link = field && viewColumnOf(field);
  if (!link) return null;
  if (!second) return sql`b.${sql.ref(link)}`;
  const other = getObject(field.options?.to ?? "");
  if (!other) return null;
  const name = object.extension ? registryFieldName(object.extension, other.name, second) : second;
  const theirs = other.fields.find((f) => f.name === name);
  const column = theirs && viewColumnOf(theirs);
  return column
    ? sql`(SELECT o.${sql.ref(column)} FROM ${sql.table(other.source)} o
        WHERE o.id = b.${sql.ref(link)})`
    : null;
}

/** Visits not settled yet whose booking is at another time or place than they have. */
export async function guestsMoved(db: Db, limit: number): Promise<string[]> {
  const out: string[] = [];
  for (const object of guestObjects()) {
    const rules = object.personRules;
    const starts = rules && reads(object, rules.at);
    const ends = rules?.came && reads(object, rules.came.ends);
    if (!starts || !ends) continue;
    const what = rules.what?.[0];
    const thing = what ? reads(object, what) : null;
    const { located } = object;
    const place = located
      ? reads(object, located.via ? `${located.via}.${located.field}` : located.field)
      : null;
    const own = object.guests?.place === "own";
    const { rows } = await sql<{ id: string }>`SELECT g.id FROM core_guest_visit g
      JOIN ${sql.table(object.source)} b ON b.id = ${own ? sql`g.booking_id` : sql`g.host_id`}
      WHERE g.settled_at IS NULL AND g.state IN ('coming', 'came', 'missed')
        AND ${own ? sql`g.booking_type` : sql`g.host_type`} = ${object.name}
        AND (g.starts_at <> CAST(${starts} AS timestamptz)
          OR g.ends_at <> CAST(${ends} AS timestamptz)
          ${thing ? sql`OR g.thing_id IS DISTINCT FROM ${thing}` : sql``}
          ${place ? sql`OR g.location_id <> COALESCE(${place}, ${MAIN_LOCATION_ID})` : sql``})
      LIMIT ${limit}`.execute(db);
    out.push(...rows.map((row) => row.id));
  }
  return out;
}
