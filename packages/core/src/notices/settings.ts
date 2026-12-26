// What a business set about telling people of a new price (stage 188, ADR 2481). Raising the price
// of people who have already joined is off until a person turns it on: the law on it differs from
// place to place, and the settings page says to ask a lawyer first.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { z } from "zod";
import { loadSetting } from "../orders/settings.ts";

/** Days between telling someone their price goes up and the first day it does; no row: 30. */
export const NOTICE_DAYS_SETTING = "notice_price_days";
export const DEFAULT_NOTICE_DAYS = 30;
/** From a week, so nobody is told the day before, to a year. */
export const noticeDaysSchema = z.number().int().min(7).max(365);

/** Days after being told that someone can leave with no fee; no row: 14. */
export const LEAVE_DAYS_SETTING = "notice_leave_days";
export const DEFAULT_LEAVE_DAYS = 14;
export const leaveDaysSchema = z.number().int().min(0).max(365);

/** People in a contract keep their price until it ends; no row: they do. */
export const SKIP_CONTRACTS_SETTING = "notice_skip_contracts";
/** Whether a new price can go to people who have already joined; no row: it cannot. */
export const RISE_ON_SETTING = "notice_price_on";

export interface NoticeSettings {
  noticeDays: number;
  leaveDays: number;
  skipContracts: boolean;
  riseOn: boolean;
}

export async function loadNoticeSettings(db: Kysely<CoreDatabase>): Promise<NoticeSettings> {
  const [noticeDays, leaveDays, skipContracts, riseOn] = await Promise.all([
    loadSetting(db, NOTICE_DAYS_SETTING, noticeDaysSchema),
    loadSetting(db, LEAVE_DAYS_SETTING, leaveDaysSchema),
    loadSetting(db, SKIP_CONTRACTS_SETTING, z.boolean()),
    loadSetting(db, RISE_ON_SETTING, z.boolean()),
  ]);
  return {
    noticeDays: noticeDays ?? DEFAULT_NOTICE_DAYS,
    leaveDays: leaveDays ?? DEFAULT_LEAVE_DAYS,
    skipContracts: skipContracts ?? true,
    riseOn: riseOn ?? false,
  };
}
