// What a business does when somebody breaks a house rule (stage 180, ADR 2400): its steps, when they
// stop counting, payments while suspended, its set fees, and who may suspend. Each is one row of
// core_settings; none: how it starts.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { z } from "zod";
import { loadSetting } from "../orders/settings.ts";
import { MAX_CHARGE } from "../owing/charges.ts";
import { MAX_PAUSE_DAYS } from "../subscriptions/pause-terms.ts";

/** What becomes of the bookings somebody has in a suspension. */
export const BOOKINGS_CHOICES = ["give_back", "lose", "keep"] as const;
export type BookingsChoice = (typeof BOOKINGS_CHOICES)[number];

export const WARNING_STEPS_SETTING = "warning_steps";
export const warningStepSchema = z
  .object({
    does: z.enum(["warn", "suspend", "end", "ask"]).describe("ask: staff ask an owner"),
    days: z.number().int().min(1).max(MAX_PAUSE_DAYS).nullable().default(null),
    bookings: z.enum(BOOKINGS_CHOICES).default("give_back"),
  })
  .refine((s) => s.does !== "suspend" || s.days !== null, "Say how long a suspension is");
export type WarningStep = z.infer<typeof warningStepSchema>;
export const warningStepsSchema = z.array(warningStepSchema).min(1).max(10);
export const DEFAULT_WARNING_STEPS: readonly WarningStep[] = [
  { does: "warn", days: null, bookings: "give_back" },
  { does: "warn", days: null, bookings: "give_back" },
  { does: "suspend", days: 14, bookings: "give_back" },
];

/** Older than this many months does not count; `"never"`: everything counts for ever. */
export const WARNING_MONTHS_SETTING = "warning_months";
export const warningMonthsSchema = z.union([z.number().int().min(1).max(60), z.literal("never")]);
export const DEFAULT_WARNING_MONTHS = 12;

/** `go`: staff may let payments go on while someone is suspended. Off until a business says so. */
export const WARNING_PAYMENTS_SETTING = "warning_payments";
export const warningPaymentsSchema = z.enum(["stop", "go"]);

export const WARNING_WHO_SETTING = "warning_who";
export const warningWhoSchema = z.enum(["owner", "managers"]);

export const WARNING_FEES_SETTING = "warning_fees";
export const setFeeSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  name: z.string().trim().min(1).max(60),
  amount: z.number().int().min(1).max(MAX_CHARGE).describe("In minor units, tax included"),
  minutes: z
    .number()
    .int()
    .min(1)
    .max(1440)
    .nullable()
    .default(null)
    .describe("The amount is for each so many minutes; null: once"),
});
export type SetFee = z.infer<typeof setFeeSchema>;
export const setFeesSchema = z
  .array(setFeeSchema)
  .max(30)
  .refine((fees) => new Set(fees.map((f) => f.id)).size === fees.length, "Two fees share an id");

export interface WarningSettings {
  steps: WarningStep[];
  /** Null: nothing gets too old. */
  months: number | null;
  payments: "stop" | "go";
  who: "owner" | "managers";
  fees: SetFee[];
}

export async function loadWarningSettings(db: Kysely<CoreDatabase>): Promise<WarningSettings> {
  const [steps, months, payments, who, fees] = await Promise.all([
    loadSetting(db, WARNING_STEPS_SETTING, warningStepsSchema),
    loadSetting(db, WARNING_MONTHS_SETTING, warningMonthsSchema),
    loadSetting(db, WARNING_PAYMENTS_SETTING, warningPaymentsSchema),
    loadSetting(db, WARNING_WHO_SETTING, warningWhoSchema),
    loadSetting(db, WARNING_FEES_SETTING, setFeesSchema),
  ]);
  return {
    steps: steps ?? [...DEFAULT_WARNING_STEPS],
    months: months === "never" ? null : (months ?? DEFAULT_WARNING_MONTHS),
    payments: payments ?? "stop",
    who: who ?? "owner",
    fees: fees ?? [],
  };
}

/** The step for the `nth` time: past the last one, the last one again. */
export const stepFor = (steps: readonly WarningStep[], nth: number): WarningStep =>
  (steps[Math.min(nth, steps.length) - 1] ?? steps.at(-1)) as WarningStep;

/** What a fee comes to: once, or for every part of its minutes begun. */
export const feeAmount = (fee: SetFee, minutes: number | undefined): number =>
  fee.minutes === null
    ? fee.amount
    : fee.amount * Math.ceil((minutes ?? fee.minutes) / fee.minutes);
