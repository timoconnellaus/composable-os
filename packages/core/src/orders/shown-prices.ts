// What a list of things on sale costs, for a page that shows prices (stage 183, ADR 2430): what
// everybody pays, what members pay, and what this person would. Each is read as a purchase reads it
// (priceLines), without asking whether it is on sale yet: a price can be shown before it is. Reads
// only, and answers only what the caller may read.
import { getObject } from "../fields/index.ts";
import { homeOf } from "../locations/home.ts";
import { byLocationFields, valuesAt } from "../locations/values.ts";
import type { HandlerContext } from "../operation.ts";
import { viewColumnOf } from "../records/columns.ts";
import { callerOf } from "../records/transitions.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { MembersNow, memberPriceIn } from "./member-price.ts";
import { readable } from "./orders.ts";
import { sellableOf, viewRow } from "./sellable.ts";
import { loadOrderCurrency, toMinorUnits } from "./settings.ts";

export interface ShownPrice {
  id: string;
  /** What everybody pays; null: it has no price yet. */
  price: number | null;
  /** What members pay; null: the same as everybody. */
  member: number | null;
  /** Whether the member price is only for some plans. */
  somePlans: boolean;
  /** What the person asked about pays for one. */
  yours: number | null;
}

export async function shownPrices(
  ctx: HandlerContext,
  objectName: string,
  ids: readonly string[],
  personId: string | null,
  /** The home location to price them at (ADR 2283); left out, the person's own. */
  at?: string,
): Promise<ShownPrice[]> {
  const object = getObject(objectName);
  const sellable = object && sellableOf(object);
  const currency = await loadOrderCurrency(ctx.db);
  // A plan's prices are its own list, and what an order makes (a class) is priced as it is made.
  if (!object || !sellable || sellable.recurring || sellable.moves || !currency) return [];
  const members = new MembersNow(ctx.db, ctx.now);
  const byLocation = byLocationFields(object).length > 0;
  const location = byLocation ? (at ?? (await homeOf(ctx.db, personId))) : null;
  const items: ShownPrice[] = [];
  for (const id of new Set(ids)) {
    if (!(await readable(ctx.db, callerOf(ctx), object, id))) continue;
    const row = await viewRow(ctx.db, visibleSource(orgReader(ctx.db), object), id);
    if (!row) continue;
    const here = byLocation
      ? await valuesAt(ctx.db, { owner: object.name, record: id }, location)
      : {};
    const read = (name: string | undefined) => {
      if (!name) return null;
      if (Object.hasOwn(here, name)) return here[name];
      const field = object.fields.find((f) => f.name === name);
      const column = field ? viewColumnOf(field) : null;
      return column ? (row[column] ?? null) : null;
    };
    const price = toMinorUnits(read(sellable.price), currency);
    const spec = sellable.memberPrice;
    const member = spec ? memberPriceIn(read(spec.price), read(spec.plans), currency) : null;
    const isMember = member !== null && (await members.has(personId, member.plans));
    items.push({
      id,
      price,
      member: member?.amount ?? null,
      somePlans: Boolean(member?.plans.length),
      yours: price !== null && isMember ? member.amount : price,
    });
  }
  return items;
}
