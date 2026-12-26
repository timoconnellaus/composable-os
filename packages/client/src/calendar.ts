// A customer's calendar (stage 142, ADR 2020): the headless entry the calendar blocks share, web
// and native. Everything booked for the signed-in customer and the children they act for, whichever
// pack it is, laid out as a month and a list, and the private link a calendar app follows.
//
// It holds no rules. Whose entries these are, how each stands and what may still be done to one are
// the host's (`me.calendar`, and the pack's own operations for its own record). What is here is
// arithmetic on dates, always in the zone the host gives with each entry, never the device's, and
// the words the two skins say.

import { type CalendarEvent, writeCalendar } from "@composable-os/sdk/calendar-file";
import { say } from "@composable-os/sdk/messages";
import { namesInWords } from "./agreements.ts";
import {
  addDays,
  dateIn,
  formatClock,
  formatDay,
  formatMinutes,
  formatMonth,
  plural,
  todayIn,
} from "./display.ts";
import { ApiError } from "./errors.ts";
import {
  type ClientHolding,
  type PackClient,
  packHooks,
  type UseMutation,
  type UseQuery,
} from "./hooks.ts";

// --- What the host answers ------------------------------------------------------------------------

/** How an entry stands (`me.calendar`). */
export type CalendarState =
  | "booked"
  | "waiting"
  | "to_pay"
  | "came"
  | "missed"
  | "cancelled"
  | "called_off";

/** One thing booked: a class, a one to one, an event ticket, whatever a pack declares. */
export interface CalendarEntry {
  /** The object it is a record of (`bookings.booking`): with `id`, what a screen opens. */
  kind: string;
  /** What that is called ("Booking", "Ticket"). */
  label: string;
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  place: string | null;
  /** Who runs it: a coach's name. */
  who: string | null;
  person: { id: string; self: boolean; name: string | null };
  /** Who comes with them, the adult with a child: the customer (`self`) or another, by first name. */
  with?: { self: boolean; name: string } | null;
  state: CalendarState;
  /** The section of My account its pack shows it in (`bookings.mine`), or null. */
  section: string | null;
}

/** What `me.calendar` answers. */
export interface CalendarAnswer {
  entries: CalendarEntry[];
  more: boolean;
  children: { id: string; name: string }[];
  /** The business's zone: what "today" is read in. */
  timeZone: string;
}

/** The answer a screen draws, with when it was read if that was not just now. */
export interface CalendarRead extends CalendarAnswer {
  /** When this was read (ISO), for one kept on the device and shown because the host is out of reach. */
  keptAt: string | null;
}

/** The operations this entry calls, for typing a client that has them. */
export type CalendarOperations = {
  "me.calendar": {
    kind: "query";
    input: { from: string; until: string };
    output: CalendarAnswer;
  };
  "me.calendarFeed.status": {
    kind: "query";
    input: Record<string, never>;
    output: { active: boolean; createdAt: string | null };
  };
  "me.calendarFeed.rotate": {
    kind: "mutation";
    input: Record<string, never>;
    output: { path: string; createdAt: string };
  };
  "me.calendarFeed.revoke": {
    kind: "mutation";
    input: Record<string, never>;
    output: { revoked: boolean };
  };
};

// --- The month ------------------------------------------------------------------------------------

/** The first of a date's month: `2027-02-15` is in `2027-02-01`. */
export function monthStart(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

/** The first of the month `by` months later, or earlier. */
export function monthAfter(month: string, by: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1 + by, 1)).toISOString().slice(0, 10);
}

/** The most days `me.calendar` answers for, both ends included. */
const MOST_DAYS = 62;

/**
 * The days to ask the host for: a month, and for the month today is in the weeks after it too, so
 * the list on the last day of the month still says what is next.
 */
export function calendarRange(month: string, today: string): { from: string; until: string } {
  const from = monthStart(month);
  return {
    from,
    until:
      from === monthStart(today) ? addDays(from, MOST_DAYS - 1) : addDays(monthAfter(from, 1), -1),
  };
}

