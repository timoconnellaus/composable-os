// Small display helpers shared by lists and record pages.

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

/** A moment's local calendar day, `YYYY-MM-DD`: today's when none is given. */
export function localDay(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** A moment as a `datetime-local` input's value (`YYYY-MM-DDTHH:mm`), in local time. */
export function localDateTimeInput(date: Date): string {
  return `${localDay(date)}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

const dateTime = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
const dateOnly = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : dateTime.format(date);
}

/** A date, or an instant's local day. A date-only value (YYYY-MM-DD) is that calendar day. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return "";
  // Parsed as local midnight: as an instant it would be midnight UTC, the day before west of UTC.
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : dateOnly.format(date);
}

const utcDateOnly = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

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
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : utcDateOnly.format(date);
}

const clock = new Intl.DateTimeFormat("en", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "UTC",
});

/** What an upper bound of 1440 minutes reads as: the end of the day, not 12 am. */
export const END_OF_DAY = "End of day";

/**
 * Minutes after midnight as a clock time ("12:38 pm"); a number outside a day as itself. As an
 * upper bound (`end`), 1440 is the end of the day ("classes before midnight").
 */
export function formatTimeOfDay(minutes: number, { end = false }: { end?: boolean } = {}): string {
  if (!Number.isFinite(minutes) || minutes < 0 || minutes > 1440) return String(minutes);
  if (minutes === 1440 && end) return END_OF_DAY;
  return clock
    .format(new Date(Date.UTC(1970, 0, 1, 0, Math.round(minutes) % 1440)))
    .replace("AM", "am")
    .replace("PM", "pm");
}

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
  if (format === "timeOfDay") return formatTimeOfDay(value);
  if (format === "timeOfDayEnd") return formatTimeOfDay(value, { end: true });
  if (format === "weekday") return formatWeekday(value);
  return null;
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
