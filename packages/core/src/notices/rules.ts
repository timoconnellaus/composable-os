// A booking rule that changes on a day (stage 188, ADR 2482): the setting is written on that day by
// the host, and a record made before it is still judged by the value it was made under. What
// somebody agreed to when they booked is what they are held to (records/rule-changes.ts).
//
// Only a pack's setting that says itself in words (`says`: "free cancel time") can change this way:
// it is a number the business states, and the notice states it.
import type { CoreDatabase } from "@composable-os/db";
import { jsonColumn } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { ValidationError } from "../errors.ts";
import { newId } from "../ids.ts";
import { type HandlerContext, recordHostChange } from "../operation.ts";
import { extensionSettingValues } from "../records/windows.ts";
import { rowUserId } from "../users.ts";

type Db = Kysely<CoreDatabase>;

export interface ChangeableRule {
  extension: string;
  setting: string;
  /** "free cancel time". */
  name: string;
  as: "minutes" | "days";
  value: number;
  min: number;
  max: number;
}

/** The rules a notice can change, with what each is now. */
export async function changeableRules(db: Db): Promise<ChangeableRule[]> {
  const rows = await db
    .selectFrom("core_extensions")
    .select(["id", sql<unknown>`manifest -> 'settings'`.as("settings")])
    .where("status", "=", "active")
    .orderBy("id")
    .execute();
  const out: ChangeableRule[] = [];
  for (const row of rows) {
    if (row.settings == null) continue;
    const declared = jsonColumn<
      Record<
        string,
        { type: string; says?: { name: string; as: string }; min?: number; max?: number }
      >
    >(row.settings);
    const said = Object.entries(declared).filter(([, s]) => s.says && s.type === "number");
    if (!said.length) continue;
    const values = await extensionSettingValues(db, row.id);
    for (const [setting, s] of said) {
      const as = s.says?.as;
      if (as !== "minutes" && as !== "days") continue;
      out.push({
        extension: row.id,
        setting,
        name: s.says?.name ?? setting,
        as,
        value: Number(values[setting] ?? 0),
        min: s.min ?? 0,
        max: s.max ?? 10_080,
      });
    }
  }
  return out;
}

/** Refuses a rule that is not there, or a value it cannot take. */
export async function requireRule(
  db: Db,
  input: { extension: string; setting: string; value: number },
): Promise<ChangeableRule> {
  const rule = (await changeableRules(db)).find(
    (r) => r.extension === input.extension && r.setting === input.setting,
  );
  if (!rule) throw new ValidationError("That rule can't be changed here.", { field: "rule" });
  if (input.value < rule.min || input.value > rule.max) {
    throw new ValidationError(`Pick a value from ${rule.min} to ${rule.max}.`, { field: "rule" });
  }
  if (input.value === rule.value) {
    throw new ValidationError("That is what the rule is now. Pick a new value.", {
      field: "rule",
      rule: "same_rule",
    });
  }
  return rule;
}

export function planRule(
  ctx: HandlerContext,
  noticeId: string,
  rule: ChangeableRule,
  value: number,
  startsAt: string,
): void {
  ctx.write(
    ctx.db.insertInto("core_rule_change").values({
      id: newId("ruleChange"),
      notice_id: noticeId,
      extension_id: rule.extension,
      setting: rule.setting,
      was: JSON.stringify(rule.value),
      value: JSON.stringify(value),
      starts_at: startsAt,
      created_at: ctx.now,
    }),
  );
}

/** Writes the rules whose day has come. */
export async function applyRules(ctx: HandlerContext): Promise<number> {
  const due = await ctx.db
    .selectFrom("core_rule_change")
    .selectAll()
    .where("applied_at", "is", null)
    .where("stopped_at", "is", null)
    .where("starts_at", "<=", ctx.now)
    .orderBy("starts_at")
    .limit(20)
    .execute();
  const values = new Map<string, Record<string, unknown>>();
  for (const change of due) {
    const now =
      values.get(change.extension_id) ??
      (await extensionSettingValues(ctx.db, change.extension_id));
    const next = { ...now, [change.setting]: jsonColumn(change.value) };
    values.set(change.extension_id, next);
    ctx.write(
      sql`INSERT INTO core_extension_settings (extension_id, value, updated_at, updated_by)
        VALUES (${change.extension_id}, jsonb_build_object(${change.setting}::text, ${change.value}::jsonb),
          ${ctx.now}, ${rowUserId(ctx.user)})
        ON CONFLICT (extension_id) DO UPDATE
        SET value = core_extension_settings.value || excluded.value, updated_at = excluded.updated_at,
          updated_by = excluded.updated_by`.compile(ctx.db),
      ctx.db
        .updateTable("core_rule_change")
        .set({ applied_at: ctx.now, was: JSON.stringify(now[change.setting] ?? null) })
        .where("id", "=", change.id)
        .where("applied_at", "is", null),
    );
    recordHostChange(ctx, {
      object: "extension",
      id: change.extension_id,
      action: "update",
      before: { settings: { [change.setting]: now[change.setting] ?? null } },
      after: { settings: { [change.setting]: jsonColumn(change.value) } },
    });
  }
  return due.length;
}