/** The weekday letters over the grid, Monday first, with the names a screen reader says. */
export const CALENDAR_WEEKDAYS = [
  { letter: "M", name: "Monday" },
  { letter: "T", name: "Tuesday" },
  { letter: "W", name: "Wednesday" },
  { letter: "T", name: "Thursday" },
  { letter: "F", name: "Friday" },
  { letter: "S", name: "Saturday" },
  { letter: "S", name: "Sunday" },
] as const;

/** A month's weeks, Monday first: seven places each, null where the day is another month's. */
export function monthWeeks(month: string): (string | null)[][] {
  const first = monthStart(month);
  const next = monthAfter(first, 1);
  const [y, m] = first.split("-").map(Number);
  const lead = (new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, 1)).getUTCDay() + 6) % 7;
  const places: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let day = first; day < next; day = addDays(day, 1)) places.push(day);
  while (places.length % 7) places.push(null);
  return Array.from({ length: places.length / 7 }, (_, i) => places.slice(i * 7, i * 7 + 7));
}

/** The month's name over the grid, with its year when that is not this year: "February". */
export function monthTitle(month: string, today: string): string {
  const words = formatMonth(month);
  return month.slice(0, 4) === today.slice(0, 4) ? words.replace(/ \d+$/, "") : words;
}

/** The first and last calendar day an entry is on, in its own zone. */
export function entryDays(entry: CalendarEntry): { first: string; last: string } {
  const first = dateIn(entry.startsAt, entry.timeZone);
  // One that ends as a day begins is not on that day.
  const end = new Date(new Date(entry.endsAt).getTime() - 1);
  const last = dateIn(end, entry.timeZone);
  return { first, last: last > first ? last : first };
}

const isOn = (entry: CalendarEntry, day: string) => {
  const { first, last } = entryDays(entry);
  return first <= day && day <= last;
};

/** Whether an entry is off: it has no dot in the month, and is said to be cancelled in the list. */
export const isOff = (entry: CalendarEntry) =>
  entry.state === "cancelled" || entry.state === "called_off";

/** What a day of the month has on: a dot for the customer's own, and one for a child's. */
export interface DayMarks {
  mine: boolean;
  child: boolean;
  /** How many there are, for a screen reader. */
  count: number;
}

/** The dots of a month's days, by date. A day with nothing on is not in it. */
export function monthMarks(
  entries: readonly CalendarEntry[],
  month: string,
): Map<string, DayMarks> {
  const marks = new Map<string, DayMarks>();
  const live = entries.filter((e) => !isOff(e));
  for (const day of monthWeeks(month).flat()) {
    if (!day) continue;
    const on = live.filter((e) => isOn(e, day));
    if (!on.length) continue;
    marks.set(day, {
      mine: on.some((e) => e.person.self),
      child: on.some((e) => !e.person.self),
      count: on.length,
    });
  }
  return marks;
}

/** What a day says to a screen reader: "Thursday 4 February, 2 bookings, for you and a child". */
export function daySaid(day: string, today: string, marks: DayMarks | undefined): string {
  return [
    formatDay(day, { weekday: "long", month: "long", year: false }),
    day === today ? "today" : "",
    marks ? plural(marks.count, "booking") : "",
    marks?.child ? (marks.mine ? "for you and a child" : "for a child") : "",
  ]
    .filter(Boolean)
    .join(", ");
}

/** One day of the month as a grid draws it. */
export interface CalendarCell {
  key: string;
  number: string;
  /** What a screen reader says of it. */
  said: string;
  mine: boolean;
  child: boolean;
  today: boolean;
  past: boolean;
  picked: boolean;
}

/** The month's grid: its weeks, each day with its dots, today and the day picked. */
export function monthCells(
  entries: readonly CalendarEntry[],
  { month, today, day }: { month: string; today: string; day?: string | null },
): (CalendarCell | null)[][] {
  const marks = monthMarks(entries, month);
  return monthWeeks(month).map((week) =>
    week.map((date) => {
      if (!date) return null;
      const on = marks.get(date);
      return {
        key: date,
        number: String(Number(date.slice(8))),
        said: daySaid(date, today, on),
        mine: on?.mine ?? false,
        child: on?.child ?? false,
        today: date === today,
        past: date < today,
        picked: date === day,
      };
    }),
  );
}

