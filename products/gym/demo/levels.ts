// The demo gym's belts: Junior Movers twice a week after school beside its Saturday, six belts with
// their skills, and an induction that runs out after a year. Leo (family.ts) has done all that his
// orange belt takes, so a coach sees him ready to move up, and his mother sees the same.
import {
  addDays,
  addMinutes,
  type DemoOptions,
  type DemoStep,
  defined,
  imports,
  localInstant,
  ref,
  WEEKDAY_KEYS,
  weekday,
} from "@composable-os/demo-data";
import { bornFor } from "./ages.ts";
import { AVA, LEO, PARENT } from "./family.ts";
import { AT_MAIN } from "./places.ts";

/** Mondays and Wednesdays after school. */
const DAYS = [0, 2];
const TIME = "16:00";
const LENGTH = 45;

const BELTS = [
  { key: "white", name: "White belt", color: "#ffffff", skills: ["Forward roll"] },
  {
    key: "yellow",
    name: "Yellow belt",
    color: "#ffd43b",
    skills: ["Backward roll", "Side fall", "Three strikes"],
  },
  {
    key: "orange",
    name: "Orange belt",
    color: "#ff8a3d",
    skills: ["Hip throw", "Guard pass", "Break fall", "First form"],
  },
  {
    key: "green",
    name: "Green belt",
    color: "#2fa35a",
    skills: ["Shoulder throw", "Sweep", "Second form"],
  },
  {
    key: "blue",
    name: "Blue belt",
    color: "#3b6fe0",
    skills: ["Two-minute round", "Third form", "Lead the warm-up"],
  },
  {
    key: "black",
    name: "Black belt",
    color: "#16181d",
    skills: ["All the forms", "Teach a class"],
  },
] as const;
const CLASSES_EACH = 15;

/**
 * The children, Priya's two and four more: the belt each is at, for how many days, how often they
 * come, and what they can do. An adult stays with those under 8 (stage 167).
 */
const JUNIORS = [
  {
    key: "leo",
    who: LEO,
    belt: "yellow",
    since: 70,
    misses: [3, 9, 14],
    can: 4,
  },
  {
    key: "ava",
    who: AVA,
    belt: "white",
    since: 40,
    misses: [],
    can: 1,
    adult: { personId: ref(PARENT) },
  },
  {
    key: "mia",
    who: "person:mia",
    // She turned 8 a few weeks ago.
    adult: { name: "Jo Ellis" },
    belt: "yellow",
    since: 70,
    misses: [2, 5, 8, 11],
    can: 3,
  },
  // He passed for green at a grading (grading.ts).
  { key: "noah", who: "person:noah", belt: "orange", since: 140, misses: [6], can: 3 },
  { key: "zara", who: "person:zara", belt: "orange", since: 30, misses: [], can: 2 },
  {
    key: "finn",
    who: "person:finn",
    belt: null,
    since: 0,
    misses: [],
    can: 0,
    adult: { name: "Tom Doyle" },
  },
] as const;

const NEW = [
  { key: "person:mia", givenName: "Mia", familyName: "Ellis", age: 8 },
  { key: "person:noah", givenName: "Noah", familyName: "Sato", age: 11 },
  { key: "person:zara", givenName: "Zara", familyName: "Grant", age: 10 },
  { key: "person:finn", givenName: "Finn", familyName: "Doyle", age: 7 },
] as const;

/** How far back the juniors' class goes: nine weeks, what the belts below were earned in. */
const JUNIOR_DAYS = 63;

