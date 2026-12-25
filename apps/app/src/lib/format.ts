// Small display helpers shared by lists and record pages.
import {
  addDays,
  dateIn,
  END_OF_DAY,
  formatClockValue,
  formatDay,
  formatDayTime,
  formatMinuteOfDay,
} from "@composable-os/client";

export function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "?"
  );
}

const pad2 = (n: number) => String(n).padStart(2, "0");

// Dates and clock times read as `@composable-os/client`'s display helpers word them (issue #577):
// `3 Dec 2026`, `6:00 am`. Nothing here formats one itself.

/** A moment's local calendar day, `YYYY-MM-DD`: today's when none is given. */
export function localDay(date: Date = new Date()): string {
  return dateIn(date);
}

/** A moment as a `datetime-local` input's value (`YYYY-MM-DDTHH:mm`), in local time. */
export function localDateTimeInput(date: Date): string {
  return `${localDay(date)}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/**
 * A moment (`3 Dec 2026, 9:30 am`) in `zone`, or on this device when none is named; what does not
 * parse as itself.
 */
export function formatDateTime(value: string | null | undefined, zone?: string | null): string {
  return formatDayTime(value, zone ? { zone } : {}) || (value ?? "");
}

/** A date, or an instant's local day. A date-only value (YYYY-MM-DD) is that calendar day. */
export function formatDate(value: string | null | undefined): string {
  return formatDay(value) || (value ?? "");
}

/**
 * The day something about a person ends, said as the host says it to them (`Tue 16 Feb`): in the
 * business's zone, with its year only when it is not this one.
 */
export function holdDay(value: string, zone?: string): string {
  const year = dateIn(value, zone).slice(0, 4) !== dateIn(new Date(), zone).slice(0, 4);
  return formatDay(value, { ...(zone ? { zone } : {}), weekday: "short", year });
}

/** Tomorrow in `zone`, `YYYY-MM-DD`: the first day something can end on. */
export function nextDay(zone: string): string {
  return addDays(dateIn(new Date(), zone), 1);
}

/**
 * Whether a moment is the host's marker for a whole day (its last millisecond in UTC): a
 * date-only deadline such as a deposit's balance due, or one the order page extended to a day.
 */
export function isEndOfUtcDay(value: string): boolean {
  return /T23:59:59\.999Z$/.test(value);
}

/**
 * The day a deadline falls on: the UTC day for a whole-day marker (in local time it would be the
 * day after east of UTC), else the moment's local day, as any other instant.
 */
export function formatDueDay(value: string | null | undefined): string {
  if (!value || !isEndOfUtcDay(value)) return formatDate(value);
  return formatDay(value, { zone: "UTC" }) || value;
}

/**
 * Minutes after midnight as a clock time ("12:38 pm"); as an upper bound (`end`), 1440 is
 * `END_OF_DAY` ("classes before midnight").
 */
export { END_OF_DAY, formatMinuteOfDay as formatTimeOfDay };

/** Minutes after midnight as a time input's value (`HH:mm`). */
export function timeInputOf(minutes: number): string {
  const m = Math.round(minutes) % 1440;
  return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
}

/** A time input's value (`HH:mm`) as minutes after midnight, or null. */
export function minutesOf(input: string): number | null {
  const match = /^(\d{2}):(\d{2})/.exec(input);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/**
 * A number in a field's declared display format (ADR 0023, amended 2026-11-30): a clock time, an
 * upper bound's clock time or a weekday's name; null for a number without one. Lists, cards,
 * filters and the CSV export say it the same way.
 */
export function formatNumberIn(format: unknown, value: number): string | null {
  if (format === "timeOfDay") return formatMinuteOfDay(value);
  if (format === "timeOfDayEnd") return formatMinuteOfDay(value, { end: true });
  if (format === "weekday") return formatWeekday(value);
  return null;
}

/**
 * A text in a field's declared display format: a time of day kept as `HH:MM` (`timeOfDay`, COS-61)
 * as a clock time, the way a number time of day reads ("6:00 am"); null for a text without one.
 */
export function formatTextIn(format: unknown, value: string): string | null {
  return format === "timeOfDay" ? formatClockValue(value) : null;
}

/** ISO weekdays, 1 Monday to 7 Sunday. */
export const WEEKDAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

/** An ISO weekday (1 Monday to 7 Sunday) as its name; anything else as itself. */
export function formatWeekday(day: number): string {
  return WEEKDAY_NAMES[day - 1] ?? String(day);
}

/**
 * A structured document (ADR 0445) in words, never its JSON: its name when it has one and how
 * many of each list it holds ("Press · 2 blocks"). Empty lists are left out.
 */
export function documentSummary(value: unknown): string {
  if (Array.isArray(value)) return counted(value.length, "item");
  if (!value || typeof value !== "object") return "";
  const parts: string[] = [];
  const record = value as Record<string, unknown>;
  for (const key of ["name", "title", "label"]) {
    if (typeof record[key] === "string" && record[key]) {
      parts.push(record[key] as string);
      break;
    }
  }
  for (const [key, entry] of Object.entries(record)) {
    if (Array.isArray(entry) && entry.length) parts.push(counted(entry.length, wordsOf(key)));
  }
  return parts.join(" · ");
}

/** A camelCase key as lowercase words: `mustRead` is "must read". */
function wordsOf(key: string): string {
  return key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
}

/** "1 week", "3 weeks": a plural key made singular for one. */
function counted(n: number, plural: string): string {
  const one = plural.endsWith("ies")
    ? `${plural.slice(0, -3)}y`
    : plural.endsWith("s") && !plural.endsWith("ss")
      ? plural.slice(0, -1)
      : plural;
  const many = plural.endsWith("s") ? plural : `${plural}s`;
  return `${n} ${n === 1 ? one : many}`;
}

/** A display string for any field value (arrays joined, booleans as Yes/No). */
export function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  if (Array.isArray(value)) return value.map(formatValue).filter(Boolean).join(", ");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/** One value of a diff as display text (lists of emails/phones show their main value). */
export function diffValue(value: unknown): string {
  // A long value a pending action's stored preview cut short (ADR 0090).
  if (
    value &&
    typeof value === "object" &&
    (value as { $truncated?: unknown }).$truncated === true
  ) {
    const { head, length } = value as { head?: unknown; length?: unknown };
    return `${String(head ?? "")} [truncated, ${Number(length ?? 0).toLocaleString()} characters]`;
  }
  if (Array.isArray(value)) {
    return (
      value
        .map((item) =>
          item && typeof item === "object"
            ? String(
                (item as Record<string, unknown>).email ??
                  (item as Record<string, unknown>).number ??
                  (item as Record<string, unknown>).url ??
                  JSON.stringify(item),
              )
            : formatValue(item),
        )
        .join(", ") || "empty"
    );
  }
  return formatValue(value) || "empty";
}

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
];

/** "10 minutes ago", "yesterday", "in 6 days"; "just now" under a minute. */
export function formatRelative(value: string | null | undefined, now: number = Date.now()): string {
  if (!value) return "";
  const at = new Date(value).getTime();
  if (Number.isNaN(at)) return value;
  const seconds = Math.round((at - now) / 1000);
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return relative.format(Math.trunc(seconds / size), unit);
  }
  return "just now";
}
