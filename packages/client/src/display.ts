// How money, clock times, dates and durations read, everywhere (issue #577): the one definition of
// each. The app, a pack's headless entry and every block (web and native) call these and nothing
// else; `pnpm lint` refuses a formatter written beside them (`scripts/check-display.mjs`).
//
// Two things the owner decided (2026-11-30):
//  - money is `$99.00`, with the currency's code after it (`$99.00 USD`) only where the business
//    takes more than one currency;
//  - a clock time is `6:00 am`.
//
// Display only: nothing here works out a price or a time the host did not give.

/** The locale dates are worded in unless a caller names another: day before month, `3 Dec 2026`. */
export const DISPLAY_LOCALE = "en-AU";

/** Spaces as a test and a search can type them: Intl puts narrow and no-break spaces in its text. */
const plain = (text: string) => text.replace(/[   ]/g, " ");

// --- Money -------------------------------------------------------------------------------------------

const digitsByCurrency = new Map<string, number>();

/**
 * How many decimal places `currency` has (2 for AUD, 0 for JPY). Asked once per currency: a list
 * of prices asks it for every line.
 */
export function currencyDigits(currency: string | null | undefined): number {
  if (!currency) return 2;
  let digits = digitsByCurrency.get(currency);
  if (digits === undefined) {
    try {
      digits =
        new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions()
          .maximumFractionDigits ?? 2;
    } catch {
      digits = 2;
    }
    digitsByCurrency.set(currency, digits);
  }
  return digits;
}

export type MoneyOptions = {
  /**
   * The currencies the business takes, or the ones shown together (a list's prices, the base
   * currency beside a field's own). When another currency than this amount's is among them, the
   * code is said (`$99.00 USD`); a business with one currency never sees a code.
   */
  among?: readonly (string | null | undefined)[];
  /**
   * Say the code whatever `among` holds: an amount that is never in the business's own currency
   * (what a model provider charges, in US dollars).
   */
  code?: boolean;
  /**
   * Decimal places other than the currency's own: `0` for a rounded total, or a range for a
   * metered cost that may be under a cent.
   */
  digits?: number | { min?: number; max: number };
  locale?: string;
};

/**
 * An amount in the currency's major unit, as a record's price field holds it: `$99.00`. Empty for
 * no amount; the bare number when no currency is known.
 */
export function formatMajor(
  amount: number | null | undefined,
  currency: string | null | undefined,
  options: MoneyOptions = {},
): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return "";
  const own = currencyDigits(currency);
  const { min, max } =
    typeof options.digits === "number"
      ? { min: options.digits, max: options.digits }
      : { min: options.digits?.min ?? own, max: options.digits?.max ?? own };
  const fraction = { minimumFractionDigits: Math.min(min, max), maximumFractionDigits: max };
  const locale = options.locale ?? DISPLAY_LOCALE;
  if (!currency) return plain(new Intl.NumberFormat(locale, fraction).format(amount));
  let text: string;
  try {
    text = plain(
      new Intl.NumberFormat(locale, {
        style: "currency",
        currency,
        currencyDisplay: "narrowSymbol",
        ...fraction,
      }).format(amount),
    );
  } catch {
    return `${amount.toFixed(max)} ${currency}`;
  }
  const several =
    options.code === true || (options.among ?? []).some((other) => other && other !== currency);
  // A currency with no symbol of its own is already written with its code (`CHF 99.00`).
  return several && !text.includes(currency) ? `${text} ${currency}` : text;
}

/** An amount the host gave in the currency's minor unit (cents): `1999` in AUD is `$19.99`. */
export function formatMinor(
  minor: number | null | undefined,
  currency: string | null | undefined,
  options: MoneyOptions = {},
): string {
  if (minor === null || minor === undefined) return "";
  return formatMajor(minor / 10 ** currencyDigits(currency), currency, options);
}

