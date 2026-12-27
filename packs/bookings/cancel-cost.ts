// What cancelling a class costs, in words, before anyone confirms and once it is done (stage 164,
// ADR 2240). The host works the cost out (misses.preview, by the rule and clock of the cancel
// itself); this only says it.
import {
  type ExtensionContext,
  formatClock,
  formatDay,
  formatMoney,
  OpsCallError,
  z,
} from "@composable-os/sdk";

type Ctx = ExtensionContext;

const BOOKING = "bookings.booking";

/** What the host answers of a cancel made now (misses.preview). */
export interface CancelCost {
  cost: "free" | "used" | "fee" | "free_one" | "nothing_counted" | "refused";
  freeUntil: string | null;
  fee: number | null;
  feeAfterFree: number | null;
  credit: number | null;
  paidEach: boolean;
  currency: string | null;
  why: "waitlist" | "taken" | "changed" | "rebooked" | null;
  givesBack: boolean;
  free: { allowed: number; used: number; year: string } | null;
  /** `fee` is several bookings' together. */
  together?: boolean;
  tooMany: { most: number; days: number; stopDays: number; count: number } | null;
}

/** The parts of it a screen shows, beside the words. */
export const cancelCostOut = z.object({
  cost: z
    .enum(["free", "used", "fee", "free_one", "nothing_counted", "refused"])
    .describe(
      "free: in time. used: the class is used. fee: used, and `fee` is charged. free_one: late, " +
        "but one of the year's free ones. nothing_counted: late, but not their doing. refused: " +
        "a customer can't cancel it any more",
    ),
  fee: z.number().nullable().describe("In minor units of the business's currency"),
  freeUntil: z.string().nullable().describe("When a free cancel ends, or ended (ISO 8601)"),
});

export const costOfCancel = (ctx: Ctx, id: string): Promise<CancelCost> =>
  ctx.ops.call<CancelCost>("misses.preview", { object: BOOKING, id });

/** What costs more than what, for what is said of several cancelled together. */
const WORST = ["fee", "used", "refused", "free_one", "nothing_counted", "free"] as const;

/** What several cancelled together cost: the words of what costs most, and every fee in one amount. */
export function costOfAll(costs: readonly CancelCost[]): CancelCost | null {
  const [most] = [...costs].sort((a, b) => WORST.indexOf(a.cost) - WORST.indexOf(b.cost));
  if (!most) return null;
  const charged = costs.filter((one) => one.cost === "fee" && one.fee);
  if (!charged.length) return most;
  const fee = charged.reduce((sum, one) => sum + (one.fee ?? 0), 0);
  return { ...most, fee, together: charged.length > 1 };
}

/** The same, or null where the host has none to give (the class has started, or it is not there). */
export async function costIfAny(ctx: Ctx, id: string): Promise<CancelCost | null> {
  try {
    return await costOfCancel(ctx, id);
  } catch (error) {
    if (error instanceof OpsCallError) return null;
    throw error;
  }
}

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const money = (minor: number | null, currency: string | null) =>
  minor && currency ? formatMoney(minor, currency) : null;

/** "It's 3 hours before class.", to the nearest hour, or minutes in the last hour and a half. */
export function howLongBefore(startsAt: string | null, now: number): string | null {
  const minutes = startsAt === null ? Number.NaN : (Date.parse(startsAt) - now) / 60_000;
  if (!(minutes > 0)) return null;
  const left =
    minutes < 90
      ? count(Math.max(1, Math.round(minutes)), "minute")
      : count(Math.round(minutes / 60), "hour");
  return `It's ${left} before class.`;
}

/** A child's name where a parent cancels for them, else null: "you". */
type For = string | null;
/** Said in place of the class being used or coming back: a make-up, or what becomes of one (ADR 2422). */
type Instead = string | null;

/** Whether a late cancel is given back once the class starts: a free one, or not their doing. */
export const comesBack = (cost: CancelCost | null): boolean =>
  cost?.cost === "free_one" || (cost?.cost === "nothing_counted" && cost.givesBack);

/** "This is your free one for 2027, so there's nothing to pay. The next one is $10.00." */
function freeWords(cost: CancelCost, child: For, instead: Instead): string {
  const { free } = cost;
  const next = money(cost.feeAfterFree, cost.currency);
  const last = !free || free.allowed - free.used === 1;
  const whose = child ? `${child}'s` : "your";
  const which =
    !free || free.allowed === 1
      ? `This is ${whose} free one${free ? ` for ${free.year}` : ""}`
      : `This is one of ${whose} ${free.allowed} free ones for ${free.year}`;
  if (!next && instead) return `${which}.`;
  if (!next) return `${which}, so ${child ? `${child} gets` : "you get"} the class back.`;
  return `${which}, so there's nothing to pay.${last ? ` The next one is ${next}.` : ""}`;
}

