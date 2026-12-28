// Orders (stage 25, ADR 0427): the host's own code for starting an order and for every change to
// one. An order is priced here, from the records being bought, and moved here, through the
// transition engine. The order.* operations and the payment code call these functions; nothing
// else writes core_order.
//
// What a caller can and cannot decide:
//   - a caller names records and quantities, and whether to pay in full or by deposit;
//   - the host reads every price, the deposit and the balance's due date from the records, and
//     works out the total. No function here takes an amount from a caller for a new order;
//   - money off is an adjustment (ADR 0690): the total is what is owed after the adjustments,
//     priced through the seam (`priceLines`, then `applyAdjustments`), never sent by a caller;
//   - a move to `paid`, `part_paid`, `expired` or `refunded` is a `host` move (fields/order.ts):
//     only platform code passes `by: "host"`, and no operation takes the mover from its input.

import { type CoreDatabase, type CoreOrderTable, flag } from "@composable-os/db";
import type { AgeRule } from "@composable-os/sdk";
import { formatMinor } from "@composable-os/sdk/display";
import { type Kysely, type Selectable, sql } from "kysely";
import { enforceAgesPurchase } from "../ages/enforce.ts";
import {
  enforcePurchase,
  type GuestAcceptance,
  guestMinorNotice,
  pointsOfObjects,
} from "../agreements/enforce.ts";
import { enforceContactPurchase } from "../care/enforce.ts";
import {
  CODE_NOT_VALID,
  type CodeOutcome,
  type Deal,
  type DealBuyer,
  workOutDeal,
} from "../discounts/deal.ts";
import { holdDealUse } from "../discounts/uses.ts";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { enforceSignedPurchase } from "../family/signed.ts";
import { getObject } from "../fields/index.ts";
import { creditNoteObject, invoiceObject } from "../fields/invoice.ts";
import { type OrderState, orderObject } from "../fields/order.ts";
import type { FieldDefinition, ObjectDefinition } from "../fields/types.ts";
import type { Guesses } from "../guesses.ts";
import type { HeldThing } from "../health/checks.ts";
import { enforceHealthPurchase } from "../health/purchase.ts";
import { newId } from "../ids.ts";
import { mulDivHalfUp } from "../invoices/tax.ts";
import { homeOf } from "../locations/home.ts";
import { byLocationFields, valuesAt } from "../locations/values.ts";
import { enforceNeedsPurchase } from "../needs/enforce.ts";
import { type HandlerContext, recordHostChange } from "../operation.ts";
import { enforceHoldPurchase } from "../person-stops/enforce.ts";
import type { Principal } from "../principals.ts";
import { viewColumnOf } from "../records/columns.ts";
import { applyTransition } from "../records/lifecycle.ts";
import { callerOf, type Mover } from "../records/transitions.ts";
import { extensionSettingValues, pathReader } from "../records/windows.ts";
import { loadGeneralSettings } from "../settings.ts";
import { FEE_LINE, feesFor, type Joiner } from "../subscriptions/fees.ts";
import { type LeaveTerms, leaveTermsOf } from "../subscriptions/leaving-terms.ts";
import { type PauseTerms, pauseTermsOf } from "../subscriptions/pause-terms.ts";
import {
  choosePrice,
  type PlanPrice,
  type PriceInterval,
  type PriceLength,
  planLine,
  priceItem,
} from "../subscriptions/prices.ts";
import { type PayDay, payDayOf } from "../subscriptions/terms.ts";
import { addLocalDays, localDateStart, localDay, parseLocalDate } from "../time/local.ts";
import {
  type AnyRow,
  buyableSource,
  orgReader,
  type VisibleSource,
  visibleSource,
} from "../visibility/index.ts";
import { enforceMayJoin } from "../warnings/bar.ts";
import { enforceWhoPurchase, listIn } from "../who-can/enforce.ts";
import { type Adjusted, type AdjustmentShare, applyAdjustments } from "./adjustments.ts";
import { enforceAdultPurchase } from "./adults.ts";
import { GIFT_LINE, SAID_MOST } from "./gifts.ts";
import {
  applyGoodsRules,
  type DeliveryFacts,
  type DeliveryRequest,
  type GoodsFacts,
  type GoodsOutcome,
  goodsFactsOf,
  type QuoteProblem,
} from "./goods.ts";
import { onceEveryOf } from "./had-once.ts";
import { claimOrderPlaces } from "./holds.ts";
import { MembersNow, memberPriceIn } from "./member-price.ts";
import { holdOncePerPerson } from "./once.ts";
import { askedOf, bookPeople, type LinePerson, type NamedPerson, withPeople } from "./people.ts";
import {
  GRANTS_PER_ORDER_CEILING,
  lineLimit,
  type Sellable,
  sellableOf,
  sellableProblems,
  viewRow,
} from "./sellable.ts";
import {
  currencyDecimals,
  loadOrderCurrency,
  loadOrderExpiryMinutes,
  noOrderCurrency,
  toMinorUnits,
} from "./settings.ts";
import { upfrontPeriod } from "./upfront.ts";

export type OrderRow = Selectable<CoreOrderTable>;

/** The most lines one order may have. */
export const ORDER_MAX_LINES = 50;
/** The most of one record an order line may ask for. A sellable's `maxPerOrder` narrows it. */
export const ORDER_MAX_QUANTITY = 1000;
/** How long a guest's link shows an order after it closes (paid, cancelled, expired, refunded). */
export const ORDER_ACCESS_DAYS_AFTER_CLOSE = 30;

const CLOSED: ReadonlySet<OrderState> = new Set(["paid", "cancelled", "expired", "refunded"]);

const order = (): ObjectDefinition => getObject("order") ?? orderObject;

/** An order as the audit log and the transition engine see it: registry field names. */
export function orderSnapshot(row: OrderRow): Record<string, unknown> {
  return {
    personId: row.person_id,
    forPersonId: row.for_person_id,
    email: row.email,
    state: row.state,
    currency: row.currency,
    total: row.total,
    paid: row.paid,
    balance: row.total - row.paid - row.credited,
    refunded: row.refunded,
    pay: row.pay,
    deposit: row.deposit,
    balanceDueAt: row.balance_due_at,
    expiresAt: row.expires_at,
    placedAs: row.placed_as,
    paidAt: row.paid_at,
    cancelledAt: row.cancelled_at,
    refundedAt: row.refunded_at,
    taxAmount: row.tax_amount,
    taxRefunded: row.tax_refunded,
    taxCountry: row.tax_country,
    discount: row.discount,
    // An invoice's order (ADR 0731): its move hook keeps the invoice's state in step.
    invoiceId: row.invoice_id,
    credited: row.credited,
  };
}

/** What is still owed on an order: its total, less what was paid and what credit notes took off. */
export function owedOn(row: Pick<OrderRow, "total" | "paid" | "credited">): number {
  return row.total - row.paid - row.credited;
}

/**
 * The order as platform code is about to change it: the table's row, read org-wide. Never
 * returned to a caller: operations answer with what the seam shows (operations/order.ts).
 */
export async function loadOrderRow(db: Kysely<CoreDatabase>, id: string): Promise<OrderRow> {
  const row = await db.selectFrom("core_order").selectAll().where("id", "=", id).executeTakeFirst();
  if (!row) throw new NotFoundError("order", id);
  return row;
}

// --- Pricing -----------------------------------------------------------------------------------

/** One line a caller asks for. There is no price here, and nowhere to put one. */
export interface LineRequest {
  object: string;
  id: string;
  quantity: number;
  /**
   * A plan's price (stage 151, ADR 2110): on an order, one paid once, upfront; when a subscription
   * is priced, the one it is on. Left out, the plan's only one that fits.
   */
  priceId?: string | undefined;
  /** What the buyer says one costs, of a thing they pay what they like for (ADR 2432). */
  amount?: number | undefined;
  /** What they give on top to the thing's cause (ADR 2432). */
  gift?: number | undefined;
  /** Who each one is for, of a thing booked by name (ADR 2433), as `peopleOf` checked them. */
  who?: readonly LinePerson[] | undefined;
  /** The first day of what it grants, as its buyer picked it (`YYYY-MM-DD`, ADR 2420). */
  firstDay?: string | undefined;
}

/** A line as a caller asks for it, before the host has said who each one is for. */
export interface AskedLine extends Omit<LineRequest, "who"> {
  people?: readonly NamedPerson[] | undefined;
}

