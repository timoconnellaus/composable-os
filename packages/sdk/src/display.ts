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

// --- What is paid again and again -------------------------------------------------------------------

/** How often a price is paid: every `count` weeks, months or years. Null: paid once, upfront. */
export type PaidEvery = { interval: "week" | "month" | "year"; count: number };

/** "a week", "every 2 weeks", "a month", "every 3 months", "a year"; "once" for one paid upfront. */
export function everyWords(every: PaidEvery | null): string {
  if (!every) return "once";
  return every.count === 1 ? `a ${every.interval}` : `every ${every.count} ${every.interval}s`;
}

/** "each month", "every 2 weeks": how often someone is charged, after "then charged". */
export const eachWords = (every: PaidEvery): string =>
  every.count === 1 ? `each ${every.interval}` : everyWords(every);

/**
 * A price beside how often it is paid, in the major unit: `$64`, and `$64.50` when it has cents.
 * A total to be taken (today's payment, an invoice) is `formatMajor`, cents and all.
 */
export function formatRate(
  amount: number | null | undefined,
  currency: string | null | undefined,
  options: Omit<MoneyOptions, "digits"> = {},
): string {
  const whole = typeof amount === "number" && Number.isInteger(amount);
  return formatMajor(amount, currency, whole ? { ...options, digits: 0 } : options);
}

/** A price in one line: `$64 every 2 weeks`, `$89 a month`, `$420 once`. In the major unit. */
export function priceWords(
  amount: number,
  currency: string | null | undefined,
  every: PaidEvery | null,
): string {
  return `${formatRate(amount, currency)} ${everyWords(every)}`;
}

/** `$64 every 2 weeks`, from an amount in the minor unit; one paid once is the amount alone. */
export function rateWords(
  minor: number,
  currency: string | null | undefined,
  every: PaidEvery | null,
): string {
  return every
    ? priceWords(minor / 10 ** currencyDigits(currency), currency, every)
    : formatMinor(minor, currency);
}

/** Weeks in a month and in a year of the calendar's 400-year round (146,097 days). */
const WEEKS_IN = { week: 1, month: 146_097 / 4800 / 7, year: 146_097 / 400 / 7 } as const;

/**
 * A week's worth of a price, rounded to the currency's smallest unit: $64 every 2 weeks is $32,
 * $89 a month is $20.47. To show and to compare, never what anyone is charged.
 */