// --- Zones and calendar dates ----------------------------------------------------------------------

/** The viewer's own IANA time zone, as their device reports it, else UTC. */
export function viewerTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;
const pad2 = (n: number) => String(n).padStart(2, "0");

function instant(value: string | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const at = value instanceof Date ? value : new Date(value);
  return Number.isNaN(at.getTime()) ? null : at;
}

/**
 * A moment's wall clock in a zone, read from Intl in one fixed shape (`en-US`, 24 hours) so no
 * locale's own wording of a time or a date reaches the screen. Null for a zone Intl does not know.
 */
function wallClock(
  at: Date,
  zone: string | null | undefined,
): { date: string; hour: number; minute: number } | null {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      ...(zone ? { timeZone: zone } : {}),
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).formatToParts(at);
    const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    return {
      date: `${part("year")}-${part("month")}-${part("day")}`,
      hour: Number(part("hour")) % 24,
      minute: Number(part("minute")),
    };
  } catch {
    return null;
  }
}

/** A moment's calendar date in a zone (`2027-03-01`); the device's zone when none is named. */
export function dateIn(iso: string | Date | null | undefined, zone?: string | null): string {
  const at = instant(iso);
  if (!at) return "";
  return wallClock(at, zone)?.date ?? at.toISOString().slice(0, 10);
}

/** Today's date (`YYYY-MM-DD`) in a zone, by this device's clock; the device's zone when none. */
export function todayIn(zone?: string | null): string {
  return dateIn(new Date(), zone);
}

/** A `YYYY-MM-DD` date `days` later (or earlier): calendar dates only, no time of day or zone. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + days)).toISOString().slice(0, 10);
}

/** The Monday on or before a `YYYY-MM-DD` date (the week a date is in). */
export function weekOf(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const weekday = (new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)).getUTCDay() + 6) % 7;
  return addDays(date, -weekday);
}

/** Whether two zones show the same wall-clock time at a moment (then naming the zone adds nothing). */
export function sameWallClock(iso: string | Date, a: string, b: string): boolean {
  const at = instant(iso);
  if (!at) return false;
  const [one, other] = [wallClock(at, a), wallClock(at, b)];
  return (
    !!one &&
    !!other &&
    one.date === other.date &&
    one.hour === other.hour &&
    one.minute === other.minute
  );
}

// --- Clock times -------------------------------------------------------------------------------------

/** What an upper bound of 1440 minutes reads as: the end of the day, not 12:00 am. */
export const END_OF_DAY = "End of day";

const twelveHour = (hour: number, minute: number) =>
  `${hour % 12 === 0 ? 12 : hour % 12}:${pad2(minute)} ${hour < 12 ? "am" : "pm"}`;

/**
 * A moment's time of day in a zone: `6:00 am`, `12:00 pm` at noon, `12:00 am` at midnight. The
 * device's zone when none is named. Empty for no moment.
 */
export function formatClock(iso: string | Date | null | undefined, zone?: string | null): string {
  const at = instant(iso);
  if (!at) return "";
  const wall = wallClock(at, zone) ?? wallClock(at, "UTC");
  return wall ? twelveHour(wall.hour, wall.minute) : "";
}

/**
 * Minutes after midnight as a clock time (`540` is `9:00 am`); a number outside a day as itself.
 * As an upper bound (`end`), 1440 is the end of the day ("classes before midnight").
 */
export function formatMinuteOfDay(minutes: number, { end = false }: { end?: boolean } = {}): string {
  if (!Number.isFinite(minutes) || minutes < 0 || minutes > 1440) return String(minutes);
  if (minutes === 1440 && end) return END_OF_DAY;
  const m = Math.round(minutes) % 1440;
  return twelveHour(Math.floor(m / 60), m % 60);
}

/**
 * A clock time written as a form holds it (`09:00`, `17:30:00`) as a person reads it (`9:00 am`);
 * anything else as itself.
 */
