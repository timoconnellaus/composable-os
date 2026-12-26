// Health answers that hold (stage 177, ADR 2370): the business's settings. Off until a human admin
// turns it on, which the settings page says to ask a lawyer about first: what a business may turn
// someone away for, what it must offer instead and how long answers are kept is the law's to say.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { z } from "zod";
import { loadSetting } from "../orders/settings.ts";

export const HEALTH_SETTING = "health_holds";

/** What the person's letter should say, as they read it. A business may change it. */
export const LETTER_WORDS = "It should say you're OK to train, and anything to avoid.";

export const healthSettingsSchema = z.object({
  on: z.boolean().default(false).describe("Whether a yes can hold anybody, and any hold counts"),
  letterMonths: z
    .number()
    .int()
    .min(1)
    .max(60)
    .default(12)
    .describe("How long a doctor's letter is good for, unless staff say another date"),
  keepYears: z
    .number()
    .int()
    .min(1)
    .max(50)
    .default(7)
    .describe("How long answers and letters are kept after someone is erased"),
  childrenUntil: z
    .number()
    .int()
    .min(18)
    .max(40)
    .default(25)
    .describe("A child's are kept until they are this old, when that is later"),
  letterWords: z
    .string()
    .trim()
    .min(1)
    .max(300)
    .default(LETTER_WORDS)
    .describe("What a doctor's letter should say, as the person reads it"),
});
export type HealthSettings = z.infer<typeof healthSettingsSchema>;

export const HEALTH_DEFAULTS: HealthSettings = healthSettingsSchema.parse({});

/** The settings; the defaults (off) when none are set or what is stored cannot be read. */
export const loadHealthSettings = async (db: Kysely<CoreDatabase>): Promise<HealthSettings> =>
  (await loadSetting(db, HEALTH_SETTING, healthSettingsSchema)) ?? HEALTH_DEFAULTS;
