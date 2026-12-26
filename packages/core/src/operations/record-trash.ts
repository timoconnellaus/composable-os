import { CompiledQuery } from "kysely";
import { assertSpenderDeletable, holderTrash } from "../allowance/records.ts";
import { assertNoLiveClaim } from "../capacity/claimants.ts";
import { assertNoConfirmedClaims } from "../capacity/records.ts";
import { assertChecklistHolderMove, checklistRecordWritten } from "../checklists/writes.ts";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { fieldStorage, objectTableOf } from "../extensions/schema.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { deleteMemberFilesOf } from "../photos/store.ts";
import { assertNotInUse } from "../records/document-rules.ts";
import { assertMayChangeGatedStages } from "../records/host-facts.ts";
import { queueStillInState } from "../records/still-in-state.ts";
import { assertTrashLeavesState } from "../records/trash-states.ts";
import { guardStatement } from "../recurring/bookkeeping.ts";
import { claimedOn, seriesChanged } from "../recurring/index.ts";
import { assertHolderTrashable, staffedReleased } from "../staffing/index.ts";
import { assertNothingCountedAs } from "../stock/counted-as.ts";
import { assertPrivateWriter, isPrivateRecord } from "../visibility/index.ts";
import { loadRecord, snapshot } from "./record-shape.ts";

/**
 * A follower back from the Trash (ADR 0841): its parent may have moved while it was there, into a
 * state that moves it (an event cancelled). It never comes back live onto that, so the restore is
 * refused naming the parent's state; and a parent that moves before the restore commits fails it
 * (the `unmoved` guard of migration 0670, as a create judged against `create.closed`). A parent's
 * move committed first, the restore is refused; a restore committed first, the parent's move reads
 * it, or fails on the guard against a follower left behind.
 */
export async function assertFollowerRestorable(
  ctx: HandlerContext,
  object: ObjectDefinition,
  stored: Record<string, unknown> | undefined,
): Promise<void> {
  const f = object.states?.follows;
  if (!f || !object.states || !stored) return;
  const relColumn = fieldStorage(object.name, f.relation)?.column;
  const stateColumn = fieldStorage(object.name, object.states.field)?.column;
  const parentId = relColumn ? stored[relColumn] : undefined;
  const to = object.fields.find((x) => x.name === f.relation)?.options?.to;
  const parent = to ? getObject(to) : undefined;
  if (typeof parentId !== "string" || !parentId || !parent?.states) return;
  const state = stateColumn ? stored[stateColumn] : undefined;
  const row = await loadRecord(ctx, parent, parentId);
  const parentState = row?.values[parent.states.field];
  if (
    row &&
    typeof parentState === "string" &&
    Object.hasOwn(f.when, parentState) &&
    typeof state === "string" &&
    f.from.includes(state) &&
    f.when[parentState] !== state
  ) {
    throw new ConflictError(
      `Its ${parent.label.toLowerCase()} is ${parentState} now, so this ${object.label.toLowerCase()} cannot come back from the Trash`,
      { rule: "follows", reason: "parent_moved", object: parent.name, state: parentState },
    );
  }
  const history = await ctx.db
    .selectFrom("core_transition_history")
    .select((eb) => eb.fn.countAll<number>().as("n"))
    .where("object_type", "=", parent.name)
    .where("record_id", "=", parentId)
    .executeTakeFirst();
  ctx.write(guardStatement("unmoved", parent.name, parentId, Number(history?.n ?? 0)));
  // And a move of the parent that committed between its read above and that count.
  if (row) queueStillInState(ctx, parent, parentId, parentState);
}

/** Moves a record to Trash as the host (a series' record no longer in its rule, ADR 0500). */
export async function trashRecordAsHost(ctx: HandlerContext, object: ObjectDefinition, id: string) {
  const before = await loadRecord(ctx, object, id);
  if (!before) return;
  // Never a record with places held or taken on it, nor a claimant holding one: refused here, and
  // at commit by the guards (a booking made after this read fails the batch).
  if ((await claimedOn(ctx, object, id)) > 0) {
    throw new ConflictError(`${object.label} has places taken and cannot be removed`, {
      rule: "capacity",
      object: object.name,
      record: id,
    });
  }
  await assertNoLiveClaim(ctx, object, id);
  if (object.capacity) ctx.write(guardStatement("claimed", object.name, id, 0));
  if (object.claims) ctx.write(guardStatement("claimant", object.name, id, 0));
  // A shift in the Trash claims nobody's time (its trigger drops the claim, ADR 0621).
  await staffedReleased(ctx, object, id);
  await checklistRecordWritten(ctx, object, id, before.values, null, "host");
  const table = objectTableOf(object.name) as string;
  ctx.write(
    CompiledQuery.raw(`UPDATE ${table} SET deleted_at = ?, deleted_by = ? WHERE id = ?`, [
      ctx.now,
      ctx.user.id,
      id,
    ]),
    CompiledQuery.raw("DELETE FROM core_search_docs WHERE object_type = ? AND record_id = ?", [
      object.name,
      id,
    ]),
  );
  ctx.recordChange({ object: object.name, id, action: "delete", before: snapshot(before) });
}

