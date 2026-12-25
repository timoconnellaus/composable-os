// Order amounts (stage 25) are integers in the currency's minor unit (cents). These turn them into
// text and back, with the currency's own number of decimal places (2 for AUD, 0 for JPY).
import { currencyDigits, everyWords, formatMinor, type PaidEvery } from "@composable-os/client";

/**
 * How many decimal places `currency` has, and an amount in minor units as money (12345 AUD is
 * `$123.45`), as every screen words it (`@composable-os/client`, issue #577).
 */
export { currencyDigits, formatMinor as formatMoney };

/** How often a subscription is paid: "a month", "every 2 weeks". */
export const paidEvery = (interval: PaidEvery["interval"], count: number): string =>
  everyWords({ interval, count });

/** Minor units as a plain number in major units, for a form field ("123.45"). */
export function toMajorInput(amount: number, currency: string): string {
  const digits = currencyDigits(currency);
  return (amount / 10 ** digits).toFixed(digits);
}

/** What someone typed in major units as minor units, or null when it is not an amount. */
export function fromMajorInput(value: string, currency: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  const digits = currencyDigits(currency);
  const scaled = Number(trimmed) * 10 ** digits;
  const minor = Math.round(scaled);
  return Math.abs(scaled - minor) < 1e-6 && Number.isSafeInteger(minor) ? minor : null;
}

export const ORDER_STATE_LABELS = {
  pending: "Pending",
  part_paid: "Part paid",
  paid: "Paid",
  cancelled: "Cancelled",
  expired: "Expired",
  refunded: "Refunded",
} as const;

export type OrderStateName = keyof typeof ORDER_STATE_LABELS;

/** The badge look for each state. */
export const ORDER_STATE_VARIANTS: Record<OrderStateName, "default" | "secondary" | "outline"> = {
  pending: "outline",
  part_paid: "secondary",
  paid: "default",
  cancelled: "outline",
  expired: "outline",
  refunded: "secondary",
};
