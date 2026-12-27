// Finding a class in the timetable (stage 154): the days shown, the filter and its words, and what
// a class says in one line. The web's and the phone's timetable share it; each draws its own. The
// host filters (x.bookings.timetable, over every class in the window, not only those on the
// screen), so nothing here decides which classes match.
import {
  addDays,
  dateIn,
  formatClock,
  formatDay,
  formatMinutes,
  todayIn,
} from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import { t } from "../messages/en.ts";
import type { timetable } from "../tools.ts";
import { adultFact, comingFact } from "./adults.ts";
import {
  cancelByLabel,
  cancelByOf,
  hasPlace,
  type MyBooking,
  opensLabel,
  placesOf,
  placesOfLabel,
  type TimetableClass,
  waitlistOpen,
  whereLabel,
} from "./index.ts";
import { needsValue } from "./needs.ts";
import { askFacts, hasAsk, waitlistFact } from "./waitlist.ts";

type Input = z.input<(typeof timetable)["input"]>;
type Choices = z.output<(typeof timetable)["output"]>["choices"];

/** How far ahead the days go. */
export const TIMETABLE_DAYS = 14;

/** What a member has chosen to see. Nothing chosen in a group: any. */
export interface ClassFilter {
  classTypes: string[];
  staffMembers: string[];
  times: ("morning" | "midday" | "evening")[];
  labels: string[];
  online: boolean;
}

export const ANY_CLASS: ClassFilter = {
  classTypes: [],
  staffMembers: [],
  times: [],
  labels: [],
  online: false,
};

const TIMES = ["morning", "midday", "evening"] as const;
const GROUPS = ["classTypes", "staffMembers", "times", "labels"] as const;
type Group = (typeof GROUPS)[number];

/** Whether anything is chosen. */
export const isFiltered = (filter: ClassFilter): boolean =>
  filter.online || GROUPS.some((group) => filter[group].length > 0);

/** The filter as the timetable takes it. */
export function filterInput(filter: ClassFilter): Input {
  return {
    ...Object.fromEntries(
      GROUPS.flatMap((group) => (filter[group].length ? [[group, filter[group]]] : [])),
    ),
    ...(filter.online ? { online: true } : {}),
  };
}

/**
 * What the timetable is asked for: `about`, every day's number of matching classes and what there
 * is to filter by, and `list`, the classes drawn. With no filter those are the picked day's; with
 * one, every match from that day on, so "Show 2 classes" shows two.
 */
export function timetableInputs(
  today: string,
  day: string,
  filter: ClassFilter,
): { about: Input; list: Input } {
  const chosen = filterInput(filter);
  const passed = daysBetween(today, day);
  return {
    about: { day: today, days: TIMETABLE_DAYS, limit: 1, ...chosen },
    list: {
      day,
      days: isFiltered(filter) ? TIMETABLE_DAYS - passed : 1,
      limit: 100,
      ...chosen,
    },
  };
}

const daysBetween = (from: string, to: string): number =>
  Math.min(Math.max(Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000), 0), 13);

/** The filter kept on this phone, read back; anything else than a filter is none. */
export function readFilter(kept: string | null | undefined): ClassFilter {
  if (!kept) return ANY_CLASS;
  try {
    const was = JSON.parse(kept) as Record<string, unknown> | null;
    const ids = (group: Group): string[] => {
      const list = was?.[group];
      return Array.isArray(list)
        ? list.filter((id): id is string => typeof id === "string").slice(0, 50)
        : [];
    };
    return {
      classTypes: ids("classTypes"),
      staffMembers: ids("staffMembers"),
      times: TIMES.filter((time) => ids("times").includes(time)),
      labels: ids("labels"),
      online: was?.online === true,
    };
  } catch {
    return ANY_CLASS;
  }
}

/**
 * The filter without what is no longer on the timetable: a coach who left, chosen weeks ago on
 * this phone, would otherwise hide every class with nothing on the screen to say why.
 */
export function stillThere(filter: ClassFilter, choices: Choices | undefined): ClassFilter {
  if (!choices) return filter;
  const known = (chosen: string[], there: { id: string }[]) =>
    chosen.filter((id) => there.some((one) => one.id === id));
  const next = {
    ...filter,
    classTypes: known(filter.classTypes, choices.classTypes),
    staffMembers: known(filter.staffMembers, choices.staffMembers),
    labels: known(filter.labels, choices.labels),
    online: filter.online && choices.online,
  };
  return JSON.stringify(next) === JSON.stringify(filter) ? filter : next;
}

