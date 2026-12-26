// Dummy data for the Offers pack's pictures: a made-up gym's offers, plans and passes.
import type { OffersOperations } from "@composable-os/pack-offers/client";

type Out<N extends keyof OffersOperations> = OffersOperations[N]["output"];
type Offer = Out<"x.offers.discounts">["discounts"][number];

const offer = (id: string, name: string, change: Partial<Offer>): Offer => ({
  id,
  name,
  state: "active",
  kind: "percent",
  percent: null,
  amount: null,
  automatic: true,
  code: null,
  who: "anyone",
  appliesTo: ["memberships.plan"],
  from: null,
  until: null,
  totalUses: null,
  perPerson: 1,
  minSpend: null,
  note: null,
  organisations: [],
  tag: null,
  payments: null,
  second: null,
  third: null,
  later: null,
  gift: null,
  giftPass: null,
  plans: [],
  whoCan: [],
  whoAway: null,
  whoPostcodes: null,
  whoProofs: [],
  whoPlans: [],
  agesFrom: null,
  agesTo: null,
  agesIn: "years",
  used: 0,
  held: 0,
  given: 0,
  paidAfter: 0,
  ...change,
});

export const offers: Out<"x.offers.discounts"> = {
  currency: "AUD",
  truncated: false,
  sold: [
    "bookings.booking",
    "ticketing.tickettype",
    "memberships.plan",
    "memberships.passtype",
    "shop.variant",
  ],
  discounts: [
    offer("of_intro", "New here", {
      percent: 72,
      payments: 2,
      whoCan: ["new"],
      used: 31,
      given: 223200,
      paidAfter: 486000,
    }),
    offer("of_family", "Family", {
      second: 20,
      third: 30,
      later: 40,
      perPerson: null,
      whoCan: ["families"],
      used: 12,
      given: 41800,
      paidAfter: 167200,
    }),
    offer("of_senior", "Seniors' passes", {
      percent: 15,
      appliesTo: ["memberships.passtype"],
      perPerson: null,
      whoCan: ["proof"],
      whoProofs: ["pk_senior"],
      used: 9,
      given: 12150,
      paidAfter: 38000,
    }),
    offer("of_local", "Around the corner", {
      kind: "amount",
      amount: 20,
      payments: 1,
      state: "paused",
      whoCan: ["locals"],
      whoPostcodes: "2261, 2260",
      used: 4,
      given: 8000,
      paidAfter: 21600,
    }),
    offer("of_autumn", "Autumn camp", {
      percent: 10,
      state: "draft",
      appliesTo: ["ticketing.tickettype"],
      automatic: false,
      code: "AUTUMN27",
      until: "2027-05-31",
    }),
    offer("of_summer", "Towel with 10 classes", {
      kind: "free",
      gift: "A gym towel",
      state: "ended",
      appliesTo: ["memberships.passtype"],
      used: 44,
      paidAfter: 302400,
    }),
  ],
};

const list = (items: Out<"record.list">["items"]): Out<"record.list"> => ({
  items,
  nextCursor: null,
});

export function records(input: { object: string }): Out<"record.list"> {
  switch (input.object) {
    case "memberships.plan":
      return list([
        { id: "plan_unlimited", values: { title: "Unlimited" } },
        { id: "plan_two", values: { title: "2 classes a week" } },
      ]);
    case "memberships.price":
      return list([
        { id: "pr_1", values: { plan: "plan_unlimited", amount: 50, unit: "week", count: 2 } },
        { id: "pr_2", values: { plan: "plan_two", amount: 36, unit: "week", count: 2 } },
      ]);
    case "memberships.passtype":
      return list([
        { id: "pt_ten", values: { title: "10 classes", price: 180 } },
        { id: "pt_one", values: { title: "One to one", price: 95 } },
      ]);
    default:
      return list([]);
  }
}

export const proofKinds: Out<"proof.kinds"> = {
  items: [
    { id: "pk_senior", name: "Senior" },
    { id: "pk_student", name: "Student" },
  ],
};
