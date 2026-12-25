// @vitest-environment happy-dom
// The credit blocks (stage 155) used as a person does, over a fake host that answers what the real
// one could:
//   1. credit is shown as a line and "Don't use my credit" takes it off before anything is paid;
//   2. a gift card's code drops the total, and one that doesn't work says so and changes nothing;
//   3. with nothing to choose the payment page opens at once, once;
//   4. a balance says what is kept and what went in and out, for a child as well, and a gift card
//      can go on a child's credit.

import { ApiError, type CreditHooks, type MyCredit, type ToPay } from "@composable-os/client";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { YourCredit } from "../web-account-credit/credit.tsx";
import { BuyGiftCard } from "../web-gift-card/gift-card.tsx";
import { type PayHooks, PayOrder } from "../web-pay/pay.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  vi.restoreAllMocks();
});
function draw(node: ReactNode) {
  if (!root) {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  }
  act(() => root?.render(node));
}
const button = (words: string | RegExp) => {
  const found = [...host.querySelectorAll("button")].find((b) =>
    typeof words === "string" ? b.textContent === words : words.test(b.textContent ?? ""),
  );
  if (!found) throw new Error(`no button ${words}: ${host.textContent}`);
  return found;
};
const press = (words: string | RegExp) => act(async () => button(words).click());
const type = (id: string, value: string) =>
  act(() => {
    const input = host.querySelector<HTMLInputElement>(`#${id}`);
    if (!input) throw new Error(`no #${id}`);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });

/** A host with an order of $50, credit of $20 (or none) and one gift card worth $10. */
function payHost({ credit = 2000, giftCards = true } = {}) {
  const state = { onOrder: 0 };
  const paid = vi.fn(async (..._args: unknown[]) => ({ url: "", amount: 0, credit: 0 }));
  const redraw = { now: () => {} };
  const hooks: PayHooks = {
    useToPay(_order, options) {
      const used = options.credit ? credit : 0;
      const data: ToPay = {
        currency: "AUD",
        due: 5000,
        giftCard: state.onOrder,
        credit: used,
        card: 5000 - state.onOrder - used,
        creditToUse: credit,
        takesGiftCard: giftCards,
      };
      return { data, isPending: false, error: null, refetch: () => redraw.now() };
    },
    useOrderGiftCard: () => ({
      busy: false,
      async use(_order, code) {
        if (code !== "GOOD") throw new ApiError("invalid_input", "That code doesn't work.", 400);
        state.onOrder = 1000;
        return { id: "ord_1" };
      },
      async takeOff() {
        state.onOrder = 0;
        return { id: "ord_1" };
      },
    }),
    usePayOrder: () => ({ busy: false, pay: paid }),
  };
  const node = () => <PayOrder credit={hooks} order={{ id: "ord_1" }} returnUrl="/back" />;
  redraw.now = () => draw(node());
  return { hooks, paid, node };
}

describe("paying for an order", () => {
  it("shows credit as a line, and leaves it alone when they say so", async () => {
    const { node, paid } = payHost();
    draw(node());
    expect(host.textContent).toContain("Business credit−$20.00");
    expect(host.textContent).toContain("To pay by card$30.00");
    await press("Don't use my credit");
    expect(host.textContent).toContain("To pay by card$50.00");
    await press("Pay $50.00 by card");
    expect(paid).toHaveBeenCalledWith(
      { id: "ord_1" },
      { returnUrl: "/back", credit: false, amount: undefined },
    );
  });

  it("drops the total for a gift card, and says when a code doesn't work", async () => {
    const { node } = payHost({ credit: 0 });
    draw(node());
    await press("+ Use a gift card");
    type("gift-card-code", "NOPE");
    await press("Use this gift card");
    expect(host.textContent).toContain("That code doesn't work.");
    expect(host.textContent).toContain("To pay by card$50.00");
    type("gift-card-code", "GOOD");
    await press("Use this gift card");
    expect(host.textContent).toContain("Gift card−$10.00");
    expect(host.textContent).toContain("To pay by card$40.00");
    await press("Take the gift card off");
    expect(host.textContent).toContain("To pay by card$50.00");
  });

  it("opens the payment page at once, once, when there is nothing to choose", async () => {
    const { node, paid } = payHost({ credit: 0, giftCards: false });
    await act(async () => draw(node()));
    await act(async () => draw(node()));
    expect(paid).toHaveBeenCalledTimes(1);
  });
});