/** Who the second dot is for, under the grid: "Leo and Ava". Null with no children. */
export function childrenKey(children: CalendarAnswer["children"]): string | null {
  return children.length ? namesInWords(children.map((c) => c.name)) : null;
}

/** Whose an entry is, on its row: "Ava", or "Ava, with you". Null for the customer's own. */
export function entryWhose(entry: CalendarEntry): string | null {
  const { person, with: by } = entry;
  if (!by) return person.self ? null : person.name;
  return `${person.name ?? CALENDAR_SAYS.you}, with ${by.self ? "you" : by.name}`;
}

// --- The list -------------------------------------------------------------------------------------

export interface CalendarDay {
  /** The date it is of. */
  day: string;
  /** "Today, Tue 2 Feb". */
  title: string;
  entries: CalendarEntry[];
}

/** "Thu 4 Feb", with the year when it is not this year's. */
export function dayWords(day: string, today: string): string {
  return formatDay(day, { weekday: "short", year: day.slice(0, 4) !== today.slice(0, 4) });
}

/**
 * The list under the month, by day. With a day picked, that day only. Otherwise the whole month,
 * and for the month today is in, from today on: what is past is reached by pressing its day.
 */
export function calendarDays(
  entries: readonly CalendarEntry[],
  { month, today, day }: { month: string; today: string; day?: string | null },
): CalendarDay[] {
  const { from, until } = calendarRange(month, today);
  const start = day ?? (from === monthStart(today) ? today : from);
  const end = day ?? until;
  const groups = new Map<string, CalendarEntry[]>();
  for (const entry of entries) {
    const { first, last } = entryDays(entry);
    if (last < start || first > end) continue;
    // One that began before the days shown is under the first of them.
    const under = first < start ? start : first;
    const group = groups.get(under);
    if (group) group.push(entry);
    else groups.set(under, [entry]);
  }
  return [...groups]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([date, on]) => ({
      day: date,
      title: date === today ? `Today, ${dayWords(date, today)}` : dayWords(date, today),
      entries: on,
    }));
}

/** A row's first line: "6:00 am · Barbell Basics". */
export function entryTitle(entry: CalendarEntry): string {
  return `${formatClock(entry.startsAt, entry.timeZone)} · ${entry.title}`;
}

const minutesOf = (entry: CalendarEntry) =>
  Math.round((new Date(entry.endsAt).getTime() - new Date(entry.startsAt).getTime()) / 60_000);

/** How long it is: "60 min", "2 h", or when it ends for one that runs over days. */
export function entryLength(entry: CalendarEntry): string {
  const { first, last } = entryDays(entry);
  if (last > first && minutesOf(entry) >= 24 * 60) {
    return `Until ${formatDay(last, { weekday: "short", year: false })}`;
  }
  return minutesOf(entry) === 60 ? "60 min" : formatMinutes(minutesOf(entry));
}

/** A row's second line: "60 min · Main floor". */
export function entryDetail(entry: CalendarEntry): string {
  return [entryLength(entry), entry.place].filter(Boolean).join(" · ");
}

/** When it is, on its own page: "Thu 4 Feb, 6:00 to 7:00 am", "Thu 4 Feb, 11:30 am to 12:30 pm". */
export function entryWhen(entry: CalendarEntry, today = todayIn(entry.timeZone)): string {
  const { first, last } = entryDays(entry);
  const from = formatClock(entry.startsAt, entry.timeZone);
  const end = formatClock(entry.endsAt, entry.timeZone);
  if (last > first) return `${dayWords(first, today)}, ${from} to ${dayWords(last, today)}, ${end}`;
  // Both in the same half of the day say it once.
  const start = from.slice(-2) === end.slice(-2) ? from.slice(0, -3) : from;
  return `${dayWords(first, today)}, ${start} to ${end}`;
}

/** Where an entry stands, when a row must say so. Nothing for one that is simply booked. */
export function entryState(entry: Pick<CalendarEntry, "state">): string | null {
  switch (entry.state) {
    case "waiting":
      return "On the waitlist";
    case "to_pay":
      return "Not paid yet";
    case "came":
      return "Came";
    case "missed":
      return "Missed";
    case "cancelled":
      return "Cancelled";
    case "called_off":
      return say("Cancelled by the {term:business}");
    default:
      return null;
  }
}

