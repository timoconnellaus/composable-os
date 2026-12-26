// What a business does about a payment that fails (stage 160, ADR 2202), beside how long money may
// be owed before it stops bookings (person-stops/computed.ts). No fee and nobody told until a
// human admin says so: a business already running keeps what it had.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { z } from "zod";
import { loadSetting } from "../orders/settings.ts";

/** The fee added to the next payment when one fails, in minor units; no row: none. */
export const FAILED_FEE_SETTING = "owing_failed_fee";
/** At most 100.00 of a two-decimal currency: a slip of the finger is not a fee. */
export const failedFeeSchema = z.number().int().min(1).max(10_000);

/** Staff are told once money has been owed this many days; no row: they are not. */
export const TELL_STAFF_DAYS_SETTING = "owing_tell_staff_days";
export const tellStaffDaysSchema = z.number().int().min(1).max(365);

export interface OwingSettings {
  failedFee: number | null;
  tellStaffDays: number | null;
}

export async function loadOwingSettings(db: Kysely<CoreDatabase>): Promise<OwingSettings> {
  const [failedFee, tellStaffDays] = await Promise.all([
    loadSetting(db, FAILED_FEE_SETTING, failedFeeSchema),
    loadSetting(db, TELL_STAFF_DAYS_SETTING, tellStaffDaysSchema),
  ]);
  return { failedFee, tellStaffDays };
}
