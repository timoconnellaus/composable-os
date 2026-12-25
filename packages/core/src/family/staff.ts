// Telling the staff who look after family links (`people:link`) that something about a family needs
// them, or that a parent told them something. A notice for people only, never an AI: it names a
// child, and says nothing a parent wrote.
import { sql } from "kysely";
import { grantedSql } from "../agreements/accept.ts";
import { notifyStatements } from "../notifications/send.ts";
import type { HandlerContext } from "../operation.ts";

export async function tellFamilyStaff(
  ctx: HandlerContext,
  notice: { title: string; body: string; personId: string; dedupeKey: string },
): Promise<void> {
  const { rows } = await sql<{ id: string }>`SELECT id FROM core_user
    WHERE kind = 'human' AND deactivated_at IS NULL AND pack_role IS NULL
      AND (role = 'admin' OR ${grantedSql("people:link")})
    ORDER BY id`.execute(ctx.db);
  if (!rows.length) return;
  const plan = await notifyStatements(
    ctx.db,
    {
      to: rows.map((row) => ({ userId: row.id })),
      type: "system.message",
      title: notice.title.slice(0, 200),
      body: notice.body,
      link: { kind: "record", object: "person", id: notice.personId },
      dedupeKey: notice.dedupeKey,
      humanOnly: true,
      source: { actor: "system" },
    },
    ctx.now,
  );
  ctx.write(...plan.statements);
}
