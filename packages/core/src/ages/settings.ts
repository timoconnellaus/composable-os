// The business's choices about ages and families (stages 144 and 163, ADRs 2041 and 2230 to 2234),
// Settings → Ages and families:
//
// - `age_join_from`: the youngest who may join, a whole number of years; no row: any age. It is the
//   youngest age of everything that gives none of its own.
// - `age_signing`: under this age a parent or guardian agrees first, 16 or 18; no row: 18. The
//   database reads it too (`core_signing_age`, migration 2240), so a business's agreements triggers
//   and the host never disagree about who is a child.
// - `family_parents_add`: a parent may add a child from their own account. No row: no, as before.
//   The gym product turns it on for a new gym (products/gym/setup.ts).
// - `family_parent_signs`: a parent or guardian signs that a child may join, before they do. No row:
//   no. It stays off until a lawyer has read it (ADR 2232).
// - `family_too_old`: what happens to a plan someone is getting too old for; no row: ask the family.
// - `family_tell_weeks`: how many weeks before they are told; no row: 4.
// - `family_sign_in_from`: the youngest with a sign-in of their own; no row: 13.
// - `adult_under`: under this age an adult must be with them (ADR 2270); no row: off.
// - `adult_most`: how many children one adult can bring; no row: 2.
// - `adult_place`: whether that adult needs a place of their own; no row: they just stay.
//   What gives none of its own (a class type, a room) has these three.
import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import { ADULT_MOST_MAX, ADULT_PLACES, ADULT_UNDER_MAX, type AdultPlace } from "@composable-os/sdk";
import type { Kysely } from "kysely";
import { z } from "zod";
import type { HandlerContext } from "../operation.ts";
import { rowUserId } from "../users.ts";

export const JOIN_FROM_SETTING = "age_join_from";
export const SIGNING_AGE_SETTING = "age_signing";
export const DEFAULT_SIGNING_AGE = 18;

export const joinFromSchema = z
  .number()
  .int()
  .min(1)
  .max(99)
  .nullable()
  .describe("The youngest who may join, in years; null for any age");
export const signingAgeSchema = z
  .union([z.literal(16), z.literal(18)])
  .describe("Under this age a parent or guardian agrees first: 16 or 18");

export const PARENTS_ADD_SETTING = "family_parents_add";
export const PARENT_SIGNS_SETTING = "family_parent_signs";
export const TOO_OLD_SETTING = "family_too_old";
export const TELL_WEEKS_SETTING = "family_tell_weeks";
export const SIGN_IN_FROM_SETTING = "family_sign_in_from";

export const TOO_OLD = ["move", "end", "ask"] as const;
export type TooOld = (typeof TOO_OLD)[number];
export const tooOldSchema = z
  .enum(TOO_OLD)
  .describe(
    "When someone is too old for their plan: move them to the plan that plan names, end it, or " +
      "ask the family",
  );
export const tellWeeksSchema = z
  .number()
  .int()
  .min(1)
  .max(12)
  .describe("How many weeks before that birthday the family is told");
export const signInFromSchema = z
  .number()
  .int()
  .min(0)
  .max(18)
  .describe("The youngest who may have a sign-in of their own, in years");

export const ADULT_UNDER_SETTING = "adult_under";
export const ADULT_MOST_SETTING = "adult_most";
export const ADULT_PLACE_SETTING = "adult_place";
export const DEFAULT_ADULT_MOST = 2;

export const adultUnderSchema = z
  .number()
  .int()
  .min(1)
  .max(ADULT_UNDER_MAX)
  .nullable()
  .describe("Under this age an adult must be with them, in years; null for no age");
export const adultMostSchema = z
  .number()
  .int()
  .min(1)
  .max(ADULT_MOST_MAX)
  .describe("How many children one adult can bring");
export const adultPlaceSchema = z
  .enum(ADULT_PLACES)
  .describe("stays: the adult takes no place; place: they need one of their own");

