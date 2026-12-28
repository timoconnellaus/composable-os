// What the minute step does for guests (stage 181, ADR 2413): moves a visit with its booking, cancels a visit whose bookings the host
// itself took away (a class called off, a hold, a record in the Trash), and settles one that is over.
//
// Two hours after it ended a visit counts as come, or as missed: missed when somebody marked them so,
// or when nothing was booked and they never checked in. One that was missed gives back the free one or
// the pass's visit it took. A price is asked for only once they came: it goes on the member's next
// payment, or on an order of its own (ADR 2201), once, by the visit's own id.

import type { CoreDatabase } from "@composable-os/db";
import { formatDay } from "@composable-os/sdk/display";
import { type Kysely, sql } from "kysely";
import { oneLine } from "../agreements/copy.ts";
import { returnStatements } from "../allowance/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { payerOf } from "../misses/count.ts";
import type { HandlerContext } from "../operation.ts";
import { addPendingCharge } from "../owing/charges.ts";
import { GUEST_SPENDER } from "./bring.ts";
import { cancelVisit, wasMissed } from "./follow.ts";
import { follow, guestsMoved, visitNow } from "./moved.ts";
import type { GuestVisit } from "./rule.ts";
import { guestObjects, holds } from "./target.ts";

type Db = Kysely<CoreDatabase>;
/** A visit is settled this long after it ends: the list may still be put right. */
export const SETTLES_MS = 2 * 60 * 60_000;

const settledBy = (now: string) => new Date(Date.parse(now) - SETTLES_MS).toISOString();

/** The states of an object's records that keep a place, no-shows included. */
const kept = (object: ObjectDefinition): string[] =>
  (object.fields.find((f) => f.name === object.states?.field)?.options?.choices ?? [])
    .map((choice) => choice.value)
    .filter((state) => holds(object, state) || wasMissed(object, state));

/** Visits to look at now: moved with their booking, over for two hours, or left behind by one that went. */
export async function guestsDue(db: Db, now: string, limit: number): Promise<string[]> {
  const over = await db
    .selectFrom("core_guest_visit")
    .select("id")
    .where("ends_at", "<=", settledBy(now))
    .where("settled_at", "is", null)
    .where("state", "in", ["coming", "came", "missed"])
    .orderBy("ends_at")
    .limit(limit)
    .execute();
  const out = new Set([...(await guestsMoved(db, limit)), ...over.map((row) => row.id)]);
  for (const object of guestObjects()) {
    const state = object.fields.find((f) => f.name === object.states?.field)?.column;
    if (!state) continue;
    const holding = sql`SELECT 1 FROM ${sql.table(object.source)} b WHERE b.id = own.id
      AND b.${sql.ref(state)} IN (${sql.join(kept(object))})`;
    const { rows } = await sql<{ id: string }>`SELECT g.id FROM core_guest_visit g
      CROSS JOIN LATERAL (VALUES (g.host_type, g.host_id), (g.booking_type, g.booking_id))
        own (type, id)
      WHERE g.state = 'coming' AND g.ends_at > CAST(${now} AS timestamptz)
        -- Once it has started, a guest with a place of their own is their coach's to tick.
        AND (g.starts_at > CAST(${now} AS timestamptz) OR g.booking_id IS NULL
          OR own.id = g.booking_id)
        AND own.type = ${object.name} AND NOT EXISTS (${holding})
      LIMIT ${limit}`.execute(db);
    for (const row of rows) out.add(row.id);
  }
  return [...out].slice(0, limit);
}

/** Settles one, or cancels it. False: there was nothing to do. */
export async function settleVisit(ctx: HandlerContext, visit: GuestVisit): Promise<boolean> {
  if (visit.settled_at || visit.state === "cancelled") return false;
  // Moved: judged by its new time, from the next minute on.
  const now = await visitNow(ctx, visit);
  if (now !== visit) {
    follow(ctx, now);
    return true;
  }
  if (visit.ends_at > ctx.now) {
    if (visit.state !== "coming") return false;
    // The guest's own place, if they have one, can still be given back only before it starts.
    await cancelVisit(ctx, visit, "class", { booking: visit.starts_at > ctx.now });
    return true;
  }
  if (visit.ends_at > settledBy(ctx.now)) return false;
  // With something booked and nobody marked, they came: a list left untaken is no no-show.
  const booked = visit.booking_id !== null || visit.host_id !== null;
  const came = visit.state === "came" || (visit.state === "coming" && booked);
  ctx.write(
    ctx.db
      .updateTable("core_guest_visit")
      .set({ state: came ? "came" : "missed", settled_at: ctx.now, updated_at: ctx.now })
      .where("id", "=", visit.id)
      .where("settled_at", "is", null)
      .where("state", "=", visit.state),
  );
  if (!came) {
    if (visit.pass_id) {
      ctx.write(...returnStatements({ object: GUEST_SPENDER, id: visit.id }, "host", ctx.now));
    }
    return true;
  }
  if (visit.pay === "price" && visit.amount !== null && visit.member_id) {
    const { timezone: zone } = await ctx.db
      .selectFrom("core_location")
      .select("timezone")
      .where("id", "=", visit.location_id)
      .executeTakeFirstOrThrow();
    await addPendingCharge(ctx, {
      personId: await payerOf(ctx.db as Db, visit.member_id, null),
      amount: Number(visit.amount),
      title: `Guest (${oneLine(visit.first_name, 40)}, ${formatDay(visit.starts_at, { zone, weekday: "short" })})`,
      rule: "guest",
      occasion: `guest:${visit.id}`,
      agreed: true,
    });
  }
  return true;
}
