// Money owed (stage 160, ADRs 2202 and 2203).
//
//   owing.settings.get / .update   staff read, a human admin changes: the fee for a failed payment
//                                  and when staff are told
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { z } from "zod";
import { defineOperation } from "../operation.ts";
import { saveSetting } from "../orders/settings.ts";
import {
  FAILED_FEE_SETTING,
  failedFeeSchema,
  loadOwingSettings,
  TELL_STAFF_DAYS_SETTING,
  tellStaffDaysSchema,
} from "../owing/settings.ts";

const settingsOut = z.object({
  failedFee: z
    .number()
    .nullable()
    .describe("Added to someone's next payment when one fails, in minor units; null: no fee"),
  tellStaffDays: z
    .number()
    .nullable()
    .describe("Staff are told once money has been owed this many days; null: they are not"),
});

export const owingSettingsGet = defineOperation({
  name: "owing.settings.get",
  description:
    "What happens when a payment fails: the fee added to the next payment, and after how many " +
    "days staff are told. When it stops bookings is person.hold.settings.get. Read-only.",
  input: z.object({}),
  output: settingsOut,
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  handler: (_input, ctx) => loadOwingSettings(ctx.db as Kysely<CoreDatabase>),
});

export const owingSettingsUpdate = defineOperation({
  name: "owing.settings.update",
  description:
    "Set the fee added to someone's next payment when one fails (null for none), and after how " +
    "many days owed staff are told (null for never). A fee is for payments that fail from now " +
    "on. Admins only, and only a human can call it.",
  input: z
    .object({
      failedFee: failedFeeSchema.nullable().optional(),
      tellStaffDays: tellStaffDaysSchema.nullable().optional(),
    })
    .refine((v) => Object.values(v).some((x) => x !== undefined), "Give a setting to change"),
  output: settingsOut,
  permission: "settings:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const now = await loadOwingSettings(ctx.db as Kysely<CoreDatabase>);
    if (input.failedFee !== undefined) {
      ctx.write(saveSetting(ctx, FAILED_FEE_SETTING, input.failedFee));
    }
    if (input.tellStaffDays !== undefined) {
      ctx.write(saveSetting(ctx, TELL_STAFF_DAYS_SETTING, input.tellStaffDays));
    }
    return {
      failedFee: input.failedFee === undefined ? now.failedFee : input.failedFee,
      tellStaffDays: input.tellStaffDays === undefined ? now.tellStaffDays : input.tellStaffDays,
    };
  },
});

export const owingOperations = [owingSettingsGet, owingSettingsUpdate] as const;
