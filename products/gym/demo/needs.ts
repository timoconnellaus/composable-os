// What a class needs first in the demo gym (stage 157): Heavy Barbell is for people who have done
// Barbell Basics, which is earned in the class of that name, so the refusal has a button to it.
// Priya Nair (family.ts) has not, so her app shows what is needed before she presses Book. Masters
// Weightlifting is asked for, with two people waiting on Today for an answer. Sparring is for the
// children at Yellow belt to Green belt. The door asks for nothing: a location's setting would hold
// the demo's own Induction when the demo is cleared.
import {
  addDays,
  type DemoOptions,
  type DemoStep,
  imports,
  localInstant,
  ref,
  WEEKDAY_KEYS,
  weekday,
} from "@composable-os/demo-data";
import { LEO } from "./family.ts";
import type { Member } from "./members.ts";
import { AT_MAIN } from "./places.ts";
import { classRef, type PlannedClass, type SeriesPlan } from "./timetable.ts";

const SKILL = "levels.skill";
const LEVEL = "levels.level";

/** The weekly classes that need something, or are asked for. Nobody came to them before today. */
export const NEEDING = [
  { key: "heavy", days: [1, 4], time: "18:30", length: 45, coach: "marcus", places: 8 },
  { key: "masters", days: [5], time: "13:00", length: 75, coach: "dana", places: 6 },
  { key: "sparring", days: [4], time: "16:00", length: 45, coach: "ana", places: 10 },
] as const;
type Needing = (typeof NEEDING)[number]["key"];

/** The class `nth` from now of one of them. */
function next(o: DemoOptions, key: Needing, nth = 0): PlannedClass {
  const plan = NEEDING.find((one) => one.key === key);
  if (!plan) throw new Error(`No class ${key}`);
  const days: readonly number[] = plan.days;
  const offsets = Array.from({ length: 21 }, (_, i) => i + 1).filter((offset) =>
    days.includes(weekday(addDays(o.anchor, offset))),
  );
  const offset = offsets[nth] ?? 7;
  const date = addDays(o.anchor, offset);
  const startsAt = localInstant(date, plan.time, o.timeZone);
  return {
    key: `class:${key}:${date}`,
    // Only the series' key is read of it: how its class is found.
    series: { key } as SeriesPlan,
    date,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + plan.length * 60_000).toISOString(),
    offset,
  };
}

export function needSteps(o: DemoOptions, people: Member[]): DemoStep[] {
  const steps: DemoStep[] = [
    ...imports("levels.set", [
      {
        key: "levels:barbell",
        values: {
          name: "Barbell Basics",
          kind: "skill",
          style: "mark",
          parentsSee: "yes",
          order: 2,
        },
      },
    ]),
    ...imports(SKILL, [
      {
        key: "skill:barbell",
        values: {
          name: "Barbell Basics",
          set: ref("levels:barbell"),
          order: 0,
          fromClass: ref("classtype:barbell"),
        },
      },
    ]),
    ...imports("bookings.classtype", [
      {
        key: "classtype:heavy",
        values: {
          name: "Heavy Barbell",
          order: 8,
          colour: "#7f1d1d",
          closesMinutes: 30,
          needs: { match: "all", items: [{ of: SKILL, id: ref("skill:barbell") }] },
        },
      },
      {
        key: "classtype:masters",
        values: {
          name: "Masters Weightlifting",
          order: 9,
          colour: "#0f766e",
          closesMinutes: 30,
          askFirst: true,
        },
      },
      {
        key: "classtype:sparring",
        values: {
          name: "Junior Sparring",
          order: 10,
          colour: "#c2410c",
          closesMinutes: 30,
          needs: {
            match: "all",
            items: [{ of: LEVEL, id: ref("level:yellow"), upTo: ref("level:green") }],
          },
        },
      },
    ]),
    ...imports(
      "bookings.series",
      NEEDING.map((s) => ({
        key: `series:${s.key}`,
        values: {
          classType: ref(`classtype:${s.key}`),
          weekdays: s.days.map((d) => WEEKDAY_KEYS[d]),
          time: s.time,
          length: s.length,
          room: ref(s.key === "sparring" ? "room:studio" : "room:rig"),
          location: AT_MAIN,
          staffMember: ref(`coach:${s.coach}`),
          places: s.places,
          firstDate: o.anchor,
          timezone: o.timeZone,
          state: "active",
        },
      })),
    ),
    ...NEEDING.map(
      (s): DemoStep => ({
        key: `generate:${s.key}:now`,
        op: "recurring.generate",
        input: { object: "bookings.series", id: ref(`series:${s.key}`) },
        actor: "host",
      }),
    ),
  ];

  // Three members have done the basics and are booked into Heavy Barbell; two more ask for Masters.
  const regulars = people
    .filter((m) => m.habit === "regular" && m.holding?.kind === "membership")
    .slice(6, 11);
  for (const [n, m] of regulars.entries()) {
    if (n < 3) {
      const c = next(o, "heavy");
      steps.push(
        {
          key: `done:barbell:${m.key}`,
          op: "x.levels.tickSkill",
          input: {
            personId: ref(m.key),
            skillId: ref("skill:barbell"),
            on: addDays(o.anchor, -20 - n),
          },
          makes: { object: "levels.done", idField: "doneId" },
        },
        {
          key: `booking:${c.key}:${m.key}`,
          op: "x.bookings.bookFor",
          input: { classId: classRef(c), personId: ref(m.key), paidAtDesk: true },
          makes: { object: "bookings.booking", idField: "bookingId" },
          tolerate: ["refused"],
        },
      );
    } else {
      steps.push({
        key: `ask:${m.key}`,
        op: "record.create",
        input: {
          object: "bookings.ask",
          values: { class: classRef(next(o, "masters")), person: ref(m.key) },
        },
        makes: { object: "bookings.ask" },
      });
    }
  }
  const spar = next(o, "sparring");
  steps.push({
    key: `booking:${spar.key}:leo`,
    op: "x.bookings.bookFor",
    input: { classId: classRef(spar), personId: ref(LEO), paidAtDesk: true },
    makes: { object: "bookings.booking", idField: "bookingId" },
    tolerate: ["refused"],
  });
  return steps;
}
