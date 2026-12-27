// subscription.* operations for pausing (stage 162, ADRs 2221 to 2224; before it, ADR 0531).
//
// Who may call what:
//   subscription.pausing      staff; a customer, their own: can it be paused, and what it comes to
//   subscription.pause        staff (subscriptions:manage); a customer, their own: inside its rules
//   subscription.unpause      staff; a customer, their own: come back now, or withdraw a planned one
//   subscription.pauseUntil   staff; a customer, their own: make it longer, or shorter
//   subscription.pauseAsk     a customer, their own: ask staff, for a special reason say
//   subscription.pauseAsks, .pauseAnswer
//                             staff (subscriptions:manage): who waits for an answer, and the answer
//   subscription.pauseSweep   the host's cron: fees, and pauses with no set end
//   subscription.pauseRelease the host's follow-up: the bookings inside a pause the provider has
//
// None takes a price or moves a subscription: the provider's verified events do that. Going past a
// rule, a special reason, no set end and an exact moment are a person's on the staff only.
import {
  PAUSE_ANYWAY,
  PAUSE_FEES,
  PAUSE_FIRST,
  PAUSE_MOST_IN,
  PAUSE_STARTS,
  PAUSE_UNITS,
  PAUSE_WHO,
  pauseAnywaySchema,
} from "@composable-os/sdk";
import { z } from "zod";
import { ForbiddenError } from "../errors.ts";
import { afterCommit, defineOperation, runAfterCommit } from "../operation.ts";
import {
  answerPauseAsk,
  askToPause,
  pauseAsks,
  takeBackPauseAsk,
} from "../subscriptions/pause-asks.ts";
import { pausingAnswer } from "../subscriptions/pause-read.ts";
import { releaseInPause } from "../subscriptions/pause-release.ts";
import { comeBack, movePause, startPause, sweepPauses } from "../subscriptions/pausing.ts";
import { subscriptionForChange } from "../subscriptions/subscriptions.ts";

const subscriptionId = z.string().min(1).max(64).describe("Subscription id (sbs_…)");
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const PERSON = "A person decides, not an AI assistant.";

const PAUSE_STOPS = [
  ...PAUSE_ANYWAY,
  "pause_staff",
  "pause_not_started",
  "ending",
  "change_open",
  "paused_already",
  "suspended",
  "over",
] as const;

const seen = z
  .object({
    backOn: day.optional(),
    fee: z.number().int().min(0),
    nextPayment: z.number().int().min(0),
  })
  .optional()
  .describe(
    "What the person was shown before confirming (minor units). Refused, `figures_changed`, when it " +
      "is no longer what it comes to",
  );

const asked = z
  .enum(["sent", "pending", "unknown"])
  .describe(
    "Whether the payment provider was asked: sent; pending: it waits for approval; unknown: it may " +
      "or may not have been (its next event decides)",
  );

const left = z
  .object({ length: z.number().nullable(), times: z.number().nullable() })
  .nullable()
  .describe("Whole weeks or months, and pauses, left of the most allowed; null: there is no limit");

const refusal = z.object({
  rule: z.enum(PAUSE_STOPS),
  message: z.string().describe("The rule, said to the person"),
  liftsOn: day.nullable().describe("The first day the same pause could start"),
  owed: z.object({ amount: z.number(), currency: z.string() }).nullable(),
});

const figures = z.object({
  backOn: day,
  until: z.string(),
  length: z.number().describe("In the rules' unit: 1.43 for 10 days counted in weeks"),
  fee: z.number().describe("All of its fee, minor units; part weeks count as whole ones"),
  feeAt: z
    .array(z.object({ at: z.string(), amount: z.number() }))
    .describe("What of the fee is taken at usual payment dates inside it, on the card on file"),
  nextPayment: z
    .object({ at: z.string(), amount: z.number(), fee: z.number() })
    .describe(
      "The payment that starts them again: the price less what was paid for and not used, with the " +
        "rest of the fee",
    ),
  contractEndsOn: day.nullable().describe("The contract's end with it added; null: not moved"),
  left,
});
const length = figures.extend({
  count: z.number().nullable().describe("Whole weeks, months or days; null: a part of one"),
});

