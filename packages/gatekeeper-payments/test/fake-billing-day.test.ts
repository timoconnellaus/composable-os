// The pretend provider bills on the day of the month a subscription was bought on, as Stripe does:
// a short month's bill is on its last day, and the next month's is back on the day.
import { afterEach, describe, expect, it, vi } from "vitest";
import { FakePaymentsLedger } from "../src/fake.js";

afterEach(() => {
  vi.useRealTimers();
});

function ledger(): FakePaymentsLedger {
  const rows = new Map<string, unknown>();
  return new FakePaymentsLedger({
    get: <T>(key: string) => structuredClone(rows.get(key)) as T | undefined,
    put: (key: string, value: unknown) => void rows.set(key, structuredClone(value)),
    delete: (key: string) => rows.delete(key),
    list: <T>({ prefix }: { prefix: string }) =>
      [...rows].filter(([key]) => key.startsWith(prefix)) as [string, T][],
  } as ConstructorParameters<typeof FakePaymentsLedger>[0]);
}

const day = (iso: string | undefined) => iso?.slice(0, 10);

/** Bought at `now`: its reference, and the days its periods end, one renewal after another. */
async function bought(now: string, more: Record<string, unknown> = {}) {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(now) });
  const fake = ledger();
  const checkout = await fake.createSubscriptionCheckout({
    subscriptionId: "sbs_1",
    amount: 6500,
    currency: "AUD",
    interval: "month",
    description: "Unlimited",
    returnUrl: "https://gym.example.com/account",
    idempotencyKey: "k1",
    ...more,
  });
  const paid = await fake.pay(checkout.ref, null);
  if (!paid.found || paid.needsAddress) throw new Error("not paid");
  const ref = paid.checkout.subscription?.ref as string;
  const end = async () => day((await fake.getSubscription(ref))?.currentPeriodEnd);
  const renewals = async (count: number) => {
    const ends = [await end()];
    for (let i = 0; i < count; i += 1) {
      expect(await fake.stepSubscription(ref, "renew")).toMatchObject({ ok: true });
      ends.push(await end());
    }
    return ends;
  };
  return { fake, ref, renewals };
}

describe("the day a subscription bills on", () => {
  it.each([
    ["29", ["2027-01-29", "2027-02-28", "2027-03-29", "2027-04-29"]],
    ["30", ["2027-01-30", "2027-02-28", "2027-03-30", "2027-04-30"]],
    ["31", ["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]],
  ])("bought on the %s of a month: kept through February", async (on, ends) => {
    const { renewals } = await bought(`2026-12-${on}T02:00:00.000Z`);
    expect(await renewals(3)).toEqual(ends);
  });

  it("a year from 29 February is back on it in the next leap year", async () => {
    const { renewals } = await bought("2028-02-29T02:00:00.000Z", { interval: "year" });
    expect(await renewals(3)).toEqual(["2029-02-28", "2030-02-28", "2031-02-28", "2032-02-29"]);
  });

  it("is the day a trial ends, or a first part does", async () => {
    const until = "2027-01-31T02:00:00.000Z";
    const ends = ["2027-01-31", "2027-02-28", "2027-03-31"];
    const trial = await bought("2027-01-10T02:00:00.000Z", { trialEnd: until });
    expect(await trial.renewals(2)).toEqual(ends);
    const part = await bought("2027-01-10T02:00:00.000Z", { firstPart: { amount: 4000, until } });
    expect(await part.renewals(2)).toEqual(ends);
  });

  it("is the day a new price starts, or a pause ends", async () => {
    const moved = await bought("2027-01-10T02:00:00.000Z");
    await moved.fake.changePrice({
      subscriptionId: "sbs_1",
      subscriptionRef: moved.ref,
      amount: 7000,
      currency: "AUD",
      interval: "month",
      when: "next_period",
      startsAt: "2027-01-31T02:00:00.000Z",
      changeId: "sch_1",
      description: "Unlimited",
      taxed: false,
      reason: "A new plan",
    });
    expect(await moved.renewals(2)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);

    const paused = await bought("2027-01-10T02:00:00.000Z");
    await paused.fake.pause({
      subscriptionId: "sbs_1",
      subscriptionRef: paused.ref,
      until: "2027-01-31T02:00:00.000Z",
    } as Parameters<FakePaymentsLedger["pause"]>[0]);
    await paused.fake.stepSubscription(paused.ref, "pause_ends");
    expect(await paused.renewals(1)).toEqual(["2027-02-28", "2027-03-31"]);
  });
});