/** The words both skins say. */
export const CALENDAR_SAYS = {
  title: "Calendar",
  you: "You",
  previous: "Previous month",
  next: "Next month",
  nothing: "Nothing booked",
  loading: "Loading your calendar…",
  failed: "We could not load your calendar.",
  again: "Try again",
  whose: "For",
  staff: "With",
  where: "Where",
  more: "There is more booked than fits here. Press a day to see it.",
  addToPhone: "Add to phone calendar",
  added: "Added to your phone calendar",
  notAdded: "We could not add it to your phone calendar.",
} as const;

/** What a day or a month with nothing on says. */
export function nothingOn({
  month,
  today,
  day,
}: {
  month: string;
  today: string;
  day?: string | null;
}): string {
  if (day) return `Nothing on ${dayWords(day, today)}`;
  return month === monthStart(today)
    ? CALENDAR_SAYS.nothing
    : `Nothing in ${monthTitle(month, today)}`;
}

/** Said over a list that is not fresh: "No signal. This is from 9:12 am." */
export function keptWords(keptAt: string, now: Date = new Date()): string {
  const same = dateIn(keptAt) === dateIn(now);
  const clock = formatClock(keptAt);
  return `No signal. This is from ${
    same ? clock : `${formatDay(keptAt, { weekday: "short", year: false })}, ${clock}`
  }.`;
}

// --- Into a calendar app --------------------------------------------------------------------------

/** An entry's title in a calendar app: a child's has their name, since it sits among the parent's own. */
export function entryEventTitle(entry: CalendarEntry): string {
  return entry.person.self ? entry.title : `${entry.person.name}: ${entry.title}`;
}

/**
 * One entry as a calendar file (RFC 5545): what a browser downloads, and a phone may share. It has
 * the entry's own id, the feed's, so adding it twice makes one event.
 */
export function entryFile(entry: CalendarEntry, stamp: string = new Date().toISOString()): string {
  const event: CalendarEvent = {
    uid: `${entry.kind}.${entry.id}@composable-os`,
    stamp,
    start: entry.startsAt,
    end: entry.endsAt,
    title: entryEventTitle(entry),
    ...(entry.place ? { location: entry.place } : {}),
  };
  return writeCalendar({
    prodId: "-//Composable OS//Calendar entry//EN",
    method: "PUBLISH",
    events: [event],
  });
}

/** The link's address for a calendar app, from the path the host made and the host's address. */
export function calendarLinkUrl(path: string, hostUrl: string): string {
  return `${hostUrl.replace(/\/+$/, "")}${path}`;
}

/** The same address as a phone's calendar app opens it: it asks to follow, not to download. */
export function calendarLinkOpen(url: string): string {
  return url.replace(/^https?:/, "webcal:");
}

/** The words of "Keep my phone calendar up to date". */
export const CALENDAR_LINK_SAYS = {
  about:
    "Get a private link for your phone's calendar app. What you and your children have booked then shows there, and stays right when it changes.",
  loading: "Loading…",
  make: "Get my link",
  open: "Open in my calendar",
  copy: "Copy the link",
  copied: "Copied",
  share: "Send the link",
  secret:
    "Anyone with this link can see what you have booked, so keep it to yourself. We show it once.",
  on: "Your private link is on.",
  replace: "Get a new link",
  replaceAbout: "A new link stops the old one working.",
  off: "Turn it off",
  offAbout:
    "Turned off, your calendar app gets no more changes. What it has already may stay there.",
  isOff: "Turned off.",
  failed: "That did not work. Check the connection and try again.",
} as const;

// --- Kept on the device ----------------------------------------------------------------------------

/** Somewhere to keep the last answers: AsyncStorage's shape, and localStorage's. */
export interface CalendarStorage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem(key: string): void | Promise<void>;
}

/** Where an app keeps the last calendar it read, to show it with no signal. */
export interface CalendarKeep {
  storage: CalendarStorage;
  /**
   * The storage key: one for each signed-in person and host, so nobody is shown another's. The app
   * calls `forgetCalendar` with it when they sign out.
   */
  key: string;
}

