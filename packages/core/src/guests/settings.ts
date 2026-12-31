// What a business lets its members do about guests (stage 181, ADR 2410): Settings, Guests. One
// setting, `guests`, kept as JSON. With no row it is off, as before the stage.
import { type CoreDatabase, jsonColumnOf } from "@composable-os/db";
import type { Kysely } from "kysely";
import { z } from "zod";

export const GUESTS_SETTING = "guests";
/** A plan or a pass somebody can hold, as door settings name one (`planKey`). */
const planKeySchema = z.string().min(3).max(200);

const times = z.number().int().min(1).max(100).nullable();
const sameSchema = z
  .object({
    month: times.describe("Times in one calendar month; null: no limit"),
    year: times.describe("Times in any 12 months; null: no limit"),
    ever: times.describe("Times ever; null: no limit"),
  })
  .strict();
export type SameLimits = z.infer<typeof sameSchema>;

export const PRICES = ["casual", "amount", "none", "no"] as const;

export const guestSettingsSchema = z
  .object({
    on: z.boolean().describe("Customers can bring a guest"),
    atOnce: z.number().int().min(1).max(20).describe("How many one customer may bring at a time"),
    same: sameSchema.describe("How often the same person can be brought, whoever brings them"),
    memberThere: z.boolean().describe("A guest gets in only while who brought them is there"),
    price: z
      .enum(PRICES)
      .describe(
        "What a guest costs once the free ones are used: casual, what anyone pays for one; amount; " +
          "none, nothing; no, a guest can't come",
      ),
    amount: z
      .number()
      .int()
      .min(1)
      .max(100_000)
      .nullable()
      .describe(
        "For amount, and for a visit with no class, which has no casual price: minor units",
      ),
    passes: z
      .array(planKeySchema)
      .max(200)
      .describe("The passes a visit can be taken from to pay for a guest (object:id)"),
    youngest: z.number().int().min(1).max(99).nullable().describe("The youngest guest; null: any"),
    visits: z.boolean().describe("A guest may come for a visit, with no class or room booked"),
    plans: z
      .array(
        z
          .object({
            plan: planKeySchema.describe("The plan or pass (object:id)"),
            may: z.boolean().describe("Whoever has it may bring somebody"),
            free: z.number().int().min(0).max(100).describe("Free ones it gives; 0: none"),
            per: z.enum(["month", "year"]).describe("A calendar month or year; they don't add up"),
            atOnce: z
              .number()
              .int()
              .min(1)
              .max(20)
              .nullable()
              .describe("At a time, for this plan; null: as for everyone"),
          })
          .strict(),
      )
      .max(500)
      .describe("Plans and passes that differ; any other may bring somebody, with no free ones"),
    things: z
      .array(
        z
          .object({
            object: z.string().min(1).max(80),
            id: z.string().min(1).max(64),
            may: z.boolean().describe("Guests may come to it"),
            same: sameSchema
              .nullable()
              .describe("How often the same person may come to this one, as well as `same`"),
          })
          .strict(),
      )
      .max(500)
      .describe("Class types and rooms that differ; guests may come to any other"),
  })
  .strict();
export type GuestSettings = z.infer<typeof guestSettingsSchema>;

/** What a business starts from. */
export const GUESTS_UNSET: GuestSettings = {
  on: false,
  atOnce: 1,
  same: { month: null, year: 3, ever: null },
  memberThere: true,
  price: "casual",
  amount: null,
  passes: [],
  youngest: 16,
  visits: true,
  plans: [],
  things: [],
};

export async function loadGuestSettings(db: Kysely<CoreDatabase>): Promise<GuestSettings> {
  const row = await db
    .selectFrom("core_settings")
    .select("value")
    .where("key", "=", GUESTS_SETTING)
    .executeTakeFirst();
  const read = guestSettingsSchema.partial().safeParse(row ? jsonColumnOf(db, row.value) : {});
  return { ...GUESTS_UNSET, ...(read.success ? read.data : {}) };
}

export type PlanRule = GuestSettings["plans"][number];

/** What a plan says of guests, set or not. */
export const planRule = (settings: GuestSettings, plan: string): PlanRule =>
  settings.plans.find((p) => p.plan === plan) ?? {
    plan,
    may: true,
    free: 0,
    per: "month",
    atOnce: null,
  };
