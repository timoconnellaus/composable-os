// Dummy data the Memberships previews share: one studio's plans and passes, and one member's.
import type {
  CoolingOffStatus,
  MembershipSubscription,
  MembershipsOperations,
} from "@composable-os/pack-memberships/client";
import { at, dayAfter, TODAY } from "../../src/fake.ts";

type Out<K extends keyof MembershipsOperations> = MembershipsOperations[K]["output"];
type Holding = Out<"x.memberships.mine">["holdings"][number];

/** For anyone, with no offer on it. */
export const forAnyone = {
  who: { words: null, fits: true, needs: null, proofs: [] },
  offer: null,
};
const nobody = { whoCan: [], whoAway: null, whoPostcodes: null, whoProofs: [], whoPlans: [] };

const anyDay = { classTypes: [], weekdays: [], fromMinute: null, untilMinute: null };
/** A pass that starts when it is bought, for classes: what every one was before stage 182. */
const usualPass = {
  covers: [],
  sessionUses: null,
  starts: "bought" as const,
  startWithinMonths: null,
  firstDayAhead: null,
};
/** Held already, its days begun. */
const begun = { covers: [], sessionUses: null, days: null, waits: null, startBy: null };

export const plans: Out<"x.memberships.plans"> = {
  currency: "GBP",
  for: { personId: "p_10", name: "Rachel Moore", self: true, age: null },
  plans: [
    {
      id: "plan_offpeak",
      title: "Off-peak",
      summary: "8 classes a month, weekdays 10:00 to 16:00",
      description: "For flexible days: any class that starts between ten and four on a weekday.",
      group: null,
      covers: ["classes"],
      showAs: "weeks",
      prices: [
        {
          id: "pr_off",
          amount: 48,
          unit: "week",
          count: 2,
          lengthUnit: "none",
          length: null,
          next: null,
          ...forAnyone,
        },
      ],
      uses: 8,
      ages: null,
      fits: true,
      who: forAnyone.who,
      per: "month",
      trialDays: null,
      classTypes: [],
      weekdays: ["1", "2", "3", "4", "5"],
      fromMinute: 600,
      untilMinute: 960,
    },
    {
      id: "plan_three",
      title: "Three a week",
      summary: null,
      description: "Three classes every week, any time, any class on the timetable.",
      group: null,
      covers: ["classes"],
      showAs: "weeks",
      prices: [
        {
          id: "pr_three",
          amount: 59,
          unit: "month",
          count: 1,
          lengthUnit: "none",
          length: null,
          next: null,
          ...forAnyone,
          offer: { title: "New here", usual: 5900, amount: 1475, payments: 2, gift: null },
        },
      ],
      uses: 3,
      ages: null,
      fits: true,
      who: forAnyone.who,
      per: "week",
      trialDays: 7,
      ...anyDay,
    },
    {
      id: "plan_unlimited",
      title: "Unlimited",
      summary: "Every class, every day",
      description: "Book as many classes as you like, plus a free guest pass each month.",
      group: null,
      covers: ["classes"],
      showAs: "weeks",
      prices: [
        {
          id: "pr_free",
          amount: 64,
          unit: "week",
          count: 2,
          lengthUnit: "none",
          length: null,
          next: null,
          ...forAnyone,
        },
        {
          id: "pr_year",
          amount: 54,
          unit: "week",
          count: 2,
          lengthUnit: "months",
          length: 12,
          next: null,
          ...forAnyone,
        },
        {
          id: "pr_student",
          amount: 48,
          unit: "week",
          count: 2,
          lengthUnit: "none",
          length: null,
          next: null,
          offer: null,
          who: {
            words: "people with proof (Student)",
            fits: false,
            needs: "proof",
            proofs: [{ id: "pk_student", name: "Student" }],
          },
        },
        {
          id: "pr_upfront",
          amount: 620,
          unit: "once",
          count: 1,
          lengthUnit: "months",
          length: 6,
          next: null,
          ...forAnyone,
        },
      ],
      uses: null,
      ages: null,
      fits: true,
      who: forAnyone.who,
      per: null,
      trialDays: 7,
      ...anyDay,
    },
  ],
};

const day = (n: number) => at("12:00", dayAfter(n, TODAY));

