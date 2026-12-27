// Pauses that have not started yet (stage 162, ADR 2221), as what a subscription grants sees them: a
// membership pays for nothing on the days it will be paused, though it runs until then.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";

/** The planned pause behind each of these granted records, by `object:record`. */
export async function pausesPlanned(
  db: Kysely<CoreDatabase>,
  records: readonly { object_type: string; record_id: string }[],
): Promise<Map<string, { from: string; until: string }>> {
  const out = new Map<string, { from: string; until: string }>();
  if (!records.length) return out;
  const rows = await db
    .selectFrom("core_subscription_grant as g")
    .innerJoin("core_subscription_change as c", "c.subscription_id", "g.subscription_id")
    .select(["g.object_type", "g.record_id", "c.pause_from", "c.pause_until", "c.expires_at"])
    .where("c.kind", "=", "pause")
    .where("c.state", "=", "requested")
    .where("c.pause_from", "is not", null)
    .where(
      "g.record_id",
      "in",
      records.map((r) => r.record_id),
    )
    .execute();
  for (const row of rows) {
    if (!row.pause_from || !row.pause_until || Date.parse(row.expires_at) <= Date.now()) continue;
    out.set(`${row.object_type}:${row.record_id}`, {
      from: row.pause_from,
      until: row.pause_until,
    });
  }
  return out;
}
