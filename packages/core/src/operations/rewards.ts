// Bring a friend, milestones and perks (stage 189, ADRs 2490 to 2493): what the business sets, and what
// staff and the host's own cron do. What a customer and a friend do is in friends.ts.
//
//   reward.settings         staff                         what is given, for what, with the choices
//   reward.updateSettings   a human admin                 changes it
//   reward.list             staff                         one person: friends, milestones, rewards
//   reward.today            staff                         whose 100th it is today, of some people
//   reward.takeBack         a person on the staff         take one back, with a reason
//   reward.handOver         staff                         a gift was handed over at the desk
//   reward.shoutOut         a pack's own code             the next name to post, if they said yes
//   reward.step             the host's own minute cron    one friend, reward or milestone a step on
import { z } from "zod";
import { addDaysToDate } from "../automations/cron.ts";
import { planKey, planSources } from "../door/settings.ts";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { listObjects } from "../fields/index.ts";
import { defineOperation, type HandlerContext, recordHostChange } from "../operation.ts";
import { loadOrderCurrency } from "../orders/settings.ts";
import { carryOn, type Reward } from "../rewards/give.ts";
import { nextShoutOut, onTheDay, reach } from "../rewards/milestones.ts";
import { takeOffPayment } from "../rewards/offs.ts";
import { moveReferral } from "../rewards/referral.ts";
import {
  loadRewards,
  REWARDS_SETTING,
  type RewardSettings,
  rewardSettingsSchema,
} from "../rewards/settings.ts";
import { invitesOf, rewardsOf } from "../rewards/shown.ts";
import { isPass } from "../rewards/visits.ts";
import { loadTimezone } from "../settings.ts";
import { writeEntry } from "../stored-value/ledger.ts";
import { localDateStart, localParts, parseLocalDate } from "../time/local.ts";
import { rowUserId } from "../users.ts";
import { visibleSource } from "../visibility/index.ts";
import { titleOf } from "./record-defaults.ts";

const HUMAN_ONLY = { actors: ["human"] as const, mcp: { expose: false } };
const personId = z.string().min(1).max(64).describe("The person (per_…)");
const rewardId = z.string().min(1).max(64).describe("The reward (rwd_…)");

const choicesOut = z.object({
  plans: z.array(
    z.object({
      plan: z.string().describe("object:id"),
      name: z.string(),
      kind: z.string().describe("Its kind's word"),
      pass: z.boolean().describe("Bought once: a pass, not a plan paid for again and again"),
    }),
  ),
  locations: z.array(z.object({ id: z.string(), name: z.string() })),
});

async function choicesFor(ctx: HandlerContext) {
  const plans = [];
  for (const { plan, recurring } of planSources()) {
    const title = listObjects().find((o) => o.name === plan.name)?.titleField;
    if (!title) continue;
    const page = await ctx.records.list(plan.name, {
      sort: { field: title, direction: "asc" },
      limit: 200,
    });
    for (const row of page.items) {
      plans.push({
        plan: planKey(plan.name, row.id),
        name: String(row.values[title] ?? ""),
        kind: plan.label,
        pass: !recurring,
      });
    }
  }
  const locations = await ctx.db
    .selectFrom("core_location")
    .select(["id", "name"])
    .orderBy("main", "desc")
    .orderBy("name")
    .limit(200)
    .execute();
  return { plans, locations };
}

export const rewardSettingsGet = defineOperation({
  name: "reward.settings",
  description:
    "What the business gives: for bringing a friend (what each gets, how long the friend stays " +
    "first, which plans count, the most in 12 months), a visit a customer can give away, milestones " +
    "by visits or years, and perks from other businesses. All off until set. choices names the " +
    "plans, passes and locations there are. Read-only.",
  input: z.object({}),
  output: rewardSettingsSchema.extend({ currency: z.string().nullable(), choices: choicesOut }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    const [{ milestonesSince: _, ...settings }, currency, choices] = await Promise.all([
      loadRewards(ctx.db),
      loadOrderCurrency(ctx.db),
      choicesFor(ctx),
    ]);
    return { ...settings, currency, choices };
  },
});

