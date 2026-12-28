// A plan paid once, upfront (stage 151, ADR 2113): an ordinary order line that names its price
// (`price_id`) and how long it lasts. Paid, it gives what a subscription to the plan gives (the
// plan's `recurring.grants`), from the moment it is paid until its length is over, and ends by
// itself; refunded in full, it ends at once. There is no subscription: nothing renews, and nothing
// is charged again.
//
//   paid                  the order's period is that time (finance earns it over the period), and
//                         the granted record is made by the host, active, for whoever the order is for,
//                         with `core_order_grant.ends_at` saying when it stops
//   its length is over    the plan price sweep moves the record to the plan's ended state. The record's
//                         own `until` already stopped it being spent at that moment
//   refunded in full      grants.ts moves it there in the refund's batch
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition, RecurringGrantDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { createRecord, updateRecord } from "../operations/record.ts";
import { viewColumnOf } from "../records/columns.ts";
import { loadGeneralSettings } from "../settings.ts";
import { addLocalLength } from "../subscriptions/terms.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { giveAlso, grantFieldValue, readGrantItem } from "./grants.ts";
import { viewRow } from "./sellable.ts";

/** What a line of a plan paid upfront says of how long it gives. */
interface UpfrontLine {
  id: string;
  object_type: string;
  record_id: string;
  price_id: string | null;
  lasts_unit: "weeks" | "months";
  lasts: number;
}

/** The lines of an order that are plans paid once, upfront. */
export async function upfrontLines(
  db: Kysely<CoreDatabase>,
  orderId: string,
): Promise<UpfrontLine[]> {
  const rows = await db
    .selectFrom("core_order_line")
    .select(["id", "object_type", "record_id", "price_id", "lasts_unit", "lasts"])
    .where("order_id", "=", orderId)
    .where("price_id", "is not", null)
    .execute();
  return rows.flatMap((r) =>
    r.lasts_unit && r.lasts
      ? [{ ...r, lasts_unit: r.lasts_unit, lasts: Number(r.lasts) } as UpfrontLine]
      : [],
  );
}

/** When what a line paid at `now` gives is over: its length in the business's calendar. */
async function endOf(ctx: HandlerContext, line: UpfrontLine): Promise<string> {
  const zone = (await loadGeneralSettings(ctx.db)).timezone || "UTC";
  return addLocalLength(ctx.now, { unit: line.lasts_unit, count: line.lasts }, null, zone);
}

/**
 * The time an order of plans paid upfront covers, for the write that makes it paid: from now to
 * the last end of its lines. Null for any other order.
 */
export async function upfrontPeriod(
  ctx: HandlerContext,
  orderId: string,
): Promise<{ period_start: string; period_end: string } | null> {
  const ends = await Promise.all(
    (await upfrontLines(ctx.db, orderId)).map((line) => endOf(ctx, line)),
  );
  const last = ends.sort().at(-1);
  return last ? { period_start: ctx.now, period_end: last } : null;
}

/** The plan's grant declaration whose granted object is `object`, for its ended state. */
export function planGrantFor(object: string): RecurringGrantDefinition | undefined {
  for (const candidate of listObjects()) {
    const grants = candidate.sellable?.recurring?.grants;
    if (grants?.object === object) return grants;
  }
  return undefined;
}

/** The objects the installed plans grant: what a plan paid upfront gave is ended only among these. */
export function grantedObjects(): string[] {
  const names = listObjects().flatMap((o) => o.sellable?.recurring?.grants?.object ?? []);
  return [...new Set(names)].filter((name) => getObject(name));
}