/** What the host says each price comes to, by its id. */
export function quoteFor(input: { priceId?: string }): Out<"subscription.quote"> {
  const plan = plans.plans.find((p) => p.prices.some((x) => x.id === input.priceId));
  const price = plan?.prices.find((x) => x.id === input.priceId);
  if (!plan || !price) throw new Error("No such price");
  const every = price.unit === "once" ? null : { interval: price.unit, count: price.count };
  const usual = price.amount * 100;
  const { offer } = price;
  const amount = offer?.amount ?? usual;
  const free = every && plan.trialDays ? plan.trialDays : null;
  const fees =
    every && !price.length ? [{ id: "fee_join", name: "Joining fee", amount: 7500 }] : [];
  const joining = fees.reduce((sum, fee) => sum + fee.amount, 0);
  return {
    planId: plan.id,
    planTitle: plan.title ?? "",
    priceId: price.id,
    currency: "GBP",
    amount,
    every,
    today: joining + (free ? 0 : amount),
    fees,
    trialDays: free,
    freeUntil: free ? day(free) : null,
    payments: offer
      ? [
          { amount, from: day(free ?? 0), every, times: offer.payments },
          { amount: usual, from: day(60), every, times: null },
        ]
      : [{ amount, from: day(free ?? 0), every, times: every ? null : 1 }],
    committedUntil: every && price.length ? day(365 + (free ?? 0)) : null,
    movesAt: null,
    endsAt: every ? null : day(184),
    offer: offer ? { title: offer.title, usual, gift: null, standing: null } : null,
    code: null,
  };
}

type StaffPlan = Out<"x.memberships.staffPlans">["plans"][number];
const staffPlan = (
  id: string,
  title: string,
  more: Partial<StaffPlan> & Pick<StaffPlan, "prices">,
): StaffPlan => ({
  id,
  status: "on_sale",
  members: 0,
  title,
  summary: null,
  description: null,
  group: null,
  covers: ["classes"],
  uses: null,
  per: "week",
  sessionUses: null,
  makeUps: true,
  classTypes: [],
  services: [],
  includesOnline: false,
  trialDays: null,
  payDay: null,
  payWeekday: null,
  payDate: null,
  payFirst: null,
  showAs: "weeks",
  agesFrom: null,
  agesTo: null,
  agesIn: "years",
  ...nobody,
  tooOld: null,
  tooOldPlan: null,
  tooOldPrice: null,
  fees: [],
  ...more,
});
const staffPrice = (
  id: string,
  amount: number,
  more: Partial<StaffPlan["prices"][number]> = {},
): StaffPlan["prices"][number] => ({
  id,
  amount,
  unit: "week",
  count: 2,
  lengthUnit: "none",
  length: null,
  nextId: null,
  shown: true,
  saleFrom: null,
  saleTo: null,
  ...nobody,
  whoAfterId: null,
  ...more,
});

/** Every plan as staff see it: one with two prices, a short price that moves, a draft, a hidden one. */
export const staffPlans: Out<"x.memberships.staffPlans"> = {
  currency: "AUD",
  plans: [
    staffPlan("plan_full", "Full Gym", {
      members: 184,
      summary: "Every class and open gym",
      fees: [
        { id: "fee_join", name: "Joining fee", amount: 75, priceId: "pr_full" },
        { id: "fee_key", name: "Key", amount: 20, priceId: null },
      ],
      prices: [
        staffPrice("pr_full", 64),
        staffPrice("pr_full_year", 54, { lengthUnit: "months", length: 12 }),
      ],
    }),
    staffPlan("plan_off", "Off-peak", {
      members: 22,
      summary: "Weekdays 9 am to 4 pm",
      prices: [staffPrice("pr_off", 48)],
    }),
    staffPlan("plan_start", "Six week start", {
      members: 1,
      uses: 3,
      prices: [
        staffPrice("pr_start", 14, { lengthUnit: "weeks", length: 7, nextId: "pr_after" }),
        staffPrice("pr_after", 50),
      ],
    }),
    staffPlan("plan_team", "Competition team", {
      members: 9,
      uses: 5,
      prices: [staffPrice("pr_team", 72, { shown: false })],
    }),
    staffPlan("plan_open", "Open gym", { status: "draft", prices: [] }),
  ],
};