export interface PricedLine {
  id: string;
  position: number;
  object: string;
  recordId: string;
  title: string;
  quantity: number;
  unitPrice: number;
  /** Who each of its units is for, in order (ADR 2433). */
  people?: readonly LinePerson[];
  /** What the line costs before adjustments: `unitPrice * quantity`. */
  total: number;
  /** The line's share of the order's adjustments (ADR 0690); it costs `total - discount`. */
  discount: number;
  /** Deposit for one unit and when the balance is due, when the record offers a deposit. */
  deposit: { amount: number; balanceDueAt: string } | null;
  /** A plan's period and trial (ADR 0485): only when priced as a plan. */
  recurring?: { interval: PriceInterval; count: number; trialDays: number | null };
  /** The plan's price chosen (ADR 2110), and the day everybody pays, when there is one. */
  price?: PlanPrice;
  payDay?: PayDay | null;
  /** What leaving takes for whoever joins now (ADR 2210), and how many days ahead one may start. */
  leaveTerms?: LeaveTerms | null;
  /** What pausing takes, for whoever joins now; null: the plan's rules as they are (stage 162). */
  pauseTerms?: PauseTerms | null;
  startWithin?: number;
  /** A plan paid once, upfront (ADR 2113): how long the line gives it for. */
  upfront?: { priceId: string; lasts: PriceLength };
  /** The first day of what it grants, when its buyer picked one (ADR 2420). */
  firstDay?: string;
  /** Sold once per Person (ADR 0512): the record's `onePerPerson` field is on. */
  once?: boolean;
  /** They may have another after so many months (ADR 2471); null: once for good. */
  onceEvery?: number | null;
  /** At what members pay (ADR 2430). */
  member?: boolean;
  /** Costs nothing, and may (ADR 2431). */
  free?: boolean;
  /** Goods (ADR 0682): where the record is sold. */
  goods?: GoodsFacts;
  /** A delivery option (ADR 0682): its kind, free over, countries and whether it is offered. */
  delivery?: DeliveryFacts;
  /**
   * An invoice's line only (ADR 0731): the tax the host worked out on the document for it (ADR
   * 0732), kept on the order's line. Every other line's tax is the provider's, at checkout.
   */
  taxAmount?: number;
}

/** Why a line cannot be bought. A caller outside the org sees the rule, not the record. */
export type LineRule =
  | "not_for_sale"
  | "no_price"
  | "currency"
  | "duplicate_line"
  | "deposit_not_offered"
  | "sale_window"
  | "max_per_order"
  | "amount_not_asked"
  | "amount_least"
  | "amount_most"
  | "gift_not_asked"
  | "first_day";

function refuseLine(rule: LineRule, line: number, message: string, extra?: object): never {
  throw new ValidationError(message, { rule, line, ...extra });
}

const column = (field: FieldDefinition | undefined) => (field ? viewColumnOf(field) : null);

/**
 * A date or datetime field's value as a moment: a datetime as it is; a date from the first instant
 * of that day (`start`) or through its last (`end`) in `timeZone`, the business's (General
 * settings), across a change of clocks. Null when empty. A sale window's ends, and the moment a
 * balance falls due (a date's last instant).
 */
export function windowMoment(
  value: unknown,
  end: "start" | "end",
  timeZone: string,
): string | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = parseLocalDate(value);
    if (!date) return null;
    const at =
      end === "start"
        ? localDateStart(date, timeZone)
        : localDateStart(addLocalDays(date, 1), timeZone) - 1;
    return new Date(at).toISOString();
  }
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}

/** Whether a sale window's two ends let something be sold at `now`, in the business's time zone. */
export const onSaleAt =
  (now: string, timeZone: string) =>
  (from: unknown, until: unknown): boolean => {
    const opens = windowMoment(from, "start", timeZone);
    const closes = windowMoment(until, "end", timeZone);
    return !((opens && now < opens) || (closes && now > closes));
  };

/**
 * Reads what `lines` cost, from the records, as the host. Refuses a record that is not for sale
 * (its object is not sellable, or it does not exist or is in the Trash: one answer for all
 * three), one with no price, one priced in another currency, one outside its sale window and a
 * quantity over the record's most per order (ADR 0435). A customer or the public buys only what
 * they may read (ADR 0438): a record the seam does not show `buyer` gets the same answer.
 */
/**
 * Whether `principal` may buy the record: read it through the seam as their own or as the
 * public. Not what they read only through their own records (ADR 0439): a ticket type of an
 * event that is no longer on sale stays readable to its holder and cannot be bought.
 */
export async function readable(
  db: Kysely<CoreDatabase>,
  principal: Principal,
  object: ObjectDefinition,
  id: string,
): Promise<boolean> {
  let source: VisibleSource<AnyRow, string>;
  try {
    source = buyableSource({ principal }, object);
  } catch {
    return false;
  }
  return Boolean(await db.selectFrom(source).select("id").where("id", "=", id).executeTakeFirst());
}