/** One thing to filter by, as a chip: pressed, it is chosen or no longer chosen. */
export interface FilterChoice {
  key: string;
  label: string;
  chosen: boolean;
  /** The filter once it is pressed. */
  next: ClassFilter;
}

const pressed = <T extends string>(list: readonly T[], one: T): T[] =>
  list.includes(one) ? list.filter((other) => other !== one) : [...list, one];

/** The filter sheet's groups, in order, each with what the timetable has; an empty one is left out. */
export function filterGroups(
  filter: ClassFilter,
  choices: Choices | undefined,
): { key: string; label: string; choices: FilterChoice[] }[] {
  const from = (group: "classTypes" | "staffMembers" | "labels"): FilterChoice[] =>
    (choices?.[group] ?? []).map(({ id, name }) => ({
      key: `${group}.${id}`,
      label: name,
      chosen: filter[group].includes(id),
      next: { ...filter, [group]: pressed(filter[group], id) },
    }));
  return [
    { key: "classTypes", label: t("gym.classes.filterClass"), choices: from("classTypes") },
    { key: "staffMembers", label: t("gym.bookings.coach"), choices: from("staffMembers") },
    {
      key: "times",
      label: t("gym.classes.filterTime"),
      choices: TIMES.map((time) => ({
        key: `times.${time}`,
        label: t(`gym.classes.${time}`),
        chosen: filter.times.includes(time),
        next: {
          ...filter,
          times: TIMES.filter((one) => pressed(filter.times, time).includes(one)),
        },
      })),
    },
    {
      key: "labels",
      label: t("gym.classes.filterLabel"),
      choices: [
        ...from("labels"),
        ...(choices?.online
          ? [
              {
                key: "online",
                label: t("gym.classes.online"),
                chosen: filter.online,
                next: { ...filter, online: !filter.online },
              },
            ]
          : []),
      ],
    },
  ].filter((group) => group.choices.length > 0);
}

/** What is chosen, for the chips over the list: pressing one takes it away. */
export const chosenChips = (
  filter: ClassFilter,
  choices: Choices | undefined,
): { key: string; label: string; next: ClassFilter }[] =>
  filterGroups(filter, choices).flatMap((group) => group.choices.filter((one) => one.chosen));

/** "Show 2 classes": the filter sheet's button, with the host's count. */
export function showLabel(total: number | undefined): string {
  if (total === undefined) return t("gym.classes.show");
  if (total === 0) return t("gym.classes.showNone");
  return total === 1 ? t("gym.classes.showOne") : t("gym.classes.showMany", { count: total });
}

/** One day of the strip over the list. */
export interface TimetableDay {
  date: string;
  /** "Tue". */
  weekday: string;
  /** "2". */
  number: string;
  /** What a screen reader says: "Today, Tue 2 Feb, you are booked". */
  said: string;
  /** The member is booked (or waiting) that day: a dot. */
  mine: boolean;
  /** Nothing is on, or nothing that matches. */
  empty: boolean;
}

/** The days from today, with a dot on those the member is booked on. */
export function timetableDays(
  today: string,
  zone: string | null,
  bookings: readonly MyBooking[] | undefined,
  dates: readonly { date: string }[] | undefined,
): TimetableDay[] {
  const mine = new Set(
    (bookings ?? [])
      .filter((b) => (hasPlace(b) || b.state === "waiting") && b.startsAt)
      .map((b) => dateIn(b.startsAt, b.timeZone ?? zone)),
  );
  return Array.from({ length: TIMETABLE_DAYS }, (_, i) => {
    const date = addDays(today, i);
    const short = formatDay(date, { weekday: "short", year: false });
    const booked = mine.has(date);
    const empty = Boolean(dates && !dates.some((one) => one.date === date));
    return {
      date,
      weekday: short.split(" ")[0] ?? "",
      number: String(Number(date.slice(8))),
      said: [
        i === 0 ? `${t("gym.bookings.today")}, ${short}` : short,
        booked ? t("gym.classes.dayBooked") : "",
        empty ? t("gym.classes.dayEmpty") : "",
      ]
        .filter(Boolean)
        .join(", "),
      mine: booked,
      empty,
    };
  });
}

