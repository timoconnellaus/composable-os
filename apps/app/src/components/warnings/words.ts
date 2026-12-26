// The words of warnings, suspensions and set fees on the staff's screens (stage 180).
import type { CoreOutput } from "@composable-os/core";
import { holdDay } from "#/lib/format";
import { formatMoney } from "#/lib/money";

export type Warning = CoreOutput<"warning.list">["items"][number];
export type WarningStep = CoreOutput<"warning.settings.get">["steps"][number];
export type SetFee = CoreOutput<"warning.settings.get">["fees"][number];
export type BookingsChoice = WarningStep["bookings"];

/** 1st, 2nd, 3rd, 4th, 11th, 21st. */
export function nth(n: number): string {
  const tens = n % 100;
  const end = tens > 10 && tens < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${end}`;
}

/** "2 weeks", "10 days". */
export function howLong(days: number): string {
  const [n, unit] = days % 7 === 0 ? [days / 7, "week"] : [days, "day"];
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}

export const months = (n: number) => (n === 1 ? "1 month" : `${n} months`);

/** What becomes of the bookings in a suspension, after "bookings are". */
export const BOOKINGS: Record<BookingsChoice, string> = {
  give_back: "cancelled and given back",
  lose: "cancelled and lost",
  keep: "kept",
};

/** What a step does, after "Your steps say". */
export function stepWords(step: Pick<WarningStep, "does" | "days">): string {
  switch (step.does) {
    case "warn":
      return "give a warning";
    case "suspend":
      return step.days ? `suspend for ${howLong(step.days)}` : "suspend";
    case "end":
      return "end the membership";
    case "ask":
      return "ask an owner";
  }
}

/** Which time it is: "2nd time in 12 months. Your steps say suspend for 2 weeks." */
export const whichTime = (
  time: number,
  counted: number | null,
  step: Pick<WarningStep, "does" | "days">,
) =>
  `${nth(time)} time${counted === null ? "" : ` in ${months(counted)}`}. Your steps say ${stepWords(step)}.`;

/** What a fee is: "$15.00 for each 15 minutes". */
export const feeWords = (fee: Pick<SetFee, "amount" | "minutes">, currency: string) =>
  `${formatMoney(fee.amount, currency)}${fee.minutes === null ? "" : ` for each ${fee.minutes} minutes`}`;

/** What was done and whether it still holds, for a row and the top of the warning. */
export function didWords(warning: Warning, zone: string | undefined): string {
  if (warning.takenBack) return "Taken back";
  switch (warning.does) {
    case "note":
      return "Written down only";
    case "warn":
      return "Warning";
    case "fee":
      return warning.fee ? `Fee, ${formatMoney(warning.fee.amount, warning.fee.currency)}` : "Fee";
    case "suspend":
      if (warning.endedAt) return `Suspended, ended early on ${holdDay(warning.endedAt, zone)}`;
      if (!warning.until) return "Suspended until you end it";
      return `${warning.live ? "Suspended until" : "Was suspended until"} ${holdDay(warning.until, zone)}`;
    case "end": {
      const day = warning.from ? ` ${holdDay(warning.from, zone)}` : "";
      const ends = warning.ending === "due" ? `Membership ends${day}` : `Membership ended${day}`;
      return warning.barred ? `${ends}, can't join again` : ends;
    }
  }
}

export const titleOf = (warning: Pick<Warning, "about">) => warning.about ?? "Something else";

/** Where a set fee is now. */
export function feeState(warning: Warning): string | null {
  switch (warning.fee?.state) {
    case "waiting":
      return "It goes on their next payment.";
    case "ordered":
      return "They have an order to pay.";
    case "taken":
      return "It was taken with a payment.";
    case "removed":
      return "It was taken off.";
    default:
      return null;
  }
}

/** What they may do once this is over: another hold may still stop them. */
export function mayWords(name: string, may: { book: boolean; comeIn: boolean } | null): string {
  if (!may || (may.book && may.comeIn)) return `${name} can book and come in again.`;
  const other = "because of another hold";
  if (may.book) return `${name} can book again, but still can't come in, ${other}.`;
  if (may.comeIn) return `${name} can come in again, but still can't book, ${other}.`;
  return `${name} still can't book or come in, ${other}.`;
}
