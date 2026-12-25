// The business's two choices about ages (stage 144, ADR 2041), Settings → Ages and families:
//
// - `age_join_from`: the youngest who may join, a whole number of years; no row: any age. It is the
//   youngest age of everything that gives none of its own.
// - `age_signing`: under this age a parent or guardian agrees first, 16 or 18; no row: 18. The
//   database reads it too (`core_signing_age`, migration 2240), so a business's agreements triggers
//   and the host never disagree about who is a child.
import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import type { Kysely } from "kysely";
import { z } from "zod";
import type { HandlerContext } from "../operation.ts";

export const JOIN_FROM_SETTING = "age_join_from";
export const SIGNING_AGE_SETTING = "age_signing";
export const DEFAULT_SIGNING_AGE = 18;

export const joinFromSchema = z
  .number()
  .int()
  .min(1)
  .max(99)
  .nullable()
  .describe("The youngest who may join, in years; null for any age");
export const signingAgeSchema = z
  .union([z.literal(16), z.literal(18)])
  .describe("Under this age a parent or guardian agrees first: 16 or 18");

export interface AgeSettings {
  joinFrom: number | null;
  signingAge: 16 | 18;
}

export async function loadAgeSettings(db: Kysely<CoreDatabase>): Promise<AgeSettings> {
  const rows = await db
    .selectFrom("core_settings")
    .select(["key", "value"])
    .where("key", "in", [JOIN_FROM_SETTING, SIGNING_AGE_SETTING])
    .execute();
  const read = (key: string) => {
    const row = rows.find((r) => r.key === key);
    return row ? jsonColumn<unknown>(row.value) : null;
  };
  const joinFrom = joinFromSchema.safeParse(read(JOIN_FROM_SETTING));
  return {
    joinFrom: joinFrom.success ? joinFrom.data : null,
    // As the database reads it: 16 only when it is exactly that.
    signingAge: read(SIGNING_AGE_SETTING) === 16 ? 16 : DEFAULT_SIGNING_AGE,
  };
}

/** Queues what changed of the two settings and records the change. */
export function queueAgeSettings(
  ctx: Pick<HandlerContext, "db" | "write" | "now" | "user" | "recordChange">,
  before: AgeSettings,
  after: AgeSettings,
): void {
  const put = (key: string, value: number | null) =>
    value === null
      ? ctx.db.deleteFrom("core_settings").where("key", "=", key)
      : ctx.db
          .insertInto("core_settings")
          .values({
            key,
            value: JSON.stringify(value),
            updated_at: ctx.now,
            updated_by: ctx.user.id,
          })
          .onConflict((oc) =>
            oc.column("key").doUpdateSet({
              value: JSON.stringify(value),
              updated_at: ctx.now,
              updated_by: ctx.user.id,
            }),
          );
  const changed: [string, number | null, number | null][] = [
    [JOIN_FROM_SETTING, before.joinFrom, after.joinFrom],
    [SIGNING_AGE_SETTING, before.signingAge, after.signingAge],
  ];
  for (const [key, was, is] of changed) {
    if (was === is) continue;
    ctx.write(put(key, is));
    ctx.recordChange({
      object: "settings",
      id: key,
      action: "update",
      before: { value: was },
      after: { value: is },
    });
  }
}
