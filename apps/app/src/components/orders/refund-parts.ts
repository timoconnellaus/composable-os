// How a refund goes back: what the card's provider or their credit takes back (order.refund), and
// what the desk took itself (cash, a transfer, its own card machine), which a person gives back by
// hand and records (order.recordRefund).

export interface RefundablePayment {
  paymentRef: string | null;
  method: string;
  refundable: number;
}
export interface RecordedPayment {
  paymentRef: string | null;
  recordedKind: string | null;
}

export type ByHandKind = "transfer" | "cash" | "cheque" | "card_machine" | "other";
const KINDS: Record<ByHandKind, string> = {
  cash: "in cash",
  transfer: "by bank transfer",
  card_machine: "on your card machine",
  cheque: "by cheque",
  other: "the way they paid",
};
const kindOf = (kind: string | null | undefined): ByHandKind =>
  kind && Object.hasOwn(KINDS, kind) ? (kind as ByHandKind) : "other";

export interface ByHand {
  paymentId: string;
  amount: number;
  kind: ByHandKind;
}

/** What goes back by itself comes first, as the host has it; the rest is given back by hand. */
export function refundParts(
  amount: number,
  refundable: readonly RefundablePayment[],
  payments: readonly RecordedPayment[],
): { sent: number; byHand: ByHand[] } {
  const sends = refundable
    .filter((p) => p.method !== "recorded")
    .reduce((sum, p) => sum + p.refundable, 0);
  const sent = Math.min(amount, sends);
  let left = amount - sent;
  const byHand: ByHand[] = [];
  for (const { paymentRef, method, refundable: most } of refundable) {
    const part = Math.min(left, most);
    if (method !== "recorded" || !paymentRef || part <= 0) continue;
    const kind = kindOf(payments.find((p) => p.paymentRef === paymentRef)?.recordedKind);
    byHand.push({ paymentId: paymentRef, amount: part, kind });
    left -= part;
  }
  return { sent, byHand };
}

/** "$27.00 in cash", or "$20.00 in cash and $7.00 by bank transfer". */
export const byHandWords = (parts: readonly ByHand[], money: (amount: number) => string): string =>
  new Intl.ListFormat("en").format(parts.map((p) => `${money(p.amount)} ${KINDS[p.kind]}`));
