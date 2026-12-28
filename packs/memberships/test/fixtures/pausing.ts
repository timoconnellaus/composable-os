// A membership that can be paused, as `subscription.pausing` answers it: weeks, $5.00 a week, a
// contract. Made-up figures; the host's own are tested in packages/core/test/pausing.test.ts.
import type {
  MembershipSubscription,
  PauseFigures,
  PauseLength,
  SubscriptionPausing,
} from "../../client/index.ts";

const DAY = 86_400_000;
export const START = "2027-02-11";
const plus = (day: string, days: number) =>
  new Date(Date.parse(day) + days * DAY).toISOString().slice(0, 10);

export function figures(weeks: number, more: Partial<PauseFigures> = {}): PauseLength {
  const backOn = plus(START, weeks * 7);
  return {
    count: weeks,
    backOn,
    until: `${backOn}T00:00:00.000Z`,
    length: weeks,
    fee: weeks * 500,
    feeAt: [],
    nextPayment: { at: `${backOn}T00:00:00.000Z`, amount: 6400 + weeks * 500, fee: weeks * 500 },
    contractEndsOn: plus("2027-11-04", weeks * 7),
    left: { length: 8 - weeks, times: null },
    ...more,
  };
}

export const pausing = (more: Partial<SubscriptionPausing> = {}): SubscriptionPausing => ({
  id: "sbs_1",
  terms: {
    who: "members",
    allowed: true,
    unit: "weeks",
    min: 1,
    max: 8,
    step: null,
    most: { in: "year", length: 8, times: null },
    noticeDays: 0,
    fee: { how: "week", amount: 500 },
    starts: "any",
    notFirst: null,
    adds: true,
  },
  can: true,
  refusal: null,
  reasons: [],
  canAsk: false,
  soonest: START,
  soonestWhy: null,
  latest: "2028-02-11",
  paymentDays: [START, "2027-02-25"],
  startsOn: START,
  lengths: [1, 2, 3, 4].map((n) => figures(n)),
  chosen: null,
  left: { length: 8, times: null },
  bookings: [
    { title: "Barbell Basics", startsAt: "2027-02-15T07:00:00.000Z" },
    { title: "Mobility", startsAt: "2027-02-22T07:00:00.000Z" },
  ],
  pause: null,
  ask: null,
  answered: null,
  ...more,
});

export const paused = (
  more: Partial<NonNullable<SubscriptionPausing["pause"]>> = {},
  item: Partial<SubscriptionPausing> = {},
): SubscriptionPausing =>
  pausing({
    can: false,
    lengths: [],
    bookings: [],
    left: { length: 5, times: null },
    pause: {
      changeId: "sbc_1",
      state: "paused",
      startsOn: START,
      backOn: "2027-03-04",
      special: null,
      suspended: false,
      pastRules: null,
      asked: "sent",
      atEnd: figures(3),
      endNow: figures(1, { fee: 500, nextPayment: { at: START, amount: 5800, fee: 500 } }),
      canEnd: true,
      longer: [figures(4), figures(5)],
      ...more,
    },
    ...item,
  });

export const PRIYAS = {
  id: "sbs_1",
  planTitle: "Full Gym",
  currency: "AUD",
  state: "active",
  amount: 6400,
} as unknown as MembershipSubscription;