export async function priceLines(
  db: Kysely<CoreDatabase>,
  lines: readonly LineRequest[],
  currency: string,
  now: string = new Date().toISOString(),
  buyer?: Principal,
  /**
   * `plans`: price recurring plans (subscription.start, ADR 0485) instead of things to buy;
   * `change`: for a running subscription, which never changes to a price that moves by itself.
   */
  options: {
    plans?: boolean | "change";
    /**
     * Where prices are read (ADR 2283): the location named, else the home of the Person who will
     * hold what is bought, else the signed-in buyer's. Asked only when a price differs somewhere.
     */
    location?: string | null | undefined;
    holder?: string | null | undefined;
    /**
     * Who pays what members pay (ADR 2430): the Person who will hold it, when the host knows it is
     * them. Null for a visitor, whoever their address matches.
     */
    member?: string | null | undefined;
  } = {},
): Promise<PricedLine[]> {
  // The host's own read, org-wide: a guest cannot see a ticket type through the seam, and the
  // price is the host's to read whoever is buying.
  const reader = orgReader(db);
  const seen = new Set<string>();
  const priced: PricedLine[] = [];
  const gifts: { recordId: string; title: string; amount: number }[] = [];
  /** Units on the lines so far whose objects grant something. */
  let granting = 0;
  const members = new MembersNow(db, now);
  let at: Promise<string | null> | undefined;
  const pricedAt = () => {
    at ??= options.location
      ? Promise.resolve(options.location)
      : homeOf(db, options.holder ?? (buyer?.kind === "customer" ? buyer.personId : null));
    return at;
  };
  /** The business's time zone, read once when a line has a sale window or a deposit. */
  let zone: string | undefined;
  const businessZone = async () => {
    zone ??= (await loadGeneralSettings(db)).timezone;
    return zone;
  };
  for (const [index, line] of lines.entries()) {
    const key = `${line.object}\u0000${line.id}`;
    if (seen.has(key)) {
      refuseLine("duplicate_line", index, "The same item is on the order twice: use a quantity");
    }
    seen.add(key);
    const object = getObject(line.object);
    const sellable: Sellable | undefined = object ? sellableOf(object) : undefined;
    if (!object || !sellable || sellableProblems(sellable, object).length) {
      refuseLine("not_for_sale", index, "This cannot be bought");
    }
    // A record an order moves (ADR 0560) is made with its order (order.startHeld), never put on
    // another: a second order would pay for one held place twice.
    if (sellable.moves) {
      refuseLine("not_for_sale", index, "This is bought when it is made, not added to an order");
    }
    // A plan is subscribed to (subscription.start), never put on an order (ADR 0485); and only a
    // plan is subscribed to. The one plan an order does hold is one paid once, upfront, by its
    // price (ADR 2113).
    const upfront = Boolean(
      !options.plans && sellable.recurring?.prices && line.priceId !== undefined,
    );
    if (line.priceId !== undefined && !sellable.recurring?.prices) {
      refuseLine("not_for_sale", index, "This has no prices to choose from");
    }
    if (!upfront && Boolean(sellable.recurring) !== Boolean(options.plans)) {
      refuseLine(
        "not_for_sale",
        index,
        sellable.recurring ? "This is a plan: subscribe to it instead" : "This is not a plan",
      );
    }
    const row = await viewRow(db, visibleSource(reader, object), line.id);
    if (!row) refuseLine("not_for_sale", index, "This cannot be bought");
    if (buyer && buyer.kind !== "staff" && !(await readable(db, buyer, object, line.id))) {
      refuseLine("not_for_sale", index, "This cannot be bought");
    }
    const field = (name: string) => object.fields.find((f) => f.name === name);
    const here = byLocationFields(object).length
      ? await valuesAt(db, { owner: object.name, record: line.id }, await pricedAt())
      : {};
    const read = (name: string) => {
      if (Object.hasOwn(here, name)) return here[name];
      const col = column(field(name));
      return col ? (row[col] ?? null) : null;
    };
    const pricedIn = sellable.currency ?? field(sellable.price)?.options?.currency;
    if (pricedIn && pricedIn.toUpperCase() !== currency) {
      refuseLine(
        "currency",
        index,
        `This is priced in ${pricedIn}, and orders are in ${currency}`,
        {
          currency: pricedIn,
        },
      );
    }
    // A plan with prices of its own records is priced by the one chosen, never by its own field.
    let price: PlanPrice | undefined;
    if (sellable.recurring?.prices) {
      const tz = await businessZone();
      price = await choosePrice(db, object, line.id, {
        priceId: line.priceId,
        currency,
        buyer,
        purpose: upfront ? "once" : options.plans === "change" ? "change" : "join",
        location:
          getObject(sellable.recurring.prices.object)?.fields.some((f) => f.options?.byLocation) ===
          true
            ? await pricedAt()
            : null,
        onSale: onSaleAt(now, tz),
      });
      if (upfront && line.quantity !== 1) {
        refuseLine("max_per_order", index, "One of a plan on an order", {
          max: 1,
          asked: line.quantity,
        });
      }
    }
    const like = sellable.payWhatYouLike;
    const liked = Boolean(like && flag(read(like.on)));
    if (line.amount !== undefined && !liked) {
      refuseLine("amount_not_asked", index, "This has a set price");
    }
    const set = price ? price.amount : toMinorUnits(read(sellable.price), currency);
    const unitPrice =
      like && liked
        ? saidAmount(index, line.amount, {
            least: toMinorUnits(like.least ? read(like.least) : null, currency) ?? 0,
            start: toMinorUnits(like.suggested ? read(like.suggested) : null, currency) ?? set,
            currency,
          })
        : set;
    if (unitPrice === null) refuseLine("no_price", index, "This has no price yet");
    const reads = (name: string | undefined) => (name ? read(name) : null);
    // What members pay (ADR 2430): of what each person holds, the one who holds the first; of
    // anything else, all of it.
    const forMembers = sellable.memberPrice
      ? memberPriceIn(
          reads(sellable.memberPrice.price),
          reads(sellable.memberPrice.plans),
          currency,
        )
      : null;
    // Booked by name, each of them is asked about (ADR 2433), and a guest never is.
    const paysLess = async (personId: string | null | undefined) =>
      forMembers !== null && (await members.has(personId, forMembers.plans));
    const atLess: LinePerson[] = [];
    const atUsual: LinePerson[] = [];
    for (const person of line.who ?? []) {
      const less = person.kind !== "guest" && (await paysLess(person.personId));
      (less ? atLess : atUsual).push(person);
    }
    const atMembers = line.who
      ? atLess.length
      : (await paysLess(options.member))
        ? sellable.grants
          ? 1
          : line.quantity
        : 0;
    // The sale window and the most one order may hold (ADR 0435): the record's own fields.
    if (sellable.saleWindow) {
      const tz = await businessZone();
      const from = windowMoment(read(sellable.saleWindow.from ?? ""), "start", tz);
      const until = windowMoment(read(sellable.saleWindow.until ?? ""), "end", tz);
      // Members may buy sooner (ADR 2430): the people the member price is for, else anyone on a plan.
      const membersFrom = windowMoment(reads(sellable.saleWindow.membersFrom), "start", tz);
      // One of them on a plan is enough: they bring the rest.
      const plans = listIn(reads(sellable.memberPrice?.plans));
      let early = false;
      if (membersFrom !== null && now >= membersFrom) {
        const asked = [options.member, ...(line.who ?? []).map((person) => person.personId)];
        for (const personId of asked) early ||= await members.has(personId, plans);
      }
      const soon = Boolean(from && now < from && !early);
      if (soon || (until && now > until)) {
        refuseLine(
          "sale_window",
          index,
          soon ? "This is not on sale yet" : "This is no longer on sale",
          { from, until, ...(membersFrom ? { membersFrom } : {}) },
        );
      }
    }
    const own = sellable.maxPerOrder ? read(sellable.maxPerOrder) : null;
    const max = lineLimit(sellable, typeof own === "number" && Number.isFinite(own) ? own : null);
    if (max !== null && line.quantity > max) {
      refuseLine("max_per_order", index, `At most ${max} of this on one order`, {
        max,
        asked: line.quantity,
      });
    }
    // Everything granted is made in the paid batch, which has a size (GRANTS_PER_ORDER_CEILING).
    if (sellable.grants) {
      if (granting + line.quantity > GRANTS_PER_ORDER_CEILING) {
        refuseLine(
          "max_per_order",
          index,
          `At most ${GRANTS_PER_ORDER_CEILING} tickets or other grants on one order`,
          {
            max: GRANTS_PER_ORDER_CEILING - granting,
            asked: line.quantity,
            ceiling: GRANTS_PER_ORDER_CEILING,
          },
        );
      }
      granting += line.quantity;
    }
    if (line.firstDay !== undefined) {
      const ahead = sellable.grants?.valid?.firstDay;
      const most = ahead ? read(ahead.slice("item.".length)) : null;
      const today = localDay(now, await businessZone());
      const last = localDay(now, await businessZone(), Number(most ?? 0)).date;
      if (most === null) {
        refuseLine("first_day", index, "Its first day is not chosen when it is bought");
      }
      if (!parseLocalDate(line.firstDay) || line.firstDay < today.date || line.firstDay > last) {
        refuseLine("first_day", index, "Choose a first day from the days offered", {
          from: today.date,
          until: last,
        });
      }
    }
    let deposit: PricedLine["deposit"] = null;
    if (sellable.deposit) {
      const amount = toMinorUnits(read(sellable.deposit.amount), currency);
      const balanceDueAt = windowMoment(
        read(sellable.deposit.balanceDue),
        "end",
        await businessZone(),
      );
      if (amount !== null && amount > 0 && balanceDueAt) deposit = { amount, balanceDueAt };
    }
    const title = object.titleField ? read(object.titleField) : null;
    const trial = sellable.recurring?.trialDays ? read(sellable.recurring.trialDays) : null;
    const onceFlag = sellable.onePerPerson ? read(sellable.onePerPerson) : null;
    // Goods and delivery (ADR 0682): what the record says, for the goods rules (orders/goods.ts).
    const facts =
      sellable.goods || sellable.delivery
        ? await goodsFactsOf(db, object, sellable, row, currency)
        : {};
    const { payDay, leaving } = sellable.recurring ?? {};
    const settings =
      (payDay || leaving) && object.extension
        ? await extensionSettingValues(db, object.extension)
        : {};
    const startWithin = Number(settings[leaving?.settings.startWithin ?? ""] ?? 0);
    const shared = {
      ...facts,
      ...(onceFlag === 1 || onceFlag === true
        ? { once: true, onceEvery: onceEveryOf(object, read) }
        : {}),
      ...(sellable.recurring && !upfront
        ? {
            recurring: {
              interval: price?.every?.interval ?? sellable.recurring.interval,
              count: price?.every?.count ?? 1,
              trialDays:
                typeof trial === "number" && Number.isInteger(trial) && trial > 0 ? trial : null,
            },
            payDay: payDay ? payDayOf(object, read, settings) : null,
            leaveTerms: leaveTermsOf(
              leaving,
              read,
              settings,
              { leaveAmount: price?.leaveAmount ?? null },
              currency,
              null,
            ),
            pauseTerms: pauseTermsOf(
              sellable.recurring.pausing,
              read,
              price?.pause ?? null,
              currency,
            ),
            startWithin: Number.isInteger(startWithin) ? Math.max(0, startWithin) : 0,
          }
        : {}),
      ...(price ? { price } : {}),
      ...(upfront && price?.id && price.length
        ? { upfront: { priceId: price.id, lasts: price.length } }
        : {}),
      ...(line.firstDay ? { firstDay: line.firstDay } : {}),
      object: object.name,
      recordId: line.id,
      title: title == null || title === "" ? object.label : String(title),
      discount: 0,
    };
    // One line for each price: a member and the friend they bring are two.
    const add = (
      quantity: number,
      each: number,
      member: boolean,
      people: readonly LinePerson[],
    ) => {
      if (!quantity) return;
      priced.push({
        ...shared,
        id: newId("orderLine"),
        position: priced.length,
        quantity,
        unitPrice: each,
        total: each * quantity,
        deposit: deposit && { ...deposit, amount: Math.min(deposit.amount, each) },
        ...(member ? { member } : {}),
        ...(people.length ? { people } : {}),
        ...(each === 0 && (sellable.mayBeFree === true || (member && sellable.mayBeFree))
          ? { free: true }
          : {}),
      });
    };
    add(atMembers, forMembers?.amount ?? unitPrice, true, atLess);
    add(line.quantity - atMembers, unitPrice, false, atUsual);
    if (line.gift) {
      const cause = like?.cause
        ? await pathReader(reader, object, valuesIn(object, row)).read(like.cause)
        : null;
      if (typeof cause !== "string" || !cause.trim()) {
        refuseLine("gift_not_asked", index, "There is nothing here to give to");
      }
      if (line.gift > SAID_MOST * 10 ** currencyDecimals(currency)) {
        refuseLine("amount_most", index, "That is more than can be given here. Message us instead");
      }
      gifts.push({ recordId: line.id, title: `Gift to ${cause.trim()}`, amount: line.gift });
    }
  }
  // After everything bought: money off is worked out on those, and the receipt ends with the gift.
  for (const gift of gifts) {
    priced.push({ ...feeLine(gift, priced.length), object: GIFT_LINE });
  }
  return priced;
}

/** What a buyer says one costs, held to the least and to a most. */
function saidAmount(
  index: number,
  said: number | undefined,
  from: { least: number; start: number | null; currency: string },
): number {
  const amount = said ?? Math.max(from.start ?? 0, from.least);
  if (amount < from.least) {
    const least = formatMoney(from.least, from.currency);
    refuseLine("amount_least", index, `This is at least ${least}`, { least: from.least });
  }
  if (amount > SAID_MOST * 10 ** currencyDecimals(from.currency)) {
    refuseLine("amount_most", index, "That is more than one can cost here. Message us instead");
  }
  return amount;
}

/** A record's values by field name, from a row of its object's view. */
function valuesIn(object: ObjectDefinition, row: AnyRow): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const field of object.fields) {
    const at = column(field);
    if (at) values[field.name] = row[at] ?? null;
  }
  return values;
}