const reason = z.object({
  id: z.string(),
  name: z.string(),
  longest: z.object({ unit: z.enum(PAUSE_UNITS), count: z.number() }).nullable(),
  free: z.boolean(),
  proof: z.boolean().describe("A photo of the proof is needed to ask"),
});

const pausingSchema = z.object({
  id: z.string(),
  terms: z
    .object({
      who: z.enum([...PAUSE_WHO, "staff"]),
      allowed: z.boolean().describe("False: its price has no pausing"),
      unit: z.enum([...PAUSE_UNITS, "days"]),
      min: z.number(),
      max: z.number(),
      step: z.number().nullable(),
      most: z
        .object({
          in: z.enum(PAUSE_MOST_IN),
          length: z.number().nullable(),
          times: z.number().nullable(),
        })
        .nullable(),
      noticeDays: z.number(),
      fee: z
        .object({
          how: z.enum(PAUSE_FEES),
          amount: z.number().optional().describe("Minor units"),
          percent: z.number().optional().describe("Of the price"),
          unit: z.enum(PAUSE_UNITS).optional(),
        })
        .nullable(),
      starts: z.enum(PAUSE_STARTS),
      notFirst: z.object({ unit: z.enum(PAUSE_FIRST), count: z.number().optional() }).nullable(),
      adds: z.boolean(),
    })
    .nullable()
    .describe("The rules they agreed to when they joined; null: a plan nobody pauses"),
  can: z.boolean().describe("Whether the caller can pause it now, on `startsOn`"),
  refusal: refusal.nullable().describe("What stops them, and when it lifts"),
  reasons: z.array(reason).describe("The special reasons, given by staff"),
  canAsk: z.boolean().describe("Whether the person can ask staff: subscription.pauseAsk"),
  soonest: day.describe("The first day a pause may start"),
  soonestWhy: z.string().nullable().describe("The rule that makes it later than today, in words"),
  latest: day.describe("The last day one may be planned for"),
  paymentDays: z
    .array(day)
    .describe("Days a payment is taken: where the rules are payment days only"),
  startsOn: day.describe("The day the lengths below start"),
  lengths: z.array(length).describe("Every length allowed from that day, shortest first"),
  chosen: figures
    .extend({ refusals: z.array(refusal).describe("Every rule these days break") })
    .nullable()
    .describe("What `backOn` comes to, whether the rules allow it or not"),
  left,
  bookings: z
    .array(z.object({ title: z.string(), startsAt: z.string() }))
    .describe(
      "Bookings up to the end of the longest: those before the day they are back are cancelled. While " +
        "paused, those after it. Only when one id is asked",
    ),
  pause: z
    .object({
      changeId: z.string(),
      state: z.enum(["planned", "paused"]),
      startsOn: day,
      suspended: z
        .boolean()
        .describe(
          "A suspension keeps it paused: nobody ends it or moves its end until that is over",
        ),
      backOn: day.nullable().describe("Null: no set end, or the suspension's"),
      special: z
        .string()
        .nullable()
        .describe("The special reason, for the person and staff with subscriptions:manage"),
      pastRules: z
        .object({ rules: z.array(z.string()), reason: z.string() })
        .nullable()
        .describe("What staff went past for it, and why"),
      asked: z
        .enum(["sent", "pending", "unknown", "refused"])
        .nullable()
        .describe("What came of the last thing asked of the payment provider about it"),
      atEnd: figures.nullable().describe("What it comes to on the day they are back, while paused"),
      endNow: figures.nullable().describe("Coming back today, before anybody confirms it"),
      canEnd: z.boolean().describe("Whether the caller may end it, or take it back"),
      longer: z.array(length).describe("Every later end the rules allow"),
    })
    .nullable(),
  ask: z
    .object({
      id: z.string(),
      askedAt: z.string(),
      special: z.string().nullable(),
      why: z.string().nullable(),
      proof: z.string().nullable().describe("The private file; open it with photo.open"),
      startsOn: day.nullable(),
      backOn: day.nullable(),
    })
    .nullable()
    .describe("Waiting for staff's answer"),
  answered: z
    .object({ at: z.string(), answer: z.string().nullable() })
    .nullable()
    .describe("The last ask staff said no to, while nothing has been asked since"),
});
export type SubscriptionPausing = z.infer<typeof pausingSchema>;

