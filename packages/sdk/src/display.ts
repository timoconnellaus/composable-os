// How money, clock times, dates and durations read, everywhere (issue #577): the one definition of
// each. `@composable-os/sdk/display`, with no imports, so the host, routine mail, extension code
// (through the SDK's formatMoney and formatMoment) and a phone app all take the same file: the app,
// a pack's headless entry and every block (web and native) reach it through `@composable-os/client`.
// `pnpm lint` refuses a formatter written beside them (`scripts/check-display.mjs`).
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

/**
 * The device's own IANA time zone, as it reports it, else UTC. Not where times are shown (that is
 * `displayZone`): only a guess at where a business is, before it has said (the setup wizard).
 */
export function viewerTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** Whether this device knows `zone` as an IANA time zone. */
export function isTimeZone(zone: string | null | undefined): zone is string {
  if (!zone) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/**
 * The zone a page shows its times in when a call names none: the business's (UI rule U34.9: a
 * gym's 6:00 am class reads 6:00 am on every device, wherever its owner is today). Null until a
 * page says, and always null in a Worker, where the zone is each call's own.
 */
let pageZone: string | null = null;

/** A Worker serves many businesses from one isolate: nothing of one may be kept at module level. */
const inWorker = () =>
  (globalThis as { navigator?: { userAgent?: string } }).navigator?.userAgent ===
  "Cloudflare-Workers";

/**
 * Says which zone this page's times are in: the business's (Settings → General). The app calls it
 * once it knows who is signed in, and again when the setting changes; null goes back to the
 * device's zone. It does nothing in a Worker, which names the zone on every call instead.
 */
export function setDisplayZone(zone: string | null | undefined): void {
  if (inWorker()) return;
  pageZone = isTimeZone(zone) ? zone : null;
}

/**
 * The zone a time is shown in when none is named: the business's once the page has said it
 * (`setDisplayZone`), else the device's.
 */
export function displayZone(): string {
  return pageZone ?? viewerTimeZone();
}

const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;
const pad2 = (n: number) => String(n).padStart(2, "0");

function instant(value: string | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const at = value instanceof Date ? value : new Date(value);
  return Number.isNaN(at.getTime()) ? null : at;
}

/**
 * A moment's wall clock in a zone (the page's when none is named), read from Intl in one fixed
 * shape (`en-US`, 24 hours) so no locale's own wording of a time or a date reaches the screen.
 * Null for a zone Intl does not know.
 */
function wallClock(
  at: Date,
  zone: string | null | undefined,
): { date: string; hour: number; minute: number } | null {
  const named = zone || pageZone;
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      ...(named ? { timeZone: named } : {}),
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

/** A moment's calendar date in a zone (`2027-03-01`); the page's zone when none is named. */
export function dateIn(iso: string | Date | null | undefined, zone?: string | null): string {
  const at = instant(iso);
  if (!at) return "";
  return wallClock(at, zone)?.date ?? at.toISOString().slice(0, 10);
}

/** Today's date (`YYYY-MM-DD`) in a zone, by this device's clock; the page's zone when none. */
export function todayIn(zone?: string | null): string {
  return dateIn(new Date(), zone);
}

/** A `YYYY-MM-DD` date `days` later (or earlier): calendar dates only, no time of day or zone. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + days)).toISOString().slice(0, 10);
}

/**
 * A `YYYY-MM-DD` date `months` later (or earlier): the same day of that month, or its last day
 * (31 January and a month is 28 February).
 */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const first = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1 + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d ?? 1, last));
  return first.toISOString().slice(0, 10);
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

/** A moment's time of day in a zone as a form holds it (`18:30`); the page's zone when none. */
export function timeIn(iso: string | Date | null | undefined, zone?: string | null): string {
  const at = instant(iso);
  if (!at) return "";
  const wall = wallClock(at, zone) ?? wallClock(at, "UTC");
  return wall ? `${pad2(wall.hour)}:${pad2(wall.minute)}` : "";
}

/**
 * The moment (ISO) a calendar date and a time of day (`18:30`) name in a zone: what a person
 * picked, as the host keeps it. The page's zone when none is named. Empty for what does not parse.
 * A time the clocks skip (2:30 am on the night they go forward) is the moment an hour later; one
 * they repeat is one of the two.
 */
export function momentIn(date: string, time: string, zone?: string | null): string {
  const clock = /^(\d{1,2}):(\d{2})/.exec(time);
  if (!CALENDAR_DATE.test(date) || !clock) return "";
  const [y, m, d] = date.split("-").map(Number);
  const wanted = Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1, Number(clock[1]), Number(clock[2]));
  if (Number.isNaN(wanted)) return "";
  // How far the zone's wall clock is ahead of UTC at a moment, in milliseconds.
  const ahead = (at: number): number => {
    const wall = wallClock(new Date(at), zone);
    if (!wall) return 0;
    const [wy, wm, wd] = wall.date.split("-").map(Number);
    return (
      Date.UTC(wy ?? 1970, (wm ?? 1) - 1, wd ?? 1, wall.hour, wall.minute) -
      Math.floor(at / 60_000) * 60_000
    );
  };
  // The offset at the guess, then once more for a day the offset changes on.
  const first = wanted - ahead(wanted);
  return new Date(wanted - ahead(first)).toISOString();
}

// --- Clock times -------------------------------------------------------------------------------------