/** An order as the seam priced it: the goods rules' outcome, its deal and what is owed. */
export interface PricedOrder extends GoodsOutcome {
  /** The one discount on the order (ADR 0693), taken off `lines` (each line's `discount`). */
  deal: Deal | null;
  /** What the code given did: nothing given, applied, beaten by a better deal, or not valid. */
  code: CodeOutcome;
  /** The lines after the deal: what each costs and what is owed. */
  adjusted: Adjusted;
}

/** The deal's shares as the seam's adjustments: one on each line it takes something off. */
export function dealShares(deal: Deal | null): AdjustmentShare[] {
  return (deal?.shares ?? []).map((share) => ({
    lineId: share.lineId,
    amount: share.amount,
    percent: deal?.percent ?? null,
  }));
}

/**
 * Prices an order as the host (ADRs 0682, 0685 and 0693): the lines, then the delivery chosen (a
 * line of quantity 1, last), then the deal (the one discount the buyer gets: an automatic one or
 * the code, the better for them), then the goods rules, which work out the channel, refuse what is
 * not sold there or cannot be delivered so, and price the postage, its free-over on the goods' net
 * after the deal. `order.start`, `order.startHeld` (its lines priced by the host, `priced`) and
 * `order.quote` all price through it, so a quote and the order it becomes agree. A code that does
 * not apply is refused (`start`) or reported (`quote`), with one answer whatever the reason: the
 * reason goes to staff only.
 */
export async function priceOrder(
  db: Kysely<CoreDatabase>,
  lines: readonly LineRequest[],
  delivery: DeliveryRequest | undefined,
  currency: string,
  now: string,
  buyer: Principal | undefined,
  mode: "start" | "quote",
  options: {
    /** What the buyer typed, if anything. Never an amount. */
    code?: string | undefined;
    /** Whose order it is, for who a discount is for; left out, nobody proved (a guest's). */
    dealBuyer?: DealBuyer | undefined;
    /** Lines the host priced itself for a record made in the same batch (order.startHeld). */
    priced?: readonly PricedLine[] | undefined;
    /** A pending order being priced again: its own use is not counted against a limit. */
    orderId?: string | undefined;
    /**
     * An invoice's order (ADR 0731): no deal. Its price is the invoice's, as staff wrote it and the
     * customer was sent it, with its own discounts on its lines; a member's price or a code found
     * at issue would make the order differ from the document. The goods rules still hold.
     */
    noDeal?: boolean | undefined;
    /** Wrong codes per client address, on a call from outside the org (ADR 0940). */
    guesses?: Guesses | undefined;
    /** Who will hold what is bought: their home location's prices (ADR 2283). */
    holder?: string | null | undefined;
    location?: string | null | undefined;
    /** Joining fees staff leave out for this person (ADR 2200). */
    leaveOutFees?: readonly string[] | undefined;
    /** The child it is bought for (ADR 2231): the one who joins, so whose joining fees they are. */
    forPersonId?: string | null | undefined;
  } = {},
): Promise<PricedOrder> {
  const all = delivery
    ? [...lines, { object: delivery.object, id: delivery.id, quantity: 1 }]
    : [...lines];
  const priced = options.priced
    ? [...options.priced]
    : await withJoiningFees(
        db,
        await priceLines(db, all, currency, now, buyer, {
          holder: options.holder,
          location: options.location,
          member:
            options.dealBuyer?.placedAs === "public"
              ? null
              : (options.holder ?? options.dealBuyer?.holderId ?? options.dealBuyer?.personId),
        }),
        currency,
        now,
        {
          // A visitor only typed an address: new to the host, whoever it matches (ADR 2200).
          personId:
            options.dealBuyer?.placedAs === "public"
              ? null
              : (options.forPersonId ?? options.dealBuyer?.personId ?? null),
          leaveOut: options.leaveOutFees,
          location: options.location,
        },
      );
  const worked: { deal: Deal | null; code: CodeOutcome } = options.noDeal
    ? { deal: null, code: { given: false } }
    : await workOutDeal(
        db,
        await Promise.all(
          priced.map(async (line) => ({
            ...line,
            delivery: Boolean(line.delivery),
            // A joining fee is the plan's: money off goods and passes never reaches it. What members
            // pay is a price of its own, with no offer on top (ADR 2430).
            plan: line.upfront
              ? await planLine(db, line.object, line.recordId, line.upfront.priceId, currency)
              : line.member
                ? ("set" as const)
                : line.object === FEE_LINE || line.object === GIFT_LINE,
          })),
        ),
        options.dealBuyer ?? { personId: null, placedAs: "public" },
        options.code,
        now,
        currency,
        { excludeOrderId: options.orderId, guesses: options.guesses },
      );
  const problems: QuoteProblem[] = [];
  if (worked.code.given && !worked.code.valid) {
    const details = {
      rule: "code_not_valid",
      field: "code",
      // Staff read the discounts anyway; nobody else learns why, or whether the code exists.
      ...(buyer?.kind === "staff" ? { reason: worked.code.reason } : {}),
    };
    if (mode === "start") throw new ValidationError(CODE_NOT_VALID, details);
    problems.push({ rule: "code_not_valid", message: CODE_NOT_VALID });
  }
  const shares = new Map((worked.deal?.shares ?? []).map((s) => [s.lineId, s.amount]));
  const discounted = priced.map((line) => ({ ...line, discount: shares.get(line.id) ?? 0 }));
  const goods = await applyGoodsRules(db, discounted, delivery, mode);
  const adjusted = applyAdjustments(goods.lines, dealShares(worked.deal));
  return {
    ...goods,
    lines: goods.lines.map((line, i) => ({ ...line, discount: adjusted.discounts[i] ?? 0 })),
    problems: [...problems, ...goods.problems],
    deal: worked.deal,
    code: worked.code,
    adjusted,
  };
}

/** `priced` with the joining fees of each plan paid once on it, each its own line, after them. */
async function withJoiningFees(
  db: Kysely<CoreDatabase>,
  priced: PricedLine[],
  currency: string,
  now: string,
  joiner: Joiner,
): Promise<PricedLine[]> {
  const out = [...priced];
  for (const line of priced) {
    const plan = line.upfront ? getObject(line.object) : undefined;
    if (!plan || !line.upfront) continue;
    const bought = { planId: line.recordId, priceId: line.upfront.priceId, currency, now };
    for (const fee of await feesFor(db, plan, bought, joiner)) {
      out.push(feeLine({ recordId: fee.id, title: fee.name, amount: fee.amount }, out.length));
    }
  }
  return out;
}

/** A line the host prices itself: a joining fee (ADR 2200) or an amount someone owes (ADR 2201). */
export function feeLine(
  fee: { recordId: string; title: string; amount: number },
  position: number,
): PricedLine {
  return {
    id: newId("orderLine"),
    position,
    object: FEE_LINE,
    recordId: fee.recordId,
    title: fee.title,
    quantity: 1,
    unitPrice: fee.amount,
    total: fee.amount,
    discount: 0,
    deposit: null,
  };
}

// --- Starting an order -------------------------------------------------------------------------

export interface NewOrder {
  lines: readonly AskedLine[];
  /** Whose order it is; null when the address matched several people. */
  personId: string | null;
  /** The address it is placed with, normalised; null only for an invoice's order with none. */
  email: string | null;
  placedAs: "customer" | "public" | "staff";
  pay: "full" | "deposit";
  /** SHA-256 of the token a guest is given for this one order. */
  accessHash?: string | null;
  /**
   * Platform code only (`order.startHeld`, ADR 0560): the order's id, and its lines as the host
   * priced them for a record made in this same batch, which `priceLines` cannot read yet. No
   * operation takes either from its input.
   */
  id?: string;
  priced?: readonly PricedLine[];
  /**
   * Who it is for, when not the order's Person (stage 44 step 3): a drop-in a guardian buys for a
   * dependant (`order.startHeld`). Left out, the order's Person.
   */
  participantId?: string | null;
  /** What a record made in this same batch books, which cannot be read yet (`order.startHeld`). */
  books?: readonly HeldThing[];
  /**
   * Who holds what it grants, when not the order's Person (ADR 2231): the child a parent buys it
   * for, already checked (`heldBy`). They are its participant too.
   */
  forPersonId?: string | null;
  /** The location staff sold it at, when not the one it belongs to (ADR 2452). */
  soldAt?: string | null | undefined;
  /** A visitor's acceptances, carried in the buying call (only `placedAs: "public"`). */
  agreements?: readonly GuestAcceptance[] | undefined;
  /** The age rules a person on the staff let the buyer past (ADR 2041). */
  agesPast?: readonly AgeRule[] | undefined;
  /** Let past who it is for, by a person on the staff (ADR 2300). */
  whoPast?: readonly string[] | undefined;
  /** `person_on_hold`, when a person on the staff let them past it, with a reason (ADR 2060). */
  heldPast?: readonly string[] | undefined;
  /** The rules about an adult with a child, let past the same way (ADR 2270). */
  adultPast?: readonly string[] | undefined;
  /** `people_limit`, when a person on the staff let them past how many one booking may have. */
  peoplePast?: readonly string[] | undefined;
  /** `needs`, when a person on the staff let them past it (ADR 2171). */
  needsPast?: readonly string[] | undefined;
  /**
   * How an order with goods gets to the buyer (ADR 0682): a delivery option and, for post, the
   * address. Priced by the host; the channel follows from it.
   */
  delivery?: DeliveryRequest | undefined;
  /** A promo code the buyer typed (ADR 0693). Never an amount: the host reads the discount. */
  code?: string | undefined;
  /**
   * Platform code only (`invoice.issue`, ADR 0731): the order an invoice starts, its lines in
   * `priced` built from the invoice's. No operation takes it from its input.
   */
  invoice?: InvoiceOrder | undefined;
  /** Where it belongs: where what is bought is held, or the buyer's home; its prices are read there. */
  location?: string | null | undefined;
  /** Platform code only: no discount or member's price applies (a gift card, ADR 2152). */
  noDeal?: boolean | undefined;
  /** Platform code only: how long what it holds is held, when not the orders' own time to pay. */
  holdMinutes?: number | undefined;
  /**
   * Platform code only (`charge.add`, ADR 2201): the order is owed from now and never expires, as
   * an invoice's is. Its due date is when it was made.
   */
  due?: boolean | undefined;
  /** Joining fees staff leave out for this person (ADR 2200), by id. */
  leaveOutFees?: readonly string[] | undefined;
}

