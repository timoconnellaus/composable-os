// The minute cron's quotes step (stage 35 step 6, ADR 0736): sent quotes whose valid-until has
// passed become expired, through `quote.expireDue` as the platform's own system step (SYSTEM_USER,
// origin `system`), so it is gated, audited and in one batch. A minute with nothing due is one
// indexed read outside the pipeline: no operation, no audit row. Accepting is refused past
// valid-until even before the sweep (invoices/quotes.ts).
import type { CrmDb } from "@composable-os/db";
import type { GateFloor } from "../gate.ts";
import { invoke } from "../invoke.ts";
import { SYSTEM_USER } from "../users.ts";
import { businessDays } from "./issue.ts";

export async function runQuotesDue(
  db: CrmDb,
  { floor, clock }: { floor?: GateFloor; clock?: () => Date } = {},
): Promise<{ expired: number }> {
  const at = clock?.() ?? new Date();
  const { today } = await businessDays(db.query, at.toISOString());
  const due = await db.query
    .selectFrom("core_quote")
    .select("id")
    .where("state", "=", "sent")
    .where("valid_until", "<", today)
    .limit(1)
    .executeTakeFirst();
  if (!due) return { expired: 0 };
  const result = (await invoke(
    "quote.expireDue",
    {},
    {
      actor: "automation",
      user: SYSTEM_USER,
      origin: { surface: "system", automationId: "system.quotes" },
      db,
      ...(floor ? { floor } : {}),
      ...(clock ? { clock } : {}),
    },
  )) as { expired: string[] };
  return { expired: result.expired.length };
}
