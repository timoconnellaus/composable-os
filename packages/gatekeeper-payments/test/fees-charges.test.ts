// Joining fees on a subscription's first invoice, and one amount for its next (stage 160): what
// Stripe is sent, and what its invoice reads back as. Stripe itself is not here: the requests and
// the bodies are the documented shapes (docs/subscriptions-stripe-runbook.md says what to run in
// test mode).
import { describe, expect, it } from "vitest";
import { StripeProvider, stripeInvoiceRead } from "../src/stripe.js";
import { invoiceOf } from "../src/subscription-shape.js";
import {
  MAX_CHECKOUT_FEES,
  parseAddChargeInput,
  parseSubscriptionCheckoutInput,
} from "../src/validate.js";

const unix = (iso: string) => Math.floor(Date.parse(iso) / 1000);

function provider(answer: (path: string, method: string) => { status?: number; body: unknown }) {
  const sent: { method: string; path: string; key: string | null; form: Record<string, string> }[] =
    [];
  const stripe = new StripeProvider({
    secretKey: "sk_test_key",
    webhookSecret: "whsec_x",
    apiBase: "https://stripe.test",
    account: "",
    fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      const method = init?.method ?? "GET";
      if (method !== "GET") {
        const form = new URLSearchParams(typeof init?.body === "string" ? init.body : "");
        const key = new Headers(init?.headers).get("idempotency-key");
        sent.push({ method, path, key, form: Object.fromEntries(form) });
      }
      const { status = 200, body } = answer(path, method);
      return new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      });
    }) as typeof fetch,
  });
  return { stripe, sent };
}

const checkout = {
  subscriptionId: "sbs_1",
  amount: 6200,
  currency: "AUD",
  interval: "week" as const,
  intervalCount: 2,
  description: "Unlimited",
  returnUrl: "https://gym.example.com/account",
  idempotencyKey: "k1",
};
const fee = (ref: string, amount: number, description: string) => ({ ref, amount, description });

describe("joining fees", () => {
  it("are lines of their own on the page, charged once", async () => {
    const { stripe, sent } = provider(() => ({
      body: { id: "cs_1", url: "https://checkout.stripe.com/x", expires_at: 1_900_000_000 },
    }));
    await stripe.createSubscriptionCheckout(
      parseSubscriptionCheckoutInput({
        ...checkout,
        fees: [fee("rec_1", 9900, "Joining fee"), fee("rec_2", 8900, "Key fee")],
        tax: { behavior: "inclusive", taxCode: "txcd_10000000" },
      }),
    );
    const form = sent.at(-1)?.form ?? {};
    expect(form["line_items[0][price_data][recurring][interval]"]).toBe("week");
    for (const [i, name, amount] of [
      [1, "Joining fee", "9900"],
      [2, "Key fee", "8900"],
    ] as const) {
      expect(form[`line_items[${i}][price_data][product_data][name]`]).toBe(name);
      expect(form[`line_items[${i}][price_data][unit_amount]`]).toBe(amount);
      expect(form[`line_items[${i}][price_data][tax_behavior]`]).toBe("inclusive");
      expect(form[`line_items[${i}][price_data][recurring][interval]`]).toBeUndefined();
    }
  });

  it("no more than the page can hold, each more than nothing", () => {
    const many = Array.from({ length: MAX_CHECKOUT_FEES + 1 }, (_, i) => fee(`r${i}`, 100, "Fee"));
    expect(() => parseSubscriptionCheckoutInput({ ...checkout, fees: many })).toThrow();
    expect(() =>
      parseSubscriptionCheckoutInput({ ...checkout, fees: [fee("r", 0, "Fee")] }),
    ).toThrow();
  });
});

const charge = {
  chargeId: "pch_1",
  subscriptionRef: "sub_1",
  customerRef: "cus_1",
  amount: 1000,
  currency: "AUD",
  description: "Late cancel (Spin, Tue 2 Feb)",
};

