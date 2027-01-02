// What a business gives for a friend, a milestone or nothing at all (stage 189): Settings, Rewards.
// One setting, `rewards`, kept as JSON. With no row all of it is off, as before the stage.
import { type CoreDatabase, jsonColumnOf } from "@composable-os/db";
import type { Kysely } from "kysely";
import { z } from "zod";

export const REWARDS_SETTING = "rewards";
const planKeySchema = z.string().min(3).max(200);
const minor = z.number().int().min(1).max(100_000);
const itemId = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/, "An id: letters, digits, - and _");

/** What one person gets for a friend. */
export const giveSchema = z
  .discriminatedUnion("what", [
    z.object({ what: z.literal("nothing") }).strict(),
    z.object({ what: z.literal("off"), amount: minor.describe("Off their next payment") }).strict(),
    z.object({ what: z.literal("credit"), amount: minor.describe("Credit") }).strict(),
    z
      .object({
        what: z.literal("free"),
        count: z.number().int().min(1).max(26),
        unit: z.enum(["week", "month", "payment"]),
      })
      .strict(),
  ])
  .describe("nothing; off: money off the next payment; credit; free: time added to their plan");
export type Give = z.infer<typeof giveSchema>;

const milestoneGive = z
  .discriminatedUnion("what", [
    z.object({ what: z.literal("nothing") }).strict(),
    z
      .object({
        what: z.literal("credit"),
        amount: minor,
        months: z.number().int().min(1).max(36).describe("Months until it runs out"),
      })
      .strict(),
    z.object({ what: z.literal("visit") }).strict(),
    z.object({ what: z.literal("words"), words: z.string().trim().min(1).max(80) }).strict(),
  ])
  .describe("nothing; credit that runs out; visit: one to give a friend; words: a gift by hand");

const milestoneSchema = z
  .object({
    id: itemId,
    unit: z.enum(["visits", "years"]),
    at: z.number().int().min(1).max(10_000),
    shoutOut: z.boolean().describe("Post it, for whoever said yes to shout-outs"),
    give: milestoneGive,
  })
  .strict();
export type Milestone = z.infer<typeof milestoneSchema>;

const perkSchema = z
  .object({
    id: itemId,
    name: z.string().trim().min(1).max(60).describe("The business that gives it"),
    words: z.string().trim().min(1).max(120).describe("The offer: 10% off coffee"),
    code: z.string().trim().min(1).max(40).nullable().describe("null: they show the screen"),
    picture: z.string().max(64).nullable().describe("A picture from the library (med_…)"),
    plans: z.array(planKeySchema).max(200).describe("Only these plans; empty: any"),
    locations: z.array(z.string().max(64)).max(200).describe("Only home here; empty: anywhere"),
    months: z.number().int().min(0).max(120).describe("After this many months as a customer"),
  })
  .strict();
export type Perk = z.infer<typeof perkSchema>;

const friendsSchema = z
  .object({
    on: z.boolean(),
    member: giveSchema.describe("What who sent the link gets"),
    friend: giveSchema.describe("What the friend gets"),
    stay: z
      .object({
        unit: z.enum(["days", "payments"]),
        count: z.number().int().min(1).max(365),
      })
      .strict()
      .describe("How long the friend stays, or how many payments they make, first"),
    plans: z
      .array(planKeySchema)
      .max(200)
      .nullable()
      .describe("The plans that count (object:id); null: every plan paid for again and again"),
    most: z.number().int().min(1).max(100).nullable().describe("Most in 12 months; null: any"),
    joinWithin: z.number().int().min(1).max(365).describe("Days to join after using the link"),
  })
  .strict();
export type FriendTerms = z.infer<typeof friendsSchema>;

export const rewardSettingsSchema = z
  .object({
    friends: friendsSchema,
    visit: z
      .object({
        pass: planKeySchema.nullable().describe("The pass a friend is given; null: off"),
        every: z.enum(["month", "once"]),
        days: z.number().int().min(1).max(90).describe("Days until the link runs out"),
      })
      .strict()
      .describe("A visit to give away"),
    milestonesOn: z.boolean(),
    milestones: z.array(milestoneSchema).max(40),
    perks: z.array(perkSchema).max(100),
  })
  .strict();
export type RewardSettings = z.infer<typeof rewardSettingsSchema>;

/** What a business starts from: off, with what most give already typed. */
export const REWARDS_UNSET: RewardSettings = {
  friends: {
    on: false,
    member: { what: "off", amount: 3000 },
    friend: { what: "off", amount: 3000 },
    stay: { unit: "days", count: 14 },
    plans: null,
    most: null,
    joinWithin: 90,
  },
  visit: { pass: null, every: "month", days: 14 },
  milestonesOn: false,
  milestones: [50, 100].map((at) => ({
    id: `visits-${at}`,
    unit: "visits" as const,
    at,
    shoutOut: true,
    give: { what: "nothing" as const },
  })),
  perks: [],
};

export interface StoredRewards extends RewardSettings {
  /** When milestones were turned on: nothing before it is given for. */
  milestonesSince: string | null;
}

export async function loadRewards(db: Kysely<CoreDatabase>): Promise<StoredRewards> {
  const row = await db
    .selectFrom("core_settings")
    .select("value")
    .where("key", "=", REWARDS_SETTING)
    .executeTakeFirst();
  const read = rewardSettingsSchema
    .partial()
    .extend({ milestonesSince: z.string().nullable().optional() })
    .safeParse(row ? jsonColumnOf(db, row.value) : {});
  const set = read.success ? read.data : {};
  return { ...REWARDS_UNSET, ...set, milestonesSince: set.milestonesSince ?? null };
}
