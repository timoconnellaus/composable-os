// A family of the demo gym: Priya Nair and her children, Leo and Ava. She comes to class, has a
// private session and a ticket to the workshop; they come to Junior Movers. So a parent's calendar
// opens on something for each of them (stage 142): booked, came to and missed.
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
import { bornFor } from "./ages.ts";
import { classRef, HISTORY_DAYS, type PlannedClass, type SeriesPlan } from "./timetable.ts";

export const PARENT = "family:priya";
export const LEO = "family:leo";
export const AVA = "family:ava";

/** The juniors' class, on its own: the rest of the demo's members are adults. */
const JUNIORS = {
  key: "sat-juniors",
  days: [5],
  time: "09:30",
  length: 45,
  room: "studio",
  coach: "suki",
  places: 10,
} as const;

/** The first `count` days from the anchor, forwards or back, that fall on one of `days`. */
function days(o: DemoOptions, on: readonly number[], from: number, step: 1 | -1, count: number) {
  const found: number[] = [];
  for (let offset = from; found.length < count; offset += step) {
    if (on.includes(weekday(addDays(o.anchor, offset)))) found.push(offset);
  }
  return found;
}

export function familySteps(o: DemoOptions, classes: PlannedClass[]): DemoStep[] {
  const at = (offset: number, time: string) =>
    localInstant(addDays(o.anchor, offset), time, o.timeZone);
  const began = at(-HISTORY_DAYS, "05:00");
  const steps: DemoStep[] = [
    ...imports(
      "bookings.classtype",
      [
        {
          key: "classtype:juniors",
          values: {
            name: "Junior Movers",
            order: 7,
            colour: "#7c3aed",
            opensDays: 14,
            closesMinutes: 30,
            // Who it is for (stage 144): the children below are 9 and 6.
            agesFrom: 6,
            agesTo: 12,
            agesIn: "years",
            // Under 8 an adult stays with them (stage 167): Priya, with Ava.
            adultUnder: 8,
            watchers: true,
            watchersNote: "One adult can watch from the side.",
          },
        },
      ],
      { at: began },
    ),
    ...imports(
      "bookings.series",
      [
        {
          key: `series:${JUNIORS.key}`,
          values: {
            classType: ref("classtype:juniors"),
            weekdays: JUNIORS.days.map((d) => WEEKDAY_KEYS[d]),
            time: JUNIORS.time,
            length: JUNIORS.length,
            room: ref(`room:${JUNIORS.room}`),
            staffMember: ref(`coach:${JUNIORS.coach}`),
            places: JUNIORS.places,
            firstDate: addDays(o.anchor, -HISTORY_DAYS),
            timezone: o.timeZone,
            state: "active",
          },
        },
      ],
      { at: began },
    ),
    ...[began, at(-7, "05:00"), null].map(
      (when): DemoStep => ({
        key: `generate:${JUNIORS.key}:${when?.slice(0, 10) ?? "now"}`,
        op: "recurring.generate",
        input: { object: "bookings.series", id: ref(`series:${JUNIORS.key}`) },
        actor: "host",
        ...(when ? { at: when } : {}),
      }),
    ),
  ];

  // The three of them, joined up at the desk when the demo's history begins.
  const joined = began;
  for (const [key, givenName, age, email] of [
    [PARENT, "Priya", 38, "priya.nair@example.com"],
    [LEO, "Leo", 9, null],
    [AVA, "Ava", 6, null],
  ] as const) {
    steps.push({
      key,
      op: "person.create",
      input: { givenName, familyName: "Nair", ...(email ? { emails: [{ email }] } : {}) },
      at: joined,
      makes: { object: "person" },
    });
    steps.push({
      key: `${key}:born`,
      op: "person.birthDate.set",
      input: { personId: ref(key), birthDate: bornFor(o.anchor, age, 60 + age) },
      at: joined,
    });
  }
  for (const child of [LEO, AVA]) {
    steps.push({
      key: `${child}:link`,
      op: "person.link.add",
      input: { guardianId: ref(PARENT), dependantId: ref(child) },
      at: joined,
    });
  }

  const juniors = (offset: number): PlannedClass => {
    const date = addDays(o.anchor, offset);
    const startsAt = localInstant(date, JUNIORS.time, o.timeZone);
    return {
      key: `class:${JUNIORS.key}:${date}`,
      // Only the series' key is read of it: how its class is found.
      series: { key: JUNIORS.key } as SeriesPlan,
      date,
      startsAt,
      endsAt: new Date(Date.parse(startsAt) + JUNIORS.length * 60_000).toISOString(),
      offset,
    };
  };
  const book = (who: string, c: PlannedClass) =>
    steps.push({
      key: `booking:${c.key}:${who}`,
      op: "x.bookings.bookFor",
      input: {
        classId: classRef(c),
        personId: ref(who),
        paidAtDesk: true,
        ...(who === AVA ? { adult: { personId: ref(PARENT) } } : {}),
      },
      ...(c.offset < 0 ? { at: at(c.offset - 1, "12:00") } : {}),
      makes: { object: "bookings.booking", idField: "bookingId" },
      tolerate: ["refused"],
    });
  const mark = (who: string, c: PlannedClass, op: "markAttended" | "markNoShow") =>
    steps.push({
      key: `${op}:${c.key}:${who}`,
      op: `x.bookings.${op}`,
      input: { bookingId: ref(`booking:${c.key}:${who}`) },
      at: new Date(Date.parse(c.startsAt) + 10 * 60_000).toISOString(),
      tolerate: ["refused"],
    });

  // The children's last two Saturdays, one missed, and the next two.
  const [last = -7, before = -14] = days(o, JUNIORS.days, -1, -1, 2);
  for (const child of [LEO, AVA]) {
    for (const offset of [before, last]) {
      const c = juniors(offset);
      book(child, c);
      mark(child, c, child === LEO && offset === last ? "markNoShow" : "markAttended");
    }
  }
  const [next = 7, after = 14] = days(o, JUNIORS.days, 1, 1, 2);
  book(LEO, juniors(next));
  book(AVA, juniors(next));
  if (after <= 14) book(LEO, juniors(after));

  // Her own: Mobility on a Sunday, last week and the next two.
  for (const c of classes.filter((c) => c.series.key === "sun-mobility")) {
    if (c.offset < -7 || c.offset > 14 || c.offset === 0) continue;
    book(PARENT, c);
    if (c.offset < 0) mark(PARENT, c, "markAttended");
  }

  // A private session next week, and a ticket the gym gave her.
  const [session = 4] = days(o, [0, 1, 2, 3, 4], 3, 1, 1);
  steps.push(
    {
      key: "appointment:family",
      op: "x.bookings.bookAppointment",
      input: {
        serviceId: ref("service:pt"),
        startsAt: at(session, "12:00"),
        personId: ref(PARENT),
        staffMemberId: ref("coach:me"),
        paidAtDesk: true,
      },
      makes: { object: "bookings.appointment", idField: "appointmentId" },
      tolerate: ["refused"],
    },
    ...imports("ticketing.ticket", [
      {
        key: "ticket:family",
        values: {
          name: "Priya Nair",
          event: ref("event:workshop"),
          tickettype: ref("tickettype:workshop"),
          holder: ref(PARENT),
        },
      },
    ]),
  );
  return steps;
}
