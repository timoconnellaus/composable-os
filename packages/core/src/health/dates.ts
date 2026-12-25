import { localParts } from "../time/local.ts";

/** The date (YYYY-MM-DD) that many months after `now`, in the business's calendar. */
export function addMonths(now: string, months: number, timeZone: string): string {
  const p = localParts(now, timeZone);
  const index = p.month - 1 + months;
  const year = p.year + Math.floor(index / 12);
  const month = index % 12;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(p.day, last))).toISOString().slice(0, 10);
}
