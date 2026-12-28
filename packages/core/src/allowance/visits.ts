// Someone let in at a door, and the pass whose days begin at the first visit (stage 182, ADR 2420).
// A visit with a booking begins it through the booking's own state; this is for the visit with none.
import { listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { hostView } from "../orders/moves.ts";
import { type Candidate, holderOf, startHolder, theirHolders } from "./records.ts";

const starting = () => listObjects().filter((o) => holderOf(o)?.starts);

const theirs = async (ctx: HandlerContext, personId: string): Promise<Candidate[]> => {
  const objects: ObjectDefinition[] = starting();
  return objects.length ? theirHolders(ctx, objects, personId) : [];
};

/** Whether they hold a pass that only staff can start, and have not. */
export async function waitsForStaff(ctx: HandlerContext, personId: string): Promise<boolean> {
  return (await theirs(ctx, personId)).some(
    (c) =>
      c.waiting?.mode === "staff" &&
      !c.terms.trashed &&
      (!c.terms.validUntil || c.terms.validUntil > ctx.now),
  );
}

/**
 * Begins the pass that let them in with nothing booked, when no plan or started pass of theirs
 * did: the one that must start soonest. The host's own change, whoever pressed: their own phone or the
 * tablet may write no pass.
 */
export async function startAtDoor(call: HandlerContext, personId: string): Promise<void> {
  const ctx = hostView(call);
  const live = (await theirs(ctx, personId)).filter(
    (c) =>
      c.terms.live &&
      !c.terms.trashed &&
      (!c.terms.validUntil || c.terms.validUntil > ctx.now) &&
      (!c.terms.validFrom || c.terms.validFrom <= ctx.now),
  );
  if (live.some((c) => !c.waiting)) return;
  const other = await ctx.db
    .selectFrom("core_allowance")
    .select("record_id")
    .where("person_id", "=", personId)
    .where("live", "=", true as never)
    .where("trashed", "=", false as never)
    .where((eb) => eb.or([eb("valid_until", "is", null), eb("valid_until", ">", ctx.now)]))
    .where(
      "object_type",
      "not in",
      starting()
        .map((o) => o.name)
        .concat(""),
    )
    .where("per", "!=", "total")
    .limit(1)
    .executeTakeFirst();
  if (other) return;
  const end = (c: Candidate) => c.terms.validUntil ?? "~";
  const [first] = live.sort((a, b) => (end(a) < end(b) ? -1 : 1));
  if (first) await startHolder(ctx, first, ctx.now);
}
