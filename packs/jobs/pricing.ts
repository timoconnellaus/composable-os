// The sums of pricing a job (stage 104 step 2): the three ways a job is priced, what a call-out
// charges, which minutes of labour it covers and when a time is out of hours. Plain functions over
// Jobs' settings (settings.ts) and numbers, with no host call, so the pack's tools (tools.ts) and
// the steps after this one (time on a job, quotes) work a price out one way. No block or screen
// does a sum of its own: it asks a tool.
//
// Money in is the base currency before tax, as a currency field and a setting hold it; an amount
// out is an integer in minor units (cents), rounded once, half away from zero, as `unbilled`
// rounds a line.
import { PRICING, type Pricing } from "./trades.ts";

export { PRICING, type Pricing };

/** How a job is charged (the job's `billing`), which decides the lines an invoice takes. */
export type Billing = "fixed" | "time_and_materials";

/**
 * The billing basis each way to price gives a job. Call-out then by the hour bills the labour and
 * materials used; a fixed price and a quote bill what was agreed (the estimate and its approved
 * variations).
 */
export const BILLING_OF: Record<Pricing, Billing> = {
  callout: "time_and_materials",
  fixed: "fixed",
  quote: "fixed",
};

/** The words for each way to price, as Jobs settings and the job's own field say them. */
export const PRICING_LABELS: Record<Pricing, string> = {
  callout: "Call-out, then by the hour",
  fixed: "Fixed price",
  quote: "Quote first",
};

/** What marks a job's call-out line and its fixed price line (the line's `itemCode`). */
export const CALL_OUT_ITEM = "call-out";
export const FIXED_PRICE_ITEM = "fixed-price";

/** A stored value read as a way to price, or null where it is none of them. */
export function pricingOf(value: unknown): Pricing | null {
  return (PRICING as readonly unknown[]).includes(value) ? (value as Pricing) : null;
}

/** An amount of the base currency in minor units, rounded half away from zero. */
export function minor(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  // Six decimal places first, so that 1.005 held as 1.00499999 still rounds up.
  const cents = Math.round(Math.abs(amount) * 100 * 1e6) / 1e6;
  return Math.sign(amount) * Math.round(cents);
}

/** A line's amount in minor units: its quantity times its unit price, rounded once. */
export function lineAmount(quantity: unknown, unitPrice: unknown): number {
  return minor((Number(quantity) || 0) * (Number(unitPrice) || 0));
}

type Settings = Record<string, unknown>;
const amountOf = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** What a call-out charges and covers. */
export interface CallOut {
  /** The fee, in the base currency before tax. */
  fee: number;
  /** The minutes of labour the fee includes. */
  includesMinutes: number;
  /** True when the out-of-hours fee was taken. */
  outOfHours: boolean;
}

/**
 * The call-out a business charges, from its settings: the out-of-hours fee where the job is out
 * of hours and the business has out-of-hours prices, else the usual fee. A business with no
 * out-of-hours prices charges the usual fee at any hour.
 */
export function callOutOf(settings: Settings, outOfHours = false): CallOut {
  const after = outOfHours && settings.afterHours === true;
  const included = Number(settings.callOutIncludesMinutes ?? 30);
  return {
    fee: amountOf(after ? settings.afterHoursCallOutFee : settings.callOutFee),
    includesMinutes: Number.isFinite(included) && included > 0 ? Math.floor(included) : 0,
    outOfHours: after,
  };
}

/** The line a call-out is written as: what the customer reads. */
export function callOutWords(callOut: CallOut): string {
  const name = callOut.outOfHours ? "Out-of-hours call-out" : "Call-out";
  if (callOut.includesMinutes <= 0) return name;
  const m = callOut.includesMinutes;
  const length =
    m % 60 === 0
      ? m === 60
        ? "hour"
        : `${m / 60} hours`
      : m === 30
        ? "half hour"
        : `${m} minutes`;
  return `${name}, with the first ${length} of labour`;
}

/**
 * The minutes of labour charged by the hour on a job priced by call-out: the minutes worked on the
 * job, less those its call-out includes. A job has one call-out, so `worked` is the job's total.
 */
export function chargeableMinutes(worked: number, includedMinutes: number): number {
  const w = Number.isFinite(worked) ? Math.max(0, worked) : 0;
  const i = Number.isFinite(includedMinutes) ? Math.max(0, includedMinutes) : 0;
  return Math.max(0, w - i);
}

/** Labour by the hour in minor units: minutes at a rate per hour. */
export function labourAmount(minutes: number, perHour: number): number {
  return minor((Math.max(0, minutes) / 60) * amountOf(perHour));
}

/**
 * Whether a time is out of hours by the business's rule (the `outOfHours` setting: "17", "17w",
 * "17wh", "18", "18w", "18wh"): from the rule's hour in the evening, before 7 in the morning, on a
 * weekend where the rule counts weekends, and on a public holiday where it counts those. Whether
 * a day is a public holiday is the caller's to say: Jobs keeps no list of them.
 */
export function outOfHoursAt(
  rule: unknown,
  instant: string | Date,
  zone: string,
  publicHoliday = false,
): boolean {
  const spec = typeof rule === "string" && /^\d{2}w?h?$/.test(rule) ? rule : "17wh";
  const from = Number(spec.slice(0, 2));
  const at = typeof instant === "string" ? new Date(instant) : instant;
  if (Number.isNaN(at.getTime())) return false;
  const parts = new Intl.DateTimeFormat("en-AU", {
    timeZone: zone,
    weekday: "short",
    hour: "numeric",
    hourCycle: "h23",
  }).formatToParts(at);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const day = parts.find((p) => p.type === "weekday")?.value ?? "";
  if (hour < 7 || hour >= from) return true;
  if (spec.includes("w") && (day === "Sat" || day === "Sun")) return true;
  return spec.includes("h") && publicHoliday;
}

/** A job's lines, summed by how it is priced. Each line is one record's values. */
export interface PricedLine {
  kind: unknown;
  state: unknown;
  quantity: unknown;
  unitPrice: unknown;
}

/** What a job comes to, in minor units before tax. */
export interface JobSums {
  /** Lines the customer owes or has been billed: approved and billed. */
  agreed: number;
  /** Draft lines of the kinds this job bills: not yet approved. */
  draft: number;
  /** Lines counted with no price yet (a material the crew recorded). */
  unpriced: number;
}

/**
 * What a job comes to from its lines, by its billing basis: a job charged by the hour counts its
 * labour and material lines, a fixed or quoted job its estimate and variation lines (the same
 * kinds an invoice takes). Void lines count for nothing.
 */
export function jobSums(billing: Billing, lines: readonly PricedLine[]): JobSums {
  const kinds = billing === "fixed" ? ["estimate", "variation"] : ["labour", "material"];
  const sums: JobSums = { agreed: 0, draft: 0, unpriced: 0 };
  for (const line of lines) {
    if (!kinds.includes(String(line.kind)) || line.state === "void") continue;
    if (line.unitPrice === null || line.unitPrice === undefined || line.unitPrice === "") {
      sums.unpriced += 1;
      continue;
    }
    const amount = lineAmount(line.quantity, line.unitPrice);
    if (line.state === "draft") sums.draft += amount;
    else sums.agreed += amount;
  }
  return sums;
}

/** Urgent first, the rest as they were: the order of a group in every list of jobs. */
export function urgentFirst<T extends { urgent: boolean }>(rows: readonly T[]): T[] {
  return [...rows.filter((r) => r.urgent), ...rows.filter((r) => !r.urgent)];
}
