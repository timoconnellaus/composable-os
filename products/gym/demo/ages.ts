// Ages in the demo gym (stage 144): how a date of birth is made, and a mother and her teenager for
// Barbell Basics, which is for 16 and over. She is booked in; Zoe is 15, so the desk is warned about
// her. Dates of birth are given by staff, and are always so many years before the day the demo is
// made, so nobody's age drifts.
import { addDays, type DemoOptions, type DemoStep, ref } from "@composable-os/demo-data";
import { emailOf } from "./names.ts";
import { AGED_SERIES, classRef, plannedClasses } from "./timetable.ts";

/** A date of birth that makes someone `age` on the anchor, with their birthday `daysAgo`. */
export function bornFor(anchor: string, age: number, daysAgo: number): string {
  const birthday = addDays(anchor, -daysAgo);
  return `${Number(birthday.slice(0, 4)) - age}${birthday.slice(4).replace("-02-29", "-02-28")}`;
}

const PARENT = "family:marta";
const TEEN = "family:zoe";

export function agedSteps(o: DemoOptions): DemoStep[] {
  const steps: DemoStep[] = [];
  for (const [key, givenName, age, email] of [
    [PARENT, "Marta", 44, emailOf("Marta", "Lindgren", 903)],
    [TEEN, "Zoe", 15, null],
  ] as const) {
    steps.push(
      {
        key,
        op: "person.create",
        input: { givenName, familyName: "Lindgren", ...(email ? { emails: [{ email }] } : {}) },
        makes: { object: "person" },
      },
      {
        key: `${key}:born`,
        op: "person.birthDate.set",
        input: { personId: ref(key), birthDate: bornFor(o.anchor, age, 130) },
      },
    );
  }
  steps.push({
    key: `${TEEN}:link`,
    op: "person.link.add",
    input: { guardianId: ref(PARENT), dependantId: ref(TEEN) },
  });
  // The next two weeks of Barbell Basics.
  for (const c of plannedClasses(o, 13, AGED_SERIES)) {
    if (c.offset < 1) continue;
    steps.push({
      key: `booking:${c.key}:${PARENT}`,
      op: "x.bookings.bookFor",
      input: { classId: classRef(c), personId: ref(PARENT), paidAtDesk: true },
      makes: { object: "bookings.booking", idField: "bookingId" },
      tolerate: ["refused"],
    });
  }
  return steps;
}