export interface AgeSettings {
  joinFrom: number | null;
  signingAge: 16 | 18;
  parentsAdd: boolean;
  parentSigns: boolean;
  tooOld: TooOld;
  tellWeeks: number;
  signInFrom: number;
  adultUnder: number | null;
  adultMost: number;
  adultPlace: AdultPlace;
}

export const DEFAULT_TELL_WEEKS = 4;
export const DEFAULT_SIGN_IN_FROM = 13;

/** Which row keeps each setting. */
const KEYS = {
  joinFrom: JOIN_FROM_SETTING,
  signingAge: SIGNING_AGE_SETTING,
  parentsAdd: PARENTS_ADD_SETTING,
  parentSigns: PARENT_SIGNS_SETTING,
  tooOld: TOO_OLD_SETTING,
  tellWeeks: TELL_WEEKS_SETTING,
  signInFrom: SIGN_IN_FROM_SETTING,
  adultUnder: ADULT_UNDER_SETTING,
  adultMost: ADULT_MOST_SETTING,
  adultPlace: ADULT_PLACE_SETTING,
} as const satisfies Record<keyof AgeSettings, string>;

export async function loadAgeSettings(db: Kysely<CoreDatabase>): Promise<AgeSettings> {
  const rows = await db
    .selectFrom("core_settings")
    .select(["key", "value"])
    .where("key", "in", Object.values(KEYS))
    .execute();
  const read = (key: string) => {
    const row = rows.find((r) => r.key === key);
    return row ? jsonColumn<unknown>(row.value) : null;
  };
  const or = <T>(schema: z.ZodType<T>, key: string, otherwise: T): T => {
    const parsed = schema.safeParse(read(key));
    return parsed.success ? parsed.data : otherwise;
  };
  return {
    joinFrom: or(joinFromSchema, JOIN_FROM_SETTING, null),
    // As the database reads it: 16 only when it is exactly that.
    signingAge: read(SIGNING_AGE_SETTING) === 16 ? 16 : DEFAULT_SIGNING_AGE,
    parentsAdd: read(PARENTS_ADD_SETTING) === true,
    parentSigns: read(PARENT_SIGNS_SETTING) === true,
    tooOld: or(tooOldSchema, TOO_OLD_SETTING, "ask"),
    tellWeeks: or(tellWeeksSchema, TELL_WEEKS_SETTING, DEFAULT_TELL_WEEKS),
    signInFrom: or(signInFromSchema, SIGN_IN_FROM_SETTING, DEFAULT_SIGN_IN_FROM),
    adultUnder: or(adultUnderSchema, ADULT_UNDER_SETTING, null),
    adultMost: or(adultMostSchema, ADULT_MOST_SETTING, DEFAULT_ADULT_MOST),
    adultPlace: or(adultPlaceSchema, ADULT_PLACE_SETTING, "stays"),
  };
}

/** Queues what changed of the settings and records the change. */
export function queueAgeSettings(
  ctx: Pick<HandlerContext, "db" | "write" | "now" | "user" | "recordChange">,
  before: AgeSettings,
  after: AgeSettings,
): void {
  const put = (key: string, value: AgeSettings[keyof AgeSettings]) =>
    value === null
      ? ctx.db.deleteFrom("core_settings").where("key", "=", key)
      : ctx.db
          .insertInto("core_settings")
          .values({
            key,
            value: JSON.stringify(value),
            updated_at: ctx.now,
            updated_by: rowUserId(ctx.user),
          })
          .onConflict((oc) =>
            oc.column("key").doUpdateSet({
              value: JSON.stringify(value),
              updated_at: ctx.now,
              updated_by: rowUserId(ctx.user),
            }),
          );
  for (const [name, key] of Object.entries(KEYS) as [keyof AgeSettings, string][]) {
    const was = before[name];
    const is = after[name];
    if (was === is) continue;
    ctx.write(put(key, is));
    ctx.recordChange({
      object: "settings",
      id: key,
      action: "update",
      before: { value: was },
      after: { value: is },
    });
  }
}
