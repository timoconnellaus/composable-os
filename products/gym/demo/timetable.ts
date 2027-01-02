// The demo gym's timetable: rooms, class types, coaches (with no account: they never sign in), the
// weekly classes, and the classes the host itself generates from them, as its timetable does,
// from 26 weeks back to eight weeks ahead.
import {
  addDays,
  type DemoOptions,
  type DemoStep,
  defined,
  type Find,
  imports,
  localInstant,
  ref,
  WEEKDAY_KEYS,
  weekday,
} from "@composable-os/demo-data";
import { COACHES } from "./names.ts";
import { AT_HARBOUR, AT_MAIN } from "./places.ts";

export const ROOMS = [
  { key: "floor", name: "Main floor", places: 20 },
  { key: "studio", name: "Studio", places: 14 },
  { key: "rig", name: "Rig room", places: 10 },
  // At the second location (locations.ts).
  { key: "harbour", name: "Harbour floor", places: 14, location: AT_HARBOUR },
] as const;

/** The gym's own words on its classes, which members filter the timetable by. */
export const LABELS = [
  { key: "beginner", name: "Beginner" },
  { key: "low-impact", name: "Low impact" },
  { key: "silent", name: "Silent" },
] as const;

export const CLASS_TYPES = [
  { key: "strength", name: "Bodyweight Strength", colour: "#2563eb", labels: ["beginner"] },
  { key: "mobility", name: "Mobility", colour: "#16a34a", labels: ["beginner", "low-impact"] },
  { key: "handstands", name: "Handstands", colour: "#9333ea", labels: [] },
  { key: "kettlebells", name: "Kettlebell Conditioning", colour: "#ea580c", labels: [] },
  // Nobody books it: people turn up and are ticked in (stage 173).
  { key: "open", name: "Open Gym", colour: "#64748b", labels: ["silent"], turnUp: true },
  // For some ages only (stage 144): nobody older or younger is booked in without a "Book anyway".
  {
    key: "barbell",
    name: "Barbell Basics",
    colour: "#b91c1c",
    labels: ["beginner"],
    ages: { from: 16, to: null },
  },
  { key: "yoga", name: "Slow Flow Yoga", colour: "#0d9488", labels: ["low-impact"] },
  { key: "boxing", name: "Boxing Fitness", colour: "#be185d", labels: ["beginner"] },
] as const;
export type ClassTypeKey = (typeof CLASS_TYPES)[number]["key"];

/** One line of the timetable: a class type on some weekdays at a time, in a room, with a coach. */
export interface SeriesPlan {
  key: string;
  type: ClassTypeKey;
  days: number[];
  time: string;
  length: number;
  room: (typeof ROOMS)[number]["key"];
  coach: (typeof COACHES)[number]["key"];
  places: number;
}

export const SERIES: readonly SeriesPlan[] = [
  {
    key: "am-strength",
    type: "strength",
    days: [0, 2, 4],
    time: "06:00",
    length: 60,
    room: "floor",
    coach: "dana",
    places: 16,
  },
  {
    key: "am-mobility",
    type: "mobility",
    days: [1, 3],
    time: "06:30",
    length: 45,
    room: "studio",
    coach: "suki",
    places: 12,
  },
  {
    key: "noon-kb",
    type: "kettlebells",
    days: [0, 2],
    time: "12:15",
    length: 45,
    room: "floor",
    coach: "marcus",
    places: 14,
  },
  {
    key: "pm-strength",
    type: "strength",
    days: [0, 1, 2, 3],
    time: "18:00",
    length: 60,
    room: "floor",
    coach: "dana",
    places: 18,
  },
  {
    key: "pm-handstands",
    type: "handstands",
    days: [1, 3],
    time: "19:15",
    length: 60,
    room: "rig",
    coach: "tom",
    places: 8,
  },
  {
    key: "pm-mobility",
    type: "mobility",
    days: [0, 4],
    time: "19:15",
    length: 45,
    room: "studio",
    coach: "suki",
    places: 12,
  },
  {
    key: "pm-kb",
    type: "kettlebells",
    days: [1, 3],
    time: "17:30",
    length: 45,
    room: "studio",
    coach: "marcus",
    places: 12,
  },
  {
    key: "sat-open",
    type: "open",
    days: [5],
    time: "09:00",
    length: 120,
    room: "floor",
    coach: "tom",
    places: 20,
  },
  {
    key: "sat-handstands",
    type: "handstands",
    days: [5],
    time: "11:30",
    length: 60,
    room: "rig",
    coach: "dana",
    places: 8,
  },
  {
    key: "sun-mobility",
    type: "mobility",
    days: [6],
    time: "08:30",
    length: 60,
    room: "studio",
    coach: "suki",
    places: 14,
  },
  // Harbour Road, the second location.
  {
    key: "harbour-strength",
    type: "strength",
    days: [1, 3],
    time: "06:15",
    length: 60,
    room: "harbour",
    coach: "marcus",
    places: 12,
  },
  {
    key: "harbour-yoga",
    type: "yoga",
    days: [0, 2],
    time: "18:30",
    length: 60,
    room: "harbour",
    coach: "suki",
    places: 12,
  },
  {
    key: "harbour-boxing",
    type: "boxing",
    days: [4],
    time: "17:15",
    length: 45,
    room: "harbour",
    coach: "tom",
    places: 12,
  },
];