/** The class types and services a plan may be limited to, and the pass types, by object. */
export function staffRecords(input: { object: string }): Out<"record.list"> {
  const named = (names: string[]) =>
    names.map((name, at) => ({ id: `${input.object}_${at}`, values: { name } }));
  const items =
    input.object === "bookings.classtype"
      ? named(["Barbell Basics", "Mobility", "Open Conditioning"])
      : input.object === "memberships.passtype"
        ? passTypes.passTypes.map(({ id, ...values }) => ({
            id,
            values: { ...values, status: "on_sale" },
          }))
        : [];
  return { items, nextCursor: null };
}

export const passTypes: Out<"x.memberships.passTypes"> = {
  currency: "GBP",
  for: { personId: "p_10", name: "Rachel Moore", self: true, age: null },
  passTypes: [
    {
      id: "pt_intro",
      title: "Intro week",
      summary: "Unlimited classes for your first 7 days",
      description: "New to the studio? Try every class for a week.",
      price: 25,
      uses: null,
      ages: null,
      fits: true,
      validDays: 7,
      onePerPerson: true,
      ...forAnyone,
      ...anyDay,
      ...usualPass,
    },
    {
      id: "pt_dropin",
      title: "Single class",
      summary: null,
      description: null,
      price: 14,
      uses: 1,
      ages: null,
      fits: true,
      validDays: 30,
      onePerPerson: false,
      ...forAnyone,
      ...anyDay,
      ...usualPass,
    },
    {
      id: "pt_ten",
      title: "10-class pack",
      summary: null,
      description: "Ten classes to use within three months. Works out at £12 a class.",
      price: 120,
      uses: 10,
      ages: null,
      fits: true,
      validDays: 90,
      onePerPerson: false,
      ...forAnyone,
      ...anyDay,
      ...usualPass,
    },
    {
      id: "pt_three",
      title: "3-day pass",
      summary: "For a visit",
      description: null,
      price: 45,
      uses: null,
      ages: null,
      fits: true,
      validDays: 3,
      onePerPerson: false,
      ...forAnyone,
      ...anyDay,
      ...usualPass,
      firstDayAhead: 30,
    },
  ],
};

const membership: Holding = {
  id: "mem_1",
  kind: "membership",
  title: "Three a week",
  status: "active",
  uses: 3,
  per: "week",
  from: at("00:00", "2026-02-18"),
  until: null,
  live: true,
  period: {
    key: "2026-W10",
    startsAt: at("00:00"),
    endsAt: at("00:00", dayAfter(7)),
    used: 1,
    left: 2,
  },
  ...anyDay,
  ...begun,
};

const tenPack: Holding = {
  id: "pass_1",
  kind: "pass",
  title: "10-class pack",
  status: "active",
  uses: 10,
  per: "total",
  from: at("00:00", "2026-01-12"),
  until: at("00:00", "2026-04-12"),
  live: true,
  period: {
    key: "total",
    startsAt: at("00:00", "2026-01-12"),
    endsAt: at("00:00", "2026-04-12"),
    used: 6,
    left: 4,
  },
  ...anyDay,
  ...begun,
};

const introWeek: Holding = {
  id: "pass_2",
  kind: "pass",
  title: "Intro week",
  status: "expired",
  uses: null,
  per: "total",
  from: at("00:00", "2026-01-05"),
  until: at("00:00", "2026-01-12"),
  live: false,
  period: null,
  ...anyDay,
  ...begun,
};

const guestPass: Holding = {
  id: "pass_3",
  kind: "pass",
  title: "Single class",
  status: "active",
  uses: 1,
  per: "total",
  from: at("09:12"),
  until: at("00:00", dayAfter(30)),
  live: true,
  period: {
    key: "total",
    startsAt: at("09:12"),
    endsAt: at("00:00", dayAfter(30)),
    used: 0,
    left: 1,
  },
  ...anyDay,
  ...begun,
};

export const mine: Out<"x.memberships.mine"> = { holdings: [membership, tenPack] };

/** The member and the child the gym linked to them (`me.family`, stage 48). */
export const family: Out<"me.family"> = {
  self: { personId: "p_10", name: "Rachel Moore" },
  dependants: [{ personId: "p_11", name: "Leo Moore" }],
  guardians: [],
};