/** An adjustment an invoice brings to its order (ADR 0731): the document's own money off. */
export interface InvoiceAdjustment {
  /**
   * `staff`: a line's discount as staff wrote it on the invoice; `prepaid`: a final invoice's
   * "less deposit paid" (stage 35 step 6 writes its lines), on the whole order.
   */
  kind: "staff" | "prepaid";
  /** The order line it is on; null: the whole order, spread over its lines. */
  lineId: string | null;
  amount: number;
  /** A staff discount asked as a percentage (0 to 100). */
  percent: number | null;
  /** A staff discount's why, as on the invoice. */
  reason: string | null;
}

/** What an invoice tells the order it starts (ADR 0731). */
export interface InvoiceOrder {
  /** The invoice: the order's `invoice_id`, and the source of its host adjustments. */
  id: string;
  /** When the invoice is due: the order's `balance_due_at`. It never expires. */
  dueAt: string;
  /** In the order the seam takes them off: staff discounts, then prepaid. */
  adjustments: readonly InvoiceAdjustment[];
  /** The invoice's total, which the order's must equal (checked again by the database). */
  total: number;
}

export interface StartedOrder {
  row: OrderRow;
  lines: PricedLine[];
  /** The order's one deal (ADR 0693), when it has one. */
  deal: Deal | null;
  /** Whether the code given applied (false: a better deal did); null when none was given. */
  codeApplied: boolean | null;
}

/**
 * Every rule on who may have what is bought, asked before anything is written, whether they pay for
 * it or take it free (`takeFree`). Returns the agreements' guards for the batch.
 */
export async function enforceBuying(
  ctx: HandlerContext,
  lines: readonly PricedLine[],
  input: Pick<
    NewOrder,
    | "placedAs"
    | "personId"
    | "agreements"
    | "books"
    | "location"
    | "agesPast"
    | "whoPast"
    | "needsPast"
    | "adultPast"
    | "heldPast"
  > & { participant: string | null },
) {
  const { participant } = input;
  const guest = input.placedAs === "public";
  // Nobody the business said can't join again buys a pass (stage 180, ADR 2402).
  await enforceMayJoin(
    ctx,
    lines.map((line) => line.object),
    participant,
    { visitor: guest },
  );
  // Nobody pays for what a health answer keeps them from (stage 177, ADR 2373): first, as a hold is
  // wherever someone books. A visitor is judged by what they have just answered.
  const health = (who: string | null, items: readonly { object: string; id: string }[]) =>
    enforceHealthPurchase(ctx, items, {
      guest,
      personId: who,
      agreements: input.agreements,
      books: input.books,
    });
  if (guest) {
    await health(
      null,
      lines.map((line) => ({ object: line.object, id: line.recordId })),
    );
  }
  // Everybody it is for that the host knows is asked in turn (ADR 2433): each about what is on the
  // order for them. Of a guest the host knows nothing yet, so what needs a plan, a proof or a level
  // is refused for them, their age is asked at the door, and they sign for themselves once booked.
  const asked = askedOf(lines, guest ? null : participant);
  const priceItems = lines.flatMap((line) =>
    line.upfront ? priceItem(line.object, line.upfront.priceId) : [],
  );
  for (const { personId: who, known, items } of asked) {
    const objects = items.map((item) => item.object);
    if (known && !guest) {
      await health(who, items);
      // Nor books a place at something while they are on hold or suspended (ADR 2060).
      await enforceHoldPurchase(ctx, objects, who, input.heldPast);
    }
    // Nobody buys what is not for their age (stage 144, ADR 2041), before anything they must agree
    // to. A visitor is nobody the host knows, whoever the address matches: they sign in first.
    if (known) {
      await enforceAgesPurchase(ctx, items, who, input.agesPast, { child: who !== input.personId });
    }
    // Nor a place for a young child with no adult coming (ADR 2270).
    if (known && who) {
      await enforceAdultPurchase(ctx, lines, who, {
        personId: input.personId,
        past: input.adultPast,
      });
    }
    // Nor what is for other people (stage 170, ADR 2300): new people, locals, people with proof.
    await enforceWhoPurchase(ctx, [...items, ...priceItems], who, input.whoPast);
    // Nor without the level or skill it needs first (ADR 2171).
    await enforceNeedsPurchase(ctx, items, who, [
      ...(input.agesPast ?? []),
      ...(input.needsPast ?? []),
    ]);
    if (!known) continue;
    // Nor before a parent or guardian signed that they may join (ADR 2232), where that is on.
    await enforceSignedPurchase(ctx, objects, who);
    // Nor before the emergency contact the business needs (ADR 2383), a child's as their own.
    await enforceContactPurchase(ctx, objects, who);
  }
  // Nobody pays without the agreements they need (stage 44 step 3, ADR 0644): asked at the points
  // the bought objects declare, before anything is written, with the guard in this batch. A
  // visitor's acceptances in the call are checked now and recorded after the order (below).
  const points = pointsOfObjects(lines.map((line) => line.object));
  const agree = (who: string | null) =>
    enforcePurchase(
      ctx,
      points,
      { guest, participant: who, payer: input.personId, location: input.location },
      input.agreements,
    );
  const coming = guest ? [] : asked.filter((one) => one.known).map((one) => one.personId);
  const agreed = await agree(coming.length ? (coming[0] ?? null) : participant);
  for (const who of coming.slice(1)) ctx.write(...(await agree(who)).guards);
  return agreed;
}

/**
 * Queues the writes that start an order, priced by the host, in the calling operation's batch:
 * the order in `pending`, its lines, and its first history row. Refuses when no currency is set,
 * a line cannot be bought, the total is nothing, or a deposit is asked for and not offered.
 */
