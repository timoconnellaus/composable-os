// The adult's place with a child's (stage 167, ADR 2271), beside the record code that makes and
// changes both: ages/adults.ts decides, this writes, in the child's own batch.
import { placeForAdult, releaseAdult } from "../ages/adults.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import type { Mover, TransitionOutcome } from "../records/transitions.ts";
import { createRecord } from "./record-create.ts";
import { loadRecord } from "./record-shape.ts";
import { updateRecord } from "./record-update.ts";

type Values = Record<string, unknown>;

const codeFor = (ctx: HandlerContext, object: ObjectDefinition, by: Mover) => ({
  create: (values: Values, seamSet: ReadonlySet<string>) =>
    createRecord(ctx, object, values, { by, seamSet }),
  update: (id: string, values: Values) => updateRecord(ctx, object, id, values, { by }),
});

/**
 * After a child's new record: the adult's made with it where they need a place, and for a child
 * moved from another time, the adult's place there given back when nobody needs it now.
 */
export async function adultWithNew(
  ctx: HandlerContext,
  object: ObjectDefinition,
  after: Values,
  adult: string | null,
  by: Mover,
  onAdult?: (id: string) => void,
): Promise<void> {
  if (!object.agesOf?.adult?.as) return;
  const code = codeFor(ctx, object, by);
  if (adult) {
    const id = await placeForAdult(ctx, object, after, adult, code);
    onAdult?.(id);
    return;
  }
  const moved =
    object.allowance?.kind === "spender" ? object.allowance.movedFrom?.field : undefined;
  const from = moved ? after[moved] : null;
  if (typeof from !== "string" || !from) return;
  const old = await loadRecord(ctx, object, from);
  if (old) await releaseAdult(ctx, object, from, old.values, code);
}

/**
 * After a change to a child's record: the adult's place is made where a new adult needs one, and
 * the one before gives theirs back when no child is with them any more. The host's own moves (a
 * class called off, an order expiring) move each record themselves.
 */
export async function adultWithChange(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  before: Values,
  after: Values,
  outcome: TransitionOutcome,
  by: Mover,
): Promise<void> {
  const spec = object.agesOf?.adult;
  if (!spec?.as || by === "host") return;
  const code = codeFor(ctx, object, by);
  const was = before[spec.with] ?? null;
  const left = outcome.moved !== null && !spec.states.includes(outcome.moved.id);
  if (was !== null && (left || was !== (after[spec.with] ?? null))) {
    await releaseAdult(ctx, object, id, before, code);
  }
  if (outcome.placeFor) await placeForAdult(ctx, object, after, outcome.placeFor, code);
}
