// What cancelling costs, as the set-up screen holds it while it is changed (stage 174, ADR 2340):
// until when it is free, what it costs then, up to two later steps, and until when a move is free.
import type { OneToOneSetupService } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";

type Saved = OneToOneSetupService["cancel"];

/** What a step costs: the session, a share of the price, an amount as typed, or only a move. */
export interface DraftCost {
  costs: Saved["costs"];
  share: number | null;
  amount: string;
}

/** When a step begins: so long before, or a time of day so many days before. */
export interface DraftWhen {
  minutes: number | null;
  /** Minutes after midnight, with `days`; null: `minutes` says it. */
  at: number | null;
  days: number;
}

export interface DraftStep extends DraftCost, DraftWhen {
  key: string;
}

export interface CancelDraft extends DraftCost {
  at: number | null;
  days: number;
  steps: DraftStep[];
  moveMinutes: number | null;
}

const costIn = (c: Pick<Saved, "costs" | "share" | "amount">): DraftCost => ({
  costs: c.costs,
  share: c.share,
  amount: c.amount === null ? "" : String(c.amount),
});

export const blankCancel = (): CancelDraft => ({
  costs: "uses",
  share: null,
  amount: "",
  at: null,
  days: 1,
  steps: [],
  moveMinutes: null,
});

export const cancelDraftOf = (c: Saved): CancelDraft => ({
  ...costIn(c),
  at: c.at,
  days: c.days ?? 1,
  steps: c.steps.map((s) => ({
    ...costIn(s),
    key: crypto.randomUUID(),
    minutes: s.minutes,
    at: s.at,
    days: s.days ?? 1,
  })),
  moveMinutes: c.moveMinutes,
});

/** A later step, begun halfway to the start from the one before it. */
export const nextStep = (before: number): DraftStep => ({
  key: crypto.randomUUID(),
  minutes: before > 240 ? 240 : before > 60 ? 60 : 0,
  at: null,
  days: 1,
  costs: "uses",
  share: null,
  amount: "",
});

type AmountOf = (value: string) => number | null | undefined;

const costOut = (c: DraftCost, amountOf: AmountOf) => ({
  costs: c.costs,
  share: c.costs === "share" ? (c.share ?? 50) : null,
  amount: c.costs === "amount" ? (amountOf(c.amount) ?? null) : null,
});
const whenOut = (w: Pick<DraftWhen, "at" | "days">) => ({
  at: w.at,
  days: w.at === null ? null : w.days,
});

export const cancelSaveOf = (c: CancelDraft, amountOf: AmountOf): Saved => ({
  ...costOut(c, amountOf),
  ...whenOut(c),
  steps: c.steps.map((s) => ({
    ...costOut(s, amountOf),
    ...whenOut(s),
    minutes: s.at === null ? (s.minutes ?? 0) : null,
  })),
  moveMinutes: c.moveMinutes,
});

/** What is wrong with it, in words; null for nothing. `late` is when it stops being free. */
export function cancelProblem(c: CancelDraft, late: number, amountOf: AmountOf): string | null {
  if ([c, ...c.steps].some((s) => s.costs === "amount" && !amountOf(s.amount))) {
    return t("gym.setUp.badAmount");
  }
  // Two times of day, or one beside a number of hours, are put in order by the host.
  const whens = [
    c.at === null ? late : null,
    ...c.steps.map((s) => (s.at === null ? s.minutes : null)),
  ];
  const known = whens.filter((w): w is number => w !== null);
  return known.some((w, i) => i > 0 && w >= (known[i - 1] as number))
    ? t("gym.setUp.badSteps")
    : null;
}

/** "5:00 pm the day before", "12 hours before": when a step begins, in words. */
export function whenWords(
  w: DraftWhen,
  words: { before: (minutes: number) => string; clock: (minute: number) => string },
): string {
  if (w.at === null) return words.before(w.minutes ?? 0);
  return `${words.clock(w.at)} ${dayWords(w.days)}`;
}

export const dayWords = (days: number): string =>
  days === 0
    ? t("gym.setUp.sameDay")
    : days === 1
      ? t("gym.setUp.dayBefore")
      : t("gym.setUp.daysBefore", { count: days });

/** What a step costs, as a member reads it: "it costs 50%". */
export function costWords(c: DraftCost, price: (amount: string) => string): string {
  if (c.costs === "share") return t("gym.setUp.termsShare", { share: c.share ?? 50 });
  if (c.costs === "amount") return t("gym.setUp.termsAmount", { price: price(c.amount) });
  return t(c.costs === "no" ? "gym.setUp.termsNo" : "gym.setUp.termsUses");
}
