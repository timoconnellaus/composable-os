// Opening hours in words (stage 145): what `openingHours.now` and `openingHours.get` answer, as
// Settings, the member app and a client's website say it. The host works out what is open and
// when that changes; nothing here does.
import {
  addDays,
  clockIn,
  dateIn,
  formatClock,
  formatClockValue,
  formatDay,
} from "@composable-os/sdk/display";
import { type ClientHolding, type PackClient, packHooks, type UseQuery } from "./hooks.ts";

/** A from and a to on the location's own clock, `HH:MM`. */
export interface HoursSpan {
  from: string;
  to: string;
}
export interface HoursStretch extends HoursSpan {
  days: readonly string[];
}
/** Whether something is on, and when that next changes. */
export interface HoursNow {
  now: boolean | null;
  changesAt: string | null;
  always?: boolean;
}
export interface DayHoursSaid {
  as: "usual" | "hours" | "closed";
  hours: readonly HoursSpan[];
}

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const DAY_WORDS: Record<string, string> = {
  mon: "Mon",
  tue: "Tue",
  wed: "Wed",
  thu: "Thu",
  fri: "Fri",
  sat: "Sat",
  sun: "Sun",
};

/** Weekdays in words: "Every day", "Mon to Fri", "Mon, Wed and Fri", "Sat and Sun". */
export function weekdaysLine(days: readonly string[]): string {
  const on = DAYS.map((d) => days.includes(d));
  if (on.every(Boolean)) return "Every day";
  const runs: string[] = [];
  for (let i = 0; i < DAYS.length; i++) {
    if (!on[i]) continue;
    let last = i;
    while (on[last + 1]) last++;
    const word = (n: number) => DAY_WORDS[DAYS[n] as string] as string;
    if (last - i >= 2) runs.push(`${word(i)} to ${word(last)}`);
    else for (let d = i; d <= last; d++) runs.push(word(d));
    i = last;
  }
  return runs.length > 1 ? `${runs.slice(0, -1).join(", ")} and ${runs.at(-1)}` : (runs[0] ?? "");
}

/** One stretch: "6:00 am to 12:00 pm", or "24 hours" when it ends when it starts. */
export const spanLine = (span: HoursSpan): string =>
  span.from === span.to
    ? "24 hours"
    : `${formatClockValue(span.from)} to ${span.to === "00:00" ? "midnight" : formatClockValue(span.to)}`;

/** Whether a week is 24 hours, every day. */
export const isAllHours = (weekly: readonly HoursStretch[] | null | undefined): boolean =>
  DAYS.every((day) =>
    weekly?.some((s) => s.from === "00:00" && s.to === "00:00" && s.days.includes(day)),
  );

/** A week, a line for each stretch: "Mon to Fri, 6:00 am to 12:00 pm". */
export function weekLines(weekly: readonly HoursStretch[]): string[] {
  if (isAllHours(weekly)) return ["24 hours, every day"];
  return weekly.map((s) => `${weekdaysLine(s.days)}, ${spanLine(s)}`);
}

/** When something ends: "7:30 pm", "midnight", or the day when it is not within a day. */
function untilWords(changesAt: string, at: string, zone: string): string {
  const clock = clockIn(changesAt, zone);
  const near = Date.parse(changesAt) - Date.parse(at) <= 24 * 3_600_000;
  if (near && clock?.hour === 0 && clock.minute === 0) return "midnight";
  if (near) return formatClock(changesAt, zone);
  return dayWords(changesAt, at, zone);
}

/** When something starts: "3:30 pm" today, "tomorrow, 8:45 am", "Monday, 8:45 am", "Fri 26 Mar". */
function dayWords(changesAt: string, at: string, zone: string): string {
  const date = dateIn(changesAt, zone);
  const today = dateIn(at, zone);
  const clock = formatClock(changesAt, zone);
  if (date === today) return clock;
  if (date === addDays(today, 1)) return `tomorrow, ${clock}`;
  if (date < addDays(today, 7)) {
    return `${formatDay(date, { weekday: "long", month: false, year: false }).split(" ")[0]}, ${clock}`;
  }
  return formatDay(date, { weekday: "short", year: false });
}

/** "Open now" or "Closed now"; empty when the business has not said. */
export const openNowWord = (open: HoursNow): string =>
  open.now === null ? "" : open.now ? "Open now" : "Closed now";

/** When the place is open: "Open 24 hours", "Open until 9:00 pm", "Opens tomorrow, 6:00 am". */
export function openLine(open: HoursNow, at: string, zone: string): string {
  if (open.now === null) return "";
  if (open.now) {
    if (open.always || !open.changesAt) return "Open 24 hours";
    return `Open until ${untilWords(open.changesAt, at, zone)}`;
  }
  return open.changesAt ? `Opens ${dayWords(open.changesAt, at, zone)}` : "Closed";
}

