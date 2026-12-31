// A guest's place goes with the member's, and the visit with the guest's own place (stage 181, ADR
// 2413). A move somebody makes takes the other along in the same batch. One the host makes (a class
// called off, a hold) already moves every place of the class, so the visits left behind by it are
// found by the minute step (settle.ts): two writes of one booking in a batch would refuse it all.

import { bumpRev } from "../agreements/documents.ts";
import { returnStatements } from "../allowance/index.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { asHostChange, type HandlerContext } from "../operation.ts";
import { loadRecord } from "../operations/record-shape.ts";
import { hostView } from "../orders/moves.ts";
import { onEveryRecordMove, type RecordMove } from "../records/move-hooks.ts";
import { orgReader } from "../visibility/index.ts";
import { GUEST_SPENDER, spend } from "./bring.ts";
import { queueOff } from "./mail.ts";
import type { GuestVisit } from "./rule.ts";
import { holds } from "./target.ts";

export type Why = "member" | "staff" | "booking" | "class" | "late";

/** On the context a guest's place is given back in, the visit it goes with: its move asks nothing more. */
const TAKEN_WITH: unique symbol = Symbol("guest-visit");
type Taking = HandlerContext & { readonly [TAKEN_WITH]?: string };

/** A booking that keeps its place but nobody came: a no-show. */
export const wasMissed = (object: ObjectDefinition, state: unknown): boolean =>
  !holds(object, state) && object.claims?.confirmed.includes(String(state)) === true;

/** A place that went to somebody else, because nobody had checked in to it by the business's time. */
const gaveAway = (object: ObjectDefinition, state: unknown): boolean =>
  object.cancelRule?.gone !== undefined &&
  [object.cancelRule.gone.state, object.cancelRule.gone.back].includes(String(state));

/** Cancels a visit that is still to come: what it took is given back, and both are told. */
export async function cancelVisit(
  ctx: HandlerContext,
  visit: GuestVisit,
  why: Why,
  options: { booking?: boolean } = {},
): Promise<void> {
  ctx.write(
    ctx.db
      .updateTable("core_guest_visit")
      .set({
        state: "cancelled",
        cancelled_at: ctx.now,
        cancelled_why: why,
        token_hash: null,
        token_until: null,
        settled_at: ctx.now,
        updated_at: ctx.now,
      })
      .where("id", "=", visit.id)
      .where("state", "in", ["coming", "came"])
      .where("settled_at", "is", null),
    ...(visit.pass_id
      ? returnStatements({ object: GUEST_SPENDER, id: visit.id }, "host", ctx.now)
      : []),
    bumpRev(ctx.db),
  );
  if (visit.starts_at > ctx.now) await queueOff(ctx, visit, { member: why !== "member" });
  if (options.booking) await cancelBooking(ctx, visit);
}

/** The guest's own place, given back as the person it is for would give it. */
async function cancelBooking(ctx: HandlerContext, visit: GuestVisit): Promise<void> {
  const object = visit.booking_type ? getObject(visit.booking_type) : undefined;
  if (!object || !visit.booking_id) return;
  const record = await loadRecord(orgReader(ctx.db), object, visit.booking_id);
  const field = object.states?.field as string;
  if (!record || !holds(object, record.values[field])) return;
  const { updateRecord } = await import("../operations/record-update.ts");
  // In the member's own cancel too, the guest's place is the host's to give back.
  const host = asHostChange(hostView(ctx), { object: object.name, id: visit.booking_id });
  await updateRecord(
    Object.create(host, { [TAKEN_WITH]: { value: visit.id } }) as Taking,
    object,
    visit.booking_id,
    { [field]: "cancel" },
    { by: "customer" },
  );
}

async function guestOnMove(ctx: HandlerContext, move: RecordMove): Promise<void> {
  const { object } = move;
  const field = object.states?.field;
  if (!object.guests || !field || !move.before) return;
  const [was, is] = [move.before[field], move.after[field]];
  if (was === is) return;
  if (object.guests.place === "own" && move.after[object.guests.mark]) {
    await followOwn(ctx, move, was, is);
    return;
  }
  // The host's own move is followed by the minute step.
  if (holds(object, is) || wasMissed(object, is) || move.by === "host") return;
  const visits = await ctx.db
    .selectFrom("core_guest_visit")
    .selectAll()
    .where("host_type", "=", object.name)
    .where("host_id", "=", move.id)
    .where("state", "=", "coming")
    .execute();
  for (const visit of visits) await cancelVisit(ctx, visit, "booking", { booking: true });
}

/** The guest's own booking moved: ticked, unticked, missed or gone. */
async function followOwn(
  ctx: HandlerContext,
  move: RecordMove,
  was: unknown,
  state: unknown,
): Promise<void> {
  const { object } = move;
  const visit = await ctx.db
    .selectFrom("core_guest_visit")
    .selectAll()
    .where("booking_type", "=", object.name)
    .where("booking_id", "=", move.id)
    .executeTakeFirst();
  if (!visit || (ctx as Taking)[TAKEN_WITH] === visit.id) return;
  if (visit.state === "cancelled") {
    if (gaveAway(object, was) && holds(object, state)) await letBackIn(ctx, visit);
    return;
  }
  const next = wasMissed(object, state)
    ? "missed"
    : !holds(object, state)
      ? null
      : state === object.personRules?.came?.state
        ? "came"
        : "coming";
  if (next === null) {
    if (visit.state !== "missed") {
      const why = gaveAway(object, state) ? "late" : move.by === "host" ? "class" : "staff";
      await cancelVisit(ctx, visit, why);
    }
    return;
  }
  ctx.write(
    ctx.db
      .updateTable("core_guest_visit")
      .set({ state: next, updated_at: ctx.now })
      .where("id", "=", visit.id)
      .where("state", "!=", "cancelled")
      .where("settled_at", "is", null),
  );
}

/** Staff let in a guest who came late: the visit is on again, and takes again what it had given back. */
async function letBackIn(ctx: HandlerContext, visit: GuestVisit): Promise<void> {
  ctx.write(
    ctx.db
      .updateTable("core_guest_visit")
      .set({
        state: "coming",
        cancelled_at: null,
        cancelled_why: null,
        settled_at: null,
        updated_at: ctx.now,
      })
      .where("id", "=", visit.id)
      .where("state", "=", "cancelled"),
    ...(visit.pass_type && visit.pass_id && visit.member_id
      ? await spend(
          ctx,
          visit.id,
          visit.member_id,
          {
            object: visit.pass_type,
            id: visit.pass_id,
          },
          visit.starts_at,
        )
      : []),
    bumpRev(ctx.db),
  );
}

onEveryRecordMove(guestOnMove);