/** Whether a holder record was granted by a paid order line or a subscription (ADRs 0435, 0510). */
async function grantedBy(ctx: HandlerContext, object: string, id: string): Promise<boolean> {
  const [order, subscription] = await Promise.all([
    ctx.db
      .selectFrom("core_order_grant")
      .select("record_id")
      .where("object_type", "=", object)
      .where("record_id", "=", id)
      .executeTakeFirst(),
    ctx.db
      .selectFrom("core_subscription_grant")
      .select("record_id")
      .where("object_type", "=", object)
      .where("record_id", "=", id)
      .executeTakeFirst(),
  ]);
  return Boolean(order ?? subscription);
}

/**
 * A holder's Trash rule (ADR 0513): a holder that can be spent (its state is live) cannot go to
 * the Trash, and neither can a granted one that has not reached a final state (a membership its
 * subscription still moves, a pass not void): void or end it first. Its grant, not the Trash,
 * decides what it gives. `restoring`: a granted holder in the Trash that is not final (put there
 * before this rule) is not restored, since its grant may no longer give what it held.
 */
export async function assertHolderTrashRule(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  state: unknown,
  restoring: boolean,
): Promise<void> {
  const def = object.allowance;
  if (def?.kind !== "holder" || !object.states) return;
  const finals = new Set(object.states.moves.filter((m) => m.final).map((m) => m.to));
  const final = typeof state === "string" && finals.has(state);
  const live = typeof state === "string" && (def.live ?? []).includes(state);
  const granted = !final && (await grantedBy(ctx, object.name, id));
  if (!restoring && (live || granted)) {
    throw new ValidationError(
      `${object.label} can still be spent or is kept by what granted it: void or end it before deleting it`,
      { rule: "allowance", reason: "holder_live", object: object.name, record: id },
    );
  }
  if (restoring && granted) {
    throw new ValidationError(
      `${object.label} was granted and is not ended or void: what granted it decides its state, so it is not restored`,
      { rule: "allowance", reason: "holder_granted", object: object.name, record: id },
    );
  }
}

/**
 * Moves a record of an extension object to Trash, with every rule `record.delete` holds: what
 * staff call, and what a customer's `my.delete` runs once the seam has found the record theirs.
 */
export async function trashRecord(ctx: HandlerContext, object: ObjectDefinition, id: string) {
  const before = await loadRecord(ctx, object, id);
  if (!before) throw new NotFoundError(object.name, id);
  // A private record is its customer's to remove (ADR 2030), or who looks after them's (ADR 2320).
  await assertPrivateWriter(ctx, object, before.values);
  assertMayChangeGatedStages(ctx, object, undefined);
  // Places people have paid for keep their record out of Trash (ADR 0431), and so does a use
  // a spender holds (ADR 0493).
  await assertNoConfirmedClaims(ctx, object, id);
  // Nor a record something sold is counted as (ADR 1930).
  await assertNothingCountedAs(ctx, object, id);
  await assertSpenderDeletable(ctx, object, id);
  // A holder that can be spent, or that its grant still moves, is voided or ended first.
  if (object.states) {
    await assertHolderTrashRule(ctx, object, id, before.values[object.states.field], false);
  }
  // A claimant holding a place gives it back by moving out of its state, not by Trash.
  await assertNoLiveClaim(ctx, object, id);
  // A series in Trash makes nothing more; its future records go as an ended series' do.
  await seriesChanged(ctx, object, id, before.values, before.values, { trashed: true });
  // The read above gives the message; this makes it hold at commit (a claim made meanwhile).
  if (object.claims) ctx.write(guardStatement("claimant", object.name, id, 0));
  // A shift in the Trash claims nobody's time (its trigger drops the claim, ADR 0621); a coach
  // profile on shifts not yet ended is not trashed while it still names their person.
  await staffedReleased(ctx, object, id);
  await checklistRecordWritten(ctx, object, id, before.values, null, undefined);
  await assertChecklistHolderMove(ctx, object, id, "put in the Trash", undefined);
  await assertHolderTrashable(ctx, object, id);
  // Not while a live record's document names it by a ref that refuses the delete (ADR 1340).
  await assertNotInUse(ctx, object, id);
  // A state only tools or the host leave is left by the Trash only by those hands (ADR 0863),
  // after the rules above so each keeps its own words; so is a record another holds (an item its
  // open faults hold), and the Trash is tied to the state it was judged in.
  await assertTrashLeavesState(
    ctx,
    object,
    id,
    object.states ? before.values[object.states.field] : undefined,
  );
  const table = objectTableOf(object.name) as string;
  ctx.write(
    CompiledQuery.raw(`UPDATE ${table} SET deleted_at = ?, deleted_by = ? WHERE id = ?`, [
      ctx.now,
      ctx.user.id,
      id,
    ]),
    CompiledQuery.raw("DELETE FROM core_search_docs WHERE object_type = ? AND record_id = ?", [
      object.name,
      id,
    ]),
    // A holder in the Trash cannot be spent: its terms follow the record (ADR 0493).
    ...(await holderTrash(ctx, object, id)),
  );
  // Nobody restores a private record, so its files go at once, not a day later (ADR 2320).
  if (isPrivateRecord(object, before.values)) deleteMemberFilesOf(ctx, object, id);
  ctx.recordChange({
    object: object.name,
    id,
    action: "delete",
    before: snapshot(before),
  });
}