export const subscriptionPausing = defineOperation({
  name: "subscription.pausing",
  description:
    "What pausing a subscription takes, before anybody asks: whether it can be paused, the rule that " +
    "stops it and the day that lifts, every length allowed from a day with its fee, the day they are " +
    "back, the next payment, what is left of the yearly limit, the contract's new end and the " +
    "bookings that would be cancelled; and for one that is paused, what coming back now or later " +
    "comes to. A signed-in customer reads their own. The special reason, why and the proof are for " +
    "the person and staff with subscriptions:manage. Read-only.",
  input: z.object({
    ids: z.array(subscriptionId).min(1).max(20),
    startsOn: day.optional().describe("The day it would start; left out: the soonest allowed"),
    backOn: day
      .optional()
      .describe(
        "A day to be back, whatever the rules allow: answered in chosen. While paused, a new end",
      ),
    special: z.string().min(1).max(64).optional().describe("Judged for this special reason"),
    free: z.boolean().optional().describe("Worked out with no fee"),
  }),
  output: z.object({ items: z.array(pausingSchema) }),
  permission: "records:read",
  risk: "read",
  // Opened with subscription.pause (a reviewed change, ADR 0402; ADR 2221).
  audiences: ["staff", "customer"],
  staffInput: ["special", "free"],
  hostInternal: true,
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const ids = [...new Set(input.ids)];
    const items: SubscriptionPausing[] = [];
    for (const id of ids) {
      const row = await subscriptionForChange(ctx, id);
      items.push(await pausingAnswer(ctx, row, { ...input, withBookings: ids.length === 1 }));
    }
    return { items };
  },
});

