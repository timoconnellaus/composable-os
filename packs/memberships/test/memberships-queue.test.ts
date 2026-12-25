// The memberships queue (stage 96 step 9): the host's subscriptions that need someone, grouped as
// the view draws them, each row named by the person who holds it.
import { describe, expect, it } from "vitest";
import {
  groupOf,
  lineOf,
  priceWords,
  queueGroups,
} from "../blocks/memberships-queue/queue-rows.ts";
import type { MembershipSubscription } from "../client/index.ts";

const sub = (id: string, extra: Partial<MembershipSubscription> = {}): MembershipSubscription => ({
  id,
  state: "active",
  planObject: "memberships.plan",
  planId: "plan_1",
  planTitle: "Unlimited",
  amount: 6500,
  currency: "AUD",
  interval: "week",
  intervalCount: 1,
  priceId: null,
  committedUntil: null,
  movesAt: null,
  movesTo: null,
  trialEnd: null,
  currentPeriodEnd: "2026-12-20T00:00:00Z",
  cancelAtPeriodEnd: false,
  cancelAt: null,
  endedAt: null,
  actionUrl: null,
  createdAt: "2026-11-01T00:00:00Z",
  change: null,
  holderPersonId: `p_${id}`,
  ...extra,
});

describe("groupOf", () => {
  it("puts each state that needs someone in its group, and the rest in none", () => {
    expect(groupOf(sub("a", { state: "past_due" }))).toBe("failed");
    expect(groupOf(sub("b", { state: "unpaid" }))).toBe("failed");
    expect(groupOf(sub("c", { state: "incomplete" }))).toBe("waiting");
    expect(groupOf(sub("d", { cancelAtPeriodEnd: true }))).toBe("leaving");
    expect(groupOf(sub("e", { state: "paused" }))).toBe("paused");
    expect(groupOf(sub("f"))).toBeNull();
    expect(groupOf(sub("g", { state: "ended", cancelAtPeriodEnd: true }))).toBeNull();
  });
});

describe("queueGroups", () => {
  it("names each row by its holder, with the plan and its price, a rule above all but the first", () => {
    const groups = queueGroups(
      [
        sub("a", { state: "past_due", failingSince: "2026-12-07T00:00:00Z" }),
        sub("b", { state: "past_due", holderPersonId: null, payerPersonId: "p_payer" }),
        sub("c", { state: "paused" }),
        sub("d"),
      ],
      new Map([
        ["p_a", "Sam Carter"],
        ["p_payer", "Priya Shah"],
      ]),
    );
    expect(groups.failed.map((r) => [r.title, r.divider])).toEqual([
      ["Sam Carter", false],
      ["Priya Shah", true],
    ]);
    expect(groups.failed[0]).toMatchObject({ fact1: "Unlimited", fact2: "$65 a week" });
    expect(groups.failed[0]?.line).toContain("7 Dec");
    // A holder whose name did not load is shown by the plan, never left blank.
    expect(groups.paused[0]?.title).toBe("Unlimited");
    expect(groups.waiting).toEqual([]);
    expect(groups.leaving).toEqual([]);
  });
});

describe("lineOf", () => {
  it("says what happened in the words file's words, with the day filled in", () => {
    expect(lineOf(sub("a", { state: "unpaid" }))).toBe(
      "Not paid. We have stopped trying the payment.",
    );
    expect(lineOf(sub("b", { state: "past_due" }))).toBe("Payment failed.");
    expect(lineOf(sub("c", { state: "past_due", failingSince: "2026-12-07T00:00:00Z" }))).toMatch(
      /^Payments have failed since .*7 Dec\.$/,
    );
    expect(lineOf(sub("d", { state: "paused" }))).toBe("Paused.");
    // No key is left showing where words should be.
    expect(lineOf(sub("e", { state: "incomplete" }))).not.toContain("gym.");
    expect(priceWords(sub("f"))).toBe("$65 a week");
  });
});