describe("one amount for the next payment", () => {
  it("waits on the subscription, by the host's own id", async () => {
    const { stripe, sent } = provider((_path, method) => ({
      body: method === "GET" ? { data: [] } : { id: "ii_1" },
    }));
    expect(await stripe.addCharge(parseAddChargeInput(charge))).toEqual({ ref: "ii_1" });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      path: "/v1/invoiceitems",
      key: "cos-charge-pch_1-sub_1",
      form: {
        customer: "cus_1",
        subscription: "sub_1",
        amount: "1000",
        currency: "aud",
        description: "Late cancel (Spin, Tue 2 Feb)",
        "metadata[cos_charge]": "pch_1",
        "metadata[cos_subscription]": "sub_1",
      },
    });
  });

  it("comes off instead, for a reward, and never by a number below zero from the host", async () => {
    const { stripe, sent } = provider((_path, method) => ({
      body: method === "GET" ? { data: [] } : { id: "ii_1" },
    }));
    await stripe.addCharge(parseAddChargeInput({ ...charge, off: true }));
    expect(sent[0]).toMatchObject({ form: { amount: "-1000", "metadata[cos_charge]": "pch_1" } });
    expect(() => parseAddChargeInput({ ...charge, off: false })).toThrow("off is true");
    expect(() => parseAddChargeInput({ ...charge, amount: -1000 })).toThrow();
  });

  it("asked again after a lost answer, adds nothing", async () => {
    const { stripe, sent } = provider(() => ({
      body: {
        data: [{ id: "ii_7", metadata: { cos_charge: "pch_1", cos_subscription: "sub_1" } }],
      },
    }));
    expect(await stripe.addCharge(parseAddChargeInput(charge))).toEqual({ ref: "ii_7" });
    expect(sent).toEqual([]);
  });

  it("left on a subscription that ended, it moves to the one that is paid next", async () => {
    const old = { id: "ii_7", metadata: { cos_charge: "pch_1", cos_subscription: "sub_0" } };
    const calls: string[] = [];
    const free = provider((path, method) => {
      calls.push(`${method} ${path}`);
      if (method === "GET") return { body: { data: [old] } };
      return { body: method === "DELETE" ? { id: "ii_7", deleted: true } : { id: "ii_8" } };
    });
    expect(await free.stripe.addCharge(parseAddChargeInput(charge))).toEqual({ ref: "ii_8" });
    expect(calls).toEqual([
      "GET /v1/invoiceitems",
      "DELETE /v1/invoiceitems/ii_7",
      "POST /v1/invoiceitems",
    ]);

    // On a payment there already: it is that payment's, and nothing is added.
    const taken = provider((path, method) => {
      if (method === "DELETE") {
        return {
          status: 400,
          body: { error: { type: "invalid_request_error", message: "On an invoice." } },
        };
      }
      return {
        body: path === "/v1/invoiceitems" ? { data: [old] } : { ...old, invoice: "in_1" },
      };
    });
    expect(await taken.stripe.addCharge(parseAddChargeInput(charge))).toEqual({ ref: "ii_7" });
    expect(taken.sent.filter((call) => call.path === "/v1/invoiceitems")).toEqual([]);
  });

  it("comes off until it is on a payment, and says when it is", async () => {
    const free = provider(() => ({ body: { id: "ii_1", deleted: true } }));
    expect(await free.stripe.removeCharge({ chargeId: "pch_1", ref: "ii_1" })).toEqual({
      removed: true,
    });
    const refused = { error: { type: "invalid_request_error", message: "On an invoice." } };
    const taken = provider((_path, method) =>
      method === "DELETE"
        ? { status: 400, body: refused }
        : { body: { id: "ii_1", invoice: "in_1" } },
    );
    expect(await taken.stripe.removeCharge({ chargeId: "pch_1", ref: "ii_1" })).toEqual({
      removed: false,
    });
    const gone = provider(() => ({
      status: 404,
      body: { error: { type: "invalid_request_error", code: "resource_missing" } },
    }));
    expect(await gone.stripe.removeCharge({ chargeId: "pch_1", ref: "ii_1" })).toEqual({
      removed: true,
    });
  });

  it("is read off the invoice, whose period is the plan's", () => {
    const read = stripeInvoiceRead({
      id: "in_1",
      status: "paid",
      amount_paid: 7400,
      amount_due: 7400,
      currency: "aud",
      billing_reason: "subscription_cycle",
      attempt_count: 1,
      lines: {
        data: [
          {
            amount: 1000,
            metadata: { cos_charge: "pch_1" },
            period: { start: unix("2027-02-02T00:00:00Z"), end: unix("2027-02-02T00:00:00Z") },
            parent: {
              type: "invoice_item_details",
              invoice_item_details: { invoice_item: "ii_1" },
            },
          },
          {
            amount: 6400,
            metadata: {},
            period: { start: unix("2027-02-04T00:00:00Z"), end: unix("2027-02-18T00:00:00Z") },
            parent: {
              type: "subscription_item_details",
              subscription_item_details: { proration: false },
            },
          },
        ],
      },
    });
    expect(read).toMatchObject({
      charges: [{ chargeId: "pch_1", ref: "ii_1", amount: 1000 }],
      periodStart: "2027-02-04T00:00:00.000Z",
      periodEnd: "2027-02-18T00:00:00.000Z",
    });
  });
});

describe("an invoice as it is delivered", () => {
  const invoice = {
    ref: "in_1",
    status: "paid",
    amountPaid: 7200,
    amountDue: 7200,
    currency: "AUD",
    paymentRef: "pi_1",
    periodStart: "2027-02-04T00:00:00.000Z",
    periodEnd: "2027-02-18T00:00:00.000Z",
    billingReason: "subscription_cycle",
    attemptCount: 1,
    nextAttemptAt: null,
    hostedUrl: null,
  };
  const added = { chargeId: "pch_1", ref: "ii_1", amount: 1000 };

  it("keeps the amounts added to it, and only what is known of each", () => {
    expect(invoiceOf({ ...invoice, charges: [{ ...added, note: "x" }] })).toEqual({
      ...invoice,
      charges: [added],
    });
    expect(invoiceOf(invoice)).toEqual(invoice);
    // A reward that came off (ADR 2491).
    const off = [{ ...added, amount: -3000 }];
    expect(invoiceOf({ ...invoice, charges: off })).toEqual({ ...invoice, charges: off });
  });

  it("is refused whole when one of them can't be read", () => {
    expect(invoiceOf({ ...invoice, charges: [{ ...added, amount: 0.5 }] })).toBeNull();
    expect(invoiceOf({ ...invoice, charges: [{ ...added, chargeId: null }] })).toBeNull();
    expect(invoiceOf({ ...invoice, charges: "pch_1" })).toBeNull();
  });
});
