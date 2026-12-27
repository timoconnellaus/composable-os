// Something free, taken by a signed-in customer for themselves or a child of theirs (stage 187, ADR
// 2471): a free visit, a free trial pass. An order needs something to pay, so there is none: the
// host asks everything buying it would (its age, who it is for, what it needs, what they agree to),
// uses the Person's one, and gives what a paid line would have, in one batch.
//
// Only what is sold once a person (`onePerPerson`) and costs nothing where they are: anything else
// free could be taken without end. The database's index and trigger refuse a second taken at the
// same moment, by them or by someone who is the same person (`core_same_people`).
import { samePeople } from "../customers/accounts.ts";
import { ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { callerOf } from "../records/transitions.ts";
import { givenBefore, grantItem } from "./grants.ts";
import { type HadOnce, hadOnce, nextFrom, releaseOver } from "./had-once.ts";
import { hostView } from "./moves.ts";
import { enforceBuying, type LineRequest, priceLines } from "./orders.ts";
import { loadOrderCurrency, noOrderCurrency } from "./settings.ts";

/** One of this very thing they were given, with a plan (`grants.also`): that was theirs. */
async function hadThisOne(
  ctx: HandlerContext,
  line: { object: string; recordId: string },
  personId: string,
  every: number | null,
): Promise<HadOnce | null> {
  const item = getObject(line.object);
  const people = samePeople(ctx.db, personId);
  const at = item && (await givenBefore(ctx.db, item, [line.recordId], people)).get(line.recordId);
  if (!at) return null;
  const again = every ? await nextFrom(ctx, at, every) : null;
  return again?.now ? null : { state: "used", personId, again: again?.day ?? null };
}

export async function takeFree(
  ctx: HandlerContext,
  asked: { object: string; id: string; firstDay?: string | undefined },
  who: { personId: string; payerId: string; location: string | null },
): Promise<{ recordId: string; title: string }> {
  const currency = await loadOrderCurrency(ctx.db);
  if (!currency) throw noOrderCurrency();
  const request: LineRequest = { ...asked, quantity: 1 };
  const lines = await priceLines(ctx.db, [request], currency, ctx.now, callerOf(ctx), {
    location: who.location,
    holder: who.personId,
  });
  const line = lines[0];
  if (!line?.once || line.unitPrice !== 0) {
    throw new ValidationError("This isn't free. Buy it instead.", { rule: "not_free" });
  }
  const agreed = await enforceBuying(ctx, lines, {
    placedAs: "customer",
    personId: who.payerId,
    participant: who.personId,
  });
  const every = line.onceEvery ?? null;
  const people = samePeople(ctx.db, who.personId);
  const { had: once, over } = await hadOnce(ctx, people, line.object, every);
  const had = once ?? (await hadThisOne(ctx, line, who.personId, every));
  if (had) {
    const self = who.personId === who.payerId;
    throw new ValidationError(
      had.again
        ? `${self ? "You" : "They"} can have the next one from ${had.again}: it's once every ${every} months.`
        : had.state === "held"
          ? "One is waiting to be paid for. Finish or cancel that first."
          : `${self ? "You've" : "They've"} had theirs already: it's one for each person.`,
      { rule: "once_per_person", reason: had.state, again: had.again },
    );
  }
  releaseOver(ctx, over);
  ctx.write(
    ctx.db.insertInto("core_sellable_once").values({
      id: newId("sellableOnce"),
      person_id: who.personId,
      object_type: line.object,
      record_id: line.recordId,
      order_id: null,
      state: "used",
      created_at: ctx.now,
      updated_at: ctx.now,
    }),
    ...agreed.guards,
  );
  // The pass is the host's to make, as a paid order's is: the caller's own say ended above.
  const recordId = await grantItem(
    hostView(ctx),
    { object: line.object, id: line.recordId, title: line.title, firstDay: line.firstDay },
    { personId: who.personId, email: null, free: true },
  );
  if (!recordId) throw new ValidationError("This gives nothing by itself: ask us for it");
  return { recordId, title: line.title };
}