export const rewardSettingsUpdate = defineOperation({
  name: "reward.updateSettings",
  description:
    "Change what the business gives (reward.settings): only the parts named, each given whole. A " +
    "friend who has used a link already keeps what they were promised, and milestones count from " +
    "the day they are turned on. Admins, and only a person: never the assistant, an MCP client or " +
    "code.",
  input: rewardSettingsSchema.partial().strict(),
  output: rewardSettingsSchema,
  permission: "settings:manage",
  risk: "write",
  ...HUMAN_ONLY,
  async handler(input, ctx) {
    const { milestonesSince, ...before } = await loadRewards(ctx.db);
    const given = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
    const after: RewardSettings = { ...before, ...given };
    await assertSettings(ctx, input, before, after);
    if (JSON.stringify(before) === JSON.stringify(after)) return after;
    const since = after.milestonesOn ? (before.milestonesOn ? milestonesSince : ctx.now) : null;
    const row = {
      value: JSON.stringify({ ...after, milestonesSince: since }),
      updated_at: ctx.now,
      updated_by: rowUserId(ctx.user),
    };
    ctx.write(
      ctx.db
        .insertInto("core_settings")
        .values({ key: REWARDS_SETTING, ...row })
        .onConflict((oc) => oc.column("key").doUpdateSet(row)),
    );
    ctx.recordChange({
      object: "settings",
      id: REWARDS_SETTING,
      action: "update",
      before: { value: before },
      after: { value: after },
    });
    return after;
  },
});

async function assertSettings(
  ctx: HandlerContext,
  input: Partial<RewardSettings>,
  before: RewardSettings,
  after: RewardSettings,
): Promise<void> {
  const refuse = (rule: string, words: string, field: string) => {
    throw new ValidationError(words, { rule, field });
  };
  const { friends, milestones, perks } = after;
  if (friends.on && friends.member.what === "nothing" && friends.friend.what === "nothing") {
    refuse("reward_nothing", "Say what the member or the friend gets.", "friends");
  }
  const money =
    (friends.on &&
      [friends.member, friends.friend].some((g) => g.what === "off" || g.what === "credit")) ||
    (after.milestonesOn && milestones.some((m) => m.give.what === "credit"));
  if (money && !(await loadOrderCurrency(ctx.db))) {
    refuse("reward_currency", "Choose your currency in Payments first.", "friends");
  }
  if (friends.plans && !friends.plans.length) {
    refuse("reward_plans", "Choose at least one plan that counts, or every plan.", "plans");
  }
  const twice = (keys: string[]) => new Set(keys).size !== keys.length;
  if (twice(milestones.map((m) => `${m.unit}:${m.at}`)) || twice(milestones.map((m) => m.id))) {
    refuse("reward_twice", "Each milestone is said once.", "milestones");
  }
  if (twice(perks.map((p) => p.id))) refuse("reward_twice", "Each perk is said once.", "perks");
  if (milestones.some((m) => m.give.what === "visit") && !after.visit.pass) {
    refuse("reward_visit", "Choose the pass a friend is given first.", "visit");
  }
  if (input.visit?.pass && !isPass(input.visit.pass)) {
    refuse("reward_pass", "A visit to give away is a pass, not a plan.", "visit");
  }
  // Only what is new is looked for: a plan, a place or a picture deleted since doesn't stop another
  // change.
  const plansIn = (from: Partial<RewardSettings>) => [
    ...(from.friends?.plans ?? []),
    ...(from.visit?.pass ? [from.visit.pass] : []),
    ...(from.perks?.flatMap((perk) => perk.plans) ?? []),
  ];
  const plans = new Set(plansIn(input));
  const had = new Set(plansIn(before));
  const kinds = new Set(planSources().map((s) => s.plan.name));
  for (const key of plans) {
    if (had.has(key)) continue;
    const at = key.lastIndexOf(":");
    const [object, id] = [key.slice(0, at), key.slice(at + 1)];
    if (!kinds.has(object) || !(await titleOf(ctx, object, id)))
      throw new NotFoundError(object, id);
  }
  const oldPlaces = new Set(before.perks.flatMap((perk) => perk.locations));
  const places = new Set(
    (input.perks?.flatMap((perk) => perk.locations) ?? []).filter((id) => !oldPlaces.has(id)),
  );
  if (places.size) {
    const rows = await ctx.db
      .selectFrom("core_location")
      .select("id")
      .where("id", "in", [...places])
      .execute();
    for (const id of places) {
      if (!rows.some((row) => row.id === id)) throw new NotFoundError("location", id);
    }
  }
  const oldPictures = new Set(before.perks.map((perk) => perk.picture));
  const pictures = new Set(
    (input.perks?.flatMap((perk) => perk.picture ?? []) ?? []).filter((id) => !oldPictures.has(id)),
  );
  if (pictures.size) {
    const rows = await ctx.db
      .selectFrom("core_media")
      .select("id")
      .where("id", "in", [...pictures])
      .where("kind", "=", "image")
      .where("deleted_at", "is", null)
      .execute();
    for (const id of pictures) {
      if (!rows.some((row) => row.id === id)) throw new NotFoundError("media", id);
    }
  }
}

