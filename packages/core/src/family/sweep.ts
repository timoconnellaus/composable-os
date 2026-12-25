// The cron's step for families (stage 163, ADRs 2233 and 2234), once an hour: birthdays too old for
// a plan, and 18th birthdays. One read says whether anything is due; nothing runs when nothing is.
// A parent's access does not wait for it: the seam reads the birthday itself.
import type { CrmDb } from "@composable-os/db";
import { sql } from "kysely";
import { invokeByName } from "../invoke.ts";
import type { PlanPriceSweepOptions } from "../subscriptions/moves.ts";
import { SYSTEM_USER } from "../users.ts";

export async function runFamilySweep(
  crm: CrmDb,
  { integrations, floor, events, clock }: PlanPriceSweepOptions = {},
): Promise<{ told: number; ended: number }> {
  const { rows } = await sql<{ due: boolean }>`SELECT
    EXISTS (SELECT 1 FROM core_age_step WHERE state = 'told')
    OR EXISTS (SELECT 1 FROM core_person_birth_date b
      JOIN core_subscription s ON s.holder_person_id = b.person_id
      WHERE s.state IN ('trialing', 'active', 'past_due'))
    OR EXISTS (SELECT 1 FROM core_person_link l
      JOIN core_person_birth_date b ON b.person_id = l.dependant_id
      WHERE l.ended_at IS NULL AND l.kept_at IS NULL) AS due`.execute(crm.query);
  if (!rows[0]?.due) return { told: 0, ended: 0 };
  return (await invokeByName(
    "family.sweep",
    {},
    {
      actor: "automation",
      user: SYSTEM_USER,
      origin: { surface: "system", automationId: "system.family" },
      db: crm,
      ...(integrations ? { integrations } : {}),
      ...(floor ? { floor } : {}),
      ...(events ? { events } : {}),
      ...(clock ? { clock } : {}),
    },
  )) as { told: number; ended: number };
}
