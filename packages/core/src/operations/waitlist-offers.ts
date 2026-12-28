// Places offered to a waitlist (stage 165, ADRs 2250 to 2252; the rules are in
// capacity/waitlist-offers.ts):
//
//   waitlist.ask      the host asks the next waiter about a place kept for them (the minute cron)
//   waitlist.offer    staff ask one waiter by hand, whichever way the business chose
//   waitlist.answer   the waiter (or a parent, or staff for them) says yes or no
//   waitlist.tell     the host notes that somebody is told a place is open to anyone
//   waitlist.moveUp   staff put a waiter first
//
// Nobody is asked who could not be booked: the move into the place is tried first, writing nothing,
// so its refusal (nothing to spend, on hold, their age) is known before anyone is told of a place.
import { type AdultInput, adultInput, GEAR_WAYS } from "@composable-os/sdk";
import { z } from "zod";
import {
  beforeCutoff,
  cutoffOf,
  makeHoldStatements,
  movedInValues,
  requireWaitlist,
  type WaitlistTarget,
  waitlistPosition,
} from "../capacity/waitlist.ts";
import {
  answerByOf,
  answerGuard,
  askGuard,
  beforeFirst,
  closedOn,
  heldForNobody,
  watchedWaitlist,
} from "../capacity/waitlist-offers.ts";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import type { ObjectDefinition, WaitlistOffersDefinition } from "../fields/types.ts";
import { newId } from "../ids.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { hostView } from "../orders/moves.ts";
import { callerMover } from "../records/lifecycle.ts";
import { orgReader } from "../visibility/index.ts";
import { loadRecord, type RecordOutput, updateRecord } from "./record.ts";
import { requireExtensionObject } from "./record-shape.ts";
import { assertSystem } from "./waitlist.ts";

const objectName = z.string().min(1).max(81);
const recordId = z.string().min(1).max(64);

const refuse = (reason: string, message: string, more: Record<string, unknown> = {}) =>
  new ConflictError(message, { rule: "waitlist", reason, ...more });

/** A waitlist whose places may be offered, and what its asks are written in. */
function requireOffers(objectName: string): {
  t: WaitlistTarget;
  offers: WaitlistOffersDefinition;
} {
  const t = requireWaitlist(objectName);
  const offers = t.waitlist.offers;
  if (!offers || !t.offers) {
    throw new ValidationError(`${objectName}'s waitlist does not offer places`, {
      field: "object",
    });
  }
  return { t, offers };
}

/** A waiter as it is stored, or a conflict: it has left the waitlist, or is on another's. */
async function waiter(
  ctx: HandlerContext,
  t: WaitlistTarget,
  id: string,
  on?: string,
): Promise<{ stored: RecordOutput; on: string }> {
  const stored = await loadRecord(orgReader(ctx.db), t.object, id);
  if (!stored) throw new NotFoundError(t.object.name, id);
  const waitsOn = stored.values[t.claims.on];
  if (
    stored.values[t.object.states?.field as string] !== t.waitlist.state ||
    typeof waitsOn !== "string" ||
    (on !== undefined && waitsOn !== on)
  ) {
    throw refuse("moved_meanwhile", `${t.object.label} is no longer waiting`);
  }
  return { stored, on: waitsOn };
}

/** Whether a waiter has been asked, and may still say yes at `now`. */
const isAsked = (offers: WaitlistOffersDefinition, values: Record<string, unknown>, now: string) =>
  typeof values[offers.answerBy] === "string" &&
  (values[offers.answer] ?? null) === null &&
  Date.parse(values[offers.answerBy] as string) > Date.parse(now);

/**
 * Tries the move into the place with every write discarded, so what would refuse a yes is known
 * before anyone is asked. Throws that refusal.
 */