/** What an upper bound of 1440 minutes reads as: the end of the day, not 12:00 am. */
export const END_OF_DAY = "End of day";

const twelveHour = (hour: number, minute: number) =>
  `${hour % 12 === 0 ? 12 : hour % 12}:${pad2(minute)} ${hour < 12 ? "am" : "pm"}`;

/**
 * A moment's time of day in a zone: `6:00 am`, `12:00 pm` at noon, `12:00 am` at midnight. The
 * page's zone when none is named. Empty for no moment.
 */
export function formatClock(iso: string | Date | null | undefined, zone?: string | null): string {
  const at = instant(iso);
  if (!at) return "";
  const wall = wallClock(at, zone) ?? wallClock(at, "UTC");
  return wall ? twelveHour(wall.hour, wall.minute) : "";
}

/**
 * A start and an end as clock times in one zone: `6:00 am–7:00 am`, or the start alone when there
 * is no end. Empty when there is no start.
 */
export function formatClockRange(
  startsAt: string | Date | null | undefined,
  endsAt: string | Date | null | undefined,
  zone?: string | null,
): string {
  const start = formatClock(startsAt, zone);
  const end = formatClock(endsAt, zone);
  return start && end ? `${start}–${end}` : start;
}

/**
 * Minutes after midnight as a clock time (`540` is `9:00 am`); a number outside a day as itself.
 * As an upper bound (`end`), 1440 is the end of the day ("classes before midnight").
 */
export function formatMinuteOfDay(
  minutes: number,
  { end = false }: { end?: boolean } = {},
): string {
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

/**
 * A clock time as a person types it (`6pm`, `6:30 pm`, `630pm`, `18:30`, `noon`) as a form holds
 * it (`18:30`); null for what is not a time. A bare hour with no am or pm is read on the 24-hour
 * clock (`6` is 6:00 am, `18` is 6:00 pm).
 */
export function parseClock(text: string): string | null {
  const typed = text.trim().toLowerCase().replace(/[.\s]/g, "");
  if (typed === "noon" || typed === "midday") return "12:00";
  if (typed === "midnight") return "00:00";
  const match = /^(\d{1,2})(?::?(\d{2}))?(am?|pm?)?$/.exec(typed);
  if (!match) return null;
  const minute = Number(match[2] ?? 0);
  let hour = Number(match[1]);
  const half = match[3]?.[0];
  if (half) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (half === "p" ? 12 : 0);
  }
  return hour > 23 || minute > 59 ? null : `${pad2(hour)}:${pad2(minute)}`;
}

// --- Dates -------------------------------------------------------------------------------------------

export type DayOptions = {
  /** The zone a moment's day is read in; the page's when none. A calendar date has no zone. */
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
 * never shifted by a zone) or a moment (its day in `zone`, or the page's). Empty for none or
 * for what does not parse.
 */
export function formatDay(
  value: string | Date | null | undefined,
  options: DayOptions = {},
): string {
  if (value === null || value === undefined || value === "") return "";
  const calendar =
    typeof value === "string" && CALENDAR_DATE.test(value)
      ? value
      : dateIn(value, options.zone ?? undefined);
  if (!CALENDAR_DATE.test(calendar)) return "";
  // Noon UTC on the calendar date is the same date in every zone Intl may be asked for.
  const at = new Date(`${calendar}T12:00:00Z`);
  if (Number.isNaN(at.getTime())) return "";
  const names = dayNames(at, options);
  return [
    options.weekday ? names.weekday : "",
    String(at.getUTCDate()),
    names.month,
    options.year === false ? "" : String(at.getUTCFullYear()),
  ]
    .filter(Boolean)
    .join(" ");
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/**
 * A day's weekday and month by name. English is written here (`Jun`, `Sep`, `Tue`): one engine
 * shortens June to "Jun" and another leaves it "June", which would be two formats. Another
 * language's names are Intl's. The order and the spaces are always ours.
 */
function dayNames(at: Date, options: DayOptions): { weekday: string; month: string } {
  const locale = options.locale ?? DISPLAY_LOCALE;
  const long = (options.month ?? "short") === "long";
  if (!/^en\b/i.test(locale)) {
    try {
      const parts = new Intl.DateTimeFormat(locale, {
        weekday: options.weekday ?? "short",
        month: long ? "long" : "short",
        timeZone: "UTC",
      }).formatToParts(at);
      const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
      return { weekday: part("weekday"), month: part("month") };
    } catch {
      // A locale Intl does not know: English.
    }
  }
  const month = MONTHS[at.getUTCMonth()] ?? "";
  const weekday = WEEKDAYS[at.getUTCDay()] ?? "";
  return {
    weekday: options.weekday === "long" ? weekday : weekday.slice(0, 3),
    month: long ? month : month.slice(0, 3),
  };
}

/** A moment as a reader sees it: `3 Dec 2026, 9:30 am`, in `zone` or the page's. */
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
  return `${dayNames(at, { ...options, month: "long" }).month} ${at.getUTCFullYear()}`;
}

/** A month's name by its number (1 is January): `December`, or `Dec` when `short`. */
export function monthName(
  month: number,
  options: { short?: boolean; locale?: string } = {},
): string {
  const at = new Date(Date.UTC(2000, month - 1, 1, 12));
  if (Number.isNaN(at.getTime())) return "";
  return dayNames(at, { locale: options.locale, month: options.short ? "short" : "long" }).month;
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
