// Class settings, in words (stage 153, ADR 2132): the choices a sentence offers, what a value is
// called, and what a member sees with the settings as they are. Display only: the host checks each
// value as it is saved, and works out every window and limit itself.
import { addDays, formatClockValue, formatDay } from "@composable-os/client";

/** A setting's value as core's extensionSettings answers it. */
type SettingValue = string | number | boolean | null;

/** What this page reads of an extension's settings, as extensionSettings.list and update answer. */
export interface ExtensionSettings {
  extension: string;
  values: Record<string, SettingValue>;
}

/** What the settings hold, by name. */
export type BookingSettings = ExtensionSettings["values"];
/** Settings to save: null goes back to the setting's own start value. */
export type SettingChanges = Record<string, SettingValue>;

/** What a location's own value may be. */
export type ValueAt = string | number | boolean;
/** Whose values differ: Bookings' settings, or one class type's rules. */
export type ValuesOf = { extension: string } | { object: string; id: string };

/** One choice of a sentence: the value saved (as text; "" is none) and the words shown. */
export interface RuleChoice {
  value: string;
  label: string;
}

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Days as a sentence says them: "7 days", "12 hours", "10.5 days". */
export function daysWords(days: number): string {
  return days > 0 && days < 1 ? count(days * 24, "hour") : count(days, "day");
}

/** Minutes as a sentence says them: "15 minutes", "4 hours", "2 days". */
export function minutesWords(minutes: number): string {
  if (minutes > 0 && minutes % 1440 === 0) return count(minutes / 1440, "day");
  if (minutes > 0 && minutes % 60 === 0) return count(minutes / 60, "hour");
  return count(minutes, "minute");
}

/** Hours as a sentence says them: "24 hours". */
export const hoursWords = (hours: number): string => count(hours, "hour");

/** Make-ups as a sentence counts them: "2 make-ups". */
export const makeUpsWords = (n: number): string => count(n, "make-up");

/** Places as a sentence counts them: "2 places". */
export const placesWords = (n: number): string => count(n, "place");

/** A class type, and what it says of make-ups (stage 182) and a free first class (stage 187). */
export interface MakeUpClassType {
  id: string;
  name: string;
  /** Whether its missed classes can be made up, where that is for chosen class types. */
  makeUps: boolean;
  /** The other class types a make-up for one of its classes may be used in. */
  makeUpIn: string[];
  /** Whether someone new can book one free, where that is for chosen class types (stage 187). */
  freeFirst: boolean;
}

/** The class types of an answer of record.list, as Class settings lists them. */
export const makeUpClassTypes = (
  items: readonly { id: string; values: Record<string, unknown> }[],
): MakeUpClassType[] =>
  items.map(({ id, values }) => ({
    id,
    name: String(values.name ?? ""),
    makeUps: values.makeUps === true || values.makeUps === 1,
    makeUpIn: Array.isArray(values.makeUpIn) ? values.makeUpIn.map(String) : [],
    freeFirst: values.freeFirst === true || values.freeFirst === 1,
  }));

/** A minute of the day as a clock says it: 480 is "8:00 am". */
export function minuteWords(minute: number): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return formatClockValue(`${two(Math.floor(minute / 60) % 24)}:${two(minute % 60)}`);
}

