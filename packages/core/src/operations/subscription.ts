// subscription.* operations (stage 32a, ADRs 0485 to 0487).
//
// Who may call what:
//   subscription.start    staff, customers and the public   the provider's page to subscribe on
//   subscription.quote    staff, customers and the public   what a plan's price comes to, first
//   subscription.get      staff; a customer, their own      one subscription through the seam
//   subscription.list     staff; a customer, their own      a page of subscriptions
//   subscription.cancel   staff (subscriptions:manage); a customer, their own: leave it
//   subscription.leaving  staff; a customer, their own: the last day, the payments and the fee, first
//   subscription.leavingRequests, .leavingAnswer
//                         staff (subscriptions:manage): who waits for a yes to leave, and the answer
//   subscription.resume   staff (subscriptions:manage); a customer, their own: undo that
//   subscription.portal   a customer                        the provider's portal: card, invoices
//   subscription.change   staff (subscriptions:manage); a customer, their own: another plan
//                         (an upgrade now, prorated; a downgrade from the next period)
//   subscription.pause    staff (subscriptions:manage): the provider's pause, for a set time
//   subscription.unpause  staff (subscriptions:manage): end a pause now, or withdraw one asked
//   subscription.coolingOff staff; a customer, their own: may it be cooled off, and how far one got
//   subscription.payments staff; a customer, their own: its paid periods, and a failing payment
//   subscription.coolOff  staff (subscriptions:manage); a customer, their own: end it now in its
//                         cooling-off period, every paid period owed back (ADR 0647)
//
// No operation here takes a price, moves a subscription or makes a period paid: the provider's
// verified events do that, through `order.applyPaymentEvent`. Cancel and resume ask the provider;
// the subscription shows the change when the provider's event arrives. A customer's "own" is the
// subscription they pay for (ADR 0487). Ending one at once (`subscription.cancel` with `now`) is
// staff's only. The trial rule (one per holder per plan object, ADR 0489) is subscription.start's.
//
// subscription.start, .cancel, .resume and .portal are `hostInternal`: the host calls the
// gatekeeper for a caller outside the org, so they keep the database; each touches only the
// caller's own subscription (through the seam) or the checkout it opens.

import { anywaySchema } from "@composable-os/sdk";
import { z } from "zod";
import { guestAcceptancesSchema } from "../agreements/enforce.ts";
import { ConflictError, ForbiddenError } from "../errors.ts";
import { resumeTooOld } from "../family/too-old.ts";
import { SUBSCRIPTION_STATES } from "../fields/subscription.ts";
import { filterSchema } from "../filter.ts";
import { LIST_MAX_LIMIT, sortSchema } from "../list.ts";
import { afterCommit, defineOperation, type HandlerContext, runAfterCommit } from "../operation.ts";
import { RETURN_TO_APP } from "../orders/checkout.ts";
import {
  assertPaysInApp,
  assertUsedInPerson,
  IN_APP_STATES,
  startedInApp,
} from "../orders/in-app.ts";
import { sweepProofs } from "../proof/store.ts";
import {
  requestPause,
  requestPlanChange,
  requestUnpause,
  withdrawPlanChange,
} from "../subscriptions/changes.ts";
import {
  coolingOffFor,
  coolOff,
  NOT_OFFERED,
  releaseFollowUp,
  sweepCoolOffs,
} from "../subscriptions/cooling-off.ts";
import { sweepDeals } from "../subscriptions/deals.ts";
import { MAX_JOINING_FEES } from "../subscriptions/fees.ts";
import { answerLeaving, leave, sweepLeaving } from "../subscriptions/leaving.ts";
import { leavingAnswer, leavingRequests } from "../subscriptions/leaving-read.ts";
import { sweepMoves } from "../subscriptions/moves.ts";
import { subscriptionPayments } from "../subscriptions/payments.ts";
import { quotePlan } from "../subscriptions/quote.ts";
import {
  cancelNow,
  openPortal,
  resumeSubscription,
  startSubscription,
  subscriptionForChange,
} from "../subscriptions/subscriptions.ts";
import { NO_TRIAL_REASONS } from "../subscriptions/trial.ts";
import type { VisibleRecord } from "../visibility/records.ts";
import { standing } from "../warnings/standing.ts";
import { codeSchema } from "./order.ts";

const subscriptionId = z.string().min(1).max(64).describe("Subscription id (sbs_…)");
const when = z.string().nullable();

/** A subscription as its payer may read it. `payerPersonId` and `email` are for staff only. */
export const subscriptionSchema = z.object({
  id: z.string(),
  state: z.enum(SUBSCRIPTION_STATES),
  planObject: z.string(),
  planId: z.string(),
  planTitle: z.string(),
  amount: z
    .number()
    .describe("The price of one period, in the currency's minor unit, tax included"),
  currency: z.string(),
  interval: z.enum(["week", "month", "year"]),
  intervalCount: z.number().describe("Paid every this many of `interval` (2 with week: 2 weeks)"),
  priceId: z.string().nullable().describe("The plan's price it was agreed at, when it has several"),
  committedUntil: when.describe("The contract's last moment; null with no contract"),
  movesAt: when.describe(
    "When its price moves to `movesTo`, as agreed at joining; null: it does not",
  ),
  movesTo: z
    .object({
      amount: z.number(),
      interval: z.enum(["week", "month", "year"]),
      intervalCount: z.number(),
    })
    .nullable()
    .describe("The price it moves to at `movesAt`"),
  taxed: z.boolean(),
  trialEnd: when,
  currentPeriodStart: when,
  currentPeriodEnd: when.describe("When the current paid period (or trial) ends: the next charge"),
  cancelAtPeriodEnd: z.boolean().describe("Set to end when the current period ends"),
  cancelAt: when.describe("A date it is set to end on at the provider (its dashboard), or null"),
  canceledAt: when,
  endedAt: when,
  actionUrl: when.describe("The provider's page to confirm a renewal on, while one waits"),
  createdAt: z.string(),
  holderPersonId: z.string().nullable(),
  payerPersonId: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  endReason: z.string().nullable().optional(),
  failingSince: when.optional(),
  change: z
    .object({
      id: z.string(),
      kind: z
        .enum(["upgrade", "downgrade", "pause", "move"])
        .describe("move: the price agreed at joining to follow a short one, asked for by the host"),
      state: z
        .enum(["requested", "waiting", "applied", "lapsed", "withdrawn"])
        .describe(
          "requested: asked of the provider (an upgrade waits for its charge to be paid); " +
            "waiting: a downgrade from the next period, or a pause not yet started; applied: the " +
            "pause it is in; lapsed: an upgrade whose charge was never paid",
        ),
      toPlanId: z.string().nullable(),
      toPlanTitle: z.string().nullable(),
      toAmount: z.number().nullable(),
      toInterval: z.enum(["week", "month", "year"]).nullable(),
      toIntervalCount: z.number().nullable(),
      pauseFrom: when,
      pauseUntil: when.describe("When a pause ends and the provider charges again"),
      effectiveAt: when.describe("When a downgrade takes effect (its period's end)"),
      requestedAt: z.string(),
      callOutcome: z
        .enum(["sent", "pending", "unknown", "refused"])
        .nullable()
        .describe(
          "What came of asking the provider: unknown means it may or may not have reached it, and " +
            "the provider's next event decides; staff can withdraw it",
        ),
      actionUrl: when.describe(
        "The provider's page to confirm an upgrade's charge, while it waits",
      ),
      endOutcome: z
        .enum(["sent", "pending", "unknown", "refused"])
        .nullable()
        .describe("What came of ending a pause early: refused or unknown, ask again"),
    })
    .nullable()
    .optional()
    .describe("A plan change or a pause asked for and not yet over, or the pause it is in"),
});
export type Subscription = z.infer<typeof subscriptionSchema>;

