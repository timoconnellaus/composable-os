// When an amount put in now runs out (ADR 2150): at the end of the day, in the business's time
// zone, so many months or years on. The 31st of a longer month is the last day of a shorter one.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { loadCreditMonths, loadGiftCardYears } from "../orders/settings.ts";
import { loadGeneralSettings } from "../settings.ts";
import {
  addLocalDays,
  localDateStart,
  localDay,
  localParts,
  parseLocalDate,
} from "../time/local.ts";

type Db = Kysely<CoreDatabase>;

/** The end of the day `months` on from `now`, as the moment the next day starts. */
export function endOfDayAfter(now: string, months: number, timeZone: string): string {
  const at = localParts(now, timeZone);
  const month = at.month - 1 + months;
  const year = at.year + Math.floor(month / 12);
  const last = new Date(Date.UTC(year, (month % 12) + 1, 0)).getUTCDate();
  const day = { year, month: (month % 12) + 1, day: Math.min(at.day, last) };
  return new Date(localDateStart(addLocalDays(day, 1), timeZone)).toISOString();
}

/** The last day something can be used (`2026-06-30`): it runs out as the next day starts. */
export const lastDayOf = (expiresAt: string, timeZone: string): string =>
  localDay(Date.parse(expiresAt) - 1, timeZone).date;

/** When credit given now runs out, by the setting; null when it never does. */
export async function creditExpiry(db: Db, now: string): Promise<string | null> {
  const months = await loadCreditMonths(db);
  return months ? endOfDayAfter(now, months, (await loadGeneralSettings(db)).timezone) : null;
}

/** When a gift card paid for now runs out. */
export async function giftCardExpiry(db: Db, now: string): Promise<string> {
  const years = await loadGiftCardYears(db);
  return endOfDayAfter(now, years * 12, (await loadGeneralSettings(db)).timezone);
}

/** The end of a day named by a person (`2026-12-25`), or null when it is no day or has passed. */
export async function endOfNamedDay(db: Db, date: string, now: string): Promise<string | null> {
  const day = parseLocalDate(date);
  if (!day) return null;
  const { timezone } = await loadGeneralSettings(db);
  const end = new Date(localDateStart(addLocalDays(day, 1), timezone)).toISOString();
  return end > now ? end : null;
}