export function levelSteps(o: DemoOptions): DemoStep[] {
  const first = addDays(o.anchor, -JUNIOR_DAYS);
  const startedAt = localInstant(first, "05:00", o.timeZone);
  const generate = (at?: string): DemoStep => ({
    key: `generate:juniors:${at?.slice(0, 10) ?? "now"}`,
    op: "recurring.generate",
    input: { object: "bookings.series", id: ref("series:juniors") },
    actor: "host",
    ...(at ? { at } : {}),
  });

  const steps: DemoStep[] = [
    ...imports(
      "bookings.series",
      [
        {
          key: "series:juniors",
          values: {
            classType: ref("classtype:juniors"),
            weekdays: DAYS.map((d) => WEEKDAY_KEYS[d]),
            time: TIME,
            length: LENGTH,
            room: ref("room:studio"),
            location: AT_MAIN,
            staffMember: ref("coach:ana"),
            places: 12,
            firstDate: first,
            timezone: o.timeZone,
            state: "active",
          },
        },
      ],
      { at: startedAt },
    ),
    generate(startedAt),
    generate(localInstant(addDays(o.anchor, -35), "05:00", o.timeZone)),
    generate(localInstant(addDays(o.anchor, -7), "05:00", o.timeZone)),
    generate(),
    ...NEW.flatMap(({ key, age, ...input }): DemoStep[] => [
      { key, op: "person.create", input, at: startedAt, makes: { object: "person" } },
      {
        key: `${key}:born`,
        op: "person.birthDate.set",
        input: { personId: ref(key), birthDate: bornFor(o.anchor, age, 40 + age) },
        at: startedAt,
      },
    ]),
    ...imports("levels.set", [
      {
        key: "levels:juniors",
        values: {
          name: "Juniors",
          kind: "levels",
          style: "belt",
          parentsSee: "yes",
          // Grading days for these are in grading.ts.
          certificate: "yes",
          order: 0,
          classTypes: [ref("classtype:juniors")],
        },
      },
      {
        key: "levels:induction",
        values: { name: "Induction", kind: "skill", style: "mark", parentsSee: "yes", order: 1 },
      },
    ]),
    ...imports(
      "levels.level",
      BELTS.map((belt, order) => ({
        key: `level:${belt.key}`,
        values: defined({
          name: belt.name,
          set: ref("levels:juniors"),
          color: belt.color,
          stripes: 0,
          order,
          movedBy: order > 1 ? "grading" : "coach",
          timeUnit: "months",
          classesNeeded: order ? CLASSES_EACH : undefined,
        }),
      })),
    ),
    ...imports("levels.skill", [
      ...BELTS.flatMap((belt) =>
        belt.skills.map((name, order) => ({
          key: `skill:${belt.key}:${order}`,
          values: { name, set: ref("levels:juniors"), level: ref(`level:${belt.key}`), order },
        })),
      ),
      {
        key: "skill:induction",
        values: { name: "Induction", set: ref("levels:induction"), order: 0, runsOutAfter: 12 },
      },
    ]),
  ];

  // Two months of Juniors, each child booked the day before and ticked off on the day.
  const dates = Array.from({ length: JUNIOR_DAYS + 8 }, (_, i) =>
    addDays(o.anchor, i - JUNIOR_DAYS),
  ).filter((date) => DAYS.includes(weekday(date)));
  for (const [n, date] of dates.entries()) {
    const startsAt = localInstant(date, TIME, o.timeZone);
    const past = date < o.anchor;
    const classId = {
      $find: {
        key: `class:juniors:${date}`,
        object: "bookings.class",
        where: { series: ref("series:juniors"), startsAt },
      },
    };
    for (const j of JUNIORS) {
      if ((j.misses as readonly number[]).includes(n)) continue;
      steps.push({
        key: `booking:juniors:${date}:${j.key}`,
        op: "x.bookings.bookFor",
        input: {
          classId,
          personId: ref(j.who),
          paidAtDesk: true,
          ...("adult" in j ? { adult: j.adult } : {}),
        },
        ...(past ? { at: addMinutes(startsAt, -24 * 60) } : {}),
        makes: { object: "bookings.booking", idField: "bookingId" },
        tolerate: ["refused"],
        together: `juniors:${date}`,
      });
    }
    if (past) {
      steps.push({
        key: `markall:juniors:${date}`,
        op: "x.bookings.markAll",
        input: { classId },
        at: addMinutes(startsAt, 20),
        tolerate: ["refused"],
      });
    }
  }

  for (const j of JUNIORS) {
    if (!j.belt) continue;
    const at = BELTS.findIndex((belt) => belt.key === j.belt);
    const personId = ref(j.who);
    steps.push({
      key: `standing:${j.key}`,
      op: "x.levels.move",
      input: { personId, levelId: ref(`level:${j.belt}`), since: addDays(o.anchor, -j.since) },
      makes: { object: "levels.standing", idField: "standingId" },
    });
    const next = BELTS[at + 1];
    for (const [n] of (next?.skills ?? []).slice(0, j.can).entries()) {
      steps.push({
        key: `done:${j.key}:${n}`,
        op: "x.levels.tickSkill",
        input: {
          personId,
          skillId: ref(`skill:${next?.key}:${n}`),
          on: addDays(o.anchor, -Math.max(1, j.since - 12 * (n + 1))),
        },
        makes: { object: "levels.done", idField: "doneId" },
      });
    }
  }
  // Two members have had their induction; one was over a year ago and has run out.
  for (const [n, days] of [90, 380].entries()) {
    steps.push({
      key: `done:induction:${n + 1}`,
      op: "x.levels.tickSkill",
      input: {
        personId: ref(`member:${n + 1}`),
        skillId: ref("skill:induction"),
        on: addDays(o.anchor, -days),
      },
      makes: { object: "levels.done", idField: "doneId" },
    });
  }
  return steps;
}