async function tryMoveIn(ctx: HandlerContext, t: WaitlistTarget, id: string): Promise<void> {
  const dry = Object.create(ctx, {
    write: { value: () => undefined },
    recordChange: { value: () => undefined },
    recordHostChange: { value: undefined },
    postActivity: { value: () => newId("activity") },
    beforeCommit: { value: undefined },
    simulation: { value: ctx.simulation ?? { record: () => undefined, records: () => [] } },
  }) as HandlerContext;
  const field = t.object.states?.field as string;
  await updateRecord(
    dry,
    t.object,
    id,
    { [field]: t.waitlist.promote },
    { by: "host", from: t.waitlist.state },
  );
}

/** Asks a waiter about a place kept for them, from this write: until when they may say yes. */
async function ask(
  ctx: HandlerContext,
  t: WaitlistTarget,
  offers: WaitlistOffersDefinition,
  waiting: { stored: RecordOutput; on: string },
): Promise<string> {
  const { stored, on } = waiting;
  const cutoff = await cutoffOf(ctx, t, stored.values);
  if (cutoff === null || Date.parse(ctx.now) >= cutoff) {
    throw refuse(
      "closed",
      "The waitlist has closed: a free place is anyone's this close to the start",
    );
  }
  const answerBy = await answerByOf(ctx, t, stored.values, cutoff);
  await updateRecord(
    ctx,
    t.object,
    stored.id,
    {
      [offers.askedAt]: ctx.now,
      [offers.answerBy]: answerBy,
      [offers.answer]: null,
      [offers.answeredAt]: null,
      // Passed over for the same reason again, they are told again.
      ...(t.waitlist.passedOverReason ? { [t.waitlist.passedOverReason]: null } : {}),
    },
    { by: "host", while: t.waitlist.state },
  );
  if (!ctx.simulation) ctx.write(askGuard(t, on, stored.id, ctx.now));
  return answerBy;
}

const askedOutput = z.object({
  id: z.string(),
  answerBy: z.string().describe("Until when they may say yes (ISO 8601)"),
});

export const waitlistAsk = defineOperation({
  name: "waitlist.ask",
  description:
    "Platform use only (the minute cron, as the host): ask one waiter of a waitlist whether they " +
    "want the place it keeps for them. They stay waiting and nothing is spent. Refused, with what " +
    "would refuse the booking, when they could not be moved in; when they are no longer waiting " +
    "or are being asked already; and from the cut-off on (rule waitlist, reason closed).",
  input: z.object({ object: objectName, id: recordId, on: recordId }),
  output: askedOutput,
  permission: "records:write",
  risk: "write",
  actors: ["automation"],
  hostStep: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    assertSystem(ctx, "waitlist.ask");
    const { t, offers } = requireOffers(input.object);
    const waiting = await waiter(ctx, t, input.id, input.on);
    if (isAsked(offers, waiting.stored.values, ctx.now)) {
      throw refuse("moved_meanwhile", `${t.object.label} is being asked already`);
    }
    await tryMoveIn(ctx, t, input.id);
    return { id: input.id, answerBy: await ask(ctx, t, offers, waiting) };
  },
});

export const waitlistOffer = defineOperation({
  name: "waitlist.offer",
  description:
    "Offer a free place to one person on a waitlist by hand, before those ahead of them: they are " +
    "told, and the place is kept for them until they answer or their time to say yes runs out " +
    "(`answerBy`). Works whichever way the business gives its places, at any hour. Refused when " +
    "no place is free (rule waitlist, reason none_free), when they are being asked already " +
    "(asked), once the waitlist has closed (closed), and with the reason when they could not be " +
    "booked (nothing to pay with, on hold, their age).",
  input: z.object({ object: objectName, id: recordId.describe("The waiting record (a booking)") }),
  output: askedOutput,
  permission: "records:write",
  risk: "write",
  auditSummary: (output) => ({ offered: output.id, answerBy: output.answerBy }),
  async handler(input, ctx) {
    const { t, offers } = requireOffers(input.object);
    await ctx.records.get(t.object.name, input.id);
    const waiting = await waiter(ctx, t, input.id);
    if (isAsked(offers, waiting.stored.values, ctx.now)) {
      throw refuse("asked", "They are being asked about a place already");
    }
    if (!(await beforeCutoff(ctx, t, waiting.stored.values))) {
      throw refuse(
        "closed",
        "The waitlist has closed: a free place is anyone's this close to the start",
      );
    }
    const kept = await heldForNobody(ctx.db, t, waiting.on, ctx.now);
    if (!kept.spare && !kept.free) {
      throw refuse("none_free", "No place is free to offer");
    }
    await tryMoveIn(ctx, t, input.id);
    if (!kept.spare) {
      ctx.write(...makeHoldStatements(t, waiting.on, newId("capacityClaim"), ctx.now));
    }
    return { id: input.id, answerBy: await ask(ctx, t, offers, waiting) };
  },
});

