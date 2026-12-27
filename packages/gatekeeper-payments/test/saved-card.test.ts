// A payment on a card someone has saved already, and closing a payment whose time ran out (stage
// 171, ADR 2311): what Stripe is sent and how its answers are read. Stripe itself is not here: the
// requests and the bodies are the documented shapes.
import { describe, expect, it } from "vitest";
import { signatureHeader } from "../src/signature.js";
import { StripeProvider, verifyStripeWebhook } from "../src/stripe.js";

type Answer = { status?: number; body: unknown };

function provider(answer: (method: string, path: string) => Answer) {
  const sent: { method: string; path: string; form: Record<string, string>; key: string | null }[] =
    [];
  const stripe = new StripeProvider({
    secretKey: "sk_test_key",
    webhookSecret: "whsec_x",
    apiBase: "https://stripe.test",
    account: "",
    fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      const method = init?.method ?? "GET";
      const form = new URLSearchParams(typeof init?.body === "string" ? init.body : "");
      const key = new Headers(init?.headers).get("idempotency-key");
      sent.push({ method, path, form: Object.fromEntries(form), key });
      const { status = 200, body } = answer(method, path);
      return new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      });
    }) as typeof fetch,
  });
  return { stripe, sent };
}

const visa = { id: "pm_1", type: "card", card: { brand: "visa", last4: "4242" } };
const refused = { status: 402, body: { error: { type: "card_error", code: "card_declined" } } };
const payment = {
  customerRef: "cus_1",
  subscriptionRef: "sub_1",
  orderId: "ord_1",
  amount: 2400,
  currency: "AUD",
  description: "Sauna",
  idempotencyKey: "k1",
};

describe("the card someone has saved", () => {
  it("is the one their membership is paid with, by brand and last four digits only", async () => {
    const { stripe } = provider(() => ({
      body: { id: "sub_1", customer: "cus_1", default_payment_method: visa },
    }));
    expect(await stripe.savedCard(payment)).toEqual({ brand: "visa", last4: "4242" });
  });

  it("is the customer's own when the membership names none, and none when they have none", async () => {
    const { stripe } = provider((_method, path) =>
      path.includes("/subscriptions/")
        ? { body: { id: "sub_1", customer: "cus_1", default_payment_method: null } }
        : { body: { data: [{ ...visa, card: { brand: "mastercard", last4: "4444" } }] } },
    );
    expect(await stripe.savedCard(payment)).toEqual({ brand: "mastercard", last4: "4444" });
    const none = provider(() => ({ body: { data: [] } }));
    expect(await none.stripe.savedCard({ customerRef: "cus_1" })).toBeNull();
  });

  it("is never another customer's, whatever subscription is named", async () => {
    const { stripe } = provider((_method, path) =>
      path.includes("/subscriptions/")
        ? { body: { id: "sub_1", customer: "cus_other", default_payment_method: visa } }
        : { body: { data: [] } },
    );
    expect(await stripe.savedCard(payment)).toBeNull();
  });

  it("is prepared without taking anything, on that card", async () => {
    const { stripe, sent } = provider((method) =>
      method === "GET"
        ? { body: { id: "sub_1", customer: "cus_1", default_payment_method: visa } }
        : { body: { id: "pi_1", status: "requires_confirmation" } },
    );
    expect(await stripe.prepareSavedCard(payment)).toEqual({ ref: "pi_1" });
    const made = sent.find((s) => s.method === "POST");
    expect(made).toMatchObject({
      path: "/v1/payment_intents",
      key: "k1",
      form: {
        amount: "2400",
        currency: "aud",
        customer: "cus_1",
        payment_method: "pm_1",
        "metadata[order_id]": "ord_1",
        "metadata[cos_saved_card]": "1",
      },
    });
    expect(made?.form).not.toHaveProperty("confirm");
  });

  it("is charged, declined, or left with the bank", async () => {
    const paid = provider(() => ({ body: { id: "pi_1", status: "succeeded" } }));
    expect(await paid.stripe.chargeSavedCard("pi_1")).toBe("paid");
    expect(paid.sent[0]).toMatchObject({
      path: "/v1/payment_intents/pi_1/confirm",
      form: { error_on_requires_action: "true" },
    });
    const slow = provider(() => ({ body: { id: "pi_1", status: "processing" } }));
    expect(await slow.stripe.chargeSavedCard("pi_1")).toBe("pending");
    const declined = provider((method) =>
      method === "POST" ? refused : { body: { id: "pi_1", status: "requires_payment_method" } },
    );
    expect(await declined.stripe.chargeSavedCard("pi_1")).toBe("declined");
  });

  it("asked again after a lost answer reads that it was paid, and takes nothing more", async () => {
    const { stripe, sent } = provider((method) =>
      method === "POST"
        ? { status: 400, body: { error: { code: "payment_intent_unexpected_state" } } }
        : { body: { id: "pi_1", status: "succeeded" } },
    );
    expect(await stripe.chargeSavedCard("pi_1")).toBe("paid");
    expect(sent.map((s) => s.method)).toEqual(["POST", "GET"]);
  });

  it("does not call a provider that failed a decline", async () => {
    const { stripe } = provider(() => ({ status: 500, body: {} }));
    await expect(stripe.chargeSavedCard("pi_1")).rejects.toThrow();
  });
});

describe("a payment whose time ran out", () => {
  it("is closed, a page's and a saved card's, or found paid", async () => {
    const page = provider(() => ({ body: { id: "cs_1", status: "expired" } }));
    expect(await page.stripe.expireCheckout("cs_1")).toBe("expired");
    expect(page.sent[0]?.path).toBe("/v1/checkout/sessions/cs_1/expire");
    const card = provider(() => ({ body: { id: "pi_1", status: "canceled" } }));
    expect(await card.stripe.expireCheckout("pi_1")).toBe("expired");
    expect(card.sent[0]?.path).toBe("/v1/payment_intents/pi_1/cancel");
    const paid = provider((method) =>
      method === "POST"
        ? { status: 400, body: { error: { code: "payment_intent_unexpected_state" } } }
        : { body: { id: "pi_1", status: "succeeded" } },
    );
    expect(await paid.stripe.expireCheckout("pi_1")).toBe("complete");
  });
});

describe("Stripe's word that a saved card was charged", () => {
  const deliver = async (object: Record<string, unknown>) => {
    const text = JSON.stringify({
      id: "evt_1",
      type: "payment_intent.succeeded",
      created: 1_800_000_000,
      data: { object },
    });
    const now = 1_800_000_000;
    const headers = { "stripe-signature": await signatureHeader("whsec_x", text, now) };
    return verifyStripeWebhook("whsec_x", headers, new TextEncoder().encode(text), now);
  };
  const intent = {
    id: "pi_1",
    amount_received: 2400,
    currency: "aud",
    payment_method_types: ["card"],
  };

  it("is a payment under the reference the host kept, and a web page's own is left to its page", async () => {
    expect(
      await deliver({ ...intent, metadata: { order_id: "ord_1", cos_saved_card: "1" } }),
    ).toMatchObject({
      ok: true,
      events: [
        {
          kind: "payment",
          orderId: "ord_1",
          checkoutRef: "pi_1",
          paymentRef: "pi_1",
          amount: 2400,
        },
      ],
    });
    expect(await deliver({ ...intent, metadata: { order_id: "ord_1" } })).toMatchObject({
      ok: true,
      events: [],
    });
  });
});