const NOT_COUNTED: Record<NonNullable<CancelCost["why"]>, (child: For) => string> = {
  waitlist: (child) => `${child ? `${child}'s` : "Your"} place came up after free cancelling ended`,
  taken: (child) => `Someone else has ${child ? `${child}'s` : "your"} place`,
  changed: () => "The class changed after you booked",
  rebooked: (child) => `${child ? `${child} is` : "You're"} booked in again`,
};

/** What one more would do, when it is the one that stops them booking ahead. */
function stopWords({ cost, tooMany }: CancelCost, child: For): string | null {
  if (!tooMany || cost === "free" || cost === "nothing_counted" || cost === "refused") return null;
  if (tooMany.count + 1 < tooMany.most) return null;
  return `It makes ${tooMany.count + 1} missed in ${tooMany.days} days, so ${child ?? "you"} won't be able to book ahead for ${count(tooMany.stopDays, "day")}.`;
}

const sentences = (...all: (string | null)[]) => all.filter(Boolean).join(" ");

/** What a late cancel costs, before it is confirmed; `child`: whose class it is, when not theirs. */
export function lateWords(
  cost: CancelCost,
  startsAt: string | null,
  now: number,
  child: For = null,
  instead: Instead = null,
): string {
  const before = howLongBefore(startsAt, now);
  const fee = money(cost.fee, cost.currency);
  const stop = stopWords(cost, child);
  if (cost.cost === "nothing_counted" && cost.why) {
    return sentences(`${NOT_COUNTED[cost.why](child)}, so cancelling costs nothing.`, instead);
  }
  if (cost.cost === "free_one") {
    return sentences(before, freeWords(cost, child, instead), instead, stop);
  }
  if (cost.cost === "fee" && fee) {
    if (cost.together) {
      const all = `The fees come to ${fee} in all${instead ? "." : ", and it uses every class."}`;
      return sentences(before, all, instead, stop);
    }
    // Whoever pays for a child's plan pays it, which may be their other parent.
    const charged = child ? `There's a fee of ${fee}` : `You'll be charged ${fee}`;
    return sentences(
      before,
      `${charged}${instead ? "." : ", and it uses the class."}`,
      instead,
      stop,
    );
  }
  if (cost.paidEach) {
    return sentences(
      before,
      cost.credit
        ? `${cost.credit}% of what you paid comes back as credit.`
        : "What you paid is kept.",
      stop,
    );
  }
  return sentences(before, instead ?? "It still uses the class.", stop);
}

/** What a late cancel came to, once it is done. */
export function lateDone(cost: CancelCost, child: For = null, instead: Instead = null): string {
  const fee = money(cost.fee, cost.currency);
  if (cost.cost === "nothing_counted") return sentences("Cancelled. It cost nothing.", instead);
  if (cost.cost === "free_one") return sentences("Cancelled. Free one used.", instead);
  if (cost.cost === "fee" && fee) {
    const charged = cost.together
      ? `The fees come to ${fee} in all.`
      : child
        ? `The fee is ${fee}.`
        : `You'll be charged ${fee}.`;
    return sentences("Cancelled.", charged, instead);
  }
  if (cost.paidEach) {
    return cost.credit
      ? `Cancelled. ${cost.credit}% of what you paid comes back as credit.`
      : "Cancelled. What you paid is kept.";
  }
  return sentences("Cancelled.", instead ?? "It used one class.");
}

/**
 * What a late cancel costs, as the desk is told before it cancels for them. `gets`: they get a make-up
 * class for it, so the class doesn't come back as well.
 */
export function staffLateWords(cost: CancelCost, zone: string | null, gets = false): string {
  const fee = money(cost.fee, cost.currency);
  const ended =
    cost.freeUntil &&
    `Free cancelling ended ${formatDay(cost.freeUntil, { zone, weekday: "short", year: false })}, ${formatClock(cost.freeUntil, zone)}.`;
  const costs =
    cost.cost === "nothing_counted"
      ? "It won't count, so it costs them nothing."
      : cost.cost === "free_one"
        ? "It's one of their free ones, so it costs them nothing."
        : cost.cost === "fee" && fee
          ? gets
            ? `It charges them ${fee}.`
            : `It uses the class and charges them ${fee}.`
          : cost.paidEach
            ? "What they paid is kept."
            : gets
              ? null
              : "It uses the class.";
  return sentences(ended, costs, gets ? "They get a make-up class." : null);
}