/** A date as a button and an empty day name it: "today", "Thu 4 Feb". */
export const dayName = (date: string, zone: string | null): string =>
  date === todayIn(zone)
    ? t("gym.classes.today")
    : formatDay(date, { weekday: "short", year: false });

/** "No classes today", "No classes on Fri 6 Feb". */
export const noneOn = (date: string, zone: string | null): string =>
  date === todayIn(zone)
    ? t("gym.classes.noneToday")
    : t("gym.classes.noneOn", { day: dayName(date, zone) });

/** Who takes it: "Sam for Mia" when somebody is standing in; whole names with `full`. */
export function coachOf(
  klass: {
    staffMember: { name: string | null } | string | null;
    standsInFor: { name: string | null } | string | null;
  },
  full = false,
): string {
  const nameOf = (who: { name: string | null } | string | null) =>
    typeof who === "string" ? who : who?.name;
  const name = nameOf(klass.staffMember);
  const usual = nameOf(klass.standsInFor);
  if (!name || !usual) return name ?? "";
  const first = (whole: string) => whole.split(" ")[0] ?? whole;
  const whole = full || first(name) === first(usual);
  return t("gym.classes.standIn", {
    coach: whole ? name : first(name),
    usual: whole ? usual : first(usual),
  });
}

/** How many places are left, when the business says so; "full"; nothing when it does not say. */
function placesPart(klass: TimetableClass): string {
  if (klass.places.status === "sold_out") return t("gym.classes.full");
  const left = klass.places.available;
  if (left == null) return "";
  return left === 1 ? t("gym.classes.onePlace") : t("gym.classes.manyPlaces", { count: left });
}

/** "here or online", "online"; nothing for a class only in the room. */
export const onlinePart = (klass: Pick<TimetableClass, "online">): string =>
  klass.online ? t(klass.online.only ? "gym.classes.onlineOnly" : "gym.classes.hereOrOnline") : "";

/** "Here only", "Here or online", "Online only": where a class is taken, as staff choose it. */
export const onlineWords = (mode: "in_person" | "also" | "only"): string =>
  t(
    mode === "also"
      ? "gym.setup.whereAlso"
      : mode === "only"
        ? "gym.setup.whereOnly"
        : "gym.setup.whereHere",
  );

/**
 * The line under a class's name: "Jonah Reyes · 4 places left", "Sam for Mia · full", "Sam Okafor ·
 * 9 places left · here or online". One not open to book yet says when it is in place of its places.
 * Of a cancelled one, what the business wrote, else who takes it.
 */