/**
 * The weekly classes with ages. The adults above have no date of birth on file, so none of them is
 * booked into these; the people in ages.ts are.
 */
export const AGED_SERIES: readonly SeriesPlan[] = [
  {
    key: "barbell",
    type: "barbell",
    days: [3],
    time: "17:00",
    length: 60,
    room: "rig",
    coach: "marcus",
    places: 8,
  },
];

/** How far back the timetable starts: 26 weeks, so the demo opens on six months of history. */
export const HISTORY_DAYS = 182;

/** The day the demo's history begins. */
export const began = (o: DemoOptions): string => addDays(o.anchor, -HISTORY_DAYS);

/**
 * The days (from the anchor) the host's timetable is made on: each carries it up to eight weeks on,
 * or 25 classes, which is six weeks of the busiest.
 */
const MADE_ON = [-HISTORY_DAYS, -154, -126, -98, -70, -42, -14];

/**
 * The host's steps that make each weekly class's dates, from the demo's start to eight weeks ahead:
 * the same month of every class at once, a month after another.
 */
export function generateSteps(
  o: DemoOptions,
  keys: readonly string[],
  from = -HISTORY_DAYS,
): DemoStep[] {
  const past = MADE_ON.filter((day) => day >= from);
  return [...past, null].flatMap((day) => {
    const on = day === null ? "now" : addDays(o.anchor, day);
    return keys.map((key) => ({
      key: `generate:${key}:${on}`,
      op: "recurring.generate",
      input: { object: "bookings.series", id: ref(`series:${key}`) },
      actor: "host" as const,
      ...(day === null ? {} : { at: localInstant(addDays(o.anchor, day), "05:00", o.timeZone) }),
      together: `generate:${on}`,
    }));
  });
}

/** One class the timetable makes: its series, local date and start instant. */
export interface PlannedClass {
  key: string;
  series: SeriesPlan;
  date: string;
  startsAt: string;
  endsAt: string;
  /** Days from the anchor (negative: past). */
  offset: number;
}

/** Every class the timetable makes from HISTORY_DAYS back to `ahead` days ahead. */
export function plannedClasses(
  o: DemoOptions,
  ahead: number,
  weekly: readonly SeriesPlan[] = SERIES,
): PlannedClass[] {
  const out: PlannedClass[] = [];
  for (let offset = -HISTORY_DAYS; offset <= ahead; offset++) {
    const date = addDays(o.anchor, offset);
    for (const series of weekly) {
      if (!series.days.includes(weekday(date))) continue;
      const startsAt = localInstant(date, series.time, o.timeZone);
      out.push({
        key: `class:${series.key}:${date}`,
        series,
        date,
        startsAt,
        endsAt: new Date(Date.parse(startsAt) + series.length * 60_000).toISOString(),
        offset,
      });
    }
  }
  return out;
}

/** Whether people just turn up to a class: nobody is booked on one still to come. */
export const justTurnUp = (c: PlannedClass): boolean =>
  CLASS_TYPES.some((t) => t.key === c.series.type && "turnUp" in t);

/** A class the host generated, found by its series and start. */
export function classRef(c: PlannedClass): Find {
  return {
    $find: {
      key: c.key,
      object: "bookings.class",
      where: { series: ref(`series:${c.series.key}`), startsAt: c.startsAt },
    },
  };
}

const EVERY_SERIES = [...SERIES, ...AGED_SERIES];

