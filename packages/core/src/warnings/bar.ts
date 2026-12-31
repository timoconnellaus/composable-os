// "Can't join again" (stage 180, ADR 2402): while it stands, a plan or a pass is refused to them,
// and to staff buying it for them. It is on the warning that ended their membership, so taking that
// back lifts it, as `warning.letBack` does.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { ForbiddenError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import { notifyStatements } from "../notifications/send.ts";
import type { HandlerContext } from "../operation.ts";
import { callerOf } from "../records/transitions.ts";

export const BARRED_RULE = "cant_join_again";

/** The warning that keeps this Person from joining again, or null. */
export async function barOf(db: Kysely<CoreDatabase>, personId: string): Promise<string | null> {
  const row = await db
    .selectFrom("core_warning")
    .select("id")
    .where("person_id", "=", personId)
    .where("barred", "=", true)
    .where("let_back_at", "is", null)
    .where("taken_back_at", "is", null)
    .executeTakeFirst();
  return row?.id ?? null;
}

/** Whether buying `name` is joining: a plan, or something that holds uses (a pass). */
function joins(name: string): boolean {
  const sellable = getObject(name)?.sellable;
  if (!sellable) return false;
  if (sellable.recurring) return true;
  return sellable.grants ? Boolean(getObject(sellable.grants.object)?.allowance) : false;
}

/**
 * Refuses a plan or a pass to somebody who can't join again. A visitor who typed their address is
 * not refused, because that would say something about whoever has it: owners are told, once a day.
 */
export async function enforceMayJoin(
  ctx: HandlerContext,
  objects: readonly string[],
  personId: string | null,
  { visitor }: { visitor: boolean },
): Promise<void> {
  if (!personId || !objects.some(joins)) return;
  const warning = await barOf(ctx.db, personId);
  if (!warning) return;
  if (visitor) {
    const plan = await notifyStatements(
      ctx.db,
      {
        to: [{ role: "admin" }],
        type: "system.message",
        title: "Someone who can't join again is buying a membership",
        body: "They weren't signed in, so they weren't stopped. Open their page to decide.",
        link: { kind: "record", object: "person", id: personId },
        dedupeKey: `warning.barred:${warning}:${ctx.now.slice(0, 10)}`,
        source: { actor: "system" },
      },
      ctx.now,
    );
    ctx.write(...plan.statements);
    return;
  }
  throw new ForbiddenError(
    callerOf(ctx).kind === "customer"
      ? "You can't join again for now. Message us if you'd like to talk about it."
      : "They can't join again. An owner can let them back from their page.",
    { rule: BARRED_RULE },
  );
}
