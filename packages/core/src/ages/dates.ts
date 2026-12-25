// Ages worked out from a date of birth (stage 144, ADR 2040): whole years or months old on a day,
// both as `YYYY-MM-DD` dates of the business's own calendar. The database's `core_age_on`
// (migration 2240) counts years the same way; test/ages.test.ts holds the two equal.
import type { AgeRange, AgeUnit } from "@composable-os/sdk";
import { z } from "zod";
import { parseLocalDate } from "../time/local.ts";

/** The earliest date of birth taken (the database's CHECK says the same). */
export const EARLIEST_BIRTH = "1900-01-01";

export const birthDateSchema = z
  .string()
  .refine((date) => parseLocalDate(date) !== null, "That is not a real date")
  .refine((date) => date >= EARLIEST_BIRTH, "That is too long ago to be a date of birth")
  .describe("A date of birth, YYYY-MM-DD");

/** A real date's year, month and day; a RangeError for anything else. */
function partsOf(date: string) {
  const parts = parseLocalDate(date);
  if (!parts) throw new RangeError("Not a date");
  return parts;
}

/**
 * How old someone is on a day, in whole years or months; negative before they were born. A birthday
 * on 29 February counts on 1 March in a year with no 29th (28 February is the day before it), and
 * so for months: someone born on the 31st is a month older on the 1st when a month has no 31st.
 */
export function ageOn(birthDate: string, day: string, unit: AgeUnit = "years"): number {
  const born = partsOf(birthDate);
  const on = partsOf(day);
  const months = (on.year - born.year) * 12 + (on.month - born.month) - (on.day < born.day ? 1 : 0);
  return unit === "months" ? months : Math.floor(months / 12);
}

/** Someone's age in words: "9", "14 months" for an age counted in months, "1 month". */
export function ageInWords(age: number, unit: AgeRange["in"]): string {
  if (unit === "years") return String(age);
  return `${age} ${age === 1 ? "month" : "months"} old`;
}