/** The number a setting or a field holds; null when it holds none. */
export function numberOf(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** The usual choices for a number, the one it holds now among them. */
export function choicesOf(
  usual: readonly number[],
  current: number | null,
  words: (n: number) => string,
): RuleChoice[] {
  const all = [...new Set([...usual, ...(current === null ? [] : [current])])];
  return all.sort((a, b) => a - b).map((n) => ({ value: String(n), label: words(n) }));
}

export const OPENS_DAYS = [0.5, 1, 2, 3, 5, 7, 14, 21, 28, 56] as const;
export const BEFORE_MINUTES = [15, 30, 60, 120, 240, 720, 1440] as const;
export const LATE_MINUTES = [60, 120, 240, 480, 720, 1440] as const;
export const ANSWER_MINUTES = [15, 30, 60, 120, 240, 720, 1440] as const;
export const DROP_FREE_MINUTES = [15, 30, 60, 120] as const;
export const WAITLIST_MOST = [3, 5, 10, 15, 20] as const;
export const REMINDER_MINUTES = [60, 120, 180, 720, 1440, 2880] as const;
/** When an early class is one, and the time the night before it is free to cancel until. */
export const NIGHT_BEFORE = [480, 540, 600, 660, 720] as const;
export const NIGHT_AT = [1080, 1140, 1200, 1260, 1320] as const;
/** Each hour of the day, in minutes after midnight. */
export const OPENS_AT = Array.from({ length: 24 }, (_, hour) => hour * 60);

/** What the class type's own rules are, in words: "Free to cancel until 12 hours before". */
export type ClassTypeValues = Record<string, unknown>;

/** The rules a class type may have of its own, each a field of it named as its setting is. */
export const CLASS_TYPE_RULES = [
  "opensDays",
  "opensMinute",
  "closesMinutes",
  "lateMinutes",
  "nightBeforeMinute",
  "nightCutoffMinute",
  "afterFree",
  "lateFee",
  "noShowFee",
  "waitlistWay",
  "answerMinutes",
  "promotionMinutes",
  "waitlistMost",
  "reminderMinutes",
  "dropInPrice",
  "adultUnder",
  "adultMost",
  "adultPlace",
  // The day itself (stage 173).
  "checkInOpensMinutes",
  "checkInClosesMinutes",
  "giveAwayMinutes",
  "smallClassFewer",
  "smallClassMinutes",
  "smallClassThen",
  "coachPlaces",
  "youngUnder",
  "youngCoachPlaces",
  "staffPlaces",
  "staffPlacesMinutes",
] as const;
/** Who books it, its ages, and what it needs first: "Who can book" on a class type's page. */
export const CLASS_TYPE_WHO = [
  "staffOnly",
  "askFirst",
  "turnUp",
  "agesFrom",
  "agesTo",
  "agesIn",
  "needs",
] as const;
export type ClassTypeRule = (typeof CLASS_TYPE_RULES)[number];

/** The free ones a year as the host reads them: as set, else one once there is a fee. */
export function freeOnesOf(values: BookingSettings): number {
  const fee = (numberOf(values.lateFee) ?? 0) + (numberOf(values.noShowFee) ?? 0);
  return numberOf(values.freeMisses) ?? (fee > 0 ? 1 : 0);
}

/** What happens to a place that comes free (stage 165): the values of `waitlistWay`. */
export const WAITLIST_WAYS = ["next", "ask", "all"] as const;
export type WaitlistWay = (typeof WAITLIST_WAYS)[number];

/** The way a setting or a class type holds; null when it holds none. */
export const wayOf = (value: unknown): WaitlistWay | null =>
  WAITLIST_WAYS.find((way) => way === value) ?? null;

/** A plan or a pass type, and when it books, if it differs from everyone's. */
export interface PlanWindow {
  object: "memberships.plan" | "memberships.passtype";
  id: string;
  title: string;
  opensDays: number | null;
  closesMinutes: number | null;
  /** Whether people on it can repeat a class, where that is for chosen plans (stage 166). */
  repeatsClasses: boolean;
}

/** The plans and pass types of an answer of record.list, as Class settings lists them. */
export function planWindows(
  object: PlanWindow["object"],
  items: readonly { id: string; values: Record<string, unknown> }[],
): PlanWindow[] {
  return items.map(({ id, values }) => ({
    object,
    id,
    title: String(values.title ?? ""),
    opensDays: numberOf(values.opensDays),
    closesMinutes: numberOf(values.closesMinutes),
    repeatsClasses: values.repeatsClasses === true || values.repeatsClasses === 1,
  }));
}

const on = (date: string, minute: number) => {
  const day = Math.floor(minute / 1440);
  const at = minute - day * 1440;
  return `${formatDay(addDays(date, day), { weekday: "short", year: false })}, ${minuteWords(at)}`;
};

/** One line of what a member sees. */
export interface PreviewLine {
  key: "opens" | "closes" | "cancel" | "limit";
  value: string;
}

/** A class three weeks out at 6:00 am, and what a member with no plan of their own sees of it. */
export function previewOf(
  values: BookingSettings,
  today: string,
): { when: string; opens: string; closes: string | null; cancel: string } {
  const startMinute = 6 * 60;
  const opensDays = numberOf(values.opensDays) ?? 7;
  // Past the longest window, so it is always one not open yet.
  const date = addDays(today, Math.max(21, Math.ceil(opensDays) + 7));
  const opensMinute = numberOf(values.opensMinute);
  const opens =
    opensMinute === null
      ? startMinute - Math.round(opensDays * 1440)
      : opensMinute - Math.trunc(opensDays) * 1440;
  const closes = numberOf(values.closesMinutes) ?? 0;
  const late = numberOf(values.lateMinutes) ?? 60;
  const early = numberOf(values.nightBeforeMinute);
  const night = numberOf(values.nightCutoffMinute);
  const cancel =
    early !== null && night !== null && startMinute < early ? night - 1440 : startMinute - late;
  return {
    when: on(date, startMinute),
    opens: on(date, opens),
    closes: closes === 0 ? null : on(date, startMinute - closes),
    cancel: on(date, cancel),
  };
}
