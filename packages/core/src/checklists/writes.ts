// What a record write does to its checklist run (ADR 0650, the review of PR #298), called by every
// path that writes a record (operations/record.ts: create, update, its batch forms and imports, the
// Trash and restore, a series' changes):
// - **ending a record that has started** (moving it out of its live states, or to the Trash) is
//   whoever oversees its checklist's (ADR 0861: the declaration's `oversees` holders; without it, a
//   rosterer's where a pack declares who rosters, as moving its times is, ADR 0627): otherwise the
//   person on a shift could cancel it to make its checklist disappear;
// - the run of a record ended after its window opened is **marked** with who ended it: someone who
//   oversees it (or the host) closes it as cancelled, anyone else as missed; a record coming back to
//   a live state clears the mark.

import { ForbiddenError } from "../errors.ts";
import { listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import type { Mover } from "../records/transitions.ts";
import { actingAccount, mayRoster, rosteringDeclared } from "../staffing/rosterers.ts";
import { checklistTemplateFields, endedStatement, holdersCarryChecklist } from "./index.ts";
import { assertOversees, oversees, overseesOf } from "./overseers.ts";

const liveIn = (object: ObjectDefinition, values: Record<string, unknown> | null) => {
  const def = object.checklists;
  const field = object.states?.field;
  if (!def || !values || !field) return false;
  return def.live.includes(String(values[field] ?? ""));
};

const startedBy = (object: ObjectDefinition, values: Record<string, unknown>, now: string) => {
  const at = Date.parse(String(values[object.checklists?.opens ?? ""] ?? ""));
  return Number.isFinite(at) && at <= Date.parse(now);
};

/**
 * A record of an object declaring `checklists` leaves its live states (`after` null: to the
 * Trash): refused for a caller who does not roster once it has started (where a pack declares who
 * rosters), and its open, opened run marked with who ended it. Coming back clears the mark.
 */
export async function checklistRecordWritten(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
  by: Mover | undefined,
): Promise<void> {
  if (!object.checklists || before === null) return;
  const was = liveIn(object, before);
  const is = after !== null && liveIn(object, after);
  if (!was && is) {
    // Back on (restored, or moved back to a live state): the run is no longer ended.
    ctx.write(endedStatement(object.name, id, null, 0));
    return;
  }
  if (!was || is || !startedBy(object, before, ctx.now)) return;
  // Moved on to a state its checklist must be done for (ADR 0861): the engine let it through only
  // with the run done (or no checklist at all), so nothing disappears and nothing is ended. The
  // record's person marks it done once its run is.
  const field = object.states?.field;
  const into = after && field ? String(after[field] ?? "") : "";
  if (object.checklists.requiredFor?.includes(into)) return;
  const host = by === "host";
  if (!host) {
    // An AI never ends a started shift: only a person who rosters (ADR 0650).
    if (ctx.actor !== "human" && ctx.actor !== "extension") {
      throw new ForbiddenError(
        `Cancelling or removing a ${object.label.toLowerCase()} that has started is a person's to do.`,
        { rule: "person_applies" },
      );
    }
    await assertOversees(
      ctx,
      [object.name],
      `cancel or remove a ${object.label.toLowerCase()} that has started`,
    );
  }
  const now = Math.floor(Date.parse(ctx.now) / 1000);
  const rosters =
    host ||
    (overseesOf(object.name) !== null
      ? await oversees(ctx, [object.name])
      : (await rosteringDeclared(ctx.db)) && (await mayRoster(ctx)));
  ctx.write(
    endedStatement(object.name, id, { at: ctx.now, by: rosters ? actingAccount(ctx) : null }, now),
  );
}

/** A record of an object declaring `checklists` restored from the Trash: its run is not ended. */
export function checklistRecordRestored(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
): void {
  if (object.checklists) ctx.write(endedStatement(object.name, id, null, 0));
}

/** The objects whose `checklists` declaration reads its checklist from a field of `holder`. */
export function checklistDeclarersOf(holder: string): string[] {
  return listObjects()
    .filter((o) => {
      const def = o.checklists;
      return def && (def.template.via ? def.template.viaObject === holder : o.name === holder);
    })
    .map((o) => o.name);
}

/**
 * A holder of a checklist (a duty naming one) put in the Trash, restored or removed by a caller:
 * whoever oversees the checklists it gives (ADR 0861; a rosterer's where a pack declares who
 * rosters, the review of PR #298), since its records would otherwise get no run and nothing would
 * ever be missed. The host's own writes are not refused.
 */
export async function assertChecklistHolderMove(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  what: "put in the Trash" | "restore",
  by: Mover | undefined,
): Promise<void> {
  if (by === "host" || !checklistTemplateFields(object).length) return;
  if (!(await holdersCarryChecklist(ctx.db, object.name, [id]))) return;
  // An AI's is applied only through an approval, which a rosterer gives (approvals.ts).
  if (ctx.actor !== "human" && ctx.actor !== "extension" && !ctx.approval) {
    throw new ForbiddenError(
      `Putting a ${object.label.toLowerCase()} that carries a checklist in the Trash, or back, is a person's to do.`,
      { rule: "person_applies" },
    );
  }
  await assertOversees(
    ctx,
    checklistDeclarersOf(object.name),
    `${what} a ${object.label.toLowerCase()} that carries a checklist`,
  );
}