/** Makes what each plan paid upfront on a just-paid order gives, as the host, in its batch. */
export async function grantUpfront(
  ctx: HandlerContext,
  orderId: string,
  who: { payer: string | null; holder: string | null },
): Promise<void> {
  for (const line of await upfrontLines(ctx.db, orderId)) {
    const plan = getObject(line.object_type);
    const grants = plan?.sellable?.recurring?.grants;
    const granted = grants ? getObject(grants.object) : undefined;
    // A plan that gives nothing of its own still opens what an access source names it for
    // (subscriptions/access.ts reads the order).
    if (!plan || !grants || !granted?.states) continue;
    const until = await endOf(ctx, line);
    const planRow = await readGrantItem(ctx, plan, line.record_id);
    const from = (source: string): unknown => {
      if (source === "item") return line.record_id;
      if (source.startsWith("item.")) return grantFieldValue(plan, planRow, source.slice(5));
      // There is no subscription: the order says who paid and who it is for.
      if (source === "subscription.holder") return who.holder;
      if (source === "subscription.payer") return who.payer;
      return null;
    };
    const values: Record<string, unknown> = {
      ...Object.fromEntries(Object.entries(grants.set).map(([field, s]) => [field, from(s)])),
      [granted.states.field]: grants.states.active,
      ...(grants.from ? { [grants.from]: ctx.now } : {}),
      ...(grants.until ? { [grants.until]: until } : {}),
    };
    const id = await createRecord(ctx, granted, values, { by: "host", checkReferences: false });
    ctx.write(
      ctx.db.insertInto("core_order_grant").values({
        object_type: granted.name,
        record_id: id,
        order_id: orderId,
        line_id: line.id,
        code: null,
        created_at: ctx.now,
        ends_at: until,
      }),
    );
    await giveAlso(ctx, plan, planRow, who.holder);
  }
}

/** The values that end a record a plan granted: its ended state, and until now if that is sooner. */
export function endedValues(
  object: ObjectDefinition,
  grants: RecurringGrantDefinition,
  row: Record<string, unknown>,
  now: string,
): Record<string, unknown> | null {
  const { states } = object;
  const field = states ? object.fields.find((f) => f.name === states.field) : undefined;
  const column = field ? viewColumnOf(field) : null;
  if (!states || !column || row[column] === grants.states.ended) return null;
  const untilField = grants.until ? object.fields.find((f) => f.name === grants.until) : undefined;
  const untilColumn = untilField ? viewColumnOf(untilField) : null;
  const until = untilColumn ? row[untilColumn] : null;
  const sooner = typeof until !== "string" || !until || Date.parse(until) > Date.parse(now);
  return {
    [states.field]: grants.states.ended,
    ...(grants.until && sooner ? { [grants.until]: now } : {}),
  };
}

/** The most one tick ends. */
export const UPFRONT_ENDS_A_TICK = 20;

/**
 * Ends what plans paid upfront gave, once their length is over, in the calling batch. What an
 * extension not installed now gave is left out, so it never holds up the rest: it is looked at
 * again once its extension is back.
 */
export async function endUpfront(ctx: HandlerContext): Promise<{ ended: number }> {
  const objects = grantedObjects();
  if (!objects.length) return { ended: 0 };
  const due = await ctx.db
    .selectFrom("core_order_grant")
    .select(["object_type", "record_id"])
    .where("object_type", "in", objects)
    .where("ends_at", "is not", null)
    .where("ends_at", "<=", ctx.now)
    .orderBy("ends_at")
    .limit(UPFRONT_ENDS_A_TICK)
    .execute();
  let ended = 0;
  for (const grant of due) {
    const object = getObject(grant.object_type);
    if (!object) continue;
    const grants = planGrantFor(grant.object_type);
    const row = await viewRow(ctx.db, visibleSource(orgReader(ctx.db), object), grant.record_id);
    const change = grants && row ? endedValues(object, grants, row, ctx.now) : null;
    if (change) await updateRecord(ctx, object, grant.record_id, change, { by: "host" });
    ctx.write(
      ctx.db
        .updateTable("core_order_grant")
        .set({ ends_at: null })
        .where("object_type", "=", grant.object_type)
        .where("record_id", "=", grant.record_id),
    );
    ended += 1;
  }
  return { ended };
}
