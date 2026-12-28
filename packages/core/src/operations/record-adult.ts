// The adult's place with a child's (stage 167, ADR 2271), beside the record code that makes and
// changes both: ages/adults.ts decides, this writes, in the child's own batch.

import { adultGoesWith, placeForAdult, releaseAdult } from "../ages/adults.ts";
import { enforceAdultEntry } from "../agreements/enforce.ts";
import { enforceContactEntry } from "../care/enforce.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { enforceNeedsEntry } from "../needs/enforce.ts";
import { asHostChange, type HandlerContext } from "../operation.ts";
import type { Mover, TransitionOutcome } from "../records/transitions.ts";
import { createRecord } from "./record-create.ts";
import { loadRecord } from "./record-shape.ts";
import { updateRecord } from "./record-update.ts";

type Values = Record<string, unknown>;

const codeFor = (ctx: HandlerContext, object: ObjectDefinition, by: Mover, asks?: Mover) => ({
  create: async (values: Values, seamSet: ReadonlySet<string>) => {
    // The host's own records are not asked what somebody needs first, nor for whom to call or
    // agreements; this adult
    // has not been asked yet. A hold and a health answer stop any booking, the host's too.
    if (by === "host") {
      await enforceNeedsEntry(ctx, object, null, values, "customer", { written: values });
      // With `asks`, the engine asks for whom to call and the agreements as it makes it.
      if (!asks) {
        await enforceContactEntry(ctx, object, null, values, "customer", false);
        await enforceAdultEntry(
          ctx,
          object,
          String(values[object.agesOf?.person as string]),
          values,
        );
      }
    }
    return createRecord(ctx, object, values, { by, asks, seamSet });
  },
  // Used only to give back a place the host made for an adult (releaseAdult). Whoever cancels the
  // child's may have no say over the adult's own records (the child, their other parent).
  update: (id: string, values: Values) =>
    updateRecord(asHostChange(ctx, { object: object.name, id }), object, id, values, { by }),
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
  paid?: { values: Values; made: (id: string) => void },
): Promise<void> {
  if (!object.agesOf?.adult?.as) return;
  const code = codeFor(ctx, object, by);
  if (adult) {
    const id = await placeForAdult(ctx, object, after, adult, code, paid?.values);
    paid?.made(id);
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
 * class called off, an order expiring) move each record themselves, but for a place given away before
 * the start (ADR 2331): the clock leaves the adult's to the child's.
 */
export async function adultWithChange(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  before: Values,
  after: Values,
  outcome: TransitionOutcome,
  by: Mover,
  /** The host's move on somebody's own yes to a place that came free (ADR 2250). */
  asks?: Mover,
): Promise<void> {
  const spec = object.agesOf?.adult;
  if (!spec?.as) return;
  if (by === "host" && !asks) {
    const to = outcome.moved?.id;
    const given = object.states?.after?.some((rule) => rule.minutesBefore && rule.to === to);
    if (!to || !given || !before[spec.with]) return;
    const from = before[object.states?.field as string];
    await adultGoesWith(
      ctx,
      object,
      id,
      before,
      { from: typeof from === "string" ? from : null, to },
      codeFor(ctx, object, by),
    );
    return;
  }
  const code = codeFor(ctx, object, by, asks);
  const was = before[spec.with] ?? null;
  const left = outcome.moved !== null && !spec.states.includes(outcome.moved.id);
  if (was !== null && (left || was !== (after[spec.with] ?? null))) {
    await releaseAdult(ctx, object, id, before, code);
  }
  if (outcome.placeFor) await placeForAdult(ctx, object, after, outcome.placeFor, code);
}
