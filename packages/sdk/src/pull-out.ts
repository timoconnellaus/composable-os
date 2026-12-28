// What giving something up gives back, by how long before it starts (stage 183, ADR 2434): money, then
// credit, then nothing. One pure function, asked by the host when somebody pulls out and by the
// screens before they pay and before they pull out, so what is shown is what is given.

const HOUR = 3_600_000;

/** The seller's steps, as the record holds them. Null: not set. */
export interface PullOutSteps {
  /** Money back until this many days before. Null: no money back. */
  moneyDays: number | null;
  /** How much of it, as a percent. Null: all. */
  moneyPart: number | null;
  /** Credit until this many hours before. Null: no credit. */
  creditHours: number | null;
  creditPart: number | null;
}

export type PullOutGives = "money" | "credit" | "nothing";

export interface PullOutStep {
  gives: PullOutGives;
  /** Of what was paid, as a percent. */
  part: number;
  /** The moment this step is over (ISO 8601). The last one ends when the thing starts. */
  until: string;
}

const percent = (part: number | null) => Math.min(Math.max(part ?? 100, 0), 100);

/**
 * The steps in the order they come, each with when it is over. Empty when nobody gives one up by
 * themselves: no step is set, or there is no time to count from.
 */
export function pullOutSteps(steps: PullOutSteps, startsAt: string | null): PullOutStep[] {
  const start = startsAt ? Date.parse(startsAt) : Number.NaN;
  if (Number.isNaN(start) || (steps.moneyDays === null && steps.creditHours === null)) return [];
  const out: PullOutStep[] = [];
  let last = Number.NEGATIVE_INFINITY;
  const add = (gives: PullOutGives, part: number, until: number) => {
    // One that ends before the step ahead of it does would never be reached.
    if (until <= last || (gives !== "nothing" && part <= 0)) return;
    last = until;
    out.push({ gives, part, until: new Date(until).toISOString() });
  };
  if (steps.moneyDays !== null) {
    add("money", percent(steps.moneyPart), start - Math.max(steps.moneyDays, 0) * 24 * HOUR);
  }
  if (steps.creditHours !== null) {
    add("credit", percent(steps.creditPart), start - Math.max(steps.creditHours, 0) * HOUR);
  }
  add("nothing", 0, start);
  return out;
}

/** The step somebody is in at `now`, or null when they cannot give it up by themselves (any more). */
export function pullOutNow(
  steps: PullOutSteps,
  startsAt: string | null,
  now: string,
): PullOutStep | null {
  const at = Date.parse(now);
  return pullOutSteps(steps, startsAt).find((step) => at < Date.parse(step.until)) ?? null;
}

/** What a step gives of `paid`, in the currency's minor unit: half a cent goes to the buyer. */
export const pullOutAmount = (paid: number, step: Pick<PullOutStep, "part">): number =>
  Math.round((paid * step.part) / 100);
