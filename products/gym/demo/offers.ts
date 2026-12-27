// Offers in the demo gym (stage 170): the kinds of proof it takes, a price for students and one of
// them approved, the offers staff made, and two new members who joined on the one for new people.
// After everything else, so what the other members pay is as it was before there were any.
import {
  addDays,
  type DemoOptions,
  type DemoStep,
  imports,
  localInstant,
  ref,
} from "@composable-os/demo-data";
import { emailOf } from "./names.ts";
import { DEMO_RETURN } from "./payments.ts";

const PLAN = "memberships.plan";
const PASS = "memberships.passtype";

/** An offer, saved as the offer editor saves it. */
const offer = (key: string, values: Record<string, unknown>, live = true): DemoStep => ({
  key: `offer:${key}`,
  op: "x.offers.saveOffer",
  input: { ...values, live },
  makes: { object: "offers.discount" },
});

export function offerSteps(o: DemoOptions): DemoStep[] {
  const steps: DemoStep[] = [
    {
      key: "proof:student",
      op: "proof.kind.save",
      input: {
        name: "Student",
        ask: "Your student card, with this year on it",
        lasts: "until",
        untilMonth: 12,
        untilDay: 31,
      },
      makes: { object: "proofKind" },
    },
    {
      key: "proof:senior",
      op: "proof.kind.save",
      input: { name: "Senior", ask: "Your seniors card", lasts: "months", months: 24 },
      makes: { object: "proofKind" },
    },
    // A price for some people is a price on the plan, not an offer (ADR 2300).
    ...imports("memberships.price", [
      {
        key: "price:two:student",
        values: {
          plan: ref("plan:two"),
          amount: 62,
          unit: "week",
          count: 2,
          position: 1,
          whoCan: ["proof"],
          whoProofs: [ref("proof:student")],
        },
      },
    ]),
    offer("new", {
      name: "Half price to start",
      kind: "percent",
      percent: 50,
      payments: 2,
      appliesTo: [PLAN],
      whoCan: ["new"],
      perPerson: 1,
    }),
    offer("family", {
      name: "Family",
      kind: "percent",
      second: 20,
      third: 30,
      appliesTo: [PLAN],
      whoCan: ["families"],
    }),
    offer("cards", {
      name: "Students and seniors",
      kind: "percent",
      percent: 15,
      appliesTo: [PASS],
      whoCan: ["proof"],
    }),
    offer("code", {
      name: "Street fair",
      kind: "amount",
      amount: 20,
      automatic: false,
      code: "STREETFAIR",
      appliesTo: [PASS],
      until: addDays(o.anchor, 30),
      totalUses: 100,
      perPerson: 1,
    }),
    offer(
      "bottle",
      {
        name: "A bottle with your first pack",
        kind: "free",
        gift: "Steel water bottle",
        appliesTo: [PASS],
        whoCan: ["new"],
        perPerson: 1,
      },
      false,
    ),
  ];

  // A student whose card staff saw at the desk, and two people who joined on the first offer.
  const people = [
    { key: "tess", givenName: "Tess", familyName: "Okafor", n: 911, plan: "two", student: true },
    { key: "noor", givenName: "Noor", familyName: "Haddad", n: 912, plan: "unlimited" },
    { key: "callum", givenName: "Callum", familyName: "Reyes", n: 913, plan: "two" },
  ];
  for (const p of people) {
    const who = `offers:${p.key}`;
    const email = emailOf(p.givenName, p.familyName, p.n);
    steps.push({
      key: who,
      op: "person.create",
      input: { givenName: p.givenName, familyName: p.familyName, emails: [{ email }] },
      at: localInstant(addDays(o.anchor, -1), "10:00", o.timeZone),
      makes: { object: "person" },
    });
    if (p.student) {
      steps.push({
        key: `${who}:proof`,
        op: "proof.give",
        input: { personId: ref(who), kindId: ref("proof:student") },
      });
    }
    steps.push({
      key: `${who}:joins`,
      op: "subscription.start",
      input: {
        plan: { object: PLAN, id: ref(`plan:${p.plan}`) },
        priceId: ref(p.student ? "price:two:student" : `price:${p.plan}`),
        returnUrl: DEMO_RETURN,
        email,
      },
      makes: { object: "subscription", idField: "subscriptionId" },
      paid: true,
      pay: true,
      tolerate: ["refused"],
    });
  }
  return steps;
}
