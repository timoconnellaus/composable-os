// A guest at the door (stage 181, ADR 2412). Somebody a member brings has no plan: what lets them in
// is the visit the member booked, from a little before it starts until it ends. `mayComeIn` asks here
// once nothing of their own lets them in, so every door, the tablet, the desk and their own page say
// the same: who brings them has checked in, they are old enough, and they have not come too often.
import { sql } from "kysely";
import { businessDayAt, personAgeOn } from "../ages/store.ts";
import { VISIT_HOURS } from "../door/hours.ts";
import type { HandlerContext } from "../operation.ts";
import { titleOf } from "../operations/record-defaults.ts";
import { orgReader } from "../visibility/index.ts";
import { type GuestVisit, limitReached, sameAs, timesSaid } from "./rule.ts";
import { loadGuestSettings } from "./settings.ts";

/** What stops a guest: `mayComeIn` gives each its place in the order and the product's words. */
export interface GuestStop {
  code: "guest_member" | "guest_limit" | "guest_age" | "birth_date_needed" | "staffed_only";
  step: "wait" | "message" | "plans" | "birth_date";
  words: string;
}

/** The visits somebody is brought to that are on now at a location, or start by `opens`. */
export async function guestVisitsNow(
  ctx: Pick<HandlerContext, "db" | "now">,
  personId: string,
  location: string,
  opens: string,
): Promise<GuestVisit[]> {
  return ctx.db
    .selectFrom("core_guest_visit")
    .selectAll()
    .where("person_id", "=", personId)
    .where("location_id", "=", location)
    .where("state", "in", ["coming", "came"])
    .where("starts_at", "<=", opens)
    .where("ends_at", ">", ctx.now)
    .orderBy("starts_at")
    .orderBy("id")
    .limit(5)
    .execute();
}

/** The first name of who brings them; null once that record is gone. */
export async function memberFirstName(
  db: HandlerContext["db"],
  memberId: string | null,
): Promise<string | null> {
  if (!memberId) return null;
  const row = await db
    .selectFrom("core_person")
    .select(["given_name", "display_name"])
    .where("id", "=", memberId)
    .where("deleted_at", "is", null)
    .executeTakeFirst();
  return row ? row.given_name?.trim() || row.display_name.trim().split(/\s+/)[0] || null : null;
}

/** Each thing that stops a guest, in the order it is said. `alone`: nobody on the staff is on. */
export async function* guestStops(
  ctx: HandlerContext,
  visit: GuestVisit,
  at: { zone: string; alone: boolean },
): AsyncGenerator<GuestStop> {
  const settings = await loadGuestSettings(ctx.db);
  const passed = new Set((visit.passed as unknown as string[]) ?? []);
  if (!passed.has("guest_times")) {
    const thing =
      visit.thing_type && visit.thing_id
        ? {
            object: visit.thing_type,
            id: visit.thing_id,
            title: (await titleOf(orgReader(ctx.db), visit.thing_type, visit.thing_id)) ?? "this",
          }
        : null;
    const same = await sameAs(ctx.db, visit.person_id, {}, visit.codes as unknown as string[]);
    const reached = await limitReached(ctx.db, settings, same, {
      day: visit.day,
      thing,
      before: visit,
    });
    if (reached) yield { code: "guest_limit", step: "plans", words: timesSaid(null, reached) };
  }
  if (settings.youngest !== null && !passed.has("guest_age")) {
    const today = await businessDayAt(ctx.db, ctx.now, at.zone);
    const age = await personAgeOn(ctx.db, visit.person_id, today);
    if (age === null) {
      yield {
        code: "birth_date_needed",
        step: "birth_date",
        words: "Add your date of birth first, on the link you were sent.",
      };
    } else if (age < settings.youngest) {
      yield {
        code: "guest_age",
        step: "message",
        words: `Guests are ${settings.youngest} and over.`,
      };
    }
  }
  if (settings.memberThere) {
    const name = await memberFirstName(ctx.db, visit.member_id);
    if (!name || !visit.member_id) {
      yield { code: "guest_member", step: "message", words: "Come to the desk to get in." };
    } else if (!(await isThere(ctx, visit.member_id, visit.location_id))) {
      yield {
        code: "guest_member",
        step: "wait",
        words: `${name} checks in first, then you can.`,
      };
    }
  } else if (at.alone && !visit.object_type && !visit.host_id) {
    yield {
      code: "staffed_only",
      step: "wait",
      words: "Guests get in while staff are here.",
    };
  }
}

/** Whether a member checked in at a location within a visit's length: after that they have left. */
async function isThere(ctx: HandlerContext, memberId: string, location: string): Promise<boolean> {
  const since = new Date(Date.parse(ctx.now) - VISIT_HOURS * 3_600_000).toISOString();
  const row = await ctx.db
    .selectFrom("core_visit")
    .select("id")
    .where("person_id", "=", memberId)
    .where("location_id", "=", location)
    .where("at", ">", since)
    .where("at", "<=", ctx.now)
    .limit(1)
    .executeTakeFirst();
  return Boolean(row);
}

/**
 * Coming in is the visit they were booked for, where no booking of their own is ticked: a room of the
 * member's, or a visit with nothing booked. Queued with every check-in, whatever let them in.
 */
export const guestCame = (
  db: HandlerContext["db"],
  who: { personId: string; location: string; at: string; now: string },
) =>
  sql`UPDATE core_guest_visit SET state = 'came', updated_at = CAST(${who.now} AS timestamptz)
    WHERE person_id = ${who.personId} AND location_id = ${who.location} AND state = 'coming'
      AND booking_id IS NULL AND ends_at > CAST(${who.at} AS timestamptz)
      AND starts_at < CAST(${who.at} AS timestamptz) + interval '2 hours'`.compile(db);
