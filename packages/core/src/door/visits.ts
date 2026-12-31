// Visits (stage 169, ADR 2290): one row for each time a Person came in, whatever let them in. What
// counts visits (a goal, a challenge, a milestone) reads `core_visit` and nothing else.
//
// One person makes one visit in three hours: a class ticked and the tablet passed on the way in are
// the same time in the building. The rule is held by the write, not by a look before it: the
// statements lock the Person's row, so two at once are taken in turn, and the second finds the first.
import { sql } from "kysely";
import { MAIN_LOCATION_ID } from "../fields/location.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { guestCame } from "../guests/door.ts";
import { newId } from "../ids.ts";
import { locationOfRecord } from "../locations/index.ts";
import type { HandlerContext } from "../operation.ts";
import { viewColumnOf } from "../records/columns.ts";
import { onEveryRecordMove, type RecordMove } from "../records/move-hooks.ts";
import { pathReader } from "../records/windows.ts";
import { orgReader } from "../visibility/index.ts";
import { bookedBetween } from "./booked.ts";
import { VISIT_HOURS } from "./hours.ts";

export { VISIT_HOURS };

export const VISIT_HOWS = ["tablet", "code", "staff", "door", "class"] as const;
export type VisitHow = (typeof VISIT_HOWS)[number];

export interface NewVisit {
  personId: string;
  location: string;
  at: string;
  how: VisitHow;
  byUser?: string | null;
  deviceId?: string | null;
  /** The booking they came for. */
  record?: { object: string; id: string } | null;
  passed?: readonly string[];
  reason?: string | null;
}

/**
 * Records a visit, or adds the booking to the one there is at that location. A visit made by ticking a class keeps
 * how they came in when the tablet then says it.
 */
export function queueVisit(ctx: HandlerContext, visit: NewVisit): void {
  const at = Date.parse(visit.at);
  const from = new Date(at - VISIT_HOURS * 3_600_000).toISOString();
  const until = new Date(at + VISIT_HOURS * 3_600_000).toISOString();
  const same = sql`SELECT v.id FROM core_visit v WHERE v.person_id = ${visit.personId}
    AND v.location_id = ${visit.location} AND v.at > ${from} AND v.at < ${until}
    ORDER BY v.at DESC LIMIT 1`;
  const record = visit.record ?? null;
  const passed = visit.passed?.length ? JSON.stringify(visit.passed) : null;
  ctx.write(
    sql`SELECT 1 FROM core_person WHERE id = ${visit.personId} FOR UPDATE`.compile(ctx.db),
    sql`UPDATE core_visit SET
        object_type = coalesce(object_type, CAST(${record?.object ?? null} AS text)),
        record_id = coalesce(record_id, CAST(${record?.id ?? null} AS text)),
        how = CASE WHEN how = 'class' THEN ${visit.how} ELSE how END,
        device_id = coalesce(device_id, CAST(${visit.deviceId ?? null} AS text)),
        -- Let past something on a visit there is already: who, what and why are kept with it.
        by_user = CASE WHEN CAST(${passed} AS jsonb) IS NULL THEN by_user
          ELSE CAST(${visit.byUser ?? null} AS text) END,
        reason = CASE WHEN CAST(${passed} AS jsonb) IS NULL THEN reason
          ELSE CAST(${visit.reason ?? null} AS text) END,
        passed = coalesce(CAST(${passed} AS jsonb), passed)
      WHERE id = (${same})`.compile(ctx.db),
    sql`INSERT INTO core_visit (id, person_id, location_id, at, how, by_user, device_id,
        object_type, record_id, passed, reason, created_at)
      SELECT CAST(${newId("visit")} AS text), CAST(${visit.personId} AS text),
        CAST(${visit.location} AS text), CAST(${visit.at} AS timestamptz),
        CAST(${visit.how} AS text), CAST(${visit.byUser ?? null} AS text),
        CAST(${visit.deviceId ?? null} AS text), CAST(${record?.object ?? null} AS text),
        CAST(${record?.id ?? null} AS text), CAST(${passed ?? "[]"} AS jsonb),
        CAST(${visit.reason ?? null} AS text), CAST(${ctx.now} AS timestamptz)
      WHERE NOT EXISTS (${same})`.compile(ctx.db),
    // Brought by a member, for something they have no booking of their own for (stage 181).
    guestCame(ctx.db, {
      personId: visit.personId,
      location: visit.location,
      at: visit.at,
      now: ctx.now,
    }),
  );
}

/**
 * A booking ticked as here is a visit, and one unticked is not (`personRules.came`). Only a visit
 * the tick itself made goes: someone who also passed the tablet did come in. One the host marks by
 * itself, because nobody did (`states.after`), is no visit: nobody saw them.
 */
export async function visitOnMove(ctx: HandlerContext, move: RecordMove): Promise<void> {
  const rules = move.object.personRules;
  const field = move.object.states?.field;
  if (!rules?.came || !field) return;
  const was = move.before?.[field] === rules.came.state;
  const is = move.after[field] === rules.came.state;
  if (was === is) return;
  if (is && ctx.origin.surface === "system") return;
  const personId = move.after[rules.person];
  if (typeof personId !== "string" || !personId) return;
  const location = (await locationOfRecord(ctx, move.object, move.after)) ?? MAIN_LOCATION_ID;
  const paths = pathReader(orgReader(ctx.db), move.object, move.after);
  const [starts, ends] = await Promise.all([paths.read(rules.at), paths.read(rules.came.ends)]);
  if (!is) {
    ctx.write(
      ctx.db
        .deleteFrom("core_visit")
        .where("object_type", "=", move.object.name)
        .where("record_id", "=", move.id)
        .where("how", "=", "class"),
      ctx.db
        .updateTable("core_visit")
        .set({ object_type: null, record_id: null })
        .where("object_type", "=", move.object.name)
        .where("record_id", "=", move.id),
    );
    // Another class they were ticked into around then was part of the same visit: it still is one.
    const around = typeof starts === "string" ? Date.parse(starts) : Date.parse(ctx.now);
    const other = (
      await bookedBetween(
        ctx,
        personId,
        new Date(around - VISIT_HOURS * 3_600_000).toISOString(),
        new Date(around + VISIT_HOURS * 3_600_000).toISOString(),
        location,
      )
    ).find((b) => b.marked && b.id !== move.id);
    if (other) {
      queueVisit(ctx, {
        personId,
        location,
        at: other.startsAt < ctx.now ? other.startsAt : ctx.now,
        how: "class",
        record: { object: other.object.name, id: other.id },
      });
    }
    return;
  }
  // Ticked after it was over, the visit is when it was on.
  const late = typeof ends === "string" && ends < ctx.now && typeof starts === "string";
  queueVisit(ctx, {
    personId,
    location,
    at: late ? starts : ctx.now,
    how: "class",
    byUser: move.by === "staff" ? ctx.user.id : null,
    record: { object: move.object.name, id: move.id },
  });
}

/** The values the host writes as it ticks a booking. */
export function tickedValues(object: ObjectDefinition, now: string): Record<string, unknown> {
  const came = object.personRules?.came;
  const state = object.states?.field;
  if (!came || !state) return {};
  const at = came.at ? object.fields.find((f) => f.name === came.at) : undefined;
  return { [state]: came.state, ...(at && viewColumnOf(at) ? { [at.name]: now } : {}) };
}

onEveryRecordMove(visitOnMove);