describe("their credit", () => {
  const mine: MyCredit = {
    currency: "AUD",
    giftCards: true,
    people: [
      {
        personId: "p_me",
        name: "Priya Nair",
        self: true,
        balance: 4500,
        held: 500,
        nextExpiry: null,
        history: [
          {
            id: "e1",
            at: "2026-02-02T00:00:00.000Z",
            amount: 2500,
            words: "Added: refund for Spin",
            useBy: null,
          },
        ],
      },
      {
        personId: "p_leo",
        name: "Leo",
        self: false,
        balance: 0,
        held: 0,
        nextExpiry: null,
        history: [],
      },
    ],
  };

  it("says what there is, what is kept and what went in, and adds a card for a child", async () => {
    const add = vi.fn(async () => ({ amount: 2000, currency: "AUD" }));
    const credit = {
      useCredit: () => ({ data: mine, isPending: false, error: null, refetch: () => {} }),
      useAddGiftCard: () => ({
        mutateAsync: add,
        mutate() {},
        data: undefined,
        isPending: false,
        error: null,
      }),
    } as unknown as Pick<CreditHooks, "useCredit" | "useAddGiftCard">;
    draw(<YourCredit credit={credit} />);
    expect(host.textContent).toContain("$45.00 to spend");
    expect(host.textContent).toContain("$5.00 is kept for an order you haven't paid yet.");
    expect(host.textContent).toContain("Added: refund for Spin");
    expect(host.textContent).toContain("+$25.00");
    // A child with nothing yet is not a heading of their own.
    expect(host.querySelectorAll("[data-person]")).toHaveLength(1);
    await press("+ Add a gift card");
    await press("Leo");
    type("add-gift-card", "ABCD");
    await press("Add gift card");
    expect(add).toHaveBeenCalledWith({ code: "ABCD", forPersonId: "p_leo" });
    expect(host.textContent).toContain("Added $20.00 to Leo's credit.");
  });
});

describe("buying a gift card", () => {
  it("asks only what is missing, then goes to pay", async () => {
    const { hooks } = payHost({ credit: 0 });
    const buy = vi.fn(async () => ({
      orderId: "ord_9",
      total: 2500,
      currency: "AUD",
      sendOn: "2026-02-14",
      token: "tok",
    }));
    const started = vi.fn();
    const credit = {
      ...hooks,
      useGiftCardsForSale: () => ({
        data: { currency: "AUD", amounts: [2500, 5000], years: 3, maxDaysAhead: 365 },
        isPending: false,
        error: null,
      }),
      useBuyGiftCard: () => ({ mutateAsync: buy, isPending: false }),
    } as unknown as Parameters<typeof BuyGiftCard>[0]["credit"];
    draw(<BuyGiftCard credit={credit} signedIn={false} returnUrl="/back" onStarted={started} />);
    await press("Buy a $25.00 gift card");
    expect(buy).not.toHaveBeenCalled();
    expect(host.textContent).toContain("Say who it's for");
    type("gift-to-name", "Sam Rivera");
    type("gift-to-email", "sam@friends.example");
    type("gift-from", "Priya");
    type("gift-email", "priya@members.example");
    await press("Buy a $25.00 gift card");
    expect(buy).toHaveBeenCalledWith({
      amount: 2500,
      toName: "Sam Rivera",
      toEmail: "sam@friends.example",
      fromName: "Priya",
      email: "priya@members.example",
    });
    expect(started).toHaveBeenCalledWith({ id: "ord_9", token: "tok" });
    expect(host.textContent).toContain("Pay for your order");
  });
});