export function classLine(klass: TimetableClass): string {
  if (klass.state === "cancelled") return klass.cancelled?.reason ?? coachOf(klass);
  return [
    coachOf(klass),
    klass.ages,
    klass.running
      ? t("gym.classes.onNow")
      : klass.turnUp
        ? t("gym.classes.turnUp")
        : opensLabel(klass) || placesPart(klass),
    onlinePart(klass),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** "45 min": how long a class runs. */
export const classLength = (klass: { startsAt: string | null; endsAt: string | null }): string =>
  klass.startsAt && klass.endsAt
    ? formatMinutes((Date.parse(klass.endsAt) - Date.parse(klass.startsAt)) / 60_000)
    : "";

/** "Cancelled. Mia is away today.": a cancelled class, with what the business wrote if it did. */
export const cancelledLine = (klass: TimetableClass): string =>
  cancelledWords({ cancelledReason: klass.cancelled?.reason ?? null });

/** The states of a booking that still holds (or waits for) a place; `mine` says for how long. */
const LIVE = new Set(["booked", "attended", "waiting", "pending"]);

/**
 * Whether a booking is still theirs to see: one live, or of a class the business cancelled, which
 * stays until the class would have started.
 */
export const isShownBooking = (b: MyBooking): boolean =>
  LIVE.has(b.state ?? "") ||
  (b.classState === "cancelled" && b.startsAt !== null && Date.parse(b.startsAt) > Date.now());

/** A member's booking of a cancelled class, in the same words. */
export function cancelledWords(booking: Pick<MyBooking, "cancelledReason">): string {
  const why = booking.cancelledReason?.trim();
  return why ? t("gym.classes.cancelledWhy", { reason: why }) : t("gym.classes.cancelledDot");
}

/** The next class of a cancelled one's kind: "Next Spin" and "Wed 3 Feb, 5:30 pm". */
export function nextOne(
  klass: TimetableClass,
): { id: string; date: string; label: string; when: string; see: string } | null {
  const next = klass.cancelled?.next;
  if (!next) return null;
  const date = dateIn(next.startsAt, next.timeZone);
  const day = formatDay(date, { weekday: "short", year: false });
  return {
    id: next.id,
    date,
    label: t("gym.classes.next", { className: klass.title ?? t("gym.classes.aClass") }),
    when: `${day}, ${formatClock(next.startsAt, next.timeZone)}`,
    see: t("gym.classes.seeDay", { day }),
  };
}

/** Whether an online class's link is open now, as the host's times say. */
export const linkOpen = (
  online: { opensAt: string | null; closesAt: string | null } | null | undefined,
  now: number,
): boolean =>
  Boolean(
    online?.opensAt &&
      Date.parse(online.opensAt) <= now &&
      (!online.closesAt || now < Date.parse(online.closesAt)),
  );

/** "Link opens 6:15 pm", or "Link is open" once it is; for whoever is not booked too. */
export function linkLine(
  online: { opensAt: string | null; closesAt: string | null },
  zone: string | null,
  now: number,
): string {
  if (!online.opensAt) return "";
  if (linkOpen(online, now)) return t("gym.classes.linkOpen");
  if (Date.parse(online.opensAt) <= now) return t("gym.classes.linkClosed");
  return t("gym.classes.linkOpens", { time: formatClock(online.opensAt, zone) });
}

/** One line of a class's own page: "Coach", "Sam for Mia". */
export interface ClassFact {
  label: string;
  value: string;
}

/**
 * A class's facts on its own page: who and where, then that they are booked or the places left,
 * who waits and until when the waitlist runs, and until when a cancel is free.
 */
export function classFacts(
  klass: TimetableClass,
  booking: MyBooking | undefined,
  waiting: MyBooking | undefined,
  now = Date.now(),
  /** Whose screen it is: the adult staying is "You" when that is them. */
  me?: string | null,
): ClassFact[] {
  const facts: ClassFact[] = [];
  const add = (label: string, value: string | null | undefined) => {
    if (value) facts.push({ label, value });
  };
  add(t("gym.bookings.coach"), coachOf(klass, true));
  if (klass.state === "cancelled") {
    const next = nextOne(klass);
    add(next?.label ?? "", next?.when);
    return facts;
  }
  if (!klass.online?.only) add(t("gym.bookings.where"), whereLabel(klass));
  add(t("gym.bookings.ages"), klass.ages);
  const mine = booking ?? waiting;
  const coming = mine ? comingFact(mine, me) : null;
  const adult = coming ?? adultFact(klass.adult);
  add(adult?.label ?? "", adult?.value);
  add(t("gym.adult.watching"), klass.watching);
  add(t("gym.needs.label"), needsValue(klass));
  const about = () => {
    add(t("gym.classes.labels"), klass.labels.map((label) => label.name).join(", "));
    add(t("gym.classes.ifWet"), klass.wetPlace);
  };
  const link = () => {
    if (klass.online) add(t("gym.classes.online"), linkLine(klass.online, klass.timeZone, now));
  };
  if (booking) {
    add(
      t("gym.bookings.yourPlace"),
      t(booking.online?.joining ? "gym.classes.joiningOnline" : "gym.bookings.booked"),
    );
    link();
    about();
    add(t("gym.bookings.cancelForFree"), cancelByLabel(booking));
    return facts;
  }
  if (klass.turnUp) {
    add(t("gym.classes.booking"), t("gym.classes.turnUp"));
    link();
    about();
    return facts;
  }
  // How many are left is the business's to say, or not.
  if (klass.places.available != null || klass.places.status === "sold_out") {
    add(
      t(klass.online && !klass.online.only ? "gym.classes.atTheGym" : "gym.bookings.placesLeft"),
      klass.online && !klass.online.only ? placesOfLabel(klass.places) : placesOf(klass.places),
    );
  }
  link();
  about();
  if (waiting && hasAsk(waiting)) {
    facts.push(...askFacts(waiting));
    return facts;
  }
  if (waiting || klass.places.status === "sold_out") {
    const count = klass.waitlist?.waiting ?? 0;
    if (count > 0) add(t("gym.waitlist.waiting"), t("gym.waitlist.people", { count }));
    const does = waitlistFact(klass);
    if (does && waitlistOpen(klass)) facts.push(does);
    return facts;
  }
  add(t("gym.bookings.cancelForFree"), cancelByOf(klass));
  return facts;
}