const text = (value: unknown) => (value == null ? null : String(value));
const isStaff = (ctx: HandlerContext) => ctx.principal.kind === "staff";

function fromRecord(record: VisibleRecord, staff: boolean): Subscription {
  const v = record.values;
  return subscriptionSchema.parse({
    id: record.id,
    state: v.state,
    planObject: v.planObject,
    planId: v.planId,
    planTitle: v.planTitle,
    amount: v.amount,
    currency: v.currency,
    interval: v.interval,
    intervalCount: Number(v.intervalCount),
    priceId: text(v.priceId),
    committedUntil: text(v.committedUntil),
    movesAt: text(v.movesAt),
    movesTo: v.movesAt
      ? {
          amount: Number(v.thenAmount),
          interval: v.thenInterval,
          intervalCount: Number(v.thenIntervalCount),
        }
      : null,
    taxed: Boolean(v.taxed),
    trialEnd: text(v.trialEnd),
    currentPeriodStart: text(v.currentPeriodStart),
    currentPeriodEnd: text(v.currentPeriodEnd),
    cancelAtPeriodEnd: Boolean(v.cancelAtPeriodEnd),
    cancelAt: text(v.cancelAt),
    canceledAt: text(v.canceledAt),
    endedAt: text(v.endedAt),
    actionUrl: text(v.actionUrl),
    createdAt: String(v.createdAt),
    holderPersonId: text(v.holderPersonId),
    change: v.changeId
      ? {
          id: String(v.changeId),
          kind: v.changeKind,
          state: v.changeState,
          toPlanId: text(v.changeToPlanId),
          toPlanTitle: text(v.changeToPlanTitle),
          toAmount: v.changeToAmount == null ? null : Number(v.changeToAmount),
          toInterval: v.changeToInterval ?? null,
          toIntervalCount: v.changeToIntervalCount == null ? null : Number(v.changeToIntervalCount),
          pauseFrom: text(v.pauseFrom),
          pauseUntil: text(v.pauseUntil),
          effectiveAt: text(v.changeEffectiveAt),
          requestedAt: String(v.changeRequestedAt),
          callOutcome: v.changeCallOutcome ?? null,
          actionUrl: text(v.changeActionUrl),
          endOutcome: v.changeEndOutcome ?? null,
        }
      : null,
    ...(staff
      ? {
          payerPersonId: text(v.payerPersonId),
          email: text(v.email),
          endReason: text(v.endReason),
          failingSince: text(v.failingSince),
        }
      : {}),
  });
}

const startDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "A day, YYYY-MM-DD")
  .optional()
  .describe(
    "Start on a later day than today, within the days the business allows (`startChoice` of the " +
      "quote): joining fees are taken now, and the first payment on that day",
  );

const joiningFeesSchema = z.array(
  z.object({
    id: z.string().describe("The fee's record"),
    name: z.string(),
    amount: z.number().describe("In minor units, tax included"),
  }),
);

export const subscriptionStart = defineOperation({
  name: "subscription.start",
  description:
    "Start a subscription to a plan (a record of an object sold every week, month or year), as a " +
    "signed-in customer, a guest (with an email address) or staff for someone. Opens the payment " +
    "provider's own page, which takes the card; the provider charges each period on its own " +
    "schedule, after the plan's free trial when it has one. A trial is one per person per plan, " +
    "and only for a signed-in customer (or staff with subscriptions:manage starting it for a " +
    "person): a guest is charged from the start, and `noTrial` says why no trial was given. " +
    "Starting again while the page you opened with a trial is still open gives that page. " +
    "A signed-in customer with a continuation offer (moving their subscription from another " +
    "platform) takes it with `offerId`: free until their paid-up date, then charged, with no " +
    "trial on top; with under 48 hours left it is charged at once. " +
    "Nobody starts one without the agreements the business needs for the plan (its terms, a " +
    "waiver): refused with rule agreements_due and the documents while any is due, a " +
    "continuation offer included (a guest passes their acceptances in `agreements`; a " +
    "signed-in customer agrees first; staff send a link or record paper). " +
    "The host prices it from the plan: no " +
    "price is sent, only which of the plan's prices (`priceId`) when it has several, kept as it " +
    "is now whatever happens to the plan later. Coming back to `returnUrl` changes nothing: the subscription exists once the " +
    "provider confirms it. Returns the page's address and what will be charged, in minor units.",
  input: z.object({
    plan: z.object({
      object: z.string().min(1).max(80).describe("The plan's object"),
      id: z.string().min(1).max(64).describe("The plan"),
    }),
    priceId: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe("The plan's price to join on; needed when the plan has several"),
    location: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe(
        "The home location of someone new here: whose price they pay. Kept as theirs. Refused " +
          "(rule home_location) when it is not the home location they have, which is the main " +
          "one for anybody who already holds something and never chose",
      ),
    returnUrl: z.string().min(1).max(2000).describe("Where the payer comes back to"),
    email: z
      .string()
      .trim()
      .max(320)
      .optional()
      .describe("The payer's email. Required unless the caller is a signed-in customer."),
    offerId: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe(
        "Take your continuation offer (subscription.offer.mine): free until its date, then " +
          "charged. A signed-in customer's own offer only.",
      ),
    holderPersonId: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe(
        "The Person who holds what it gives, when not the payer: a child whose parent pays. A " +
          "signed-in customer names a child linked to them; staff anyone. The payer is billed; " +
          "the trial and access are the holder's.",
      ),
    agreements: guestAcceptancesSchema.optional(),
    code: codeSchema
      .optional()
      .describe("A promo code: refused when it does not apply to this plan for this person"),
    anyway: anywaySchema.optional(),
    leaveOutFees: z
      .array(z.string().min(1).max(64))
      .max(MAX_JOINING_FEES)
      .optional()
      .describe("Staff only: joining fees not charged to this person, by id"),
    startsOn: startDay,
  }),
  output: z.object({
    subscriptionId: z.string(),
    url: z.string().describe("The provider's page"),
    amount: z.number(),
    currency: z.string(),
    interval: z.enum(["week", "month", "year"]),
    intervalCount: z.number().describe("Paid every this many of `interval`"),
    today: z
      .number()
      .describe("Paid on the provider's page now, joining fees with it, in minor units"),
    fees: joiningFeesSchema.describe(
      "Joining fees inside `today`, charged once; none for someone already on such a plan",
    ),
    committedUntil: z.string().nullable().describe("The contract's last moment, or null"),
    trialDays: z.number().nullable().describe("The free days given; null: charged from the start"),
    freeUntil: z
      .string()
      .nullable()
      .describe("Free until this moment (a continuation offer taken), then charged; else null"),
    startsOn: z.string().nullable().describe("The day it starts, when one was chosen"),
    noTrial: z
      .enum(NO_TRIAL_REASONS)
      .nullable()
      .describe(
        "Why the plan's trial was not given: sign_in (a guest: only a signed-in customer gets a " +
          "trial), used (one trial per person per plan, had already), permission (staff without " +
          "subscriptions:manage), held (another page with the trial is open for this person), " +
          "unconfirmed (the payment provider could not say whether an earlier page was " +
          "completed; try again later for the trial), continuation (this person has an open " +
          "continuation offer on this plan, or a subscription from one still running: no trial on " +
          "top of it). Null otherwise",
      ),
    waits: z
      .boolean()
      .describe(
        "Nothing is charged yet: their bookings are on hold, and the first payment starts once " +
          "that is over",
      ),
    expiresAt: z.string().nullable(),
  }),
  permission: "records:write",
  risk: "write",
  audiences: ["staff", "customer", "public"],
  // Per signed-in account (ADR 0940): each opens the payment provider's page. A guest names
  // nothing yet: counted per address at the flood level.
  publicLimit: { tier: "write", perCaller: {}, group: "subscription.start", guesses: "code" },
  // A holder is a parent's to name too, for a child linked to them (ADR 2231).
  staffInput: ["anyway", "leaveOutFees"],
  hostInternal: true,
  mcp: { expose: false },
  // What a visitor typed, drew and answered never reaches the audit log; nor a code (ADR 0699).
  redact: ["agreements", "code"],
  auditSummary: (output, input) => ({
    subscriptionId: output.subscriptionId,
    plan: input.plan,
    ...(input.priceId ? { priceId: input.priceId } : {}),
    amount: output.amount,
    ...(input.offerId ? { offerId: input.offerId, freeUntil: output.freeUntil } : {}),
    ...(input.holderPersonId ? { holderPersonId: input.holderPersonId } : {}),
    ...(input.leaveOutFees?.length ? { leaveOutFees: input.leaveOutFees } : {}),
  }),
  async handler(input, ctx) {
    return startSubscription(ctx, input);
  },
});

