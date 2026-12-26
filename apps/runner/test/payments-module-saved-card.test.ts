// Paying from a phone app, at the gatekeeper (stage 171, ADR 2311): the page a payment comes back
// to, closing one whose time ran out, and a card someone has saved already. Against the fake
// provider, through the module's own session and routes.
import { describe, expect, it } from "vitest";
import { BASE, fakeLedger, host, paymentsFetch, unique } from "./payments-module.ts";

const order = (id = unique("ord")) => ({
  orderId: id,
  amount: 2400,
  currency: "AUD",
  description: "Sauna",
  returnUrl: "app",
  idempotencyKey: `k-${id}`,
});

/** A member whose membership was started on the fake provider's page, so they have a card. */
async function member() {
  const stub = await host("fake", true);
  const started = (await stub.call("createSubscriptionCheckout", [
    {
      subscriptionId: unique("sbs"),
      amount: 6500,
      currency: "AUD",
      interval: "month",
      intervalCount: 1,
      description: "Full Gym",
      returnUrl: "app",
      idempotencyKey: unique("k"),
    },
  ])) as { ref: string };
  const paid = await fakeLedger().pay(started.ref, null);
  if (!("checkout" in paid) || !paid.checkout) throw new Error("not started");
  const state = await fakeLedger().state();
  const sub = state.subscriptions.find((s) => s.ref === paid.checkout?.subscription?.ref);
  if (!sub) throw new Error("no subscription");
  return { stub, sub };
}

describe("a payment made from a phone app", () => {
  it("ends on a page that says to go back, and says nothing of the payment", async () => {
    const stub = await host("fake", true);
    const opened = (await stub.call("createCheckout", [order()])) as { ref: string };
    const state = await fakeLedger().getCheckout(opened.ref);
    expect(state?.returnUrl).toBe(`${BASE}/back`);
    const page = await paymentsFetch(new Request(`${BASE}/back`));
    expect(page.status).toBe(200);
    expect(await page.text()).toContain("Close this page.");
    expect(page.headers.get("content-security-policy")).toContain("default-src 'none'");
  });

  it("whose time ran out is closed, and its page takes nothing after", async () => {
    const stub = await host("fake", true);
    const { ref } = (await stub.call("createCheckout", [order()])) as { ref: string };
    expect(await stub.call("readCheckout", [ref])).toEqual({ ref, status: "open" });
    expect(await stub.call("expireCheckout", [ref])).toEqual({ ref, status: "expired" });
    expect(await fakeLedger().pay(ref, null)).toEqual({ found: false });
    const paid = (await stub.call("createCheckout", [order()])) as { ref: string };
    await fakeLedger().pay(paid.ref, null);
    expect(await stub.call("expireCheckout", [paid.ref])).toEqual({
      ref: paid.ref,
      status: "complete",
    });
  });
});

describe("a saved card", () => {
  it("is charged once, and the payment arrives as any other", async () => {
    const { stub, sub } = await member();
    const owner = { customerRef: sub.customerRef, subscriptionRef: sub.ref };
    expect(await stub.call("savedCard", [owner])).toEqual({ brand: "visa", last4: "4242" });
    const { returnUrl: _none, ...payment } = order();
    const { ref } = (await stub.call("prepareSavedCard", [{ ...owner, ...payment }])) as {
      ref: string;
    };
    expect((await stub.recorded()).received.filter((e) => JSON.stringify(e).includes(ref))).toEqual(
      [],
    );
    expect(await stub.call("chargeSavedCard", [ref])).toEqual({ ref, status: "paid" });
    expect(await stub.call("chargeSavedCard", [ref])).toEqual({ ref, status: "paid" });
    const events = (await stub.recorded()).received.filter((e) => JSON.stringify(e).includes(ref));
    expect(events).toHaveLength(1);
    expect(JSON.stringify(events[0])).toContain(payment.orderId);
  });

  it("that the bank declines takes nothing", async () => {
    const { stub, sub } = await member();
    await fakeLedger().stepSubscription(sub.ref, "card_declines");
    const { returnUrl: _none, ...payment } = order();
    const { ref } = (await stub.call("prepareSavedCard", [
      { customerRef: sub.customerRef, ...payment },
    ])) as { ref: string };
    expect(await stub.call("chargeSavedCard", [ref])).toEqual({ ref, status: "declined" });
    expect(await stub.call("readCheckout", [ref])).toEqual({ ref, status: "open" });
  });

  it("is reached by no session but the host's own", async () => {
    const other = await host("fake", false);
    const payment = { customerRef: "fcus_1", ...order() };
    for (const [method, input] of [
      ["savedCard", { customerRef: "fcus_1" }],
      ["prepareSavedCard", { ...payment, returnUrl: undefined }],
      ["chargeSavedCard", "fpi_1"],
      ["readCheckout", "fcs_1"],
      ["expireCheckout", "fcs_1"],
    ] as const) {
      const { returnUrl: _drop, ...rest } =
        typeof input === "object" && "returnUrl" in input ? input : { returnUrl: null };
      await expect(
        other.call(method, [
          typeof input === "string" ? input : Object.keys(rest).length ? rest : input,
        ]),
      ).rejects.toThrow(/only by the host/);
    }
  });
});