export function timetableSteps(o: DemoOptions): DemoStep[] {
  const first = began(o);
  const startedAt = localInstant(first, "05:00", o.timeZone);
  const steps: DemoStep[] = [
    ...imports(
      "bookings.room",
      ROOMS.map((r) => ({
        key: `room:${r.key}`,
        values: defined({
          name: r.name,
          places: r.places,
          location: "location" in r ? r.location : AT_MAIN,
        }),
      })),
      { at: startedAt },
    ),
    ...imports(
      "bookings.label",
      LABELS.map((l) => ({ key: `label:${l.key}`, values: { name: l.name } })),
      { at: startedAt },
    ),
    ...imports(
      "bookings.classtype",
      CLASS_TYPES.map((t, i) => ({
        key: `classtype:${t.key}`,
        values: defined({
          name: t.name,
          order: i + 1,
          colour: t.colour,
          closesMinutes: 30,
          agesFrom: "ages" in t ? t.ages.from : undefined,
          agesTo: "ages" in t ? (t.ages.to ?? undefined) : undefined,
          agesIn: "ages" in t ? "years" : undefined,
          labels: t.labels.map((l) => ref(`label:${l}`)),
          turnUp: "turnUp" in t ? true : undefined,
          // Mobility is joined from home too.
          online: t.key === "mobility" ? "also" : undefined,
          onlineLink: t.key === "mobility" ? "https://video.example.com/mobility" : undefined,
        }),
      })),
      { at: startedAt },
    ),
    ...imports(
      "bookings.staffmember",
      COACHES.map((c) => ({
        key: `coach:${c.key}`,
        values: { name: c.name, bio: c.bio, active: true },
      })),
      { at: startedAt },
    ),
    ...imports(
      "bookings.series",
      EVERY_SERIES.map((s) => ({
        key: `series:${s.key}`,
        values: defined({
          classType: ref(`classtype:${s.type}`),
          weekdays: s.days.map((d) => WEEKDAY_KEYS[d]),
          time: s.time,
          length: s.length,
          room: ref(`room:${s.room}`),
          location: s.room === "harbour" ? AT_HARBOUR : AT_MAIN,
          staffMember: ref(`coach:${s.coach}`),
          places: s.places,
          firstDate: first,
          timezone: o.timeZone,
          state: "active",
        }),
      })),
      { at: startedAt },
    ),
  ];
  steps.push(
    ...generateSteps(
      o,
      EVERY_SERIES.map((s) => s.key),
    ),
  );
  // A closure three weeks out: a repaint of the studio.
  steps.push(
    ...imports("bookings.closure", [
      {
        key: "closure:repaint",
        values: {
          name: "Studio repaint (closed)",
          fromDate: addDays(o.anchor, 24),
          untilDate: addDays(o.anchor, 24),
          membersReason: "Closed for the day while the studio is painted.",
        },
      },
    ]),
  );
  steps.push(...hoursSteps(o));
  return steps;
}

/** The class called off with a reason for members: the first evening Mobility from tomorrow. */
export const calledOff = (classes: readonly PlannedClass[]): PlannedClass | undefined =>
  classes.find((c) => c.offset >= 1 && c.series.key === "pm-mobility");

/**
 * What is different about this week, before anybody is booked: a class called off, with its reason
 * for members beside the one for staff; a coach standing in; a class held outside; and a second
 * coach on the biggest class from now on.
 */
export function thisWeekSteps(classes: readonly PlannedClass[]): DemoStep[] {
  const next = (key: string) => classes.find((c) => c.offset >= 1 && c.series.key === key);
  const off = calledOff(classes);
  const standIn = next("am-strength");
  const outside = next("sat-open");
  const busiest = next("pm-strength");
  return [
    ...(off
      ? [
          {
            key: `cancel:${off.key}`,
            op: "x.bookings.cancelClass",
            input: {
              classId: classRef(off),
              reason: "Suki called in sick at lunch, nobody free to cover",
              membersReason: "Suki is away today.",
            },
          },
        ]
      : []),
    ...(standIn
      ? [
          {
            key: `stand-in:${standIn.key}`,
            op: "record.update",
            input: {
              object: "bookings.class",
              id: classRef(standIn),
              values: { staffMember: ref("coach:marcus") },
            },
          },
        ]
      : []),
    ...(busiest
      ? [
          {
            key: `also:${busiest.key}`,
            op: "x.bookings.classCoachAdd",
            input: {
              classId: classRef(busiest),
              staffMemberId: ref("coach:tom"),
              everyWeek: true,
            },
            tolerate: ["refused"],
          },
        ]
      : []),
    ...(outside
      ? [
          {
            key: `outside:${outside.key}`,
            op: "record.update",
            input: {
              object: "bookings.class",
              id: classRef(outside),
              values: { notes: "Bring a jumper, we're outside.", wetPlace: "The main floor" },
            },
          },
        ]
      : []),
  ];
}

/**
 * When the gym is open and when someone is on (stage 145): open day and night, staffed twice a
 * weekday and on Saturday morning, the rig room only while staffed, and a day with nobody on. They
 * are settings, not records, so Clear leaves them as it leaves the checklists.
 */
function hoursSteps(o: DemoOptions): DemoStep[] {
  const weekdays = WEEKDAY_KEYS.slice(0, 5);
  return [
    {
      key: "hours:week",
      op: "openingHours.set",
      input: {
        open: [{ days: [...WEEKDAY_KEYS], from: "00:00", to: "00:00" }],
        staffed: [
          { days: weekdays, from: "06:00", to: "12:00" },
          { days: weekdays, from: "15:30", to: "19:30" },
          { days: ["sat"], from: "08:00", to: "12:00" },
        ],
        region: "AU-NSW",
        things: [{ object: "bookings.room", id: ref("room:rig"), as: "staffed" }],
      },
    },
    {
      key: "hours:training",
      op: "openingHours.day.set",
      input: {
        date: addDays(o.anchor, 10),
        name: "Coach training",
        open: { as: "usual", hours: [] },
        staffed: { as: "closed", hours: [] },
        classes: "keep",
      },
    },
  ];
}
