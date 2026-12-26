// How often a subscription is paid, both ways (stage 151): what Stripe is sent for a price every 2
// weeks, a first part to a shared payment day and a price that starts on its own date, and what
// Stripe's subscription reads back as. Stripe itself is not here: the requests and the bodies are
// the documented shapes (docs/subscriptions-stripe-runbook.md says what to run in test mode).
import { describe, expect, it } from "vitest";
import { StripeProvider, stripeSubscriptionRead } from "../src/stripe.js";

const NOW = "2027-02-01T00:00:00.000Z";
const unix = (iso: string) => Math.floor(Date.parse(iso) / 1000);

/** A Stripe subscription's body, monthly at $65 unless told otherwise. */
const body = (more: Record<string, unknown> = {}, recurring: Record<string, unknown> = {}) => ({
  id: "sub_1",
  object: "subscription",
  customer: "cus_1",
  status: "active",
  currency: "aud",
  metadata: { cos_subscription: "sbs_1" },
  trial_end: null,
  items: {
    data: [
      {
        id: "si_1",
        price: {
          id: "price_1",
          product: "prod_1",
          unit_amount: 6500,
          currency: "aud",
          recurring: { interval: "month", interval_count: 1, ...recurring },
        },
        current_period_start: unix("2027-02-01T00:00:00Z"),
        current_period_end: unix("2027-03-01T00:00:00Z"),
      },
    ],
  },
  ...more,
});

function provider(answer: (path: string, method: string) => { status?: number; body: unknown }) {
  const sent: { path: string; form: Record<string, string> }[] = [];
  const stripe = new StripeProvider({
    secretKey: "sk_test_key",
    webhookSecret: "whsec_x",
    apiBase: "https://stripe.test",
    account: "",
    fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      const method = init?.method ?? "GET";
      if (method === "POST") {
        const form = new URLSearchParams(typeof init?.body === "string" ? init.body : "");
        sent.push({ path, form: Object.fromEntries(form) });
      }
      const { status = 200, body: out } = answer(path, method);
      return new Response(JSON.stringify(out), {
        status,
        headers: { "content-type": "application/json" },
      });
    }) as typeof fetch,
  });
  return { stripe, sent };
}

describe("a subscription read back", () => {
  it("three months are three months, never one", () => {
    expect(stripeSubscriptionRead(body({}, { interval_count: 3 }), NOW)).toMatchObject({
      interval: "month",
      intervalCount: 3,
      amount: 6500,
    });
    expect(stripeSubscriptionRead(body(), NOW)?.intervalCount).toBe(1);
  });

  it("no count is one: what a subscription from before says", () => {
    expect(stripeSubscriptionRead(body({}, { interval_count: undefined }), NOW)).toMatchObject({
      interval: "month",
      intervalCount: 1,
    });
  });

  it("one held to a shared payment day is active, with its period to that day, not a trial", () => {
    const day = "2027-02-04T01:00:00.000Z";
    const held = body({
      status: "trialing",
      trial_end: unix(day),
      metadata: { cos_subscription: "sbs_1", cos_starts: String(unix(day)) },
    });
    expect(stripeSubscriptionRead(held, NOW)).toMatchObject({
      status: "active",
      trialEnd: null,
      currentPeriodStart: "2027-02-01T00:00:00.000Z",
      currentPeriodEnd: day,
    });
  });

  it("a real trial still reads as one, also when an older hold is left on it", () => {
    const end = "2027-02-08T00:00:00.000Z";
    for (const metadata of [{}, { cos_starts: String(unix("2026-01-01T00:00:00Z")) }]) {
      const read = stripeSubscriptionRead(
        body({ status: "trialing", trial_end: unix(end), metadata }),
        NOW,
      );
      expect(read).toMatchObject({ status: "trialing", trialEnd: end });
    }
  });
});

describe("ending on a day (stage 161)", () => {
  const at = "2027-04-14T13:59:59.000Z";
  const input = { subscriptionId: "sbs_1", subscriptionRef: "sub_1", reason: "Moving away" };

  it("is asked for once, with the date, and never as the period's end", async () => {
    const { stripe, sent } = provider(() => ({ body: body() }));
    await stripe.cancelSubscription({ ...input, when: "at", at });
    const last = sent.at(-1);
    expect(last?.path).toBe("/v1/subscriptions/sub_1");
    expect(last?.form).toMatchObject({
      cancel_at: String(unix(at)),
      "cancellation_details[comment]": "Moving away",
    });
    expect(last?.form).not.toHaveProperty("cancel_at_period_end");
  });

  it("is taken back with the date cleared, the rest of a period cut short charged now", async () => {
    const { stripe, sent } = provider(() => ({ body: body() }));
    await stripe.resumeSubscription({ ...input, dated: true });
    expect(sent.at(-1)?.form).toEqual({ cancel_at: "", proration_behavior: "always_invoice" });
    await stripe.resumeSubscription(input);
    expect(sent.at(-1)?.form).toEqual({ cancel_at_period_end: "false" });
  });

  it("reads back with its date", () => {
    expect(stripeSubscriptionRead(body({ cancel_at: unix(at) }), NOW)).toMatchObject({
      cancelAt: at,
      cancelAtPeriodEnd: false,
    });
  });
});

