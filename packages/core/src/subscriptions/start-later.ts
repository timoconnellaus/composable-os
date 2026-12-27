// Starting a plan on a later day than the one they join on (stage 161, ADR 2213): which days may be
// chosen, and the moment the first payment is taken. The provider holds a first payment at least 48
// hours ahead, so the soonest day is two or three days on; a sooner start is today.
import { ValidationError } from "../errors.ts";
import {
  addLocalDays,
  localDateStart,
  localParts,
  parseLocalDate,
  wallClockToIso,
} from "../time/local.ts";
import { HOLD_AT_LEAST_MS } from "./terms.ts";

const dateOf = (d: { year: number; month: number; day: number }) =>
  `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;

/** Midday, as a shared payment day is: the provider's own day is the same one nearly everywhere. */
const paidAt = (d: { year: number; month: number; day: number }, timeZone: string) =>
  wallClockToIso({ ...d, hour: 12, minute: 0, second: 0 }, timeZone);

/** The first and last day somebody joining now may start on; null: today only. */
export function startChoice(
  now: string,
  within: number,
  timeZone: string,
): { from: string; to: string } | null {
  const today = localParts(now, timeZone);
  let days = 2;
  while (
    Date.parse(paidAt(addLocalDays(today, days), timeZone)) <
    Date.parse(now) + HOLD_AT_LEAST_MS
  ) {
    days += 1;
  }
  if (days > within) return null;
  return { from: dateOf(addLocalDays(today, days)), to: dateOf(addLocalDays(today, within)) };
}

/** When the first payment is taken for a start on `date`, or refused. */
export function startOn(
  date: string,
  choice: { from: string; to: string } | null,
  timeZone: string,
): string {
  const day = parseLocalDate(date);
  if (!day || !choice || date < choice.from || date > choice.to) {
    throw new ValidationError(
      choice
        ? `Choose a start day from ${choice.from} to ${choice.to}, or start today`
        : "This starts today",
      { field: "startsOn", rule: "start_day", ...(choice ?? {}) },
    );
  }
  return paidAt(day, timeZone);
}

/** The start of the day `payment` is on: what they join for is theirs from that morning. */
export function morningOf(payment: string, timeZone: string): string {
  return new Date(localDateStart(localParts(payment, timeZone), timeZone)).toISOString();
}
