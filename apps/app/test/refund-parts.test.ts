// A refund's two ways back: what the provider or their credit takes back, and what the desk gives
// back by hand (order.recordRefund), which the dialog used to leave out without a word.
import { describe, expect, it } from "vitest";
import { byHandWords, refundParts } from "../src/components/orders/refund-parts.ts";

const CASH = { paymentRef: "opy_cash", method: "recorded", refundable: 2700 };
const CREDIT = { paymentRef: "opy_credit", method: "stored_value", refundable: 2000 };
const PAID = [
  { paymentRef: "opy_credit", recordedKind: null },
  { paymentRef: "opy_cash", recordedKind: "cash" },
];

describe("a refund's two ways back", () => {
  it("sends back what it can first, and leaves the rest to be given by hand", () => {
    expect(refundParts(4700, [CASH, CREDIT], PAID)).toEqual({
      sent: 2000,
      byHand: [{ paymentId: "opy_cash", amount: 2700, kind: "cash" }],
    });
    expect(refundParts(1500, [CASH, CREDIT], PAID)).toEqual({ sent: 1500, byHand: [] });
  });

  it("is all by hand when the desk took all of it, over each payment in turn", () => {
    const transfer = { paymentRef: "opy_2", method: "recorded", refundable: 1000 };
    const { sent, byHand } = refundParts(
      3000,
      [CASH, transfer],
      [...PAID, { paymentRef: "opy_2", recordedKind: "transfer" }],
    );
    expect(sent).toBe(0);
    expect(byHandWords(byHand, (n) => `$${n / 100}`)).toBe("$27 in cash and $3 by bank transfer");
  });
});
