// When money owed stops bookings (ADRs 2060 and 2202): what the business set. A file of its own,
// so that what is owed (owed.ts) and the hold it makes (person-stops/computed.ts) both read it.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { z } from "zod";
import { loadSetting } from "../orders/settings.ts";

/** How many days money may be owed before it stops bookings (0: at once); no row: never. */
export const OWING_DAYS_SETTING = "person_stop_owing_days";
export const owingDaysSchema = z.number().int().min(0).max(365);
/** Whether the children of whoever owes it are held too; no row: they are not. */
export const OWING_CHILDREN_SETTING = "person_stop_owing_children";
/** Whether it stops them getting in as well as booking; no row: it does not. */
export const OWING_ENTRY_SETTING = "person_stop_owing_entry";

export interface OwingHold {
  owingDays: number | null;
  owingChildren: boolean;
  owingEntry: boolean;
}

export async function loadOwingHold(db: Kysely<CoreDatabase>): Promise<OwingHold> {
  const [days, children, entry] = await Promise.all([
    loadSetting(db, OWING_DAYS_SETTING, owingDaysSchema),
    loadSetting(db, OWING_CHILDREN_SETTING, z.boolean()),
    loadSetting(db, OWING_ENTRY_SETTING, z.boolean()),
  ]);
  return { owingDays: days, owingChildren: children ?? false, owingEntry: entry ?? false };
}