interface Kept {
  from: string;
  until: string;
  at: string;
  answer: CalendarAnswer;
}

/** The host judged the call and turned it down (signed out, not allowed): nothing kept is shown. */
const isAnswer = (error: unknown) =>
  error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 429;

async function readKept(keep: CalendarKeep): Promise<Kept[]> {
  try {
    const parsed: unknown = JSON.parse((await keep.storage.getItem(keep.key)) ?? "[]");
    return Array.isArray(parsed) ? (parsed as Kept[]).filter((k) => k?.answer?.entries) : [];
  } catch {
    return [];
  }
}

/** The months kept: the last few read, which is this one and those around it. */
const KEPT_MONTHS = 3;

/**
 * One read of the calendar, kept on the device when it answers, and answered from the device when
 * the host cannot be reached. A refusal is a refusal, never answered from what was kept.
 */
export async function readCalendar(
  range: { from: string; until: string },
  read: () => Promise<CalendarAnswer>,
  keep?: CalendarKeep,
): Promise<CalendarRead> {
  let answer: CalendarAnswer;
  try {
    answer = await read();
  } catch (error) {
    if (!keep || isAnswer(error)) throw error;
    const kept = (await readKept(keep)).find((k) => k.from === range.from);
    if (!kept) throw error;
    return { ...kept.answer, keptAt: kept.at };
  }
  if (keep) {
    try {
      const others = (await readKept(keep)).filter((k) => k.from !== range.from);
      const now: Kept = { ...range, at: new Date().toISOString(), answer };
      await keep.storage.setItem(keep.key, JSON.stringify([now, ...others].slice(0, KEPT_MONTHS)));
    } catch {
      // A device with no room keeps nothing; the calendar just read is still shown.
    }
  }
  return { ...answer, keptAt: null };
}

/** Takes what was kept off the device: when the person signs out or deletes their account. */
export async function forgetCalendar(keep: CalendarKeep): Promise<void> {
  await keep.storage.removeItem(keep.key);
}

// --- Hooks ----------------------------------------------------------------------------------------

/** Which operations each hook calls. */
export const CALENDAR_HOOKS_CALL = {
  useCalendar: ["me.calendar"],
  useCalendarLink: ["me.calendarFeed.status"],
  useMakeCalendarLink: ["me.calendarFeed.rotate"],
  useTurnOffCalendarLink: ["me.calendarFeed.revoke"],
} as const;

export interface CalendarReact {
  useQuery: UseQuery;
  useMutation: UseMutation;
}

/**
 * Hooks for a React or React Native app: `createCalendarHooks({ useQuery, useMutation }, api)`,
 * with the customer's generated client, and `keep` for an app used where there is no signal.
 */
export function createCalendarHooks<C extends ClientHolding>(
  react: CalendarReact,
  client: C,
  keep?: CalendarKeep,
) {
  return packHooks(client, CALENDAR_HOOKS_CALL, (api: PackClient<CalendarOperations>) =>
    allCalendarHooks(react, api, keep),
  );
}

function allCalendarHooks(
  { useQuery, useMutation }: CalendarReact,
  api: PackClient<CalendarOperations>,
  keep: CalendarKeep | undefined,
) {
  return {
    /** Everything booked from one date to another, both included, at most 62 days. */
    useCalendar(range: { from: string; until: string }) {
      const call = api.query("me.calendar", range);
      return useQuery({ ...call, queryFn: () => readCalendar(range, call.queryFn, keep) });
    },
    /** Whether they have a private link, and since when. Never the link: it is shown once. */
    useCalendarLink() {
      return useQuery(api.query("me.calendarFeed.status", {}));
    },
    /** A new link, which ends any old one. Its address is not kept in the app's cache. */
    useMakeCalendarLink() {
      return useMutation({ ...api.mutation("me.calendarFeed.rotate"), gcTime: 0 });
    },
    /** Turn the link off. */
    useTurnOffCalendarLink() {
      return useMutation(api.mutation("me.calendarFeed.revoke"));
    },
  };
}

/** Every hook of this entry. A block takes the ones it calls: `Pick<CalendarHooks, "useCalendar">`. */
export type CalendarHooks = ReturnType<typeof allCalendarHooks>;