export const subscriptionStartInApp = defineOperation({
  name: "subscription.startInApp",
  description:
    "Start a plan from the phone app, as the signed-in customer: as subscription.start, whose terms " +
    "and price it answers, with the payment provider's page opened in the app's browser sheet. " +
    "Only a plan used in person; one used online is refused (rule online_only) and bought on the " +
    "website, and every one is while the business has paying in the app turned off. Coming back to " +
    "the app changes nothing: ask subscription.inAppState.",
  input: subscriptionStart.input.omit({
    returnUrl: true,
    email: true,
    agreements: true,
    anyway: true,
    leaveOutFees: true,
  }),
  output: subscriptionStart.output,
  permission: "records:write",
  risk: "write",
  audiences: ["customer"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  // Nor a code in the audit log (ADR 0699).
  redact: ["code"],
  auditSummary: (output, input) => ({
    subscriptionId: output.subscriptionId,
    plan: input.plan,
    ...(input.priceId ? { priceId: input.priceId } : {}),
    amount: output.amount,
    ...(input.holderPersonId ? { holderPersonId: input.holderPersonId } : {}),
  }),
  async handler(input, ctx) {
    await assertPaysInApp(ctx);
    await assertUsedInPerson(ctx, [input.plan]);
    return startSubscription(ctx, { ...input, returnUrl: RETURN_TO_APP, inApp: true });
  },
});

export const subscriptionInAppState = defineOperation({
  name: "subscription.inAppState",
  description:
    "How a plan the signed-in customer started in the phone app stands: `to_pay` (its page is still " +
    "open), `paying` (the payment provider has it and the host is waiting to hear), `paid` (the " +
    "plan is theirs) or `gone` (the page was closed for good). With `waits`, nothing is charged " +
    "until its holder can train (a health answer). Read-only.",
  input: z.object({ id: z.string().min(1).max(64).describe("subscriptionId, as the start gave") }),
  output: z.object({
    state: z.enum(IN_APP_STATES),
    waits: z.boolean().describe("The first payment starts when its holder can train"),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["customer"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    return startedInApp(ctx, input.id);
  },
});

const everySchema = z.object({
  interval: z.enum(["week", "month", "year"]),
  count: z.number(),
});

export const subscriptionQuote = defineOperation({
  name: "subscription.quote",
  description:
    "What a plan costs at one of its prices, before anyone pays: what is taken today, every " +
    "payment after it in order (the days before a shared payment day, the price, the last days " +
    "of a short price, the price it moves to), the contract's last day, and, for a plan paid " +
    "once upfront (`once`), when it ends. The same answer subscription.start keeps to. A " +
    "signed-in customer's own trial is counted; a guest has none. Read-only.",
  input: z.object({
    plan: z.object({
      object: z.string().min(1).max(80).describe("The plan's object"),
      id: z.string().min(1).max(64).describe("The plan"),
    }),
    priceId: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe("Which of the plan's prices; needed when it has several"),
    location: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe("The home location to price it at; left out, the caller's own, else the main one"),
    once: z.boolean().default(false).describe("The price is one paid once, upfront"),
    code: codeSchema.optional().describe("A promo code to try"),
    personId: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe(
        "Who would hold it, whose offers and trial are counted: for staff, anyone; for a " +
          "signed-in customer, a child on their account. Someone already on such a plan pays no " +
          "joining fee.",
      ),
    startsOn: startDay,
  }),
  output: z.object({
    planId: z.string(),
    planTitle: z.string(),
    priceId: z.string().nullable(),
    currency: z.string(),
    amount: z.number().describe("One payment, in minor units, tax included"),
    every: everySchema.nullable().describe("How often it is paid; null: once"),
    today: z.number().describe("Taken today, joining fees with it, in minor units"),
    fees: joiningFeesSchema.describe(
      "Joining fees inside `today`, charged once and never again while the person stays",
    ),
    trialDays: z.number().nullable(),
    freeUntil: when.describe("Free until then: nothing is taken today"),
    payments: z
      .array(
        z.object({
          amount: z.number(),
          from: z.string().describe("When the first of them is taken"),
          every: everySchema.nullable().describe("How often; null: one payment by itself"),
          times: z.number().nullable().describe("How many; null: until the customer leaves"),
        }),
      )
      .describe("Every payment, in the order they are taken"),
    committedUntil: when.describe("The contract's last moment; null with no contract"),
    movesAt: when.describe("When the price moves to the next one"),
    stopsAt: when.describe("It stops by itself with its contract, then"),
    leaving: z
      .object({
        notice: z
          .object({ unit: z.enum(["days", "weeks", "months", "payments"]), count: z.number() })
          .nullable(),
        early: z
          .object({
            how: z.enum(["staff", "free", "amount", "share"]),
            amount: z.number().optional(),
            percent: z.number().optional(),
          })
          .nullable()
          .describe("What leaving before the contract ends takes"),
        reasons: z.array(z.string()).describe("What makes leaving free, with proof"),
        payments: z.number().nullable().describe("Payments the contract comes to"),
      })
      .nullable()
      .describe("What leaving takes for somebody who joins now, kept as it is when they join"),
    startChoice: z
      .object({ from: z.string(), to: z.string() })
      .nullable()
      .describe("The first and last later day they may start on; null: it starts today"),
    startsOn: z.string().nullable().describe("The day it starts, when one was chosen"),
    endsAt: when.describe("When a plan paid once ends by itself"),
    offer: z
      .object({
        title: z.string().describe("The offer, or the price for some people"),
        usual: z.number().describe("One payment without it, in minor units"),
        gift: z.string().nullable().describe("Something given free with it"),
        standing: z
          .object({
            until: when.describe("The last day of the proof it stands on; null: no day is known"),
            after: z.object({ amount: z.number(), every: everySchema }),
          })
          .nullable()
          .describe("Theirs only while something stays true; what is paid once it does not"),
      })
      .nullable()
      .describe("What makes this cheaper than the usual price; null: nothing does"),
    code: z
      .enum(["applied", "better_offer", "not_valid"])
      .nullable()
      .describe("What came of the code: it applies, a better offer already does, or it does not"),
  }),
  permission: "records:read",
  risk: "read",
  // Opened with subscription.start (a reviewed change, ADR 0402; ADR 2111): what a price comes to,
  // only for a price the caller may buy.
  audiences: ["staff", "customer", "public"],
  publicLimit: { tier: "read", perCaller: {}, group: "subscription.quote", guesses: "code" },
  hostInternal: true,
  redact: ["code"],
  mcp: { idempotent: true },
  async handler(input, ctx) {
    return quotePlan(ctx, input);
  },
});

export const subscriptionMoveSweep = defineOperation({
  name: "subscription.moveSweep",
  description:
    "The host's minute step for prices that move by themselves: asks the payment provider for " +
    "the last days of a short price and then for the price agreed to follow it, as each day " +
    "comes. Bounded; nothing when nothing is due. The host's own cron only.",
  input: z.object({}),
  output: z.object({ asked: z.number() }),
  permission: "subscriptions:manage",
  risk: "write",
  actors: ["automation"],
  // The host keeping what the member agreed to when they joined: never queued under a floor.
  hostStep: true,
  mcp: { expose: false },
  async handler(_input, ctx) {
    if (ctx.origin.surface !== "system") {
      throw new ForbiddenError("Only the host's own cron moves a price");
    }
    return sweepMoves(ctx);
  },
});

export const subscriptionDealSweep = defineOperation({
  name: "subscription.dealSweep",
  description:
    "The host's daily look at what a membership's price stands on: ends proof whose last day has " +
    "passed, tells people four weeks before theirs ends, and works out the next payment of each " +
    "membership on a price or an offer that can stop being theirs. Bounded; nothing when nothing " +
    "is due. The host's own cron only.",
  input: z.object({}),
  output: z.object({
    ended: z.number().describe("Proofs ended"),
    told: z.number().describe("People told theirs ends soon"),
    looked: z.number().describe("Memberships looked at"),
    changed: z.number().describe("Memberships whose next payment changed"),
  }),
  permission: "subscriptions:manage",
  risk: "write",
  actors: ["automation"],
  hostStep: true,
  mcp: { expose: false },
  async handler(_input, ctx) {
    if (ctx.origin.surface !== "system") {
      throw new ForbiddenError("Only the host's own cron works out what a price stands on");
    }
    return { ...(await sweepProofs(ctx)), ...(await sweepDeals(ctx)) };
  },
});

export const subscriptionGet = defineOperation({
  name: "subscription.get",
  description:
    "Get one subscription: its plan, price per period, state (trial, active, past due, ended…), " +
    "the current period and whether it ends when that period does. A signed-in customer gets " +
    "the subscriptions they pay for only; anyone else's is not found. Read-only.",
  input: z.object({ id: subscriptionId }),
  output: subscriptionSchema,
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  mcp: { idempotent: true },
  async handler(input, ctx) {
    return fromRecord(await ctx.records.get("subscription", input.id), isStaff(ctx));
  },
});

export const subscriptionList = defineOperation({
  name: "subscription.list",
  description:
    "A page of subscriptions, newest first unless sorted otherwise. Filter on state, planObject, " +
    "planId, payerPersonId, holderPersonId, cancelAtPeriodEnd, currentPeriodEnd, failingSince, " +
    "changeKind, changeState, pauseUntil. Each shows its plan change or pause (`change`). A " +
    "signed-in customer sees the ones they pay for only. Pass nextCursor back as cursor for the " +
    "next page. Read-only.",
  input: z.object({
    filter: filterSchema.optional(),
    sort: sortSchema.optional(),
    cursor: z.string().max(1000).optional(),
    limit: z.number().int().min(1).max(LIST_MAX_LIMIT).default(50),
  }),
  output: z.object({ items: z.array(subscriptionSchema), nextCursor: z.string().nullable() }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const page = await ctx.records.list("subscription", input);
    const staff = isStaff(ctx);
    return {
      items: page.items.map((record) => fromRecord(record, staff)),
      nextCursor: page.nextCursor,
    };
  },
});

const changeOutput = z.object({
  id: z.string(),
  asked: z
    .enum(["sent", "pending", "unknown"])
    .nullable()
    .describe(
      "Whether the payment provider was asked: sent, waiting for approval, or no clear answer (it may have been sent); null: there was nothing to ask. A refusal is an error and changes nothing",
    ),
  requested: z
    .literal(true)
    .describe("Asked of the provider; the subscription shows it once the provider confirms"),
});

/** What came of asking for a last day. The host keeps asking for it, so a refusal is no error. */
const askedOfProvider = z
  .enum(["sent", "pending", "unknown", "refused"])
  .nullable()
  .describe(
    "Whether the payment provider has the last day: sent; pending: it waits for approval; " +
      "refused, or unknown (no clear answer): the host asks again every hour; null: not asked yet",
  );

const lastDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "A day, YYYY-MM-DD")
  .describe("The last day, in the business's calendar");

export const subscriptionCancel = defineOperation({
  name: "subscription.cancel",
  description:
    "Leave a subscription. The host works out the last day: when what is paid (or the trial) runs " +
    "out, or after the notice agreed to at joining; until then it carries on and is charged as " +
    "usual, the last payment only for the days used. Leaving inside a contract may cost what was " +
    "agreed (`subscription.leaving` says the last day, every payment to come and the fee first). A " +
    "signed-in customer cancels their own, whatever the business has set: when only staff can end " +
    "the contract, or for a reason that makes it free (`freeReason`, with a photo as `proof`), it " +
    "is sent to staff as a request and nothing is charged for leaving meanwhile. Staff cancel any, " +
    "with subscriptions:manage: on a day they choose (`endsOn`), without the fee (`leaveOutFee`), " +
    "or at once (`now`), when nothing more is charged and nothing refunded. Ending one that is " +
    "paused ends the pause. Bookings it pays for after the last day are cancelled. It can be undone " +
    "until the last day (subscription.resume). Asked of the payment provider: the subscription " +
    "shows it once the provider confirms. A person decides, not an AI assistant.",
  input: z.object({
    id: subscriptionId,
    reason: z.string().trim().min(1).max(500).optional().describe("Why, in the person's words"),
    how: z
      .enum(["notice", "contract"])
      .optional()
      .describe("notice (the default): after the notice; contract: when the contract ends, no fee"),
    freeReason: z
      .string()
      .trim()
      .min(1)
      .max(60)
      .optional()
      .describe("One of the plan's reasons that make leaving free"),
    proof: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe("The private file that proves it, from photo.upload"),
    seen: z
      .object({ lastDay, total: z.number().int().min(0) })
      .optional()
      .describe("What the person was shown: refused when it is no longer what it comes to"),
    now: z
      .boolean()
      .default(false)
      .describe("Staff only: end it now instead of when its period ends"),
    endsOn: lastDay
      .optional()
      .describe("Staff only: the last day, on or after the paid period's end"),
    leaveOutFee: z.boolean().optional().describe("Staff only: no leaving fee for this person"),
  }),
  output: z.object({
    id: z.string(),
    requested: z
      .literal(true)
      .describe("Asked of the provider; the subscription shows it once the provider confirms"),
    state: z
      .enum(["asked", "leaving", "ended"])
      .optional()
      .describe("asked: staff answer first; leaving: it ends on lastDay; ended: at once"),
    lastDay: lastDay.nullable().optional(),
    fee: z.number().optional().describe("The leaving fee, in minor units"),
    asked: askedOfProvider,
  }),
  permission: "subscriptions:manage",
  risk: "write",
  audiences: ["staff", "customer"],
  // Ending it at once, on a chosen day or without the fee is staff's: not in the customer's
  // contract, refused from a customer.
  staffInput: ["now", "endsOn", "leaveOutFee"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  auditSummary: (output, input) => ({
    subscriptionId: output.id,
    state: output.state,
    lastDay: output.lastDay,
    fee: output.fee,
    ...(input.how ? { how: input.how } : {}),
    ...(input.now ? { now: true } : {}),
    ...(input.leaveOutFee ? { leaveOutFee: true } : {}),
  }),
  // Why somebody leaves is read by whoever manages subscriptions, not from the audit log.
  auditRedact: ["reason", "freeReason"],
  async handler(input, ctx) {
    const row = await subscriptionForChange(ctx, input.id);
    // A cooling off under way is refused by both (ADR 0647, subscriptions/subscriptions.ts).
    if (input.now) {
      const asked = await cancelNow(ctx, row, input.reason ?? "Cancelled by the payer");
      return { id: row.id, requested: true as const, state: "ended" as const, asked };
    }
    const left = await leave(ctx, row, { ...input, why: input.reason });
    return afterCommit(async () => {
      const { id, requested, state, lastDay: last, fee, asked } = await runAfterCommit(left);
      return { id, requested, state, lastDay: last, fee, asked };
    });
  },
});

const comingPayment = z.object({
  at: z.string().describe("When it is taken"),
  amount: z.number(),
  part: z.boolean().describe("Only a part of a period: the days up to the last one"),
});

const leavingSchema = z.object({
  id: z.string(),
  terms: z
    .object({
      notice: z
        .object({ unit: z.enum(["days", "weeks", "months", "payments"]), count: z.number() })
        .nullable(),
      early: z
        .object({
          how: z.enum(["staff", "free", "amount", "share"]),
          amount: z.number().optional().describe("Minor units, or what is left if that is less"),
          percent: z.number().optional().describe("Of what is left to pay"),
        })
        .nullable()
        .describe("Leaving inside the contract; null: nothing is asked"),
      reasons: z.array(z.string()).describe("What makes it free, with proof"),
    })
    .nullable()
    .describe("What they agreed to when they joined, whatever the plan says now"),
  committedUntil: when.describe(
    "The contract's last moment; null when it is over or there is none",
  ),
  stopsAt: when.describe("It stops by itself then"),
  startsAt: when.describe("It starts then: nothing is given or taken before"),
  left: z
    .object({ payments: z.number(), of: z.number().nullable() })
    .nullable()
    .describe("Payments left on the contract, and how many it had"),
  options: z
    .array(
      z.object({
        how: z.enum(["notice", "contract"]),
        lastDay,
        endsAt: z.string(),
        payments: z.array(comingPayment),
        fee: z.number(),
        total: z.number().describe("Everything still to pay, `charges` with it"),
        needsStaff: z.boolean().describe("Sent to staff as a request"),
        bookings: z
          .array(z.object({ title: z.string(), startsAt: z.string() }))
          .optional()
          .describe("Bookings after the last day, which are cancelled. Only when one id is asked"),
      }),
    )
    .describe("The ways to leave now; none when it is over or leaving already"),
  charges: z
    .array(z.object({ title: z.string(), amount: z.number() }))
    .describe("Amounts already waiting for the next payment"),
  endsPause: z.boolean().describe("It is paused: leaving ends the pause, and payments start again"),
  leaving: z
    .object({
      id: z.string(),
      state: z.enum(["asked", "leaving"]),
      how: z.enum(["notice", "contract", "date", "stops"]),
      askedAt: z.string(),
      lastDay: lastDay.nullable(),
      fee: z.number(),
      freeReason: z.string().nullable().describe("As why"),
      payments: z.array(comingPayment),
      stayingCosts: z
        .number()
        .describe("Taken at once on staying: the rest of a last period already cut short"),
      why: z
        .string()
        .nullable()
        .describe("Null for staff without subscriptions:manage, whatever was said"),
      proof: z.string().nullable().describe("As why. The private file; open it with photo.open"),
      asked: askedOfProvider,
    })
    .nullable()
    .describe("Leaving, or waiting for staff's answer"),
  answered: z
    .object({ at: z.string(), answer: z.string().nullable() })
    .nullable()
    .describe("The last request staff said no to, while nothing has been asked since"),
});
export type SubscriptionLeaving = z.infer<typeof leavingSchema>;

export const subscriptionLeaving = defineOperation({
  name: "subscription.leaving",
  description:
    "What leaving a subscription takes, before anybody asks: the notice and fee agreed to at " +
    "joining, the last day if they left today, every payment until then by date, the leaving fee, " +
    "the reasons that make it free and the bookings that would be cancelled; and for somebody " +
    "already leaving, their last day and what is still to pay. A signed-in customer reads their " +
    "own. Why they leave, their proof and staff's answer are for staff with subscriptions:manage. " +
    "Read-only.",
  input: z.object({ ids: z.array(subscriptionId).min(1).max(20) }),
  output: z.object({ items: z.array(leavingSchema) }),
  permission: "records:read",
  risk: "read",
  // Opened with subscription.cancel (a reviewed change, ADR 0402; ADR 2212): what a member's own
  // plan comes to if they leave.
  audiences: ["staff", "customer"],
  hostInternal: true,
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const ids = [...new Set(input.ids)];
    const items: SubscriptionLeaving[] = [];
    for (const id of ids) {
      items.push(await leavingAnswer(ctx, await subscriptionForChange(ctx, id), ids.length === 1));
    }
    return { items };
  },
});

export const subscriptionLeavingRequests = defineOperation({
  name: "subscription.leavingRequests",
  description:
    "The people waiting for an answer about leaving: the plan, the reason they gave and its proof, " +
    "what leaving would have cost, and their last day if you say yes. Read-only.",
  input: z.object({}),
  output: z.object({
    items: z.array(
      z.object({
        id: z.string().describe("The request, for subscription.leavingAnswer"),
        subscriptionId: z.string(),
        personId: z.string().nullable(),
        personName: z.string().nullable(),
        planTitle: z.string(),
        currency: z.string(),
        askedAt: z.string(),
        freeReason: z.string().nullable(),
        why: z.string().nullable(),
        proof: z.string().nullable().describe("The private file; open it with photo.open"),
        lastDay: lastDay.nullable().describe("If you say yes"),
        fee: z.number().describe("What leaving would cost without a reason"),
      }),
    ),
  }),
  permission: "subscriptions:manage",
  risk: "read",
  audiences: ["staff"],
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    return { items: await leavingRequests(ctx) };
  },
});

export const subscriptionLeavingAnswer = defineOperation({
  name: "subscription.leavingAnswer",
  description:
    "Say yes or no to somebody who asked to leave (subscription.leavingRequests). Yes: it ends " +
    "after the notice, counted from the day they asked, or on a day you choose (`endsOn`), with no " +
    "leaving fee. No: their subscription carries on, and they read your `answer`. They are emailed " +
    "either way. A person decides, not an AI assistant.",
  input: z.object({
    id: z.string().min(1).max(64).describe("The request (sbl_…)"),
    allow: z.boolean(),
    endsOn: lastDay.optional(),
    answer: z.string().trim().min(1).max(500).optional().describe("What they are told"),
  }),
  output: z.object({
    id: z.string(),
    state: z.enum(["leaving", "declined"]),
    lastDay: lastDay.nullable(),
    asked: askedOfProvider,
  }),
  permission: "subscriptions:manage",
  risk: "write",
  audiences: ["staff"],
  actors: ["human"],
  mcp: { expose: false },
  auditRedact: ["answer"],
  async handler(input, ctx) {
    return answerLeaving(ctx, input);
  },
});

export const subscriptionLeavingSweep = defineOperation({
  name: "subscription.leavingSweep",
  description:
    "The host's step for people who are leaving: asks the payment provider again for a last day it " +
    "has not shown, puts a leaving fee on the last payment, ends plans that stop with their " +
    "contract, and tells people their contract is about to end. Bounded; nothing when nothing is " +
    "due. The host's own cron only.",
  input: z.object({}),
  output: z.object({ asked: z.number(), fees: z.number(), told: z.number() }),
  permission: "subscriptions:manage",
  risk: "write",
  actors: ["automation"],
  // The host keeping what the person agreed to: never queued under a floor.
  hostStep: true,
  mcp: { expose: false },
  async handler(_input, ctx) {
    if (ctx.origin.surface !== "system") {
      throw new ForbiddenError("Only the host's own cron does this");
    }
    return sweepLeaving(ctx);
  },
});

export const subscriptionResume = defineOperation({
  name: "subscription.resume",
  description:
    "Keep a subscription going that somebody is leaving, before its last day, or take back a " +
    "request to leave: payments carry on as they were. Staying in a last period that was cut short " +
    "takes the rest of that period at once; a leaving fee not taken yet is not charged. A signed-in customer resumes their own; staff " +
    "any, with the subscriptions:manage permission. An end date set at the provider another way " +
    "is refused: staff change it there. One ending because its holder gets too old for the plan " +
    "carries on when staff resume it; a customer chooses another plan instead " +
    "(me.family.tooOldAnswer). Asked of the payment provider: the subscription shows it " +
    "once the provider confirms. " +
    "A person decides, not an AI assistant.",
  input: z.object({ id: subscriptionId }),
  output: changeOutput,
  permission: "subscriptions:manage",
  risk: "write",
  audiences: ["staff", "customer"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const row = await subscriptionForChange(ctx, input.id);
    // Set to end for a birthday too old for the plan (ADR 2233): staff keep it, others choose.
    const keep = await resumeTooOld(ctx, row);
    const asked = await resumeSubscription(ctx, row);
    await keep?.(asked === "sent");
    return { id: row.id, asked, requested: true as const };
  },
});

export const subscriptionPortal = defineOperation({
  name: "subscription.portal",
  description:
    "Open the payment provider's customer portal for the signed-in customer: the card they pay " +
    "with, their billing details and past invoices. Cancelling and plan changes are not there " +
    "(subscription.cancel). The address is short-lived and opens in its own page, never a frame.",
  input: z.object({
    returnUrl: z.string().min(1).max(2000).describe("Where the portal's back link goes"),
  }),
  output: z.object({ url: z.string() }),
  permission: "records:read",
  risk: "read",
  audiences: ["customer"],
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    return { url: await openPortal(ctx, input.returnUrl) };
  },
});

