// What a Person has booked ahead, across every object that books one (`personRules`), and
// cancelling it as the business's when they are put on hold (stage 146, ADR 2061).
import type { Kysely } from "kysely";
import { releaseAdult } from "../ages/adults.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { updateRecordAsHost } from "../operations/record.ts";
import { titleOf } from "../operations/record-defaults.ts";
import { loadRecord } from "../operations/record-shape.ts";
import { viewColumnOf } from "../records/columns.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { bookedThing } from "./enforce.ts";

export interface UpcomingBooking {
  object: string;
  id: string;
  title: string;
  startsAt: string;
  zone: string;
  /** A suspension may take it and keep its use (`personRules.lose`): a place they really have. */
  losable: boolean;
}

/** The most bookings one hold cancels or lists. */
export const UPCOMING_MAX = 200;

/** The states of `enter` the host may move out of into `to`. */
function leaving(object: ObjectDefinition, to: string | undefined): string[] {
  if (!to) return [];
  return (object.personRules?.enter ?? []).filter((state) =>
    (object.states?.moves ?? []).some(
      (m) =>
        m.to === to &&
        m.by.includes("host") &&
        (Array.isArray(m.from) ? m.from : [m.from]).includes(state),
    ),
  );
}

/**
 * What `personId` has booked, or waits for, that starts after now (or from `from`) and before
 * `until` (none: ever), soonest first. What starts once the hold is over stays theirs.
 */
export async function upcomingBookings(
  ctx: HandlerContext,
  personId: string,
  until: string | null,
  from: string = ctx.now,
): Promise<UpcomingBooking[]> {
  const out: UpcomingBooking[] = [];
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const db = ctx.db as Kysely<any>;
  for (const object of listObjects()) {
    const states = leaving(object, object.personRules?.cancel);
    const losable = leaving(object, object.personRules?.lose);
    const column = (name: string | undefined) => {
      const field = name ? object.fields.find((f) => f.name === name) : undefined;
      return field ? viewColumnOf(field) : null;
    };
    const person = column(object.personRules?.person);
    const state = column(object.states?.field);
    if (!states.length || !person || !state) continue;
    const rows = (await db
      .selectFrom(visibleSource(orgReader(ctx.db), object))
      .selectAll()
      .where(person, "=", personId)
      .where(state, "in", states)
      .orderBy("created_at", "desc")
      .limit(1000)
      .execute()) as Record<string, unknown>[];
    for (const row of rows) {
      const values = valuesOf(object, row);
      const booked = await bookedThing(ctx, object, values);
      if (!booked.at || booked.at <= ctx.now || booked.at < from) continue;
      if (until && booked.at >= until) continue;
      const kind = booked.what[0];
      out.push({
        object: object.name,
        id: String(row.id),
        title:
          (kind ? await titleOf(ctx, kind.object, kind.id) : null) ??
          (object.titleField ? (values[object.titleField] as string | null) : null) ??
          object.label,
        startsAt: booked.at,
        zone: booked.zone,
        losable: losable.includes(String(values[object.states?.field ?? ""])),
      });
    }
  }
  return out
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.id.localeCompare(b.id))
    .slice(0, UPCOMING_MAX);
}

function valuesOf(object: ObjectDefinition, row: Record<string, unknown>) {
  const values: Record<string, unknown> = {};
  for (const field of object.fields) {
    const from = viewColumnOf(field);
    if (from && Object.hasOwn(row, from)) values[field.name] = row[from];
  }
  return values;
}

/**
 * What a booking is of, by name ("Yoga"), for whoever holds it: a booking's own title is staff's, and
 * may be the person's name. Its object's label when nothing says.
 */
export async function bookedTitle(
  ctx: HandlerContext,
  booking: { type: string; id: string },
): Promise<string> {
  const object = getObject(booking.type);
  if (!object) return "";
  const org = orgReader(ctx.db);
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const row = (await (ctx.db as Kysely<any>)
    .selectFrom(visibleSource(org, object))
    .selectAll()
    .where("id", "=", booking.id)
    .executeTakeFirst()) as Record<string, unknown> | undefined;
  const kind = row && (await bookedThing(ctx, object, valuesOf(object, row))).what[0];
  return (kind ? await titleOf(org, kind.object, kind.id) : null) ?? object.label;
}

/**
 * Cancels `bookings` as the business: places freed, uses given back, as the objects declare. With
 * `lose` the uses stay spent (ADR 2401); what spent none (a waitlist) is cancelled as ever.
 */
export async function cancelBookings(
  ctx: HandlerContext,
  bookings: readonly UpcomingBooking[],
  { lose = false }: { lose?: boolean } = {},
): Promise<void> {
  for (const booking of bookings) {
    const object = getObject(booking.object);
    const rules = object?.personRules;
    const into = lose && booking.losable ? rules?.lose : rules?.cancel;
    if (!object?.states || !into) continue;
    const state = object.states.field;
    const before = object.agesOf?.adult?.as ? await loadRecord(ctx, object, booking.id) : null;
    await updateRecordAsHost(ctx, object.name, booking.id, { [state]: into });
    // The place made for the adult who came with them goes too, its use given back: it is theirs
    // for the child alone, and they lose nothing by it (stage 167, ADR 2271).
    if (before) {
      await releaseAdult(ctx, object, booking.id, before.values, {
        update: (id) => updateRecordAsHost(ctx, object.name, id, { [state]: rules?.cancel }),
      });
    }
  }
}
