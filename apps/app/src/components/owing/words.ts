// How money owed reads to staff (stage 160): one or more amounts, how long, and how often the card
// was tried. The amounts and the dates are the host's (`owing.list`, `owing.get`).
import { formatDay } from "@composable-os/client";
import type { CoreOutput } from "@composable-os/core";
import { formatMoney } from "#/lib/money";

export type Owing = CoreOutput<"owing.list">["people"][number];
export type Debt = CoreOutput<"owing.get">["owed"][number];

/** "$64.00", or "$64.00 and €20.00" for someone who owes in two currencies. */
export const amountsWords = (total: Owing["total"]): string =>
  total.map((t) => formatMoney(t.amount, t.currency)).join(" and ");

/** "today", "1 day", "8 days". */
export function howLong(since: string, now = Date.now()): string {
  const days = Math.max(0, Math.floor((now - Date.parse(since)) / 86_400_000));
  return days === 0 ? "today" : `${days} ${days === 1 ? "day" : "days"}`;
}

/** "Card tried 3 times, next on Thu 11 Feb". Null when no card has been tried. */
export function triedWords(debt: Pick<Debt, "attempts" | "nextAttemptAt">): string | null {
  if (!debt.attempts) return null;
  const times = ["once", "twice"][debt.attempts - 1] ?? `${debt.attempts} times`;
  const next = debt.nextAttemptAt
    ? `, next on ${formatDay(debt.nextAttemptAt, { weekday: "short", year: false })}`
    : "";
  return `Card tried ${times}${next}`;
}
