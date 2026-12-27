// Telling the staff who look after family links (`people:link`) that something about a family needs
// them, or that a parent told them something. A notice for people only, never an AI: it names a
// child, and says nothing a parent wrote.
import type { CoreDatabase } from "@composable-os/db";
import { type Compilable, type Kysely, sql } from "kysely";
import { grantedSql } from "../agreements/accept.ts";
import { notifyStatements } from "../notifications/send.ts";
import type { HandlerContext } from "../operation.ts";

interface FamilyNotice {
  title: string;
  body: string;
  personId: string;
  dedupeKey: string;
}

/** Tells them with the calling batch. */
export async function tellFamilyStaff(ctx: HandlerContext, notice: FamilyNotice): Promise<void> {
  ctx.write(...(await noticeStatements(ctx.db, ctx.now, notice)));
}

/** Tells them now: after a commit, or where there is no batch. */
export async function tellFamilyStaffNow(
  db: Kysely<CoreDatabase>,
  now: string,
  notice: FamilyNotice,
): Promise<void> {
  for (const statement of await noticeStatements(db, now, notice)) {
    await db.executeQuery(statement.compile());
  }
}

async function noticeStatements(
  db: Kysely<CoreDatabase>,
  now: string,
  notice: FamilyNotice,
): Promise<Compilable[]> {
  const { rows } = await sql<{ id: string }>`SELECT id FROM core_user
    WHERE kind = 'human' AND deactivated_at IS NULL AND pack_role IS NULL
      AND (role = 'admin' OR ${grantedSql("people:link")})
    ORDER BY id`.execute(db);
  if (!rows.length) return [];
  const plan = await notifyStatements(
    db,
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
    now,
  );
  return plan.statements;
}