export async function createOrder(ctx: HandlerContext, input: NewOrder): Promise<StartedOrder> {
  if (!input.lines.length) throw new ValidationError("An order needs at least one line");
  if (input.lines.length > ORDER_MAX_LINES) {
    throw new ValidationError(`An order has at most ${ORDER_MAX_LINES} lines`);
  }
  for (const [index, line] of input.lines.entries()) {
    if (
      !Number.isInteger(line.quantity) ||
      line.quantity < 1 ||
      line.quantity > ORDER_MAX_QUANTITY
    ) {
      throw new ValidationError("A quantity is a whole number, at least 1", { line: index });
    }
  }
  const currency = await loadOrderCurrency(ctx.db);
  if (!currency) {
    throw noOrderCurrency();
  }
  // One seam for every path (ADR 0693): the lines (or, for order.startHeld, the lines the host
  // priced itself for a record made in this batch: the goods rules hold for them too), the deal,
  // the delivery. Staff take money off a pending order afterwards (orders/staff-discounts.ts),
  // through the same adjustment stage.
  // Who it is for, when a guardian buys: an offer and once each are asked of them, not the payer.
  const forPersonId =
    input.forPersonId && input.forPersonId !== input.personId ? input.forPersonId : null;
  const participant =
    forPersonId ?? (input.participantId === undefined ? input.personId : input.participantId);
  const dealBuyer: DealBuyer = {
    personId: input.personId,
    holderId: participant,
    placedAs: input.placedAs,
  };
  const asking = await withPeople(ctx, input.lines, {
    // A visitor only typed an address, so nobody here is said to be them.
    personId: input.placedAs === "public" ? null : input.personId,
    holderId: input.placedAs === "public" ? null : participant,
    email: input.email,
  });
  const goods = await priceOrder(
    ctx.db,
    asking,
    input.delivery,
    currency,
    ctx.now,
    callerOf(ctx),
    "start",
    {
      code: input.code,
      dealBuyer,
      priced: input.priced,
      noDeal: Boolean(input.invoice) || input.noDeal === true,
      guesses: ctx.guesses,
      location: input.location,
      holder: participant,
      leaveOutFees: input.leaveOutFees,
      forPersonId: input.forPersonId,
    },
  );
  const invoice = input.invoice;
  if (invoice && (input.pay !== "full" || input.placedAs !== "staff" || !input.priced)) {
    throw new ConflictError("An invoice's order is staff's, paid in full, its lines the host's");
  }
  // An invoice's own money off comes off through the same adjustment stage (ADR 0731): its
  // lines' staff discounts, then any "less deposit paid".
  const adjusted = invoice
    ? applyAdjustments(
        goods.lines,
        invoice.adjustments.map((a) => ({ lineId: a.lineId, amount: a.amount })),
      )
    : goods.adjusted;
  const lines = invoice
    ? goods.lines.map((line, i) => ({ ...line, discount: adjusted.discounts[i] ?? 0 }))
    : goods.lines;
  const total = adjusted.total;
  // Nothing to pay is an order only when each thing on it may be free (ADR 2431): never because
  // money was taken off, and never an invoice's.
  if (total < 0 || (total === 0 && !mayCostNothing(lines))) {
    throw new ValidationError("An order with nothing to pay cannot be started", { rule: "total" });
  }
  if (invoice && (total !== invoice.total || adjusted.discount !== sumOf(invoice.adjustments))) {
    // The invoice's lines are mapped so that this always holds: anything else is a bug.
    throw new ConflictError("The invoice's order does not come to the invoice's total", {
      rule: "invoice_total",
      total,
      invoice: invoice.total,
    });
  }

  let deposit: number | null = null;
  let balanceDueAt: string | null = null;
  let pay = input.pay;
  if (pay === "deposit") {
    for (const line of lines) {
      if (!line.deposit) {
        refuseLine("deposit_not_offered", line.position, "This cannot be paid by deposit");
      }
    }
    const offered = lines.map((line) => line.deposit as NonNullable<PricedLine["deposit"]>);
    deposit = lines.reduce((sum, line, i) => sum + (offered[i]?.amount ?? 0) * line.quantity, 0);
    // The earliest date any line gives: every item is paid for by the time its own is due.
    balanceDueAt = offered.map((d) => d.balanceDueAt).sort()[0] as string;
    if (deposit >= adjusted.subtotal) {
      throw new ValidationError("The deposit is the whole price: pay in full", {
        rule: "deposit_not_offered",
      });
    }
    if (deposit >= total) {
      // The deal left the deposit at or above what is owed (the spec's rule 6): the buyer pays in
      // full, as `chargeFor` would ask.
      pay = "full";
      deposit = null;
      balanceDueAt = null;
    } else if (balanceDueAt <= ctx.now) {
      throw new ValidationError("The balance was due before today: pay in full", {
        rule: "deposit_not_offered",
      });
    }
  }

  // A plan paid upfront gives a membership to a person (ADR 2113), as a subscription does: an
  // address that belongs to several people names none, so nothing is taken for it.
  if (!input.personId && lines.some((line) => line.upfront)) {
    throw new ConflictError(
      "That address belongs to more than one person here, so a plan cannot be sold to it until " +
        "staff merge them",
      { rule: "payer" },
    );
  }

  const id = input.id ?? newId("order");
  const guest = input.placedAs === "public";
  const agreed = await enforceBuying(ctx, lines, { ...input, participant });
  // A visitor's order always has its address; only an invoice's (staff's) may have none.
  const guestRows = await agreed.guestRows({ orderId: id, email: input.email ?? "" });

  const minutes = input.holdMinutes ?? (await loadOrderExpiryMinutes(ctx.db));
  const row: OrderRow = {
    id,
    person_id: input.personId,
    email: input.email,
    currency,
    total,
    paid: 0,
    state: "pending",
    pay,
    deposit,
    // An invoice's order is due, not expiring (ADR 0731): its due date is the invoice's.
    balance_due_at: invoice ? invoice.dueAt : input.due ? ctx.now : balanceDueAt,
    expires_at:
      invoice || input.due ? null : new Date(Date.parse(ctx.now) + minutes * 60_000).toISOString(),
    placed_as: input.placedAs,
    provider: null,
    provider_ref: null,
    access_hash: input.accessHash ?? null,
    access_until: null,
    email_link_hash: null,
    refunded: 0,
    // The tax on what has been paid: none yet. An invoice's lines keep the document's tax, and each
    // payment on its order carries its share of it (ADR 0731).
    tax_amount: 0,
    tax_refunded: 0,
    tax_country: null,
    subscription_id: null,
    period_start: null,
    period_end: null,
    invoice_ref: null,
    period_flag: null,
    provider_paid_at: null,
    paid_at: null,
    cancelled_at: null,
    refunded_at: null,
    created_at: ctx.now,
    updated_at: ctx.now,
    version: 0,
    discount: adjusted.discount,
    channel: goods.channel,
    invoice_id: invoice?.id ?? null,
    credited: 0,
    location: input.location ?? null,
    sold_at: input.soldAt ?? null,
    for_person_id: forPersonId,
  };
  // The host creates the order: its first history row is the host's, whoever is buying.
  const outcome = await applyTransition(
    ctx,
    order(),
    id,
    null,
    { state: "pending" },
    { by: "host" },
  );

  // The one place an order takes places (stage 26, ADR 0432): a line whose record has a capacity
  // holds its quantity, in this batch. A refused claim fails the batch, so no order exists.
  // Confirming and releasing are the move hook's (orders/holds.ts).
  await claimOrderPlaces(ctx, id, lines);

  ctx.write(
    ctx.db.insertInto("core_order").values({
      ...row,
      // Where what was bought is held, else where the buyer calls home; null reads as the main
      // location (ADR 2284).
      location:
        input.location ??
        sql<string>`(SELECT location_id FROM core_person_location WHERE person_id = ${forPersonId ?? input.personId})`,
    }),
    ...lines.map((line) =>
      ctx.db.insertInto("core_order_line").values({
        id: line.id,
        order_id: id,
        position: line.position,
        object_type: line.object,
        record_id: line.recordId,
        title: line.title,
        quantity: line.quantity,
        unit_price: line.unitPrice,
        line_total: line.total,
        line_discount: line.discount,
        created_at: ctx.now,
        ...(line.taxAmount ? { tax_amount: line.taxAmount } : {}),
        // A plan paid upfront names its price: how the host tells such an order from any other.
        ...(line.upfront
          ? {
              price_id: line.upfront.priceId,
              lasts_unit: line.upfront.lasts.unit === "months" ? "months" : "weeks",
              lasts: line.upfront.lasts.count,
            }
          : {}),
        ...(line.firstDay ? { first_day: line.firstDay } : {}),
      }),
    ),
    ...outcome.history,
    ...agreed.guards,
    // After the order: a guest's acceptance names an order that must exist (migration 0851).
    ...guestRows,
  );
  await bookPeople(
    ctx,
    id,
    lines,
    { personId: guest ? null : input.personId, email: input.email },
    Boolean(input.peoplePast?.length),
  );
  // The order's delivery and, for post, its address (ADR 0682), after its line.
  if (goods.delivery) {
    const address = goods.delivery.address;
    ctx.write(
      ctx.db.insertInto("core_order_delivery").values({
        order_id: id,
        line_id: goods.delivery.line.id,
        kind: goods.delivery.kind,
        name: address?.name ?? null,
        line1: address?.line1 ?? null,
        line2: address?.line2 || null,
        city: address?.city || null,
        region: address?.region || null,
        postcode: address?.postcode || null,
        country: address?.country ?? null,
        created_at: ctx.now,
        // What free postage was decided from (ADR 0693): a code put on later decides it again.
        price: goods.delivery.price,
        free_over: goods.delivery.freeOver,
      }),
    );
  }
  // The deal (ADR 0693): an adjustment on each line it takes something off, naming the discount,
  // and its use held in this batch, after the order. The database refuses the use past a limit.
  if (goods.deal) writeDeal(ctx, id, goods.deal, dealBuyer);
  // An invoice's money off (ADR 0731): one adjustment row each, after its lines, naming the
  // invoice (the staff discounts their person and why, as stage 34's staff discounts do).
  if (invoice) {
    ctx.write(
      ...invoice.adjustments.map((a) =>
        ctx.db.insertInto("core_order_adjustment").values({
          id: newId("orderAdjustment"),
          order_id: id,
          line_id: a.lineId,
          kind: a.kind,
          source_object: "invoice",
          source_id: invoice.id,
          given_by: a.kind === "staff" ? ctx.user.id : null,
          reason: a.reason,
          percent: a.percent,
          amount: a.amount,
          approval: ctx.approval?.actionId ?? null,
          created_at: ctx.now,
        }),
      ),
    );
  }
  // One per Person (ADR 0512): refused, or held in this batch, after the order it names.
  await holdOncePerPerson(
    ctx,
    id,
    lines
      .filter((line) => line.once)
      .map((line) => ({
        object: line.object,
        recordId: line.recordId,
        quantity: line.quantity,
        position: line.position,
        every: line.onceEvery ?? null,
      })),
    { personId: participant, placedAs: input.placedAs },
  );
  recordHostChange(ctx, { object: "order", id, action: "create", after: orderSnapshot(row) });
  postOrderMove(ctx, row, null);
  return {
    row,
    lines,
    deal: goods.deal,
    codeApplied: goods.code.given && goods.code.valid ? goods.code.applied : null,
  };
}

/** Whether an order of these lines may come to nothing (ADR 2431): its delivery may cost nothing. */
export const mayCostNothing = (lines: readonly PricedLine[]): boolean =>
  lines.length > 0 && lines.every((line) => line.free || (line.delivery && line.total === 0));

const sumOf = (adjustments: readonly { amount: number }[]) =>
  adjustments.reduce((sum, a) => sum + a.amount, 0);