// --- Staff ---------------------------------------------------------------------------------------

async function requirePerson(ctx: HandlerContext, id: string): Promise<void> {
  const row = await ctx.db
    .selectFrom(visibleSource(ctx, "person"))
    .select("id")
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row) throw new NotFoundError("person", id);
}

const milestoneOut = z.object({ unit: z.enum(["visits", "years"]), reached: z.number() });
export const givenOut = z.object({
  id: z.string(),
  why: z.enum(["friend", "joined", "milestone"]),
  what: z.enum(["credit", "off", "free", "words", "visit"]),
  words: z.string().describe("What it is: $30.00 off your next payment, 4 free weeks"),
  state: z
    .enum(["waiting", "done", "taken_back", "let_go"])
    .describe("waiting: not used yet; let_go: there was no plan to add it to"),
  at: z.string(),
  doneAt: z.string().nullable(),
  friend: z.string().nullable().describe("The first name of the friend it is for"),
  milestone: milestoneOut.nullable(),
});
export const inviteOut = z.object({
  id: z.string(),
  name: z.string().describe("The friend's first name"),
  state: z
    .enum(["invited", "joined", "given", "left", "late", "second", "not_new"])
    .describe(
      "invited: used the link; joined: staying long enough; given; left first; late: did not join " +
        "in time; second: used another customer's link first; not_new: was a customer before",
    ),
  usedAt: z.string(),
  joinBy: z.string(),
  joinedAt: z.string().nullable(),
  readyAt: z.string().nullable().describe("When their days are up"),
  payments: z.number().nullable().describe("The payments they make first, where that is asked"),
  capped: z.boolean().describe("They joined, but the most in 12 months was given already"),
  reward: z.string().nullable(),
  given: z
    .object({
      state: givenOut.shape.state,
      at: z.string().nullable(),
      what: givenOut.shape.what,
    })
    .nullable(),
});

