/**
 * A test's "some day, at some local hour" (issue #779). `minuteFrom(n * DAY)` and
 * `Date.now() + n * DAY` land on the same clock time as now, so late in the evening in the
 * organisation's zone a local date taken from them is a day off from the UTC one. `atLocal`
 * anchors at a fixed local hour instead. `pnpm lint` (scripts/check-local-anchor.mjs) refuses the
 * old shapes in a test that calls `localDate(`.
 */

/** The zone's wall clock at `ms`, read as if it were UTC: its offset from `ms` is the zone's. */
function wallAsUtc(ms: number, zone: string): number {
  const p: Record<string, number> = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(ms))
      .map((x) => [x.type, Number(x.value)]),
  );
  const at = (k: string) => p[k] ?? 0;
  return Date.UTC(at("year"), at("month") - 1, at("day"), at("hour"), at("minute"), at("second"));
}

/**
 * Epoch ms of `hour`:00 local time in `zone`, `daysFromNow` calendar days from today's local date
 * (negative: past). Right at any hour of the day and across a daylight-saving change.
 */
export function atLocal(daysFromNow: number, hour = 12, zone: string): number {
  const now = Date.now();
  const today = new Date(wallAsUtc(now, zone));
  const wanted = Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate() + daysFromNow,
    hour,
  );
  const guess = wanted - (wallAsUtc(wanted, zone) - wanted);
  return wanted - (wallAsUtc(guess, zone) - guess);
}
