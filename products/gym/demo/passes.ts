// Passes in the demo gym (stage 182): days in a row with a first day they pick, a trial whose days
// start at the first visit, one the coach starts, and a casual day that costs people on a plan
// less. Somebody holds each kind that waits, and a child has a make-up class to use.
// After everything else, so what the other members hold is as it was before there were any.
import { addDays, type DemoOptions, type DemoStep, imports, ref } from "@composable-os/demo-data";
import { LEO } from "./family.ts";
import { emailOf } from "./names.ts";

const PASS_TYPE = "memberships.passtype";
const BOTH = ["classes", "rooms"];

const TYPES = [
  {
    key: "three-days",
    title: "3-day pass",
    summary: "Three days in a row. You pick the first.",
    price: 55,
    validDays: 3,
    startsOn: "bought",
    firstDayAhead: 30,
    covers: BOTH,
  },
  {
    key: "starter",
    title: "21-day starter",
    summary: "Every class for 21 days, from the first one you come to",
    price: 79,
    validDays: 21,
    startsOn: "visit",
    startWithinMonths: 6,
    covers: ["classes"],
    onePerPerson: true,
  },
  {
    key: "foundations",
    title: "Foundations",
    summary: "Eight classes over 30 days. Your coach starts it with you.",
    price: 160,
    uses: 8,
    validDays: 30,
    startsOn: "staff",
    startWithinMonths: 3,
    covers: ["classes"],
  },
  {
    key: "day",
    title: "Day pass",
    summary: "Every class and room for one day",
    price: 35,
    validDays: 1,
    startsOn: "bought",
    firstDayAhead: 30,
    covers: BOTH,
  },
  {
    key: "day-members",
    title: "Day pass for members",
    summary: "Classes and rooms your plan doesn't cover, for one day",
    price: 20,
    validDays: 1,
    startsOn: "bought",
    firstDayAhead: 30,
    covers: BOTH,
    whoCan: ["members"],
  },
];

const PEOPLE = [
  { key: "jonah", givenName: "Jonah", familyName: "Marsh", n: 921, type: "starter" },
  { key: "ines", givenName: "Ines", familyName: "Duarte", n: 922, type: "foundations" },
];

export function passSteps(o: DemoOptions): DemoStep[] {
  const steps: DemoStep[] = imports(
    PASS_TYPE,
    TYPES.map(({ key, ...values }) => ({
      key: `passtype:${key}`,
      values: { ...values, status: "on_sale" },
    })),
  );
  for (const p of PEOPLE) {
    const who = `passes:${p.key}`;
    steps.push(
      {
        key: who,
        op: "person.create",
        input: {
          givenName: p.givenName,
          familyName: p.familyName,
          emails: [{ email: emailOf(p.givenName, p.familyName, p.n) }],
        },
        makes: { object: "person" },
      },
      {
        key: `${who}:pass`,
        op: "x.memberships.givePass",
        input: {
          personId: ref(who),
          passTypeId: ref(`passtype:${p.type}`),
          reason: "Paid at the desk",
        },
        makes: { object: "memberships.pass", idField: "passId" },
        tolerate: ["refused"],
      },
    );
  }
  steps.push({
    key: "make-up:leo",
    op: "x.bookings.makeUpGive",
    input: {
      personId: ref(LEO),
      classTypeIds: [ref("classtype:juniors")],
      lastDay: addDays(o.anchor, 28),
      reason: "The hall was closed that Saturday",
    },
    makes: { object: "bookings.makeup", idField: "makeUpId" },
  });
  return steps;
}
