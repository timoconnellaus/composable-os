// Settings that changed on a day a business told its people (stage 188, ADR 2482). A record made
// before that day is judged by what the setting was: what somebody agreed to when they booked is
// what they are held to.
import type { CoreDatabase } from "@composable-os/db";
import { jsonColumn } from "@composable-os/db";
import type { Kysely } from "kysely";

/** A setting that changed on a day, and what it was before. */
export interface RuleChange {
  setting: string;
  was: unknown;
  startsAt: string;
}

/** The settings of an extension that changed on a day, earliest first. */
export async function rulesChanged(
  db: Kysely<CoreDatabase>,
  extension: string,
): Promise<RuleChange[]> {
  const rows = await db
    .selectFrom("core_rule_change")
    .select(["setting", "was", "starts_at"])
    .where("extension_id", "=", extension)
    .where("applied_at", "is not", null)
    .orderBy("starts_at")
    .execute();
  return rows.map((r) => ({
    setting: r.setting,
    was: r.was === null ? null : jsonColumn(r.was),
    startsAt: r.starts_at,
  }));
}

/** What `setting` was for a record made at `made`: null when it has not changed since. */
export function ruleWhenMade(
  changes: readonly RuleChange[],
  setting: string,
  made: string,
): { was: unknown } | null {
  const first = changes.find((c) => c.setting === setting && c.startsAt > made);
  return first ? { was: first.was } : null;
}