export const subscriptionChange = defineOperation({
  name: "subscription.change",
  description:
    "Move a subscription to another plan of the same kind (a membership from 3 a week to " +
    "unlimited). A dearer plan is an upgrade: it takes effect now, and the payment provider " +
    "charges the rest of the current period at once, prorated; the new plan applies only once " +
    "that charge is paid, so nothing is given that was not paid for. A cheaper (or same-priced) " +
    "plan, or one paid at another time (monthly instead of every 2 weeks), is a downgrade: nothing is refunded or prorated, the customer keeps the current plan until " +
    "its period ends, and the new price is charged from the next period. What the subscription " +
    "grants (a membership's classes) follows the plan when it takes effect. Only an active " +
    "subscription not set to end, with no other change waiting. A signed-in customer changes " +
    "their own, to a plan on sale; staff any, with subscriptions:manage. Asked of the payment " +
    "provider: the subscription shows the change once the provider confirms it. " +
    "A person decides, not an AI assistant.",
  input: z.object({
    id: subscriptionId,
    planId: z.string().min(1).max(64).describe("The plan to move to (a record of the same object)"),
    priceId: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe("Which of that plan's prices; needed when it has several"),
    reason: z.string().trim().min(1).max(500).default("Changed by the payer").describe("Why"),
    anyway: anywaySchema.optional(),
  }),
  output: z.object({
    id: z.string(),
    changeId: z.string(),
    kind: z.enum(["upgrade", "downgrade"]),
    effectiveAt: z
      .string()
      .nullable()
      .describe("When a downgrade takes effect (the period's end); null for an upgrade: once paid"),
    amount: z.number().describe("The new plan's price per period, minor units, tax included"),
    interval: z.enum(["week", "month", "year"]),
    intervalCount: z.number(),
    currency: z.string(),
    asked: z
      .enum(["sent", "pending", "unknown", "not_needed"])
      .describe(
        "sent: the provider was asked; unknown: it may or may not have been (its next event " +
          "decides); not_needed: the same price, nothing to ask",
      ),
    requested: z.literal(true),
  }),
  permission: "subscriptions:manage",
  risk: "write",
  // Opened to customers (a reviewed change, ADR 0402; ADR 0530): a member changes their own plan
  // on the web (decision 5), through the host's rules (the plan priced by the host, one change at
  // a time, an upgrade applied only once paid).
  audiences: ["staff", "customer"],
  staffInput: ["anyway"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  auditSummary: (output, input) => ({
    subscriptionId: output.id,
    changeId: output.changeId,
    planId: input.planId,
    kind: output.kind,
    amount: output.amount,
  }),
  async handler(input, ctx) {
    const row = await subscriptionForChange(ctx, input.id);
    return requestPlanChange(ctx, row, {
      planId: input.planId,
      priceId: input.priceId,
      reason: input.reason,
      anyway: input.anyway,
    });
  },
});

export const subscriptionPause = defineOperation({
  name: "subscription.pause",
  description:
    "Pause a subscription for a set time (a membership frozen for an injury or travel): from now " +
    "or a later moment until a moment, within the plan's shortest and longest pause. While it is " +
    "paused the payment provider charges nothing, and what the subscription gives stops (no " +
    "classes, no access); on the end date the provider resumes it and charges a new period, less " +
    "the unused time of the period it was paused in. Only an active subscription not set to end, " +
    "past its first shared payment day when it has one, on a plan that allows pauses, with no other change waiting. Staff only, with " +
    "subscriptions:manage; a customer asks staff. Asked of the payment provider: the subscription " +
    "shows it paused once the provider confirms. A person decides, not an AI assistant.",
  input: z.object({
    id: subscriptionId,
    from: z
      .string()
      .max(40)
      .optional()
      .describe("When the pause starts (ISO 8601, later than now); left out: now"),
    until: z.string().min(1).max(40).describe("When it ends and charging starts again (ISO 8601)"),
    reason: z.string().trim().min(1).max(500).describe("Why (an injury, travel)"),
  }),
  output: z.object({
    id: z.string(),
    changeId: z.string(),
    from: z.string().nullable(),
    until: z.string(),
    asked: z.enum(["sent", "pending", "unknown"]),
    requested: z.literal(true),
  }),
  permission: "subscriptions:manage",
  risk: "write",
  audiences: ["staff"],
  actors: ["human"],
  mcp: { expose: false },
  auditSummary: (output) => ({
    subscriptionId: output.id,
    changeId: output.changeId,
    from: output.from,
    until: output.until,
  }),
  async handler(input, ctx) {
    const row = await subscriptionForChange(ctx, input.id);
    return requestPause(ctx, row, input);
  },
});

export const subscriptionUnpause = defineOperation({
  name: "subscription.unpause",
  description:
    "End a subscription's pause now, before its date: the payment provider resumes it and charges " +
    "a new period from today, and what it gives starts again once the provider confirms. Or " +
    "withdraw a pause asked for later that has not started. Refused while a suspension stops " +
    "their payments. Staff only, with " +
    "subscriptions:manage. A person decides, not an AI assistant.",
  input: z.object({
    id: subscriptionId,
    reason: z.string().trim().min(1).max(500).default("Back early").describe("Why"),
  }),
  output: z.object({
    id: z.string(),
    asked: z
      .enum(["sent", "pending", "unknown"])
      .describe(
        "unknown: it may or may not have reached the provider; ask again if it stays paused",
      ),
    requested: z.literal(true),
  }),
  permission: "subscriptions:manage",
  risk: "write",
  audiences: ["staff"],
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const row = await subscriptionForChange(ctx, input.id);
    const holder = row.holder_person_id;
    if (holder && (await standing(ctx.db, holder, ctx.now))) {
      throw new ConflictError(
        "They are suspended, which stops these payments. End the suspension on their page first.",
        { subscription: row.id, rule: "suspended" },
      );
    }
    return requestUnpause(ctx, row, input.reason);
  },
});