export function formatClockValue(value: string): string {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(value.trim());
  if (!match) return value;
  const [hour, minute] = [Number(match[1]), Number(match[2])];
  return hour > 23 || minute > 59 ? value : twelveHour(hour, minute);
}

// --- Dates -------------------------------------------------------------------------------------------

export type DayOptions = {
  /** The zone a moment's day is read in; the device's when none. A calendar date has no zone. */
  zone?: string | null;
  /** The weekday before the date: `Tue 3 Dec 2026`, `Tuesday 3 December`. */
  weekday?: "short" | "long";
  /** `long` for the month's whole name: `3 December 2026`. */
  month?: "short" | "long";
  /** `false` leaves the year out, for a day near today: `Tue 3 Dec`. */
  year?: boolean;
  locale?: string;
};

/**
 * A day as a reader sees it: `3 Dec 2026`. From a calendar date (`YYYY-MM-DD`, shown as given and
 * never shifted by a zone) or a moment (its day in `zone`, or on the device). Empty for none or
 * for what does not parse.
 */
export function formatDay(value: string | Date | null | undefined, options: DayOptions = {}): string {
  if (value === null || value === undefined || value === "") return "";
  const calendar =
    typeof value === "string" && CALENDAR_DATE.test(value)
      ? value
      : dateIn(value, options.zone ?? undefined);
  if (!CALENDAR_DATE.test(calendar)) return "";
  // Noon UTC on the calendar date is the same date in every zone Intl may be asked for.
  const at = new Date(`${calendar}T12:00:00Z`);
  if (Number.isNaN(at.getTime())) return "";
  try {
    // The names are the locale's; the order and the spaces are ours, so one engine's commas and
    // another's do not make two formats.
    const parts = new Intl.DateTimeFormat(options.locale ?? DISPLAY_LOCALE, {
      ...(options.weekday ? { weekday: options.weekday } : {}),
      day: "numeric",
      month: options.month ?? "short",
      year: "numeric",
      timeZone: "UTC",
    }).formatToParts(at);
    const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    return [
      options.weekday ? part("weekday") : "",
      part("day"),
      part("month").replace(/\.$/, ""),
      options.year === false ? "" : part("year"),
    ]
      .filter(Boolean)
      .join(" ");
  } catch {
    return calendar;
  }
}

/** A moment as a reader sees it: `3 Dec 2026, 9:30 am`, in `zone` or on the device. */
export function formatDayTime(
  iso: string | Date | null | undefined,
  options: DayOptions = {},
): string {
  const at = instant(iso);
  if (!at) return "";
  return `${formatDay(at, options)}, ${formatClock(at, options.zone)}`;
}

/** A month and its year, from a calendar date or a moment: `December 2026`. */
export function formatMonth(
  value: string | Date | null | undefined,
  options: Pick<DayOptions, "zone" | "locale"> = {},
): string {
  if (value === null || value === undefined || value === "") return "";
  const calendar =
    typeof value === "string" && CALENDAR_DATE.test(value) ? value : dateIn(value, options.zone);
  const at = new Date(`${calendar}T12:00:00Z`);
  if (Number.isNaN(at.getTime())) return "";
  return plain(
    new Intl.DateTimeFormat(options.locale ?? DISPLAY_LOCALE, {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(at),
  );
}

// --- Durations ---------------------------------------------------------------------------------------

/** A length in minutes as a reader sees it: `45 min`, `1 h`, `1 h 30 min`. Empty for none. */
export function formatMinutes(minutes: number | null | undefined): string {
  if (typeof minutes !== "number" || !Number.isFinite(minutes) || minutes <= 0) return "";
  const whole = Math.round(minutes);
  if (whole < 60) return `${Math.max(whole, 1)} min`;
  const rest = whole % 60;
  return rest ? `${Math.floor(whole / 60)} h ${rest} min` : `${whole / 60} h`;
}