export const subscriptionPause = defineOperation({
  name: "subscription.pause",
  description:
    "Pause a subscription for a set time (a membership, for travel or an injury), by its rules " +
    "(subscription.pausing says them, and what it comes to): from `startsOn` (today when left out) " +
    "until `backOn`. While it is paused the payment provider charges nothing of the price, and what " +
    "the subscription gives stops (no classes, no access); on the day they are back the provider " +
    "charges a new period, less the unused time of the one it was paused in. A fee, when the rules " +
    "have one, goes on that payment, or at each usual payment date in a longer pause. Bookings " +
    "inside it are cancelled. A signed-in customer pauses their own, where its rules let them; " +
    "staff any, with subscriptions:manage, and may give a special reason, no set end for one that " +
    "allows it, no fee, an exact moment, or go past a rule (`anyway`). Asked of the payment " +
    `provider: the subscription shows it paused once the provider confirms. ${PERSON}`,
  input: z.object({
    id: subscriptionId,
    startsOn: day.optional().describe("The day it starts; left out: now"),
    backOn: day.optional().describe("The day they are back, and charged again"),
    seen,
    from: z
      .string()
      .max(40)
      .optional()
      .describe("Instead of startsOn, an exact moment later than now (ISO 8601)"),
    until: z.string().min(1).max(40).optional().describe("Instead of backOn, an exact moment"),
    reason: z.string().trim().min(1).max(500).default("They paused it themselves").describe("Why"),
    special: z.string().min(1).max(64).optional().describe("One of the special reasons (its id)"),
    noEnd: z.boolean().optional().describe("No set end, for a special reason that has none"),
    free: z.boolean().optional().describe("No fee"),
    anyway: pauseAnywaySchema.optional(),
  }),
  output: z.object({
    id: z.string(),
    changeId: z.string(),
    from: z.string().nullable(),
    until: z.string(),
    asked,
    requested: z.literal(true),
  }),
  permission: "subscriptions:manage",
  risk: "write",
  // Opened to customers (a reviewed change, ADR 0402; ADR 2221): a member pauses their own inside
  // the rules they agreed to, never backdated.
  audiences: ["staff", "customer"],
  staffInput: ["from", "until", "reason", "special", "noEnd", "free", "anyway"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  auditSummary: (output, input) => ({
    subscriptionId: output.id,
    changeId: output.changeId,
    from: output.from,
    until: output.until,
    ...(input.anyway ? { anyway: input.anyway.rules } : {}),
  }),
  // Often about somebody's health: read by whoever manages subscriptions, not from the audit log.
  auditRedact: ["reason", "special"],
  async handler(input, ctx) {
    const row = await subscriptionForChange(ctx, input.id);
    const started = await startPause(ctx, row, input);
    return afterCommit(async () => {
      const { figures: _figures, ...pause } = await runAfterCommit(started);
      return pause;
    });
  },
});

export const subscriptionUnpause = defineOperation({
  name: "subscription.unpause",
  description:
    "End a subscription's pause now, before its date: the payment provider resumes it and charges " +
    "a new period from today, less what was paid for and not used, with the fee for the days it was " +
    "paused; what it gives starts again once the provider confirms. Or withdraw a pause that has " +
    "not started. Refused while a suspension stops their payments. A signed-in customer ends their " +
    "own; staff any, with subscriptions:manage. " +
    PERSON,
  input: z.object({
    id: subscriptionId,
    seen,
    reason: z.string().trim().min(1).max(500).default("Back early").describe("Why"),
  }),
  output: z.object({ id: z.string(), asked, requested: z.literal(true) }),
  permission: "subscriptions:manage",
  risk: "write",
  audiences: ["staff", "customer"],
  staffInput: ["reason"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  auditRedact: ["reason"],
  async handler(input, ctx) {
    return comeBack(ctx, await subscriptionForChange(ctx, input.id), input);
  },
});

export const subscriptionPauseUntil = defineOperation({
  name: "subscription.pauseUntil",
  description:
    "Give the pause a subscription is in another end: longer, or shorter and still ahead (to end it " +
    "today, subscription.unpause). It is judged by the same rules as one pause of its whole length, " +
    "and nothing is charged for it now. Bookings inside the longer pause are cancelled. A signed-in " +
    "customer changes their own, but for a pause staff gave for a special reason; staff any, with " +
    `subscriptions:manage, past a rule with \`anyway\`. ${PERSON}`,
  input: z.object({
    id: subscriptionId,
    backOn: day.optional().describe("The day they are back"),
    seen,
    until: z.string().min(1).max(40).optional().describe("Instead of backOn, an exact moment"),
    noEnd: z.boolean().optional().describe("No set end, for a special reason that has none"),
    anyway: pauseAnywaySchema.optional(),
  }),
  output: z.object({
    id: z.string(),
    changeId: z.string(),
    backOn: day,
    asked,
    requested: z.literal(true),
  }),
  permission: "subscriptions:manage",
  risk: "write",
  audiences: ["staff", "customer"],
  staffInput: ["until", "noEnd", "anyway"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  auditSummary: (output, input) => ({
    subscriptionId: output.id,
    changeId: output.changeId,
    backOn: output.backOn,
    ...(input.anyway ? { anyway: input.anyway.rules } : {}),
  }),
  // Why staff went past a rule (`anyway.reason`), as for subscription.pause.
  auditRedact: ["reason"],
  async handler(input, ctx) {
    return movePause(ctx, await subscriptionForChange(ctx, input.id), input);
  },
});

export const subscriptionPauseAsk = defineOperation({
  name: "subscription.pauseAsk",
  description:
    "Ask staff to pause your own subscription: for one of the business's special reasons " +
    "(subscription.pausing lists them; some need a photo of the proof), or on a plan where staff " +
    "agree to every pause. It carries on until they answer. `takeBack` withdraws what you asked.",
  input: z.object({
    id: subscriptionId,
    special: z.string().min(1).max(64).optional().describe("The special reason's id"),
    why: z.string().trim().min(1).max(500).optional().describe("Anything they should know"),
    proof: z.string().min(1).max(64).optional().describe("A private photo you added"),
    startsOn: day.optional().describe("The day you'd like it to start; left out: today"),
    backOn: day.optional().describe("The day you'd like to be back"),
    takeBack: z.boolean().optional(),
  }),
  output: z.object({
    id: z.string(),
    askId: z.string(),
    state: z.enum(["asked", "withdrawn"]),
  }),
  permission: "records:read",
  risk: "write",
  audiences: ["customer"],
  actors: ["human"],
  hostInternal: true,
  mcp: { expose: false },
  auditRedact: ["special", "why"],
  async handler(input, ctx) {
    const row = await subscriptionForChange(ctx, input.id);
    return input.takeBack ? takeBackPauseAsk(ctx, row) : askToPause(ctx, row, input);
  },
});

export const subscriptionPauseAsks = defineOperation({
  name: "subscription.pauseAsks",
  description:
    "The people waiting for an answer about pausing: the plan, the special reason they gave and its " +
    "proof, and the days they would like. Read-only.",
  input: z.object({}),
  output: z.object({
    items: z.array(
      z.object({
        id: z.string().describe("The ask, for subscription.pauseAnswer"),
        subscriptionId: z.string(),
        personId: z.string().nullable(),
        personName: z.string().nullable(),
        planTitle: z.string(),
        currency: z.string(),
        askedAt: z.string(),
        special: z.string().nullable(),
        why: z.string().nullable(),
        proof: z.string().nullable().describe("The private file; open it with photo.open"),
        startsOn: day.nullable(),
        backOn: day.nullable(),
        longer: z.boolean().describe("It is paused already, and they ask for longer"),
      }),
    ),
  }),
  permission: "subscriptions:manage",
  risk: "read",
  audiences: ["staff"],
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    return { items: await pauseAsks(ctx) };
  },
});

export const subscriptionPauseAnswer = defineOperation({
  name: "subscription.pauseAnswer",
  description:
    "Say yes or no to somebody who asked to pause (subscription.pauseAsks). Yes: it is paused for the " +
    "days they asked for, or the ones you choose. No: it carries on, and they read your `answer`. " +
    `They are emailed either way. ${PERSON}`,
  input: z.object({
    id: z.string().min(1).max(64).describe("The ask (sbk_…)"),
    allow: z.boolean(),
    startsOn: day.optional(),
    backOn: day.optional(),
    noEnd: z.boolean().optional().describe("No set end, for a special reason that has none"),
    free: z.boolean().optional().describe("No fee"),
    answer: z.string().trim().min(1).max(500).optional().describe("What they are told"),
    anyway: pauseAnywaySchema.optional(),
  }),
  output: z.object({
    id: z.string(),
    state: z.enum(["agreed", "declined"]),
    startsOn: day.nullable(),
    backOn: day.nullable(),
    asked: asked.nullable(),
  }),
  permission: "subscriptions:manage",
  risk: "write",
  audiences: ["staff"],
  actors: ["human"],
  mcp: { expose: false },
  // What they are told, and why staff went past a rule (`anyway.reason`).
  auditRedact: ["answer", "reason"],
  async handler(input, ctx) {
    return answerPauseAsk(ctx, input);
  },
});

export const subscriptionPauseSweep = defineOperation({
  name: "subscription.pauseSweep",
  description:
    "The host's step for subscriptions that are paused: charges what a pause has cost at each usual " +
    "payment date, puts the rest on the payment that starts it again, and keeps a pause with no set " +
    "end going at the payment provider. Bounded; nothing when nothing is due. The host's own cron only.",
  input: z.object({}),
  output: z.object({ fees: z.number(), charged: z.number(), renewed: z.number() }),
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
    return sweepPauses(ctx);
  },
});

export const subscriptionPauseRelease = defineOperation({
  name: "subscription.pauseRelease",
  description:
    "The host's follow-up for a pause the payment provider has: cancels the next bookings inside it " +
    "that the subscription pays for, as the business's, until none is left. The host's own cron only.",
  input: z.object({ id: z.string().min(1).max(64).describe("The pause (its changeId)") }),
  output: z.object({ released: z.number(), left: z.boolean() }),
  permission: "subscriptions:manage",
  risk: "write",
  actors: ["automation"],
  // The host carrying out what a person confirmed: never queued under a floor.
  hostStep: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    if (ctx.origin.surface !== "system") {
      throw new ForbiddenError("Only the host's own cron does this");
    }
    return releaseInPause(ctx, input.id);
  },
});

export const subscriptionPausingOperations = [
  subscriptionPausing,
  subscriptionPause,
  subscriptionUnpause,
  subscriptionPauseUntil,
  subscriptionPauseAsk,
  subscriptionPauseAsks,
  subscriptionPauseAnswer,
  subscriptionPauseSweep,
  subscriptionPauseRelease,
];
