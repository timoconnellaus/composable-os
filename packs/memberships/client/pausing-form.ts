// What pausing takes, as the plan editor holds it while it is typed (stage 162, ADR 2220): the
// choices its sentences offer, read from a plan and written back for `savePlan`. The host holds the
// rules; what a member may choose is `subscription.pausing`'s answer.
import type { PlanInput, StaffPlan } from "./index.ts";

type Saved = NonNullable<StaffPlan["pausing"]>;
/** A plan's: as saved, with the amounts as they are typed. */
export type PausingForm = Omit<Saved, "feeAmount" | "feeShare"> & {
  feeAmount: string;
  /** In percent. */
  feeShare: string;
};
/** A price's own. `feeAmount` empty: the plan's; 0: free. */
export type PricePausingForm = Omit<StaffPlan["prices"][number]["pausing"], "feeAmount"> & {
  feeAmount: string;
};

type Amount = (typed: string) => number | null;

/** What a new plan starts with: a week to eight, eight in a calendar year, free. */
export const startPausing = (): PausingForm => ({
  who: "members",
  unit: "weeks",
  min: 1,
  max: 8,
  step: null,
  mostIn: "year",
  most: 8,
  times: null,
  notice: 0,
  fee: "free",
  feeAmount: "",
  feeShare: "50",
  starts: "any",
  firstUnit: null,
  first: null,
  adds: true,
});

export const planPausingForm = (saved: StaffPlan["pausing"]): PausingForm | null =>
  saved && {
    ...saved,
    feeAmount: String(saved.feeAmount ?? ""),
    feeShare: String(saved.feeShare ?? 50),
  };

export const planPausingInput = (form: PausingForm | null, amount: Amount): PlanInput["pausing"] =>
  form && {
    ...form,
    feeAmount: form.fee === "free" || form.fee === "share" ? null : amount(form.feeAmount),
    feeShare: form.fee === "share" ? Number(form.feeShare) || null : null,
    first: form.firstUnit === "contract" ? null : form.first,
  };

export const pricePausingForm = (
  saved?: StaffPlan["prices"][number]["pausing"],
): PricePausingForm => ({
  rule: saved?.rule ?? "same",
  max: saved?.max ?? null,
  most: saved?.most ?? null,
  feeAmount: String(saved?.feeAmount ?? ""),
});

export const pricePausingInput = (
  form: PricePausingForm,
  amount: Amount,
): NonNullable<PlanInput["prices"][number]["pausing"]> => ({
  ...form,
  feeAmount: amount(form.feeAmount),
});

/** The lengths each sentence offers, in weeks or in months. */
export const PAUSE_CHOICES = {
  weeks: { min: [1, 2, 3, 4], max: [2, 3, 4, 6, 8, 12, 26], most: [3, 4, 6, 8, 12, 26] },
  months: { min: [1, 2, 3], max: [1, 2, 3, 6, 9, 12], most: [1, 2, 3, 6, 9, 12] },
} as const;
export const PAUSE_STEPS = [2, 3, 4] as const;
export const PAUSE_TIMES = [1, 2, 3, 4] as const;
export const PAUSE_NOTICE = [0, 1, 3, 7, 14, 30] as const;
export const PAUSE_FIRSTS = [
  { firstUnit: "weeks", first: 4 },
  { firstUnit: "months", first: 1 },
  { firstUnit: "months", first: 3 },
  { firstUnit: "months", first: 6 },
  { firstUnit: "contract", first: null },
] as const satisfies readonly Pick<PausingForm, "firstUnit" | "first">[];

/** Counted in weeks or in months: the lengths start again at what that usually is. */
export const withUnit = (form: PausingForm, unit: PausingForm["unit"]): PausingForm =>
  form.unit === unit
    ? form
    : {
        ...form,
        unit,
        min: 1,
        step: null,
        ...(unit === "months" ? { max: 2, most: 2 } : { max: 8, most: 8 }),
      };

/** One length changed; the others give way, so no plan is saved that nobody can pause. */
export function withLengths(
  form: PausingForm,
  change: Partial<Pick<PausingForm, "min" | "max" | "most">>,
): PausingForm {
  const next = { ...form, ...change };
  if (next.max < next.min) {
    if (change.max === undefined) next.max = next.min;
    else next.min = next.max;
  }
  if (next.most !== null && next.most < next.min) {
    if (change.most === undefined) next.most = next.min;
    else next.min = next.most;
  }
  if (next.step !== null && next.max - next.min < next.step) next.step = null;
  return next;
}

/** Whether a plan has any of the rules most gyms leave alone, which the editor then shows. */
export const hasMorePausing = (form: PausingForm): boolean =>
  form.unit !== "weeks" ||
  form.step !== null ||
  form.times !== null ||
  form.notice > 0 ||
  form.starts !== "any" ||
  form.firstUnit !== null;
