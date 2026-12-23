// `access.mine` (stage 79 step 12, ADR 1001): what the signed-in person may do, as the host decides
// it, for a screen to offer exactly that and nothing that would be refused (U3). A screen asks
// about the pack tools it would offer (the builder's draft and import) and about records it shows
// (may it add one; which of these it may change; which it may publish). The answer is the
// pipeline's own check for a person's call (`personMayCall`), and for a pack role that makes or
// changes records itself, the stored records it may change (`changeableWhere`): never a rule of
// the screen's. Every pack role reaches it (`PACK_ROLE_CORE_READS`): its answer is the account's.
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { z } from "zod";
import { aiOff } from "../ai/switch.ts";
import { resolveExtensionOperation } from "../extensions/tools.ts";
import { getObject } from "../fields/index.ts";
import { type AnyOperation, defineOperation } from "../operation.ts";
import { changeableWhere } from "../pack-role-writes.ts";
import { loadStaffRights, personMayCall, roleWritesFor } from "../pack-roles.ts";
import { recordCreate, recordUpdate } from "./record.ts";
import { recordPublish } from "./record-versions.ts";

const id = z.string().min(1).max(64);

export const accessMine = defineOperation({
  name: "access.mine",
  description:
    "What the signed-in person may do, for a screen to offer only that: which of the named pack " +
    "tools (`x.<pack>.<tool>`) they may call, and for each named object whether they may add a " +
    "record and which of the given records they may change and publish. Decided as their own " +
    "calls would be. Also whether AI is on for this deployment. Empty for anyone but a person on the staff. Read-only.",
  input: z.object({
    operations: z
      .array(z.string().regex(/^x\.[a-z][a-z0-9]*\.[A-Za-z0-9]+$/))
      .max(50)
      .default([]),
    records: z
      .array(z.object({ object: z.string().min(1).max(81), ids: z.array(id).max(200).default([]) }))
      .max(10)
      .default([]),
  }),
  output: z.object({
    operations: z.array(z.string()),
    /** Whether AI is on here (ADR 1800): a screen offers no AI drafting without it. */
    ai: z.boolean(),
    records: z.array(
      z.object({
        object: z.string(),
        create: z.boolean(),
        change: z.array(z.string()),
        publish: z.array(z.string()),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { expose: false },
  async handler(input, ctx) {
    if (ctx.actor !== "human" || ctx.principal.kind !== "staff") {
      return { operations: [], ai: false, records: [] };
    }
    const rights = await loadStaffRights(ctx.db, ctx.user.id);
    const operations: string[] = [];
    for (const name of new Set(input.operations)) {
      const op = await resolveExtensionOperation(ctx.db as Kysely<CoreDatabase>, name);
      if (op && personMayCall(op, ctx.user, rights)) operations.push(name);
    }
    const records = [];
    for (const { object, ids } of input.records) {
      const definition = getObject(object);
      if (!definition) {
        records.push({ object, create: false, change: [], publish: [] });
        continue;
      }
      const create = personMayCall(recordCreate as AnyOperation, ctx.user, rights, {
        object,
        values: {},
      });
      const writes = roleWritesFor(rights, recordUpdate as AnyOperation, ctx.user.id);
      let change: string[] = [];
      if (writes && Object.hasOwn(writes.writes, object)) {
        // A role that changes some records itself (ADR 1001): those the host would let it.
        const where = changeableWhere(writes, object, "a");
        if (where && ids.length) {
          const { rows } = await sql<{ id: string }>`
            SELECT a.id FROM ${sql.table(definition.source)} AS a
            WHERE a.id IN (${sql.join(ids.map((i) => sql`${i}`))}) AND ${where}
          `.execute(ctx.db);
          change = rows.map((r) => r.id);
        }
      } else if (personMayCall(recordUpdate as AnyOperation, ctx.user, rights, { object })) {
        change = [...new Set(ids)];
      }
      const publish =
        definition.publishable &&
        personMayCall(recordPublish as AnyOperation, ctx.user, rights, { object, id: ids[0] ?? "" })
          ? change
          : [];
      records.push({ object, create, change, publish });
    }
    return { operations, ai: !aiOff(ctx.aiEnv ?? {}), records };
  },
});

export const accessMineOperations = [accessMine] as const;