/**
 * Queues a deal on a pending order, in the calling batch, after the order and its lines: one
 * `code` or `automatic` adjustment per line it takes something off, and its use, held.
 */
export function writeDeal(
  ctx: HandlerContext,
  orderId: string,
  deal: Deal,
  buyer: DealBuyer,
): void {
  ctx.write(
    ...deal.shares.map((share) =>
      ctx.db.insertInto("core_order_adjustment").values({
        id: newId("orderAdjustment"),
        order_id: orderId,
        line_id: share.lineId,
        kind: deal.kind,
        source_object: deal.discountObject,
        source_id: deal.discountId,
        percent: deal.percent,
        amount: share.amount,
        created_at: ctx.now,
      }),
    ),
  );
  holdDealUse(ctx, orderId, deal, buyer);
}

// --- Changing an order -------------------------------------------------------------------------

/** Columns platform code may set when it changes an order. Never the id, the lines or the total. */
export type OrderChange = Partial<
  Pick<
    OrderRow,
    | "person_id"
    | "paid"
    | "refunded"
    | "balance_due_at"
    | "provider"
    | "provider_ref"
    | "paid_at"
    | "cancelled_at"
    | "refunded_at"
    | "tax_amount"
    | "tax_refunded"
    | "tax_country"
    | "credited"
    // What a plan paid upfront covers (ADR 2113), known once it is paid.
    | "period_start"
    | "period_end"
  >
>;

/**
 * Queues one change to an order, in the calling operation's batch: the move to `to` (through the
 * transition engine, which refuses a move the machine does not declare or `by` may not make,
 * writes history and runs the move hooks) and any columns that go with it. `row` is the order as
 * just read; a write made from a read that is no longer current fails its batch (the version
 * check, migration 0421) and can be made again.
 *
 * `by` is the caller's mover for a move a person makes (`callerMover(ctx)`), and `host` only
 * from platform code that has itself established why: a verified payment, an expiry, a refund
 * the provider confirmed.
 */
export function changeOrder(
  ctx: HandlerContext,
  row: OrderRow,
  to: OrderState,
  change: OrderChange,
  by: Mover,
  /** An invoice's order: the state its invoice takes (a credit note in full: credited or void). */
  options: { invoiceState?: "credited" | "void" } = {},
): Promise<OrderRow> {
  return writeOrderChange(ctx, row, to, change, by, options);
}

/** What a change to a pending order's adjustments sets: its total and their sum (ADR 0690). */
export type OrderPriceChange = Pick<OrderRow, "total" | "discount">;

/**
 * Queues a pending order's new price after its adjustments changed, in the calling batch, with
 * the version check and the audit row of any change. Only orders/staff-discounts.ts calls it, with
 * a total `applyAdjustments` worked out from the order's lines.
 */
export function changeOrderPrice(
  ctx: HandlerContext,
  row: OrderRow,
  change: OrderPriceChange,
  by: Mover,
): Promise<OrderRow> {
  requireState(row, ["pending"], "repriced");
  return writeOrderChange(ctx, row, row.state, change, by);
}

/**
 * An invoice's write in the batch of every change to its order (ADR 0731, review of PR #460): its
 * version moves by one, so a person's act made from a read before any money act on it (a payment,
 * a reversal, a credit note, a refund asked, confirmed or paid back) is refused, and its money
 * state follows the order: part paid, paid, unpaid again (issued, or sent when it was); credited
 * or void when a credit note in full cancels it. A final state (credited, void) never moves. One
 * statement, from no read: it is written once, with the order's own write, whose version check
 * holds the batch.
 */
function invoiceFollows(
  ctx: HandlerContext,
  invoiceId: string,
  from: OrderState,
  to: OrderState,
  options: { invoiceState?: "credited" | "void" },
) {
  const money = from === "paid" || from === "part_paid";
  const state = options.invoiceState
    ? sql`${options.invoiceState}`
    : to === "paid" || to === "part_paid"
      ? sql`${to}`
      : to === "pending" && money
        ? sql`CASE WHEN sent_at IS NOT NULL THEN 'sent' ELSE 'issued' END`
        : sql`state`;
  return ctx.db
    .updateTable("core_invoice")
    .set({
      state: sql`CASE WHEN state IN ('draft', 'credited', 'void') THEN state ELSE ${state} END`,
      version: sql`version + 1`,
      updated_at: ctx.now,
    })
    .where("id", "=", invoiceId);
}

/**
 * An invoice's becoming paid is a change of the invoice's own (its `invoice.paid` signal), not
 * only of its order. The order's version check holds the batch, so the state read here is the one
 * `invoiceFollows` changes.
 */
async function recordInvoicePaid(ctx: HandlerContext, invoiceId: string): Promise<void> {
  const invoice = await ctx.db
    .selectFrom("core_invoice")
    .select(["state", "kind", "person_id"])
    .where("id", "=", invoiceId)
    .executeTakeFirst();
  if (!invoice || ["draft", "credited", "void", "paid"].includes(invoice.state)) return;
  recordHostChange(ctx, {
    object: "invoice",
    id: invoiceId,
    action: "update",
    before: { state: invoice.state },
    after: { state: "paid", kind: invoice.kind, personId: invoice.person_id },
  });
}

async function writeOrderChange(
  ctx: HandlerContext,
  row: OrderRow,
  to: OrderState,
  change: OrderChange | OrderPriceChange,
  by: Mover,
  options: { invoiceState?: "credited" | "void" } = {},
): Promise<OrderRow> {
  const before = orderSnapshot(row);
  // A plan paid once, upfront, covers from the moment it is paid (ADR 2113).
  const covers =
    to === "paid" && row.state !== "paid" && !row.subscription_id && !row.period_start
      ? await upfrontPeriod(ctx, row.id)
      : null;
  const columns = { ...change, ...covers };
  const next: OrderRow = {
    ...row,
    ...columns,
    state: to,
    updated_at: ctx.now,
    version: row.version + 1,
    // A guest's link outlives the order's closing by a while, then stops. A later change to a
    // closed order (its Person given, a refund) keeps the date it closed with; an expired order
    // becoming paid (a late payment honoured) closes again, as paid, and its time starts now.
    access_until: !CLOSED.has(to)
      ? null
      : CLOSED.has(row.state) && row.access_until && !(to === "paid" && row.state !== "paid")
        ? row.access_until
        : new Date(Date.parse(ctx.now) + ORDER_ACCESS_DAYS_AFTER_CLOSE * 86_400_000).toISOString(),
  };
  // The engine and the move hooks see the order as this write leaves it (what is now paid).
  const outcome = await applyTransition(ctx, order(), row.id, before, orderSnapshot(next), { by });
  ctx.write(
    ctx.db
      .updateTable("core_order")
      .set({
        ...columns,
        state: to,
        updated_at: next.updated_at,
        version: next.version,
        access_until: next.access_until,
      })
      .where("id", "=", row.id),
    ...outcome.history,
  );
  if (row.invoice_id) {
    if (to === "paid" && row.state !== "paid") await recordInvoicePaid(ctx, row.invoice_id);
    ctx.write(invoiceFollows(ctx, row.invoice_id, row.state, to, options));
  }
  recordHostChange(ctx, {
    object: "order",
    id: row.id,
    action: "update",
    before,
    after: orderSnapshot(next),
  });
  if (to !== row.state) postOrderMove(ctx, next, row.state);
  // A guest's purchase landing on a minor tells staff (ADR 0644): the batch that pays it or
  // gives it its Person settles its acceptances (migration 0853).
  if (next.person_id && next.paid > 0) {
    await guestMinorNotice(ctx, { orderId: row.id }, next.person_id);
  }
  return next;
}

const MOVE_WORDS: Record<OrderState, string> = {
  pending: "started",
  part_paid: "part paid",
  paid: "paid",
  cancelled: "cancelled",
  expired: "expired",
  refunded: "refunded",
};

/**
 * An amount in minor units as every screen and mail says it (`$120.00`, issue #577), for a
 * timeline line, a notice or a refusal. The deployment sells in one currency (ADR 0427).
 */
export function formatMoney(amount: number, currency: string): string {
  return formatMinor(amount, currency);
}

/**
 * An order's move on its Person's timeline, in the move's own batch (ADR 0429): started, part
 * paid, paid, cancelled, expired, refunded. An order that belongs to no one yet posts nothing.
 */
function postOrderMove(ctx: HandlerContext, row: OrderRow, from: OrderState | null): void {
  if (!row.person_id) return;
  const money =
    row.state === "pending"
      ? formatMoney(row.total, row.currency)
      : row.state === "refunded"
        ? formatMoney(row.refunded, row.currency)
        : `${formatMoney(row.paid, row.currency)} of ${formatMoney(row.total, row.currency)}`;
  ctx.postActivity({
    subject: `Order ${MOVE_WORDS[row.state]}: ${money}`,
    payload: {
      kind: "order.moved",
      orderId: row.id,
      from,
      to: row.state,
      total: row.total,
      paid: row.paid,
      refunded: row.refunded,
      currency: row.currency,
    },
    links: [{ object: "person", id: row.person_id }],
  });
}

// --- What a checkout may charge ----------------------------------------------------------------

