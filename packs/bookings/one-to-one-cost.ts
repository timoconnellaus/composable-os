// What cancelling a one to one costs, in words, before anyone confirms and once it is done (stage
// 174, ADR 2340). The host works the cost out (misses.preview for one that is booked, misses.terms
// for one that is not yet), by the rule and clock of the cancel itself; this only says it.
import { currencyDigits, type ExtensionContext, formatMajor, z } from "@composable-os/sdk";

type Ctx = ExtensionContext;
export const APPOINTMENT = "bookings.appointment";

interface StepShape {
  from: string | null;
  cost: "free" | "uses" | "share" | "amount" | "no";
  charge: number | null;
}

/** The host's answer about one that is booked, as far as a one to one reads it. */
export interface OneToOneCost {
  cost: "free" | "used" | "part" | "refused" | "fee" | "free_one" | "nothing_counted";
  charge: number | null;
  chargeOn: "next_payment" | "kept" | "there" | null;
  back: number | null;
  backTo: "card" | "credit" | null;
  steps: StepShape[];
  freeUntil: string | null;
  currency: string | null;
}

export const oneToOneCost = (ctx: Ctx, id: string): Promise<OneToOneCost> =>
  ctx.ops.call<OneToOneCost>("misses.preview", { object: APPOINTMENT, id });

/** An amount the host counts in minor units, as the screens say one. */
export const major = (minor: number | null, currency: string | null): number | null =>
  minor === null || !currency ? null : minor / 10 ** currencyDigits(currency);

export const cancelStepsOut = z
  .array(
    z.object({
      from: z.string().nullable().describe("From when (ISO 8601); null: from when it is booked"),
      cost: z
        .enum(["free", "uses", "part", "no"])
        .describe(
          "free. uses: it uses the session, or the whole price. part: `charge` in place of it. no: " +
            "it can only be moved",
        ),
      charge: z.number().nullable().describe("With part: what it costs, in the major unit"),
    }),
  )
  .describe("What cancelling costs from each moment on, earliest first");
export type CancelSteps = z.infer<typeof cancelStepsOut>;

const stepsOf = (steps: readonly StepShape[], currency: string | null): CancelSteps =>
  steps.map(({ from, cost, charge }) => ({
    from,
    cost: cost === "share" || cost === "amount" ? ("part" as const) : cost,
    charge: major(charge, currency),
  }));

/** "$70", "$47.50": an amount as the screens say one, without cents it does not have. */
export const shortMoney = (amount: number | null, currency: string | null): string =>
  formatMajor(amount, currency, amount !== null && Number.isInteger(amount) ? { digits: 0 } : {});

/** What cancelling one would cost, for the values it would be made with. */
export async function termsFor(ctx: Ctx, values: Record<string, unknown>): Promise<CancelSteps> {
  const terms = await ctx.ops.call<{ currency: string | null; steps: StepShape[] }>(
    "misses.terms",
    { object: APPOINTMENT, values: { ...values, lateAnchor: values.startsAt } },
  );
  return stepsOf(terms.steps, terms.currency);
}

/** What a cancel costs now, beside its words. */
export const cancelCostOut = z
  .object({
    cost: z
      .enum(["free", "uses", "part"])
      .describe("uses: the session, or the whole price. part: `charge` in place of it"),
    charge: z.number().nullable().describe("With part: what it costs, in the major unit"),
    back: z.number().nullable().describe("With part: what comes back, of what they paid"),
    backTo: z.enum(["card", "credit"]).nullable(),
    on: z
      .enum(["next_payment", "kept", "there"])
      .nullable()
      .describe("With part: on the next payment, kept of what they paid, or to pay when due"),
  })
  .describe("What cancelling costs now");
export type CancelCostNow = z.infer<typeof cancelCostOut>;

export function costNow(cost: OneToOneCost): CancelCostNow {
  const part = cost.cost === "part";
  const free = cost.cost === "free" || cost.cost === "nothing_counted" || cost.cost === "free_one";
  return {
    cost: part ? "part" : free ? "free" : "uses",
    charge: part ? major(cost.charge, cost.currency) : null,
    back: part ? major(cost.back, cost.currency) : null,
    backTo: part ? cost.backTo : null,
    on: part ? cost.chargeOn : null,
  };
}

/** How one was paid for, as the words about its cancel need it. */
export interface HowPaid {
  /** Sessions of a pass or membership; null when none paid. */
  uses: number | null;
  /** Paid by card in the app: goes back to the card. */
  byCard: boolean;
  /** Paid at the business already, outside the app. */
  atDesk: boolean;
  /** The whole price, in the major unit. */
  price: number | null;
  /** Who is paid, when it is the coach and not the business. */
  direct: string | null;
}

const sessions = (n: number) => (n === 1 ? "the session" : `the ${n} sessions`);

/** "You get $35.00 back, not $70.00.", "It costs $35.00, on your next payment.": what it costs. */
export function costWords(
  now: CancelCostNow,
  paid: HowPaid,
  currency: string | null,
  /** Whose it is, where staff read it; left out, theirs. */
  who: string | null = null,
): string {
  const money = (amount: number | null) => shortMoney(amount, currency);
  const [you, your, get] = who ? [who, "their", "get"] : ["You", "your", "get"];
  const { uses } = paid;
  if (now.cost === "free") {
    if (uses !== null) return `${you} ${get} ${sessions(uses)} back.`;
    if (paid.atDesk) {
      return who
        ? `${who} paid at the {term:business}, so nothing goes back by itself.`
        : "You paid at the {term:business}. Ask there about your money.";
    }
    return paid.byCard
      ? `The payment goes back to ${your} card once the {term:business} approves it.`
      : "There is nothing to pay.";
  }
  if (now.cost === "part" && now.charge !== null) {
    if (now.on === "kept") {
      const back = `${you} ${get} ${money(now.back)} back${paid.price === null ? "" : `, not ${money(paid.price)}`}`;
      return now.backTo === "card"
        ? `${back}. It goes to ${your} card once the {term:business} approves it.`
        : `${back}, as credit.`;
    }
    if (now.on === "there") {
      return `It costs ${money(now.charge)}, to pay ${paid.direct ? `${paid.direct} directly` : "at the {term:business}"}.`;
    }
    const back =
      uses === null ? "" : `, and ${sessions(uses)} ${uses === 1 ? "comes" : "come"} back`;
    return `It costs ${money(now.charge)} on ${your} next payment${back}.`;
  }
  if (uses !== null) return `It uses ${sessions(uses)}.`;
  if (paid.byCard || paid.atDesk) return "The payment is kept.";
  return paid.direct ? `It is still to pay ${paid.direct} for.` : "It is still to pay for.";
}
