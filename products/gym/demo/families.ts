// The demo gym's families (stage 144): a parent, the children linked to them, and the classes for
// their ages they are booked into. Dates of birth are given by staff, and are always so many years
// before the day the demo is made, so nobody's age drifts.
import { addDays, type DemoOptions, type DemoStep, ref } from "@composable-os/demo-data";
import { emailOf } from "./names.ts";
import { AGED_SERIES, classRef, plannedClasses } from "./timetable.ts";

/** Everyone in the families: how old they are, and whose child. */
export const FAMILIES = [
  { key: "priya", given: "Priya", family: "Nair", age: 38, parent: null, comes: null },
  { key: "leo", given: "Leo", family: "Nair", age: 9, parent: "priya", comes: "movers" },
  { key: "ava", given: "Ava", family: "Nair", age: 6, parent: "priya", comes: "movers" },
  { key: "marta", given: "Marta", family: "Lindgren", age: 44, parent: null, comes: "barbell" },
  // Too young for Barbell Basics, for the "Book anyway" at the desk.
  { key: "zoe", given: "Zoe", family: "Lindgren", age: 15, parent: "marta", comes: null },
] as const;

/** A date of birth that makes someone `age` on the anchor, with their birthday some months ago. */
const bornFor = (anchor: string, age: number, i: number): string => {
  const birthday = addDays(anchor, -(40 + i * 30));
  return `${Number(birthday.slice(0, 4)) - age}${birthday.slice(4).replace("-02-29", "-02-28")}`;
};

export function familySteps(o: DemoOptions): DemoStep[] {
  const steps: DemoStep[] = [];
  FAMILIES.forEach((p, i) => {
    steps.push(
      {
        key: `family:${p.key}`,
        op: "person.create",
        input: {
          givenName: p.given,
          familyName: p.family,
          // A child signs in with nothing of their own: their parent books for them.
          ...(p.parent ? {} : { emails: [{ email: emailOf(p.given, p.family, 900 + i) }] }),
        },
        makes: { object: "person" },
      },
      {
        key: `born:${p.key}`,
        op: "person.birthDate.set",
        input: { personId: ref(`family:${p.key}`), birthDate: bornFor(o.anchor, p.age, i) },
      },
    );
    if (p.parent) {
      steps.push({
        key: `guardian:${p.key}`,
        op: "person.link.add",
        input: {
          guardianId: ref(`family:${p.parent}`),
          dependantId: ref(`family:${p.key}`),
          note: "Parent",
        },
      });
    }
  });
  // The next two weeks of the classes for their ages.
  for (const c of plannedClasses(o, 13, AGED_SERIES)) {
    if (c.offset < 1) continue;
    for (const p of FAMILIES) {
      if (p.comes !== c.series.key) continue;
      steps.push({
        key: `booking:${c.key}:${p.key}`,
        op: "x.bookings.bookFor",
        input: { classId: classRef(c), personId: ref(`family:${p.key}`), paidAtDesk: true },
        makes: { object: "bookings.booking", idField: "bookingId" },
        tolerate: ["refused"],
      });
    }
  }
  return steps;
}