describe("what Stripe is asked for", () => {
  const session = {
    body: { id: "cs_1", url: "https://checkout.stripe.test/c/1", expires_at: 1_900_000_000 },
  };
  const checkout = {
    subscriptionId: "sbs_1",
    amount: 6400,
    currency: "AUD",
    interval: "week" as const,
    intervalCount: 2,
    description: "Full Gym",
    returnUrl: "https://gym.test/back",
    customerEmail: "member@members.test",
    idempotencyKey: "k1",
  };

  it("every 2 weeks, with the count", async () => {
    const { stripe, sent } = provider(() => session);
    await stripe.createSubscriptionCheckout(checkout);
    expect(sent[0]?.form).toMatchObject({
      "line_items[0][price_data][recurring][interval]": "week",
      "line_items[0][price_data][recurring][interval_count]": "2",
      payment_method_collection: "always",
    });
    expect(sent[0]?.form).not.toHaveProperty("subscription_data[trial_end]");
  });

  it("a first part at the host's own figure, and the plan held until the shared day", async () => {
    const until = "2027-02-04T01:00:00.000Z";
    const { stripe, sent } = provider(() => session);
    await stripe.createSubscriptionCheckout({
      ...checkout,
      firstPart: { amount: 1371, until, description: "Full Gym, until 4 Feb 2027" },
    });
    expect(sent[0]?.form).toMatchObject({
      "line_items[1][price_data][unit_amount]": "1371",
      "subscription_data[trial_end]": String(unix(until)),
      "subscription_data[metadata][cos_starts]": String(unix(until)),
    });
  });

  it("the card is taken for a price of nothing too", async () => {
    const { stripe, sent } = provider(() => session);
    await stripe.createSubscriptionCheckout({ ...checkout, amount: 0 });
    expect(sent[0]?.form.payment_method_collection).toBe("always");
  });

  const change = {
    subscriptionId: "sbs_1",
    subscriptionRef: "sub_1",
    taxed: false,
    changeId: "sbc_1",
    amount: 5000,
    currency: "AUD",
    interval: "week" as const,
    intervalCount: 2,
    when: "next_period" as const,
    description: "Full Gym",
    reason: "The price it moves to",
  };

  it("a price paid at another time starts when what is paid runs out, charging nothing now", async () => {
    const at = "2027-03-01T00:00:00.000Z";
    const { stripe, sent } = provider(() => ({ body: body() }));
    await stripe.changeSubscription({ ...change, startsAt: at });
    const last = sent.at(-1);
    expect(last?.path).toBe("/v1/subscriptions/sub_1");
    expect(last?.form).toMatchObject({
      "items[0][id]": "si_1",
      "items[0][price_data][unit_amount]": "5000",
      "items[0][price_data][recurring][interval_count]": "2",
      proration_behavior: "none",
      trial_end: String(unix(at)),
      "metadata[cos_starts]": String(unix(at)),
      // The paid period's start, so a read before that day still says when it began.
      "metadata[cos_period_start]": String(unix("2027-02-01T00:00:00Z")),
    });
  });

  it("refuses it with no moment to start, before anything is sent", async () => {
    const { stripe, sent } = provider(() => ({ body: body() }));
    await expect(stripe.changeSubscription(change)).rejects.toThrow(/nothing changed/);
    expect(sent).toEqual([]);
  });

  it("expires an open checkout, and says what one finished meanwhile is", async () => {
    for (const [status, code] of [
      ["expired", 200],
      ["complete", 400],
    ] as const) {
      const { stripe, sent } = provider((_path, method) =>
        method === "POST" && code === 400
          ? { status: 400, body: { error: { type: "invalid_request_error" } } }
          : { body: { id: "cs_1", status } },
      );
      expect(await stripe.expireSubscriptionCheckout("cs_1")).toBe(status);
      expect(sent[0]?.path).toBe("/v1/checkout/sessions/cs_1/expire");
    }
  });
});