/** What the member holds, or (with the child's id) what the child holds: a pass. */
export function mineFor(input: { personId?: string }): Out<"x.memberships.mine"> {
  return input.personId === "p_11" ? { holdings: [{ ...tenPack, id: "pas_leo" }] } : mine;
}

export const staffHoldings: Out<"x.memberships.holdings"> = {
  holdings: [membership, guestPass, tenPack, introWeek],
};

export const subscription: MembershipSubscription = {
  id: "sub_1",
  state: "active",
  planObject: "memberships.plan",
  planId: "plan_three",
  planTitle: "Three a week",
  amount: 5900,
  currency: "GBP",
  interval: "month",
  intervalCount: 1,
  priceId: "pr_three",
  committedUntil: null,
  movesAt: null,
  movesTo: null,
  trialEnd: null,
  currentPeriodEnd: at("00:00", "2026-03-18"),
  cancelAtPeriodEnd: false,
  cancelAt: null,
  endedAt: null,
  actionUrl: null,
  createdAt: at("10:04", "2026-02-18"),
  change: null,
  holderPersonId: "p_10",
};

export const subscriptions: Out<"subscription.list"> = { items: [subscription], nextCursor: null };

/** A new member, still inside the cooling-off period the host offers. */
export const coolingOff: Out<"subscription.coolingOff"> = {
  items: [
    {
      subscriptionId: "sub_1",
      offered: true,
      why: null,
      days: 14,
      until: dayAfter(2, TODAY),
      endsAt: at("23:59", dayAfter(2, TODAY)),
      refund: 5900,
      currency: "GBP",
      coolOff: null,
    } satisfies CoolingOffStatus,
  ],
};

/** The pass types staff may give, as the staff client's record list answers (by title). */
export const staffPassTypes: Out<"record.list"> = {
  items: passTypes.passTypes
    .map((t) => ({ id: t.id, values: { title: t.title } }))
    .sort((a, b) => String(a.values.title).localeCompare(String(b.values.title))),
  nextCursor: null,
};

/** The memberships that need someone, as the staff's subscription list answers (the queue). */
export const queueSubscriptions: Out<"subscription.list"> = {
  items: [
    {
      ...subscription,
      id: "sub_q1",
      state: "past_due",
      holderPersonId: "p_21",
      failingSince: at("06:00", "2026-02-27"),
    },
    {
      ...subscription,
      id: "sub_q2",
      state: "past_due",
      planTitle: "Unlimited",
      amount: 7900,
      holderPersonId: "p_22",
      actionUrl: "https://pay.example.com/confirm",
    },
    {
      ...subscription,
      id: "sub_q3",
      state: "incomplete",
      holderPersonId: "p_23",
      createdAt: at("11:20", "2026-02-28"),
    },
    {
      ...subscription,
      id: "sub_q4",
      cancelAtPeriodEnd: true,
      holderPersonId: "p_24",
    },
    {
      ...subscription,
      id: "sub_q5",
      state: "paused",
      planTitle: "Unlimited",
      amount: 7900,
      holderPersonId: "p_25",
      change: {
        id: "chg_q5",
        kind: "pause",
        state: "applied",
        toPlanId: null,
        toPlanTitle: null,
        toAmount: null,
        pauseFrom: at("00:00", "2026-02-23"),
        pauseUntil: at("00:00", "2026-03-16"),
        effectiveAt: null,
        requestedAt: at("09:00", "2026-02-20"),
      },
    },
  ],
  nextCursor: null,
};

/** Their holders' names, as the staff's person list answers. */
export const queuePeople: Out<"person.list"> = {
  items: [
    { id: "p_21", displayName: "Sam Carter" },
    { id: "p_22", displayName: "Priya Shah" },
    { id: "p_23", displayName: "Tom Ellis" },
    { id: "p_24", displayName: "Grace Wu" },
    { id: "p_25", displayName: "Omar Haddon" },
  ],
  nextCursor: null,
};

/** The kinds of proof the business takes. */
export const proofKinds: Out<"proof.kinds"> = {
  items: [
    { id: "pk_senior", name: "Senior" },
    { id: "pk_student", name: "Student" },
  ],
};