export const subscriptionChangeWithdraw = defineOperation({
  name: "subscription.change.withdraw",
  description:
    "Withdraw a subscription's plan change that has not taken effect: one stuck waiting for the " +
    "payment provider, one whose outcome is unknown, or a downgrade waiting for its period (undo " +
    "it). A downgrade the provider may already show is put back there: the old price from the next " +
    "invoice, nothing prorated. An upgrade's pending charge is voided at the provider, so it can no " +
    "longer be paid (with nothing pending there, it was voided or expired already). The change " +
    "closes only once the provider is asked; refused or unknown, it stays open and is asked again. " +
    "A pause is ended with subscription.unpause. Staff only, with " +
    "subscriptions:manage. A person decides, not an AI assistant.",
  input: z.object({
    id: subscriptionId,
    reason: z.string().trim().min(1).max(500).describe("Why"),
  }),
  output: z.object({
    id: z.string(),
    changeId: z.string(),
    asked: z.enum(["sent", "pending", "unknown", "not_needed"]),
  }),
  permission: "subscriptions:manage",
  risk: "write",
  audiences: ["staff"],
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const row = await subscriptionForChange(ctx, input.id);
    return withdrawPlanChange(ctx, row, input.reason);
  },
});

const coolOffSchema = z
  .object({
    state: z
      .enum(["asked", "ended", "lapsed"])
      .describe(
        "asked: open until its deadline (any end of the subscription by then is its end); " +
          "ended: it ended (or staff finished it) and its refunds are owed; lapsed: its deadline " +
          "passed (or its waiting cancel was turned down, or the end was not its): nothing owed as " +
          "cooled off, and the ordinary cancel works again",
      ),
    asked: z
      .enum(["sent", "pending", "unknown", "refused"])
      .nullable()
      .describe("What came of the latest ask of the provider"),
    askedBy: z.enum(["payer", "staff"]),
    askedAt: z.string(),
    deadline: z.string().describe("Open until then: the ask plus the approval expiry (7 days)"),
    endedAt: when,
    finished: z.boolean().describe("Staff finished a lapsed one"),
    finishing: z
      .enum(["asked", "sent", "pending", "unknown", "stuck"])
      .nullable()
      .describe(
        "Staff asked to finish a lapsed one, not yet confirmed: asked or unknown (the host asks " +
          "the provider again), sent (waiting for the provider's end), pending (waiting for a " +
          "person at the payments gatekeeper), stuck (it could not be done; admins were told)",
      ),
    waiting: z
      .boolean()
      .describe(
        "A cancel of it waits for a person at the payments gatekeeper: nobody may ask again " +
          "until it is approved or turned down",
      ),
    lapsedBecause: z.enum(["deadline", "action", "end_time", "used"]).nullable(),
    askAgain: z
      .boolean()
      .describe(
        "The caller may ask the provider again now (the customer inside the period, staff before " +
          "the deadline), or (staff) finish a lapsed one",
      ),
    open: z.boolean().describe("Open, before its deadline: the ordinary cancel waits"),
    staffTold: z.boolean().describe("Admins were told it is stuck or lapsed"),
    paid: z
      .number()
      .describe(
        "What it owes (or would, if it ended now): paid on or before the end of the period, plus paid after the ask and by the end, in minor units",
      ),
    refunded: z.number().describe("What has been refunded of that so far, in minor units"),
    refunds: z
      .enum(["waiting", "refunded", "held"])
      .nullable()
      .describe(
        "Once ended: waiting (each refund waits for a person who may refund), refunded, or held " +
          "(a refund was not approved or could not be asked: staff refund it from the order)",
      ),
  })
  .nullable();