/** When someone is on: "Staffed until 7:30 pm", "Staffed from 3:30 pm", "Nobody on". */
export function staffedLine(staffed: HoursNow, at: string, zone: string): string {
  if (staffed.now === null) return "";
  if (staffed.now) {
    if (staffed.always || !staffed.changesAt) return "Staffed 24 hours";
    return `Staffed until ${untilWords(staffed.changesAt, at, zone)}`;
  }
  return staffed.changesAt
    ? `Staffed from ${dayWords(staffed.changesAt, at, zone)}`
    : "No staff on";
}

/** When a room is open, and why it is not: "Open only while staffed, from 3:30 pm". */
export function thingHoursLine(
  thing: HoursNow & { as: "business" | "staffed" | "own" },
  at: string,
  zone: string,
): string {
  if (thing.as === "staffed") {
    if (thing.now === null) return "Open only while staffed";
    if (thing.now) {
      return thing.changesAt
        ? `Open while staffed, until ${untilWords(thing.changesAt, at, zone)}`
        : "Open while staffed";
    }
    return thing.changesAt
      ? `Open only while staffed, from ${dayWords(thing.changesAt, at, zone)}`
      : "Open only while staffed";
  }
  return openLine(thing, at, zone);
}

/** A day that differs, in words: "No staff, no classes", "Open 10:00 am to 4:00 pm". */
export function specialDayLine(day: {
  open: DayHoursSaid;
  staffed: DayHoursSaid;
  /** Whether what the timetable holds that day runs. */
  classes: boolean;
  /** The timetable's word for what it holds: "classes". */
  many?: string;
}): string {
  const parts: string[] = [];
  const spans = (hours: readonly HoursSpan[]) => hours.map(spanLine).join(", ");
  if (day.open.as === "closed") parts.push("closed");
  else {
    if (day.open.as === "hours") parts.push(`open ${spans(day.open.hours)}`);
    if (day.staffed.as === "closed") parts.push("no staff");
    if (day.staffed.as === "hours") parts.push(`staffed ${spans(day.staffed.hours)}`);
  }
  if (!day.classes) parts.push(`no ${(day.many ?? "classes").toLowerCase()}`);
  const line = parts.join(", ");
  return line ? `${line.charAt(0).toUpperCase()}${line.slice(1)}` : "Usual hours";
}

/** A day or a run of days: "Fri 26 March", "Thu 24 December to Sat 2 January". */
export function specialDayDates(date: string, until: string = date): string {
  const words = (d: string) => formatDay(d, { weekday: "short", month: "long", year: false });
  return date === until ? words(date) : `${words(date)} to ${words(until)}`;
}

// --- The operation, and its hook --------------------------------------------------------------------

/** What `openingHours.now` answers: what a member and a visitor may know. */
export interface OpeningNow {
  location: { id: string; name: string; timezone: string };
  at: string;
  today: {
    date: string;
    name: string | null;
    open: HoursSpan[] | null;
    staffed: HoursSpan[] | null;
  };
  open: HoursNow;
  staffed: HoursNow;
  week: { open: HoursStretch[] | null; staffed: HoursStretch[] | null };
  things: (HoursNow & {
    object: string;
    id: string;
    name: string;
    label: string;
    plural: string;
    as: "business" | "staffed" | "own";
    own: HoursStretch[] | null;
    why: "staffed" | "closed" | null;
  })[];
  comingUp: {
    date: string;
    until: string;
    name: string | null;
    open: DayHoursSaid;
    staffed: DayHoursSaid;
    classes: boolean;
  }[];
}

/** The operations this entry calls, as the generated client types them. */
export type OpeningHoursOperations = {
  "openingHours.now": { kind: "query"; input: { location?: string }; output: OpeningNow };
};

export const OPENING_HOURS_HOOKS_CALL = { useOpeningNow: ["openingHours.now"] } as const;

/** Hooks for a React or React Native app: `const hours = createOpeningHoursHooks(react, api)`. */
export function createOpeningHoursHooks<C extends ClientHolding>(
  react: { useQuery: UseQuery },
  client: C,
) {
  return packHooks(client, OPENING_HOURS_HOOKS_CALL, (api: PackClient<OpeningHoursOperations>) => ({
    /** Whether the business is open and staffed now, its rooms, and the days coming up. */
    useOpeningNow: (location?: string) =>
      react.useQuery(api.query("openingHours.now", location ? { location } : {})),
  }));
}

export type OpeningHoursHooks = ReturnType<
  typeof createOpeningHoursHooks<{ operations: OpeningHoursOperations }>
>;

/** The next moment any of it changes, to read it again then; null when nothing will. */
export function nextHoursChange(now: OpeningNow): string | null {
  const times = [now.open, now.staffed, ...now.things].flatMap((s) => s.changesAt ?? []);
  return times.length ? times.reduce((a, b) => (Date.parse(b) < Date.parse(a) ? b : a)) : null;
}