export interface Charge {
  amount: number;
  currency: string;
  /** What the payment is: the whole price, the deposit, the whole balance or a part of it. */
  kind: "full" | "deposit" | "balance" | "part";
}

/**
 * What a checkout for `row` may charge (the payments gatekeeper asks before it opens the
 * provider's page, and a verified payment is checked against the same rule).
 * - Nothing paid yet: the whole price, or the deposit when the buyer chose one. No other amount.
 *   A deposit an adjustment left at or above the total (ADR 0690) is not taken: the whole price
 *   is, and the order is paid in full.
 * - Part paid: the balance, or a part of it the buyer names, at least `minPart` (or the balance,
 *   when less is owed) and never more than the balance.
 * - Any other state: nothing.
 */
export function chargeFor(
  row: OrderRow,
  minPart: number,
  amount?: number,
  /**
   * An invoice's order (stage 35 decision 8, ADR 0731): whether staff allowed part payments on
   * the invoice. Without, a checkout is for the whole balance, whatever is paid already; with, a
   * part of at least `minPart` (or what is owed, when less), from the first payment on.
   */
  options: { partsAllowed?: boolean } = {},
): Charge {
  const refuse = (message: string, rule: string, extra?: object): never => {
    throw new ValidationError(message, { rule, order: row.id, ...extra });
  };
  if (row.invoice_id && (row.state === "pending" || row.state === "part_paid")) {
    // What a credit note took off is not owed (ADR 0735).
    const owed = owedOn(row);
    const whole: Charge["kind"] =
      row.state === "pending" && row.credited === 0 ? "full" : "balance";
    if (owed <= 0) refuse("Nothing is owed on this invoice", "charge_state", { state: row.state });
    if (!options.partsAllowed) {
      if (amount !== undefined && amount !== owed) {
        refuse(
          "This invoice is paid in full: part payments are not allowed on it",
          "charge_amount",
          {
            due: owed,
          },
        );
      }
      return { amount: owed, currency: row.currency, kind: whole };
    }
    const least = Math.min(minPart, owed);
    const wanted = amount ?? owed;
    if (!Number.isInteger(wanted) || wanted < least || wanted > owed) {
      refuse(`A payment towards this invoice is between ${least} and ${owed}`, "charge_amount", {
        least,
        balance: owed,
      });
    }
    return { amount: wanted, currency: row.currency, kind: wanted === owed ? whole : "part" };
  }
  if (row.state === "pending") {
    const byDeposit = row.pay === "deposit" && (row.deposit as number) < row.total;
    const due = byDeposit ? (row.deposit as number) : row.total;
    if (amount !== undefined && amount !== due) {
      refuse("The first payment on an order is not the buyer's to choose", "charge_amount", {
        due,
      });
    }
    return {
      amount: due,
      currency: row.currency,
      kind: byDeposit ? "deposit" : "full",
    };
  }
  if (row.state === "part_paid") {
    const balance = row.total - row.paid;
    const least = Math.min(minPart, balance);
    const wanted = amount ?? balance;
    if (!Number.isInteger(wanted) || wanted < least || wanted > balance) {
      refuse(`A payment towards this order is between ${least} and ${balance}`, "charge_amount", {
        least,
        balance,
      });
    }
    return {
      amount: wanted,
      currency: row.currency,
      kind: wanted === balance ? "balance" : "part",
    };
  }
  return refuse("Nothing can be paid on this order", "charge_state", { state: row.state });
}

/**
 * What `chargeFor` needs to know of an order's invoice (ADR 0731): whether staff allowed part
 * payments on it. One read, and only for an invoice's order.
 */
export async function chargeOptions(
  db: Kysely<CoreDatabase>,
  row: OrderRow,
): Promise<{ partsAllowed?: boolean }> {
  if (!row.invoice_id) return {};
  // The host's own read, org-wide, through the seam.
  const invoice = await viewRow(
    db,
    visibleSource(orgReader(db), getObject("invoice") ?? invoiceObject),
    row.invoice_id,
  );
  return { partsAllowed: flag(invoice?.allow_part_payments) };
}

/**
 * The tax a money act on an invoice's order carries (ADR 0731, the review of PR #460), worked from
 * the documents so that it is always right after the act:
 *   - what the invoice still asks for is its total less its credit notes' totals, and the tax in it
 *     its tax less theirs (each line's and each rate's own, so a GST-free line credited takes no
 *     tax off and a taxed one takes its own);
 *   - what has been kept is what was paid less what was given back; the tax it should carry is that
 *     share of the tax still asked for, half up, and all of it once everything still asked for is
 *     kept;
 *   - a payment carries the rise in that tax, a refund the fall, each never below nothing nor above
 *     its own amount.
 * So once an invoice is settled by a payment or a refund, the tax its payments carried less what
 * its refunds gave back is the document's tax less its credit notes', exactly. A credit note that
 * settles an order with nothing moving (it takes off the last of what was owed) leaves the tax its
 * payments carried as it was collected: the credit note's own tax is the adjustment (ADR 0735).
 * Zero for any other order: there the provider says the tax at checkout (ADR 0479).
 */
export async function invoiceTaxFor(
  db: Kysely<CoreDatabase>,
  row: OrderRow,
  act: { kind: "payment" | "refund"; amount: number },
): Promise<number> {
  if (!row.invoice_id || act.amount <= 0) return 0;
  const reader = orgReader(db);
  const invoice = await viewRow(
    db,
    visibleSource(reader, getObject("invoice") ?? invoiceObject),
    row.invoice_id,
  );
  // biome-ignore lint/suspicious/noExplicitAny: the source is a registry-driven view, not a key of the typed schema.
  const notes = (await (db as any)
    .selectFrom(visibleSource(reader, getObject("creditNote") ?? creditNoteObject))
    .select(["total", "tax_total"])
    .where("invoice_id", "=", row.invoice_id)
    .where("state", "=", "issued")
    .execute()) as { total: number; tax_total: number }[];
  // What was given back of what was applied (a late or unmatched payment's refund is not counted).
  const back = await db
    .selectFrom("core_order_refund as r")
    .select((eb) => eb.fn.coalesce(eb.fn.sum<number>("r.amount"), eb.val(0)).as("amount"))
    .where("r.order_id", "=", row.id)
    .where("r.status", "=", "confirmed")
    .where((eb) =>
      eb.exists(
        eb
          .selectFrom("core_order_payment as p")
          .select("p.event_id")
          .whereRef("p.order_id", "=", "r.order_id")
          .whereRef("p.provider", "=", "r.provider")
          .whereRef("p.payment_ref", "=", "r.payment_ref")
          .where("p.outcome", "=", "applied"),
      ),
    )
    .executeTakeFirst();
  const asked = row.total - notes.reduce((sum, n) => sum + n.total, 0);
  const askedTax = Math.max(
    0,
    Number(invoice?.tax_total ?? 0) - notes.reduce((sum, n) => sum + n.tax_total, 0),
  );
  const kept =
    row.paid - Number(back?.amount ?? 0) + (act.kind === "payment" ? act.amount : -act.amount);
  const should =
    asked <= 0 || kept <= 0 ? 0 : kept >= asked ? askedTax : mulDivHalfUp(kept, askedTax, asked);
  const carried = row.tax_amount - row.tax_refunded;
  const change = act.kind === "payment" ? should - carried : carried - should;
  return Math.max(0, Math.min(act.amount, change));
}

// --- Overdue balances --------------------------------------------------------------------------

/** How many overdue orders one read returns. */
export const OVERDUE_LIMIT = 200;

/**
 * Part-paid orders whose balance was due before `now`, and invoices' orders nothing has been paid
 * on past their due date (ADR 0731), oldest first. Nothing moves them: staff extend the date,
 * cancel or credit, or the buyer pays. Reads core_order_balance_due_idx and
 * core_order_invoice_due_idx only.
 */
export async function overdueOrders(
  db: Kysely<CoreDatabase>,
  now: string,
  limit = OVERDUE_LIMIT,
): Promise<OrderRow[]> {
  return db
    .selectFrom("core_order")
    .selectAll()
    .where((eb) =>
      eb.or([
        eb("state", "=", "part_paid"),
        eb.and([eb("state", "=", "pending"), eb("invoice_id", "is not", null)]),
      ]),
    )
    .where("balance_due_at", "<", now)
    .orderBy("balance_due_at")
    .limit(Math.min(Math.max(limit, 1), OVERDUE_LIMIT))
    .execute();
}

/**
 * Refuses a change to an invoice's order made other than through the invoice (ADR 0731): its money
 * is moved by the invoice's own operations, so the document, its order and its event log always
 * agree. `instead` says what to do.
 */
export function refuseInvoiceOrder(
  row: Pick<OrderRow, "id" | "invoice_id">,
  instead: string,
): void {
  if (row.invoice_id) {
    throw new ConflictError(`This order is an invoice's: ${instead}`, {
      rule: "invoice_order",
      order: row.id,
      invoice: row.invoice_id,
    });
  }
}

/** Refuses a change to an order that is not in one of `states`. */
export function requireState(row: OrderRow, states: readonly OrderState[], what: string): void {
  if (!states.includes(row.state)) {
    throw new ConflictError(`An order that is ${row.state} cannot be ${what}`, {
      order: row.id,
      state: row.state,
    });
  }
}