export function weeksWorth(
  amount: number,
  every: PaidEvery,
  currency: string | null | undefined,
): number {
  const unit = 10 ** currencyDigits(currency);
  return Math.round((amount / (WEEKS_IN[every.interval] * every.count)) * unit) / unit;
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

/**
 * A moment's date and clock in a zone (`{ date: "2027-03-01", hour: 9, minute: 0 }`), for a picker
 * set to it. The device's zone when none is named; null for no moment.
 */
export function clockIn(
  iso: string | Date | null | undefined,
  zone?: string | null,
): { date: string; hour: number; minute: number } | null {
  const at = instant(iso);
  return at ? wallClock(at, zone) : null;
}

/**
 * The moment (ISO) a zone's clock reads `hour`:`minute` on `date` (`YYYY-MM-DD`): what a picker in
 * the business's zone returns, never read in the device's zone. A time skipped by a change of
 * clocks moves forward by the gap; a time that happens twice is the first (as the host's
 * `wallClockToInstant`). Empty for a date that does not parse.
 */
export function momentAt(date: string, hour: number, minute: number, zone: string): string {
  if (!CALENDAR_DATE.test(date)) return "";
  const [y, m, d] = date.split("-").map(Number);
  const asUtc = Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1, hour, minute);
  if (Number.isNaN(asUtc)) return "";
  const offset = (at: number) => {
    const wall = wallClock(new Date(at), zone);
    if (!wall) return 0;
    const [wy, wm, wd] = wall.date.split("-").map(Number);
    return Date.UTC(wy ?? 1970, (wm ?? 1) - 1, wd ?? 1, wall.hour, wall.minute) - at;
  };
  // The offsets either side of any change of clocks near this time (never two within a day).
  const hours = 14 * 60 * 60 * 1000;
  const before = offset(asUtc - hours);
  const after = offset(asUtc + hours);
  const reads = (at: number) => offset(at) === asUtc - at;
  const found = [asUtc - before, asUtc - after].filter(reads).sort((a, b) => a - b);
  return new Date(found[0] ?? asUtc - before).toISOString();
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

/** A zone's name at a moment, as people there say it: `AEDT`, `GMT+8`; the zone itself if unknown. */
export function formatZone(iso: string | Date, zone: string, locale = "en-AU"): string {
  const at = instant(iso);
  if (!at || !isTimeZone(zone)) return zone;
  const parts = new Intl.DateTimeFormat(locale, {
    timeZone: zone,
    timeZoneName: "short",
  }).formatToParts(at);
  return parts.find((p) => p.type === "timeZoneName")?.value ?? zone;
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

// --- Dates -------------------------------------------------------------------------------------------

export type DayOptions = {
  /** The zone a moment's day is read in; the device's when none. A calendar date has no zone. */
  zone?: string | null;
  /** The weekday before the date: `Tue 3 Dec 2026`, `Tuesday 3 December`. */
  weekday?: "short" | "long";
  /** `false` for the weekday alone, a day in the last week: `Tuesday`. */
  date?: false;
  /** `long` for the month's whole name: `3 December 2026`; `false` for none, a day in a week
   * already named (a week's day chooser: `Tue 8`). */
  month?: "short" | "long" | false;
  /** `false` leaves the year out, for a day near today: `Tue 3 Dec`. */
  year?: boolean;
  locale?: string;
};

/**
 * A day as a reader sees it: `3 Dec 2026`. From a calendar date (`YYYY-MM-DD`, shown as given and
 * never shifted by a zone) or a moment (its day in `zone`, or on the device). Empty for none or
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
  if (options.date === false) return names.weekday;
  return [
    options.weekday ? names.weekday : "",
    String(at.getUTCDate()),
    options.month === false ? "" : names.month,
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

// --- Counts ------------------------------------------------------------------------------------------

/** A count with its noun: `1 record`, `2 records`; `many` for a plural that is not `one` + s. */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

// --- A form's missed fields ---------------------------------------------------------------------------

/** Letters whose names start with a vowel sound: "an ABN", "an SMS", but "a URL". */
const AN_LETTERS = "AEFHILMNORSX";

/**
 * What a required field says when it is pressed past empty (screen standard E2, ADR 1317), made
 * from its label for a form drawn from a schema: "Add a mobile number", "Choose a class". A form
 * written by hand writes its own words; this is for a field whose label is all the form knows.
 * `how` is "choose" for a value picked from a set. A label that is a question, or a long one,
 * is answered and not named: "Answer this question".
 */
export function missingWords(label: string, how: "add" | "choose" = "add"): string {
  const words = label
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[:*]+$/, "")
    .trim();
  if (!words) return how === "choose" ? "Choose one" : "Fill this in";
  if (words.endsWith("?") || words.split(" ").length > 5) return "Answer this question";
  const first = words.split(" ")[0] ?? "";
  // An acronym or a name written in capitals keeps them; a label's own capital goes.
  const shouted = first.length > 1 && first === first.toUpperCase() && /[A-Z]/.test(first);
  const named = shouted ? words : words.charAt(0).toLowerCase() + words.slice(1);
  const last = (named.split(" ").at(-1) ?? "").toLowerCase();
  // More than one of a thing takes no article: "Add notes", "Choose days and times".
  const many = /[^su]s$/.test(last) && !/(ss|us|is)$/.test(last);
  const an = shouted
    ? AN_LETTERS.includes(first.charAt(0))
    : /^(?:[aeio]|u(?!ni|se|su|til)|hour|honest|heir)/i.test(named) &&
      !/^(?:one|once|eu)/i.test(named);
  const verb = how === "choose" ? "Choose" : "Add";
  return many ? `${verb} ${named}` : `${verb} ${an ? "an" : "a"} ${named}`;
}

// --- An agreement's words when a parent or guardian agrees for a child ------------------------

/** Where a child's first name goes in the wording written for their parent or guardian. */
export const CHILD_NAME = "{name}";
/** The longest first name put into a sentence; a longer one is cut. */
export const CHILD_NAME_MAX = 60;

/** A child's first name as a sentence says it: one line, nothing invisible, "" when there is none. */
export function childFirstName(name: string | null | undefined): string {
  const clean = (name ?? "")
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\s]+/gu, " ")
    .replace(/[{}]/g, "")
    .trim();
  return [...clean].slice(0, CHILD_NAME_MAX).join("").trim();
}

/** `template` with the child's first name in it ("your child" when they have none). */
export function sayChildName(template: string, name: string | null | undefined): string {
  const child = childFirstName(name);
  const parts = template.split(CHILD_NAME);
  return parts
    .slice(1)
    .reduce(
      (said, part) =>
        `${said}${child || (/(^|[.!?]\s+)$/.test(said) ? "Your child" : "your child")}${part}`,
      parts[0] ?? "",
    );
}

/** The parts of a version whose words change when a parent or guardian agrees for a child. */
export interface ChildWording {
  tickLabel: string;
  /** The tick's words for a parent or guardian, with `{name}`; without it, the usual ones. */
  childTickLabel?: string | null;
  questions?: readonly { text: string; childText?: string }[] | null;
}

/**
 * A version as a parent or guardian agreeing for `name` reads it: each question, and the words
 * beside the box, as the business wrote them for a child, or the usual words marked with whom they
 * are about. Everything else, and every key, is as it was.
 */
export function wordedForChild<V extends ChildWording>(
  version: V,
  name: string | null | undefined,
): V {
  const about = (text: string, forChild: string | null | undefined, lead: string) =>
    sayChildName(forChild || `${lead} ${CHILD_NAME}: ${text.replaceAll(CHILD_NAME, "")}`, name);
  return {
    ...version,
    tickLabel: about(version.tickLabel, version.childTickLabel, "For"),
    ...(version.questions
      ? {
          questions: version.questions.map((q) => ({
            ...q,
            text: about(q.text, q.childText, "About"),
          })),
        }
      : {}),
  };
}

/** A name inside a sentence: "Joining fee" is "joining fee", "VIP key" is left alone. */
export const inSentence = (name: string): string =>
  /^\p{Lu}\p{Ll}/u.test(name) ? name.charAt(0).toLowerCase() + name.slice(1) : name;
