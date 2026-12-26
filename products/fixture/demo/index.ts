// The fixture's demo (dataset `fixture`, stage 92 Part D): a few people, a job on the product's own
// pipeline (`$setup`, stage 91 Part G), a membership plan, two memberships paid through the
// pretend payment provider and one whose next charge then fails. Small on purpose: the product test
// loads it in workerd on every run, and each mechanism a product's demo uses is here once.
import {
  addDays,
  type DemoDataset,
  type DemoOptions,
  type DemoStep,
  defined,
  FAIL_CHARGE_STEP,
  imports,
  localInstant,
  PAYMENTS_STEP,
  ref,
  setup,
} from "@composable-os/demo-data";

/** Where a buyer would come back to: never visited (the pretend provider pays in place). */
const DEMO_RETURN = "https://demo.example.com/thanks";

const PEOPLE = [
  { key: "person:ada", given: "Ada", family: "Moss", email: "ada.moss@example.com" },
  { key: "person:ben", given: "Ben", family: "Hale", email: "ben.hale@example.com" },
  { key: "person:cleo", given: "Cleo", family: "Price", email: "cleo.price@example.com" },
] as const;

function steps(o: DemoOptions): DemoStep[] {
  const opened = localInstant(addDays(o.anchor, -30), "09:00", o.timeZone);
  return [
    ...PEOPLE.map(
      (p): DemoStep => ({
        key: p.key,
        op: "person.create",
        input: { givenName: p.given, familyName: p.family, emails: [{ email: p.email }] },
        makes: { object: "person" },
        at: opened,
      }),
    ),
    // A job on the product's own pipeline, at its first stage: both set-up records.
    {
      key: "job:fence",
      op: "record.create",
      input: {
        object: "jobs.job",
        values: {
          title: "Replace the side fence",
          customer: ref("person:ada"),
          pipeline: setup("pipeline:small"),
          stage: setup("stage:small:booked"),
        },
      },
      makes: { object: "jobs.job" },
    },
    ...imports(
      "memberships.plan",
      [
        {
          key: "plan:weekly",
          values: defined({
            title: "Every week",
            summary: "Every class, every week",
            per: "week",
            covers: ["classes"],
            status: "on_sale",
          }),
        },
      ],
      { at: opened },
    ),
    ...imports(
      "memberships.price",
      [
        {
          key: "price:weekly",
          values: { plan: ref("plan:weekly"), amount: 45, unit: "month", count: 1 },
        },
      ],
      { at: opened },
    ),
    // The paid part: two memberships paid through the pretend provider, then one charge failing.
    { key: "payments", op: PAYMENTS_STEP, input: {} },
    ...PEOPLE.slice(1).map(
      (p): DemoStep => ({
        key: `subscription:${p.key}`,
        op: "subscription.start",
        input: {
          plan: { object: "memberships.plan", id: ref("plan:weekly") },
          returnUrl: DEMO_RETURN,
          email: p.email,
        },
        makes: { object: "subscription", idField: "subscriptionId" },
        paid: true,
        pay: true,
        tolerate: ["refused"],
      }),
    ),
    {
      key: "failed:person:cleo",
      op: FAIL_CHARGE_STEP,
      input: { subscriptionId: ref("subscription:person:cleo") },
      paid: true,
      tolerate: ["refused"],
    },
  ];
}

export const fixture: DemoDataset = {
  key: "fixture",
  label: "Demo fixture",
  summary: "Three people, a job on the business's own pipeline, and two memberships, one failing.",
  gaps: ["The Inbox is empty: it comes from email the business receives."],
  paidGap:
    "Members → Memberships and Payments are empty: this business has a real payment provider connected, and the demo pays for nothing for real.",
  steps,
};
