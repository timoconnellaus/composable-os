// What the offers that apply by themselves take off a list of things on sale (stage 170, ADR 2302),
// for a page that shows prices: the usual one crossed out, the offer's beside it. The offers and what
// is known of the person are read once for the whole list, and each price is weighed by the same
// functions a purchase is (deal.ts, plan-deal.ts), so what is shown is what is charged. Reads only.
import { getObject } from "../fields/index.ts";
import { homeOf } from "../locations/home.ts";
import type { HandlerContext } from "../operation.ts";
import { onSaleAt, priceLines } from "../orders/orders.ts";
import { loadOrderCurrency } from "../orders/settings.ts";
import { callerOf } from "../records/transitions.ts";
import { loadGeneralSettings } from "../settings.ts";
import { type PlanPrice, planPrices, pricesOf } from "../subscriptions/prices.ts";
import { bestByItself, type DealLine, gather } from "./deal.ts";
import { bestOnPlan, takesOffers } from "./plan-deal.ts";

export interface OfferOnSale {
  id: string;
  priceId: string | null;
  title: string;
  usual: number;
  amount: number;
  payments: number | null;
  gift: string | null;
}

export async function offersOnSale(
  ctx: HandlerContext,
  object: string,
  ids: readonly string[],
  personId: string | null,
  /** The home location to price them at (ADR 2283); left out, the person's own. */
  at?: string,
): Promise<OfferOnSale[]> {
  const currency = await loadOrderCurrency(ctx.db);
  const definition = getObject(object);
  if (!currency || !definition?.sellable) return [];
  const offers = await gather(
    ctx.db,
    { personId, holderId: personId, placedAs: personId ? "customer" : "public" },
    undefined,
    ctx.now,
    currency,
    {},
  );
  if (!offers.automatic.length) return [];
  const caller = callerOf(ctx);
  const location = at ?? (await homeOf(ctx.db, personId));
  const items: OfferOnSale[] = [];
  const asLine = async (line: DealLine, priceId: string | null) => {
    const deal = await bestByItself(ctx.db, offers, [line]);
    if (!deal) return;
    items.push({
      id: line.recordId,
      priceId,
      title: deal.title,
      usual: line.total,
      amount: line.total - deal.amount,
      payments: null,
      gift: deal.gift?.words ?? null,
    });
  };
  if (pricesOf(definition)) {
    const zone = (await loadGeneralSettings(ctx.db)).timezone || "UTC";
    for (const id of new Set(ids)) {
      const prices = await planPrices(ctx.db, definition, id, {
        currency,
        buyer: caller,
        onSale: onSaleAt(ctx.now, zone),
        location,
      });
      for (const price of prices) {
        if (!price.every) {
          await asLine(lineOf(object, id, price), price.id);
        } else if (takesOffers(price, price.forSome)) {
          const deal = await bestOnPlan(ctx.db, offers, { object, id }, price);
          if (!deal) continue;
          items.push({
            id,
            priceId: price.id,
            title: deal.title,
            usual: price.amount,
            amount: deal.amount,
            payments: deal.payments,
            gift: deal.gift?.words ?? null,
          });
        }
      }
    }
    return items;
  }
  if (definition.sellable.recurring) return [];
  for (const id of new Set(ids)) {
    // One that cannot be bought now has no price to show an offer on.
    const [line] = await priceLines(
      ctx.db,
      [{ object, id, quantity: 1 }],
      currency,
      ctx.now,
      caller,
      { location },
    ).catch(() => []);
    if (line) await asLine({ ...line, delivery: Boolean(line.delivery) }, null);
  }
  return items;
}

/** A plan paid once, as the order line it is bought as. */
const lineOf = (
  object: string,
  recordId: string,
  price: PlanPrice & { forSome: boolean },
): DealLine => ({
  id: price.id ?? recordId,
  position: 0,
  object,
  recordId,
  quantity: 1,
  unitPrice: price.amount,
  total: price.amount,
  delivery: false,
  plan: price.forSome ? "set" : true,
});
