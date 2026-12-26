// The cron's hourly step for memberships the business ends (stage 180, ADR 2402). One read says
// whether any day has come; its operation runs, and is written to the audit log, only when one has.
import type { CoreDatabase, CrmDb } from "@composable-os/db";
import type { Kysely } from "kysely";
import { invokeByName } from "../invoke.ts";
import { endingsDue } from "../operations/warning-back.ts";
import type { PlanPriceSweepOptions } from "../subscriptions/moves.ts";
import { SYSTEM_USER } from "../users.ts";

export async function runWarningSweep(
  crm: CrmDb,
  { integrations, floor, events, clock }: PlanPriceSweepOptions = {},
): Promise<{ ended: number; waiting: number }> {
  const now = (clock?.() ?? new Date()).toISOString();
  const due = await endingsDue(crm.query as Kysely<CoreDatabase>, now)
    .select("id")
    .limit(1)
    .executeTakeFirst();
  if (!due) return { ended: 0, waiting: 0 };
  return (await invokeByName(
    "warning.sweep",
    {},
    {
      actor: "automation",
      user: SYSTEM_USER,
      origin: { surface: "system", automationId: "system.warnings" },
      db: crm,
      ...(integrations ? { integrations } : {}),
      ...(floor ? { floor } : {}),
      ...(events ? { events } : {}),
      ...(clock ? { clock } : {}),
    },
  )) as { ended: number; waiting: number };
}
