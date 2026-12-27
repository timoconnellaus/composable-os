// A plan a member may pause (stage 162): 1 to 8 weeks, 8 a year, $5.00 a week, on a year's contract.
// Worked out here as simply as the pictures need; the host's own figures are packages/core's.
import type {
  MembershipSubscription,
  MembershipsOperations,
  PauseFigures,
  PauseLength,
  SubscriptionPausing,
} from "@composable-os/pack-memberships/client";
import { at, dayAfter, TODAY } from "../../src/fake.ts";
import { subscription } from "./memberships.ts";

type Op<K extends keyof MembershipsOperations> = MembershipsOperations[K];
const weeks = (from: string, count: number) => dayAfter(count * 7, from);

/** Priya's plan: paid every 2 weeks, on a contract. */
export const pausable: MembershipSubscription = {
  ...subscription,
  planTitle: "Full Gym",
  currency: "AUD",
  amount: 6400,
  interval: "week",
  intervalCount: 2,
  committedUntil: at("00:00", "2028-03-01"),
  currentPeriodEnd: at("00:00", "2026-03-11"),
};

export function figures(from: string, count: number): PauseFigures {
  const backOn = weeks(from, count);
  const fee = count * 500;
  return {
    backOn,
    until: at("00:00", backOn),
    length: count,
    fee,
    feeAt: [],
    nextPayment: { at: at("00:00", backOn), amount: 6400 - 4114 + fee, fee },
    contractEndsOn: weeks("2028-03-01", count),
    left: { length: 8 - count, times: null },
  };
}
const length = (from: string, count: number): PauseLength => ({ count, ...figures(from, count) });

export const pausingItem = (from: string = TODAY): SubscriptionPausing => ({
  id: "sub_1",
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
  reasons: [
    {
      id: "rec_illness",
      name: "Illness or injury",
      longest: { unit: "months", count: 3 },
      free: true,
      proof: true,
    },
  ],
  canAsk: false,
  soonest: TODAY,
  soonestWhy: null,
  latest: dayAfter(365, TODAY),
  paymentDays: ["2026-03-11", "2026-03-25"],
  startsOn: from,
  lengths: [1, 2, 3, 4, 5, 6, 7, 8].map((count) => length(from, count)),
  chosen: null,
  left: { length: 8, times: null },
  bookings: [
    { title: "Barbell Basics", startsAt: at("06:00", "2026-03-05") },
    { title: "Mobility", startsAt: at("18:30", "2026-03-17") },
  ],
  pause: null,
  ask: null,
  answered: null,
});

export const pausingOf = (
  input: Op<"subscription.pausing">["input"],
): Op<"subscription.pausing">["output"] => {
  const item = pausingItem(input.startsOn);
  const chosen = item.lengths.find((l) => l.backOn === input.backOn);
  return { items: [{ ...item, chosen: chosen ? { ...chosen, refusals: [] } : null }] };
};

/** A week into a 3 week pause: the plan, then what the host says of its pause. */
export const pausedPlan: MembershipSubscription = {
  ...pausable,
  state: "paused",
  committedUntil: at("00:00", weeks("2028-03-01", 3)),
};
export const pausedItem: SubscriptionPausing = {
  ...pausingItem(),
  can: false,
  lengths: [],
  bookings: [],
  left: { length: 5, times: null },
  pause: {
    changeId: "sbc_1",
    state: "paused",
    startsOn: dayAfter(-7),
    backOn: dayAfter(14),
    special: null,
    suspended: false,
    pastRules: null,
    asked: "sent",
    atEnd: figures(dayAfter(-7), 3),
    endNow: { ...figures(dayAfter(-7), 1), backOn: TODAY },
    canEnd: true,
    longer: [4, 5, 6, 7, 8].map((count) => length(dayAfter(-7), count)),
  },
};

/** Somebody waiting for a yes, with a photo of a certificate. */
export const pauseAsks: Op<"subscription.pauseAsks">["output"] = {
  items: [
    {
      id: "spa_1",
      subscriptionId: "sub_1",
      personId: "p_23",
      personName: "Ava Nair",
      planTitle: "Full Gym",
      currency: "AUD",
      askedAt: at("07:20", dayAfter(-1)),
      special: "Illness or injury",
      why: "I broke my wrist. The doctor says six weeks.",
      proof: "file_proof",
      startsOn: TODAY,
      backOn: weeks(TODAY, 6),
      longer: false,
    },
  ],
};