/** Who comes with a child, as the waiting record keeps it (`agesOf.adult`). */
function withAdult(object: ObjectDefinition, adult: AdultInput | undefined) {
  const spec = object.agesOf?.adult;
  if (!spec || !adult) return {};
  return {
    [spec.with]: adult.personId ?? null,
    ...(adult.personId ? {} : { [spec.name]: adult.name ?? null }),
    ...(spec.gear && adult.gear ? { [spec.gear]: { items: adult.gear } } : {}),
  };
}

export const waitlistAnswer = defineOperation({
  name: "waitlist.answer",
  description:
    "Answer an ask about a place that came free: yes moves the waiting record into the place kept " +
    "for it and spends what that spends; no passes the place to the next, and the record stays on " +
    "the waitlist. A customer answers for their own record or a linked child's; staff for anyone. " +
    "Refused when the time to say yes has passed or it was answered already (rule waitlist, reason " +
    "gone), when it is not waiting (not_waiting) or was never asked (not_asked). A yes that " +
    "cannot be booked is refused with the reason (all that booking it themselves would ask of them: " +
    "on hold, their age, what it needs first, a parent's signature, whom to call, agreements, gear), and the ask " +
    "stays open until its time.",
  input: z.object({
    object: objectName,
    id: recordId,
    yes: z.boolean(),
    gear: z
      .array(z.object({ item: recordId, way: z.enum(GEAR_WAYS) }))
      .max(20)
      .optional()
      .describe("With yes: how they have each thing it needs, when that is asked for now"),
    adult: adultInput
      .optional()
      .describe("With yes: the adult who comes with a child, when that is asked for now"),
  }),
  output: z.object({ id: z.string(), booked: z.boolean() }),
  permission: "records:write",
  risk: "write",
  audiences: ["staff", "customer"],
  hostInternal: true,
  async handler(input, ctx) {
    const { t, offers } = requireOffers(input.object);
    // The seam decides whether the caller may see it: a customer's own, or a linked child's.
    await ctx.records.get(t.object.name, input.id).catch(() => {
      throw new NotFoundError(t.object.name, input.id);
    });
    const host = hostView(ctx);
    const { stored } = await waiter(host, t, input.id).catch((error: unknown) => {
      if (error instanceof ConflictError) {
        throw refuse("not_waiting", `${t.object.label} is not on the waitlist now`);
      }
      throw error;
    });
    const answerBy = stored.values[offers.answerBy];
    if (typeof answerBy !== "string") {
      throw refuse("not_asked", "Nobody has asked about a place yet");
    }
    if (!isAsked(offers, stored.values, ctx.now)) {
      throw refuse("gone", "The time to say yes has passed: the place went to someone else");
    }
    // Queued first: what follows writes the answer it looks for.
    if (!ctx.simulation) ctx.write(answerGuard(t, input.id, answerBy));
    const said = { [offers.answer]: input.yes ? "yes" : "no", [offers.answeredAt]: ctx.now };
    const gear = t.object.bringOf?.choices;
    if (input.yes) {
      await updateRecord(
        host,
        t.object,
        input.id,
        {
          [t.object.states?.field as string]: t.waitlist.promote,
          ...(await movedInValues(host, t, stored.values)),
          ...said,
          ...(gear && input.gear ? { [gear]: { items: input.gear } } : {}),
          ...withAdult(t.object, input.adult),
        },
        // The host's move, on their own word: asked all that booking it themselves would ask.
        { by: "host", asks: callerMover(ctx), from: t.waitlist.state },
      );
    } else {
      await updateRecord(
        host,
        t.object,
        input.id,
        { ...said, ...(t.waitlist.passedOverAt ? { [t.waitlist.passedOverAt]: ctx.now } : {}) },
        { by: "host", while: t.waitlist.state },
      );
    }
    return { id: input.id, booked: input.yes };
  },
});