export const rewardList = defineOperation({
  name: "reward.list",
  description:
    "One person's rewards: the friends they brought and how far each has got, who brought them, the " +
    "milestones they reached, and all they were given, newest first. Read-only.",
  input: z.object({ personId }),
  output: z.object({
    friends: z.array(inviteOut.extend({ personId: z.string().nullable() })),
    broughtBy: z.object({ id: z.string(), name: z.string() }).nullable(),
    milestones: z.array(milestoneOut.extend({ at: z.string(), shoutOut: z.boolean() })),
    rewards: z.array(
      givenOut.extend({
        left: z.number().nullable().describe("Money off still to come off, minor units"),
        movedTo: z.string().nullable().describe("The day free time moves their payment to"),
        takenWhy: z.string().nullable(),
        mayTakeBack: z.boolean(),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    await requirePerson(ctx, input.personId);
    const { db } = ctx;
    const [friends, rewards, milestones, by] = await Promise.all([
      invitesOf(db, input.personId),
      rewardsOf(db, input.personId),
      db
        .selectFrom("core_milestone")
        .select(["unit", "reached", "at", "shout"])
        .where("person_id", "=", input.personId)
        .orderBy("at", "desc")
        .limit(50)
        .execute(),
      db
        .selectFrom("core_referral as f")
        .innerJoin(visibleSource(ctx, "person", "p"), "p.id", "f.member_id")
        .select(["p.id", "p.display_name as name"])
        .where("f.person_id", "=", input.personId)
        .where("f.state", "in", ["joined", "given", "left"])
        .orderBy("f.used_at", "desc")
        .limit(1)
        .executeTakeFirst(),
    ]);
    // Who a friend turned out to be is staff's to open.
    const found = friends.length
      ? await db
          .selectFrom("core_referral as f")
          .innerJoin(visibleSource(ctx, "person", "p"), "p.id", "f.person_id")
          .select(["f.id", "p.id as person_id"])
          .where(
            "f.id",
            "in",
            friends.map((one) => one.id),
          )
          .where("f.state", "in", ["joined", "given", "left"])
          .execute()
      : [];
    const people = new Map(found.map((row) => [row.id, String(row.person_id)]));
    return {
      friends: friends.map((one) => ({ ...one, personId: people.get(one.id) ?? null })),
      broughtBy: by ? { id: String(by.id), name: String(by.name) } : null,
      milestones: milestones.map((one) => ({
        unit: one.unit,
        reached: Number(one.reached),
        at: one.at,
        shoutOut: one.shout === "said",
      })),
      rewards: rewards.map((one) => ({
        ...one,
        mayTakeBack: mayTakeBack({ what: one.what, state: one.state, moved_to: one.movedTo }),
      })),
    };
  },
});

export const rewardToday = defineOperation({
  name: "reward.today",
  description:
    "Of these people, whose visit on a day is a milestone the business marks: their 50th or 100th. " +
    "For somebody not in yet it is the visit they come for. Read-only.",
  input: z.object({
    people: z.array(z.string().min(1).max(64)).min(1).max(500),
    day: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "A day, as YYYY-MM-DD")
      .optional()
      .describe("Left out, today"),
  }),
  output: z.object({ items: z.array(z.object({ personId: z.string(), visits: z.number() })) }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const settings = await loadRewards(ctx.db);
    if (!settings.milestonesOn) return { items: [] };
    const { timezone } = await loadTimezone(ctx.db);
    const day = input.day ?? localParts(ctx.now, timezone).date;
    const start = (date: string) => {
      const parsed = parseLocalDate(date);
      if (!parsed) throw new ValidationError("There is no such day.", { field: "day" });
      return new Date(localDateStart(parsed, timezone)).toISOString();
    };
    const people = await ctx.db
      .selectFrom(visibleSource(ctx, "person"))
      .select("id")
      .where("id", "in", input.people)
      .execute();
    return {
      items: await onTheDay(
        ctx.db,
        settings,
        people.map((row) => String(row.id)),
        { from: start(day), until: start(addDaysToDate(day, 1)) },
      ),
    };
  },
});

const mayTakeBack = (row: Pick<Reward, "what" | "state" | "moved_to">) =>
  row.what === "credit"
    ? row.state === "done"
    : row.state === "waiting" && !(row.what === "free" && row.moved_to !== null);

async function openReward(ctx: HandlerContext, id: string): Promise<Reward> {
  const row = await ctx.db
    .selectFrom("core_reward as r")
    .innerJoin(visibleSource(ctx, "person", "p"), "p.id", "r.person_id")
    .selectAll("r")
    .where("r.id", "=", id)
    .executeTakeFirst();
  if (!row) throw new NotFoundError("reward", id);
  return row as Reward;
}

export const rewardTakeBack = defineOperation({
  name: "reward.takeBack",
  description:
    "Take back a reward somebody was given, with a reason kept for staff: one that is not used yet, " +
    "or as much credit as they have not spent. Refused once it is on a payment. Only a person can " +
    "do this.",
  input: z.object({
    id: rewardId,
    why: z.string().trim().min(1).max(300).describe("Why, for staff. The person never sees it"),
  }),
  output: z.object({ id: z.string() }),
  permission: "orders:discount",
  risk: "write",
  ...HUMAN_ONLY,
  async handler(input, ctx) {
    const row = await openReward(ctx, input.id);
    const refuse = (reason: string, words: string) =>
      new ConflictError(words, { rule: "reward_back", reason });
    if (row.state === "taken_back") throw refuse("taken", "It was taken back already.");
    if (!mayTakeBack(row)) {
      throw refuse(
        "used",
        row.what === "free" && row.state === "waiting"
          ? "The free time is being added to their plan. Change their next payment on the plan instead."
          : "It has been used, so it can't be taken back.",
      );
    }
    if (row.what === "credit" && row.entry_id) await voidLot(ctx, row.entry_id, input.why);
    if (row.what === "off") {
      const open = await ctx.db
        .selectFrom("core_payment_off")
        .selectAll()
        .where("reward_id", "=", row.id)
        .where("state", "=", "waiting")
        .executeTakeFirst();
      const got = open ? await takeOffPayment(ctx, open) : "off";
      if (got === "on_payment") {
        throw refuse("used", "It is on a payment already, so it can't be taken back.");
      }
      if (got === "busy") {
        throw refuse(
          "busy",
          "It is being added to their payment right now. Try again in a minute.",
        );
      }
    }
    ctx.write(
      ctx.db
        .updateTable("core_reward")
        .set({
          state: "taken_back",
          taken_by: ctx.user.id,
          taken_why: input.why,
          updated_at: ctx.now,
        })
        .where("id", "=", row.id)
        .where("state", "=", row.state),
    );
    changed(ctx, row, "taken_back");
    return { id: row.id };
  },
});

const changed = (ctx: HandlerContext, row: Reward, state: Reward["state"]) =>
  recordHostChange(ctx, {
    object: "person",
    id: row.person_id,
    action: "update",
    before: { reward: { id: row.id, state: row.state } },
    after: { reward: { id: row.id, state } },
  });

async function voidLot(ctx: HandlerContext, lot: string, why: string): Promise<void> {
  const left = await ctx.db
    .selectFrom("core_stored_value_lot")
    .select(["stored_value_id", "remaining"])
    .where("id", "=", lot)
    .executeTakeFirst();
  if (!left || Number(left.remaining) <= 0) {
    throw new ConflictError("They have spent it, so it can't be taken back.", {
      rule: "reward_back",
      reason: "used",
    });
  }
  writeEntry(ctx, {
    stored_value_id: left.stored_value_id,
    lot_id: lot,
    kind: "void",
    amount: -Number(left.remaining),
    rule: "reward",
    by_user: ctx.user.id,
    why,
  });
}

export const rewardHandOver = defineOperation({
  name: "reward.handOver",
  description:
    "Say that a gift a person earned (words, such as a T-shirt) was handed over at the desk. " +
    "Refused when it was handed over or taken back already.",
  input: z.object({ id: rewardId }),
  output: z.object({ id: z.string() }),
  permission: "records:write",
  risk: "write",
  async handler(input, ctx) {
    const row = await openReward(ctx, input.id);
    if (row.what !== "words") {
      throw new ConflictError("This one is given by itself: there is nothing to hand over.", {
        rule: "reward_hand",
        reason: "not_a_gift",
      });
    }
    if (row.state !== "waiting") {
      throw new ConflictError("It was handed over or taken back already.", {
        rule: "reward_hand",
        reason: "done",
      });
    }
    ctx.write(
      ctx.db
        .updateTable("core_reward")
        .set({ state: "done", done_at: ctx.now, updated_at: ctx.now })
        .where("id", "=", row.id)
        .where("state", "=", "waiting"),
    );
    changed(ctx, row, "done");
    return { id: row.id };
  },
});

// --- A pack's own code -----------------------------------------------------------------------------

export const rewardShoutOut = defineOperation({
  name: "reward.shoutOut",
  description:
    "From a pack's own code: the next milestone to post a shout-out for, marked as posted with this " +
    "call. The host picks it and says the name, a first name and last initial, only for somebody who " +
    "said yes to shout-outs and is grown. Null when there is none.",
  input: z.object({}),
  output: z.object({
    next: milestoneOut.extend({ id: z.string(), name: z.string() }).nullable(),
  }),
  permission: "records:write",
  risk: "write",
  audiences: ["staff"],
  toolOnly: true,
  automationsToo: true,
  mcp: { expose: false },
  redactResult: ["name"],
  async handler(_input, ctx) {
    return { next: await nextShoutOut(ctx) };
  },
});

// --- The host's own step ---------------------------------------------------------------------------

export const rewardStep = defineOperation({
  name: "reward.step",
  description:
    "Platform use only (the minute cron, as the host): move one friend, one reward or one milestone " +
    "a step on. moved is false when there is nothing to do yet.",
  input: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("friend"), id: z.string().max(64) }).strict(),
    z.object({ kind: z.literal("reward"), id: z.string().max(64) }).strict(),
    z
      .object({
        kind: z.literal("off"),
        id: z.string().max(64).describe("Money off a payment that won't come (pof_…)"),
      })
      .strict(),
    z
      .object({
        kind: z.literal("milestone"),
        personId: z.string().max(64),
        unit: z.enum(["visits", "years"]),
        reached: z.number().int().min(1),
        at: z.string(),
      })
      .strict(),
  ]),
  output: z.object({ moved: z.boolean() }),
  permission: "records:write",
  risk: "write",
  actors: ["automation"],
  hostStep: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    if (ctx.origin.surface !== "system") {
      throw new ForbiddenError("reward.step is the host's own step: only the platform calls it", {
        rule: "rewards",
        reason: "host_only",
      });
    }
    const { db } = ctx;
    if (input.kind === "milestone") {
      const { kind: _, ...one } = input;
      return { moved: (await reach(ctx, await loadRewards(db), one)) !== null };
    }
    if (input.kind === "friend") {
      const row = await db
        .selectFrom("core_referral")
        .selectAll()
        .where("id", "=", input.id)
        .where("state", "in", ["invited", "joined"])
        .executeTakeFirst();
      return { moved: row ? await moveReferral(ctx, row) : false };
    }
    if (input.kind === "reward") {
      const row = await db
        .selectFrom("core_reward")
        .selectAll()
        .where("id", "=", input.id)
        .executeTakeFirst();
      return { moved: row ? await carryOn(ctx, row) : false };
    }
    const row = await db
      .selectFrom("core_payment_off")
      .selectAll()
      .where("id", "=", input.id)
      .where("state", "=", "waiting")
      .executeTakeFirst();
    return { moved: row ? (await takeOffPayment(ctx, row, true)) === "off" : false };
  },
});

export const rewardOperations = [
  rewardSettingsGet,
  rewardSettingsUpdate,
  rewardList,
  rewardToday,
  rewardTakeBack,
  rewardHandOver,
  rewardShoutOut,
  rewardStep,
] as const;
