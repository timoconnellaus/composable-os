// The bookings inside a pause (stage 162, ADR 2221): cancelled once the payment provider has the pause,
// or its new end, so that a refusal or an approval nobody gives costs the member no classes. From the
// moment it is asked for the plan pays for nothing new on those days.
//
// `core_subscription_change.release_at` says there is something to do. It counts once the provider took
// the call, or its event shows the pause has started (one that waited for approval). Looked at each
// minute and after every payment event, in an operation of its own, so that a booking that can't be
// cancelled never holds up a payment.
import type { CoreDatabase, CrmDb } from "@composable-os/db";
import type { Kysely } from "kysely";
import type { EventSink } from "../automations/types.ts";
import type { GateFloor } from "../gate.ts";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import { invokeByName } from "../invoke.ts";
import { errorForLog } from "../log.ts";
import type { HandlerContext } from "../operation.ts";
import { SYSTEM_USER } from "../users.ts";
import { releaseBookingsAhead } from "./cooling-off.ts";
import { loadSubscriptionRow } from "./events.ts";
import { LEAVING_BOOKINGS } from "./leaving.ts";
import { ownEnd, pauseStart } from "./pause-standing.ts";

const HOUR = 3_600_000;
/** The most pauses one look acts on. */
const RELEASES_A_LOOK = 10;

const due = (db: Kysely<CoreDatabase>, now: string) =>
  db
    .selectFrom("core_subscription_change")
    .selectAll()
    .where("release_at", "<=", now)
    .where("over_at", "is", null)
    .where((eb) =>
      eb.or([
        eb("state", "=", "applied"),
        eb.and([eb("state", "=", "requested"), eb("call_outcome", "=", "sent")]),
      ]),
    )
    // Coming back already: what is ahead is theirs to keep.
    .where((eb) => eb.or([eb("end_outcome", "is", null), eb("end_outcome", "!=", "sent")]));

/** `subscription.pauseRelease { id }`: the next bookings inside one pause, until none is left. */
export async function releaseInPause(
  ctx: HandlerContext,
  changeId: string,
): Promise<{ released: number; left: boolean }> {
  const pause = await due(ctx.db, ctx.now).where("id", "=", changeId).executeTakeFirst();
  if (!pause) return { released: 0, left: false };
  const row = await loadSubscriptionRow(ctx.db, pause.subscription_id);
  const start = pauseStart(pause);
  const out = await releaseBookingsAhead(
    ctx,
    row,
    LEAVING_BOOKINGS,
    Date.parse(start) > Date.parse(ctx.now) ? start : ctx.now,
    pause.pause_no_end ? null : ownEnd(pause),
  );
  ctx.write(
    ctx.db
      .updateTable("core_subscription_change")
      .set({ release_at: out.left ? ctx.now : null })
      .where("id", "=", pause.id)
      // Made longer meanwhile: it is looked at again.
      .where("release_at", "=", pause.release_at),
  );
  return out;
}

export interface PauseReleaseOptions {
  integrations?: IntegrationRuntime | undefined;
  floor?: GateFloor | undefined;
  events?: EventSink | undefined;
  clock?: (() => Date) | undefined;
}

/** Cancels what is due. One indexed read when nothing is; one that fails is tried again in an hour. */
export async function runPauseReleases(
  crm: CrmDb,
  { integrations, floor, events, clock }: PauseReleaseOptions = {},
): Promise<{ released: number }> {
  const now = (clock?.() ?? new Date()).toISOString();
  const pauses = await due(crm.query, now).orderBy("release_at").limit(RELEASES_A_LOOK).execute();
  let released = 0;
  for (const { id } of pauses) {
    try {
      const done = (await invokeByName(
        "subscription.pauseRelease",
        { id },
        {
          actor: "automation",
          user: SYSTEM_USER,
          origin: { surface: "system", automationId: "system.orders" },
          db: crm,
          ...(integrations ? { integrations } : {}),
          ...(floor ? { floor } : {}),
          ...(events ? { events } : {}),
          ...(clock ? { clock } : {}),
        },
      )) as { released: number };
      released += done.released;
    } catch (error) {
      console.error("bookings inside a pause were not cancelled", errorForLog(error));
      await crm.query
        .updateTable("core_subscription_change")
        .set({ release_at: new Date(Date.parse(now) + HOUR).toISOString() })
        .where("id", "=", id)
        .execute();
    }
  }
  return { released };
}
