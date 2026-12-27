// What pausing takes, on a plan and on one of its prices (stage 162, ADR 2220), as the plan editor's
// tools read and save it: one group instead of a field each. The host reads the fields themselves and
// holds every rule; here only what could never work is refused.
import {
  OpsCallError,
  PAUSE_FEES,
  PAUSE_FIRST,
  PAUSE_MOST_IN,
  PAUSE_PRICE,
  PAUSE_STARTS,
  PAUSE_UNITS,
  PAUSE_WHO,
  z,
} from "@composable-os/sdk";
import { num, oneOf, text } from "./tools.ts";

const some = (most: number) => z.number().int().min(1).max(most);

/** A plan's pausing. */
export const planPausing = z.object({
  who: z
    .enum(PAUSE_WHO)
    .describe(
      "Who starts one: members in the app, ask: staff once a member asks, special: only for one of " +
        "the business's special reasons",
    ),
  unit: z.enum(PAUSE_UNITS).default("weeks").describe("What every length here is counted in"),
  min: some(52).default(1).describe("The shortest"),
  max: some(52).default(8).describe("The longest"),
  step: some(52).nullable().default(null).describe("2 with min 2: 2, 4, 6. Null: any length"),
  mostIn: z.enum(PAUSE_MOST_IN).default("year").describe("A calendar year, or any 12 months"),
  most: some(52).nullable().default(null).describe("The longest in one of them; null: no limit"),
  times: some(52).nullable().default(null).describe("How many in one of them; null: no limit"),
  notice: z.number().int().min(0).max(90).default(0).describe("Days"),
  fee: z.enum(PAUSE_FEES).default("free").describe("once, or for each week or month it touches"),
  feeAmount: z.number().min(0).max(100_000).nullable().default(null).describe("In the major unit"),
  feeShare: some(100).nullable().default(null).describe("With share: percent of the price"),
  starts: z.enum(PAUSE_STARTS).default("any").describe("payment: on payment days only"),
  firstUnit: z
    .enum(PAUSE_FIRST)
    .nullable()
    .default(null)
    .describe("No pause in the first weeks or months, or while a contract runs"),
  first: some(104).nullable().default(null),
  adds: z.boolean().default(false).describe("The days paused are added to the contract"),
});
export type PlanPausing = z.infer<typeof planPausing>;

/** A price's own. */
export const pricePausing = z.object({
  rule: z.enum(PAUSE_PRICE).default("same").describe("As the plan says, its own, or no pausing"),
  max: some(52).nullable().default(null).describe("With own: the longest; null: the plan's"),
  most: some(52).nullable().default(null).describe("With own: the most a year; null: the plan's"),
  feeAmount: z
    .number()
    .min(0)
    .max(100_000)
    .nullable()
    .default(null)
    .describe("With own: its fee, 0 for free; null: the plan's"),
});
export type PricePausing = z.infer<typeof pricePausing>;

type Values = Record<string, unknown>;

/** Null: only staff pause it, by its shortest and longest in days. */
export const planPausingOf = (v: Values): PlanPausing | null => {
  const who = z.enum(PAUSE_WHO).safeParse(v.pauseWho);
  if (!who.success) return null;
  return {
    who: who.data,
    unit: oneOf(v.pauseUnit, PAUSE_UNITS, "weeks"),
    min: num(v.pauseMin) ?? 1,
    max: num(v.pauseMax) ?? (v.pauseUnit === "months" ? 12 : 52),
    step: num(v.pauseStep),
    mostIn: oneOf(v.pauseMostIn, PAUSE_MOST_IN, "year"),
    most: num(v.pauseMost),
    times: num(v.pauseTimes),
    notice: num(v.pauseNotice) ?? 0,
    fee: oneOf(v.pauseFee, PAUSE_FEES, "free"),
    feeAmount: num(v.pauseFeeAmount),
    feeShare: num(v.pauseFeeShare),
    starts: oneOf(v.pauseStarts, PAUSE_STARTS, "any"),
    firstUnit: z.enum(PAUSE_FIRST).nullable().catch(null).parse(text(v.pauseFirstUnit)),
    first: num(v.pauseFirst),
    adds: v.pauseAdds === true,
  };
};

export const pricePausingOf = (v: Values): PricePausing => ({
  rule: oneOf(v.pauseRule, PAUSE_PRICE, "same"),
  max: num(v.pauseMax),
  most: num(v.pauseMost),
  feeAmount: num(v.pauseFeeAmount),
});

const flat = (fee: PlanPausing["fee"]) => fee === "once" || fee === "week" || fee === "month";

/** The plan's fields, each emptied when it does not count. */
export const planPausingValues = (p: PlanPausing | null): Values => ({
  pauseWho: p?.who ?? null,
  pauseUnit: p?.unit ?? null,
  pauseMin: p?.min ?? null,
  pauseMax: p?.max ?? null,
  pauseStep: p?.step ?? null,
  pauseMostIn: p?.mostIn ?? null,
  pauseMost: p?.most ?? null,
  pauseTimes: p?.times ?? null,
  pauseNotice: p?.notice || null,
  pauseFee: p?.fee ?? null,
  pauseFeeAmount: p && flat(p.fee) ? p.feeAmount : null,
  pauseFeeShare: p?.fee === "share" ? p.feeShare : null,
  pauseStarts: p?.starts ?? null,
  pauseFirstUnit: p?.firstUnit ?? null,
  pauseFirst: p?.firstUnit && p.firstUnit !== "contract" ? p.first : null,
  pauseAdds: p?.adds ?? false,
});

export const pricePausingValues = (p: PricePausing): Values => {
  const own = p.rule === "own" ? p : null;
  return {
    pauseRule: p.rule,
    pauseMax: own?.max ?? null,
    pauseMost: own?.most ?? null,
    pauseFeeAmount: own?.feeAmount ?? null,
  };
};

/** Refuses rules that would let nobody pause, or name a fee with no amount. */
export function checkPausing(p: PlanPausing | null, prices: readonly PricePausing[]): void {
  if (!p) return;
  const stop = (message: string, rule: string, more: object = {}): never => {
    throw new OpsCallError("invalid_input", message, { rule, ...more });
  };
  if (p.max < p.min) stop("The longest pause can't be under the shortest", "pause_max");
  if (p.unit === "months" && p.max > 12) stop("A pause is 12 months at most", "pause_max");
  if (p.most !== null && p.most < p.min) {
    stop("The most a year can't be under the shortest pause", "pause_most");
  }
  if (flat(p.fee) && !p.feeAmount) stop("Add what a pause costs", "pause_fee");
  if (p.fee === "share" && !p.feeShare) stop("Say what share of the price it costs", "pause_fee");
  if ((p.firstUnit === "weeks" || p.firstUnit === "months") && !p.first) {
    stop("Say how long before a pause is allowed", "pause_first");
  }
  prices.forEach((price, at) => {
    if (price.rule !== "own") return;
    if (price.max !== null && price.max < p.min) {
      stop("A price's longest pause can't be under the shortest", "pause_max", { price: at });
    }
  });
}
