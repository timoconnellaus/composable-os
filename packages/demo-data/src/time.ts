// Dates for a dataset, relative to its anchor day, in the business's own time zone. A local time
// (Monday 06:00) becomes the instant it is there, whatever the offset that day.

/** Days after `date` (YYYY-MM-DD; negative for before). */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 0 for Monday … 6 for Sunday. */
export function weekday(date: string): number {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
}

export const WEEKDAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

/** The zone's offset from UTC in minutes at an instant. */
function offsetMinutes(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second"));
  return Math.round((asUtc - instant.getTime()) / 60_000);
}

/** The instant (ISO) of a local date and time (`HH:MM`) in a zone. */
export function localInstant(date: string, time: string, timeZone: string): string {
  const guess = new Date(`${date}T${time}:00Z`);
  const first = offsetMinutes(guess, timeZone);
  const at = new Date(guess.getTime() - first * 60_000);
  // Once more, for a day the offset changes.
  const second = offsetMinutes(at, timeZone);
  return new Date(guess.getTime() - second * 60_000).toISOString();
}

/** Minutes after an instant (ISO). */
export function addMinutes(instant: string, minutes: number): string {
  return new Date(Date.parse(instant) + minutes * 60_000).toISOString();
}