const coolingOffStatusSchema = z.object({
  subscriptionId: z.string(),
  offered: z.boolean().describe("The payer may end it now for a full refund (cooling off)"),
  why: z
    .enum(NOT_OFFERED)
    .nullable()
    .describe(
      "Why not: not_covered (the plan has no cooling off), off (the business set none), " +
        "continuation (not started here as a new one), ended, window_passed, used (once per " +
        "person), nothing_paid (a free trial: an ordinary cancel ends it at no charge)",
    ),
  days: z.number().describe("The cooling-off days that apply; 0 when none"),
  until: z
    .string()
    .nullable()
    .describe("The last day of the window (YYYY-MM-DD, the business's time zone)"),
  endsAt: when.describe("The moment the window closes"),
  refund: z
    .number()
    .describe("What a cooling off asked now owes back, not yet refunded, in minor units"),
  kept: z.number().describe("Joining fees the business keeps, in minor units: not given back"),
  currency: z.string(),
  coolOff: coolOffSchema.describe("A cooling off asked for, and how far it has got"),
});

export const subscriptionCoolingOff = defineOperation({
  name: "subscription.coolingOff",
  description:
    "Whether each subscription may be ended in its cooling-off period for a full refund: the " +
    "business's setting (whole days, 0 off), counted from when the payment provider confirmed " +
    "it to the end of the last day in the business's time zone, for a membership started as new " +
    "only (not a pass, not one moved over with a continuation offer), once per person. Also " +
    "says how far a cooling off asked for has got and where its refunds are. The host decides; " +
    "an app shows the button only when `offered`. A signed-in customer asks about the " +
    "subscriptions they pay for only; another's is not found. Read-only.",
  input: z.object({
    ids: z.array(subscriptionId).min(1).max(20).describe("Up to 20 subscriptions"),
  }),
  output: z.object({ items: z.array(coolingOffStatusSchema) }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  hostInternal: true,
  mcp: { idempotent: true },
  async handler(input, ctx) {
    return { items: await coolingOffFor(ctx, input.ids) };
  },
});

export const subscriptionPaymentsList = defineOperation({
  name: "subscription.payments",
  description:
    "One subscription's payments, newest first: each paid period with when the host recorded " +
    "it paid, what was paid and what of it was refunded since, in minor units. While " +
    "a payment is failing (past due), `failing` says since when, the period's price that is " +
    "owed and when what the subscription gives stops if it stays unpaid; null otherwise. The " +
    "provider retries on its own schedule: its next try and the card are not the host's. A " +
    "signed-in customer asks about a subscription they pay for only; another's is not found. " +
    "Read-only.",
  input: z.object({
    id: subscriptionId,
    limit: z.number().int().min(1).max(50).default(12).describe("How many, newest first"),
  }),
  output: z.object({
    payments: z.array(
      z.object({
        orderId: z.string().describe("The order written for the paid period"),
        paidAt: z.string(),
        amount: z.number().describe("What was paid, in the currency's minor unit"),
        refunded: z.number().describe("What of it was refunded since, in minor units"),
        currency: z.string(),
        periodStart: when,
        periodEnd: when,
      }),
    ),
    failing: z
      .object({
        since: z.string().describe("When the payment first failed"),
        accessUntil: z
          .string()
          .describe("When what the subscription gives stops if it is still unpaid"),
        amount: z.number().describe("One period's price, in the currency's minor unit"),
        currency: z.string(),
      })
      .nullable(),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  hostInternal: true,
  mcp: { idempotent: true },
  async handler(input, ctx) {
    return subscriptionPayments(ctx, input.id, input.limit);
  },
});

export const subscriptionCoolOff = defineOperation({
  name: "subscription.coolOff",
  description:
    "End a subscription in its cooling-off period, for a full refund of what was paid in it " +
    "(subscription.coolingOff says whether it may be, and what it owes). Ended at the payment " +
    "provider now: nothing more is charged, and what it gives stops once the provider confirms. " +
    "Then each order paid up to the end of the period, and between the ask and the end, is owed " +
    "back in full, whatever was used; each waits for a person with orders:refund to approve it. " +
    "The bookings ahead the membership paid for are cancelled as the business's. Refused for a " +
    "plan with no cooling off, a membership moved over with a continuation offer, a customer who " +
    "has cooled off before, while nothing has been paid (a free trial: cancel instead), and " +
    "after the period unless one was asked in it. An ask inside the period opens it for 7 days; " +
    "any end in that time is the cooling off's, and at its deadline it lapses (the ordinary " +
    "cancel works again). A signed-in customer ends their own (the one they pay for, a child's " +
    "included) and asks again only inside the period; staff any, with subscriptions:manage, ask " +
    "again until the deadline, and finish a lapsed one (only what was paid in the period is " +
    "owed, once the provider confirms the membership ended). Each ask reads the provider first " +
    "and is a new request to it; nothing is done twice. Refused while a cancel of it waits for " +
    "a person at the payments gatekeeper. A person decides, never an AI assistant.",
  input: z.object({ id: subscriptionId }),
  output: z.object({
    id: z.string(),
    state: z
      .enum(["asked", "ended", "lapsed"])
      .describe(
        "asked: open; ended: it ended (or was finished) and its refunds are owed; lapsed: staff " +
          "asked to finish it and the provider has not confirmed the end yet",
      ),
    asked: z
      .enum(["sent", "pending", "unknown"])
      .nullable()
      .describe(
        "sent: the provider was asked to end it; pending: it waits for a person at the payments " +
          "gatekeeper; unknown: it may or may not have reached it (its next event decides; staff " +
          "are told)",
      ),
    refund: z.number().describe("Paid and not refunded so far, in minor units: owed back"),
    currency: z.string(),
  }),
  permission: "subscriptions:manage",
  risk: "write",
  audiences: ["staff", "customer"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  auditSummary: (output) => ({
    subscriptionId: output.id,
    state: output.state,
    asked: output.asked,
    refund: output.refund,
  }),
  async handler(input, ctx) {
    return coolOff(ctx, input.id);
  },
});

export const subscriptionCoolOffSweep = defineOperation({
  name: "subscription.coolOffSweep",
  description:
    "The host's minute step for cooling offs: one whose call to the payment provider was lost " +
    "or never made is resolved from the provider's read or asked again (the same ask) until its " +
    "deadline; at the deadline, or once its latest waiting cancel is rejected or expires with " +
    "none still waiting, or once its holder has used theirs on another, an open one lapses " +
    "(every waiting cancel rejected, admins told once); staff's finish of a lapsed one is asked " +
    "again, waited for, or marked stuck with admins told; then the summary emails. Bounded; " +
    "nothing when nothing is due. The host's own cron only.",
  input: z.object({}),
  output: z.object({
    resolved: z.number(),
    asked: z.number(),
    told: z.number(),
    unread: z.number(),
    lapsed: z.number(),
    mailed: z.number(),
  }),
  permission: "subscriptions:manage",
  risk: "write",
  actors: ["automation"],
  // The host finishing what a person asked in time: never queued under a floor.
  hostStep: true,
  mcp: { expose: false },
  async handler(_input, ctx) {
    if (ctx.origin.surface !== "system") {
      throw new ForbiddenError("Only the host's own cron sweeps cooling offs");
    }
    return afterCommit(() => sweepCoolOffs(ctx));
  },
});

export const subscriptionCoolOffRelease = defineOperation({
  name: "subscription.coolOffRelease",
  description:
    "The host's follow-up for a membership ended in its cooling-off period: cancels the next " +
    "bookings ahead it paid for, as the business's, until none is left. The host's own cron only.",
  input: z.object({ id: subscriptionId }),
  output: z.object({ released: z.number(), left: z.boolean() }),
  permission: "subscriptions:manage",
  risk: "write",
  actors: ["automation"],
  // The host carrying out what a person asked in time: never queued under a floor.
  hostStep: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    if (ctx.origin.surface !== "system") {
      throw new ForbiddenError(
        "Only the host's own cron releases a cooled-off membership's bookings",
      );
    }
    return releaseFollowUp(ctx, input.id);
  },
});

export const subscriptionOperations = [
  subscriptionStart,
  subscriptionStartInApp,
  subscriptionInAppState,
  subscriptionQuote,
  subscriptionMoveSweep,
  subscriptionDealSweep,
  subscriptionGet,
  subscriptionList,
  subscriptionCancel,
  subscriptionLeaving,
  subscriptionLeavingRequests,
  subscriptionLeavingAnswer,
  subscriptionLeavingSweep,
  subscriptionResume,
  subscriptionPortal,
  subscriptionChange,
  subscriptionPause,
  subscriptionUnpause,
  subscriptionChangeWithdraw,
  subscriptionCoolingOff,
  subscriptionPaymentsList,
  subscriptionCoolOff,
  subscriptionCoolOffSweep,
  subscriptionCoolOffRelease,
] as const;