export const waitlistTell = defineOperation({
  name: "waitlist.tell",
  description:
    "Platform use only (the minute cron, as the host): note that somebody is told a place is open " +
    "to anyone, once for each place that comes free: a waiter, or a record that asks only to be " +
    "told. Whatever tells them starts from that note.",
  input: z.object({
    object: objectName.describe("The waiting object, or the one that asks only to be told"),
    id: recordId,
    on: recordId,
  }),
  output: z.object({ id: z.string() }),
  permission: "records:write",
  risk: "write",
  actors: ["automation"],
  hostStep: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    assertSystem(ctx, "waitlist.tell");
    const watched = watchedWaitlist(input.object);
    const t = watched ?? requireOffers(input.object).t;
    const offers = t.waitlist.offers as WaitlistOffersDefinition;
    if (await closedOn(ctx.db, t, input.on)) {
      throw refuse("closed", "What the place is for is closed");
    }
    if (watched && offers.watch) {
      const object = requireExtensionObject(offers.watch.object);
      const stored = await loadRecord(orgReader(ctx.db), object, input.id);
      if (!stored) throw new NotFoundError(object.name, input.id);
      if (stored.values[offers.watch.active] !== true) {
        throw refuse("moved_meanwhile", "They no longer want to be told");
      }
      await updateRecord(ctx, object, input.id, { [offers.watch.toldAt]: ctx.now }, { by: "host" });
    } else {
      await waiter(ctx, t, input.id, input.on);
      await updateRecord(
        ctx,
        t.object,
        input.id,
        { [offers.toldAt]: ctx.now },
        { by: "host", while: t.waitlist.state },
      );
    }
    return { id: input.id };
  },
});

export const waitlistMoveUp = defineOperation({
  name: "waitlist.moveUp",
  description:
    "Put one person on a waitlist first: they are next for a place that comes free. Everyone else " +
    "keeps their order behind them. Refused when they are no longer waiting.",
  input: z.object({ object: objectName, id: recordId.describe("The waiting record (a booking)") }),
  output: z.object({
    id: z.string(),
    from: z.number().int().describe("Their place before (1 is next)"),
  }),
  permission: "records:write",
  risk: "write",
  auditSummary: (output) => ({ movedUp: output.id, from: output.from }),
  async handler(input, ctx) {
    const t = requireWaitlist(input.object);
    const order = t.waitlist.order;
    if (!order) {
      throw new ValidationError(`${input.object}'s waitlist keeps the order people joined in`, {
        field: "object",
      });
    }
    await ctx.records.get(t.object.name, input.id);
    const { on } = await waiter(ctx, t, input.id);
    const at = await waitlistPosition(ctx.db, t, input.id);
    const first = await beforeFirst(ctx.db, t, on);
    if (first && first.id !== input.id) {
      await updateRecord(
        ctx,
        t.object,
        input.id,
        { [order]: first.at },
        { by: "host", while: t.waitlist.state },
      );
    }
    return { id: input.id, from: at?.position ?? 1 };
  },
});

export const waitlistOfferOperations = [
  waitlistAsk,
  waitlistOffer,
  waitlistAnswer,
  waitlistTell,
  waitlistMoveUp,
] as const;
