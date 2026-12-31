// A plan's prices (stage 151, ADR 2110). A plan object that declares `sellable.recurring.prices`
// keeps each price as a record of its own: how much, how often it is paid, how long it lasts and
// the price it moves to. Everything a subscription agrees to is read here, once, when it starts;
// the subscription then keeps it, and nothing that changes the record later touches it.
//
// A plan object that declares none has one price of its own (`sellable.price`, every
// `recurring.interval`), as before: `priceId` is null and everything below holds for it too.
//
// Who may buy which price is the seam's: a caller outside the org buys only a price they may read
// (`buyableSource`, ADR 0438), so one hidden from members is refused by the same answer as one
// that does not exist, whoever names its id.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { sql } from "kysely";
import { ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition, PlanPricesDefinition } from "../fields/types.ts";
import { byLocationFields, everyValue } from "../locations/values.ts";
import { toMinorUnits } from "../orders/settings.ts";
import type { Principal } from "../principals.ts";
import { viewColumnOf } from "../records/columns.ts";
import { type AnyRow, buyableSource, orgReader, visibleSource } from "../visibility/index.ts";
import { type WhoCanValues, whoCanIn } from "../who-can/enforce.ts";
import { type PricePausing, pricePausing } from "./pause-terms.ts";

export type PriceInterval = "week" | "month" | "year";
export type LengthUnit = "weeks" | "months" | "payments";

/** How long a price lasts. */
export interface PriceLength {
  unit: LengthUnit;
  count: number;
}

/** One price of one plan, in minor units, as its record says now. */
export interface PlanPrice {
  /** The price's record; null for a plan with one price of its own. */
  id: string | null;
  amount: number;
  /** How often it is paid; null when it is paid once, upfront. */
  every: { interval: PriceInterval; count: number } | null;
  /** Null: no contract, and it does not move. */
  length: PriceLength | null;
  /** The price it moves to when its length is over. Its own next price is not read. */
  next: PlanPrice | null;
  /** Members see it. */
  shown: boolean;
  position: number;
  /** It moves to another when its length is over, and the length is a contract (ADR 2211). */
  contract?: boolean;
  /** The subscription ends by itself when the length is over. */
  stops?: boolean;
  /** This price's own amount for leaving inside the contract, minor units. */
  leaveAmount?: number | null;
  /** This price's own pausing; null: the plan's (ADR 2220). */
  pause?: PricePausing | null;
}

export type PriceRule =
  | "not_for_sale"
  | "price_incomplete"
  | "choose_price"
  | "once_price"
  | "joining_price"
  | "sale_window";

const refuse = (rule: PriceRule, message: string, extra: object = {}): never => {
  throw new ValidationError(message, { field: "priceId", rule, ...extra });
};

/** The most of its unit one payment covers (the SDK's PLAN_PRICE_MAX_COUNT: Stripe's 3 years). */
const MAX_COUNT: Record<PriceInterval, number> = { week: 52, month: 36, year: 3 };
/** The longest a price lasts, in whichever unit it counts. */
const MAX_LENGTH: Record<LengthUnit, number> = { weeks: 520, months: 120, payments: 520 };

/** About how many days, to compare a length with a period: never used to work out a date. */
const DAYS: Record<PriceInterval | "weeks" | "months", number> = {
  week: 7,
  month: 30.4,
  year: 365,
  weeks: 7,
  months: 30.4,
};

type Reader = (name: string | undefined) => unknown;

const whole = (value: unknown): number | null =>
  value == null || value === ""
    ? null
    : typeof value === "number" && Number.isInteger(value)
      ? value
      : typeof value === "string" && /^\d+$/.test(value)
        ? Number(value)
        : Number.NaN;

/** What a price record says, or why it cannot be sold. `next` is filled by the caller. */
function readPrice(
  declared: PlanPricesDefinition,
  id: string,
  read: Reader,
  currency: string,
): PlanPrice | { problem: string } {
  const amount = toMinorUnits(read(declared.amount), currency);
  if (amount === null || amount < 0) return { problem: "it has no amount" };
  const unit = read(declared.unit);
  const lengthUnit = read(declared.lengthUnit);
  const lasts = whole(read(declared.length));
  let length: PriceLength | null = null;
  if (lengthUnit === "weeks" || lengthUnit === "months" || lengthUnit === "payments") {
    if (lasts === null || !(lasts >= 1 && lasts <= MAX_LENGTH[lengthUnit])) {
      return { problem: "it does not say how long it lasts" };
    }
    length = { unit: lengthUnit, count: lasts };
  }
  const position = whole(read(declared.order)) || 0;
  const shown = declared.shown ? read(declared.shown) === "shown" : true;
  const yes = (name: string | undefined) => {
    const value = read(name);
    return value === true || value === 1;
  };
  const leaving = {
    contract: yes(declared.contract),
    stops: yes(declared.stops),
    leaveAmount: declared.leaveAmount ? toMinorUnits(read(declared.leaveAmount), currency) : null,
    pause: pricePausing(declared.pause, read, currency),
  };
  if (unit === "once") {
    if (amount === 0) return { problem: "a price paid once needs an amount" };
    if (!length || length.unit === "payments") {
      return { problem: "a price paid once needs a number of weeks or months" };
    }
    return { id, amount, every: null, length, next: null, shown, position };
  }
  if (unit !== "week" && unit !== "month" && unit !== "year") {
    return { problem: "it does not say how often it is paid" };
  }
  const count = whole(read(declared.count)) ?? 1;
  if (!(count >= 1 && count <= MAX_COUNT[unit])) {
    return { problem: `it is paid at most every ${MAX_COUNT[unit]} ${unit}s` };
  }
  if (
    length &&
    length.unit !== "payments" &&
    // A day's grace: 12 months is a year, 4 weeks a 4-weekly price.
    DAYS[length.unit] * length.count + 1 < DAYS[unit] * count
  ) {
    return { problem: "it lasts less than one payment covers" };
  }
  if (leaving.stops && !length) return { problem: "it stops, and does not say after how long" };
  return {
    id,
    amount,
    every: { interval: unit, count },
    length,
    next: null,
    shown,
    position,
    ...leaving,
  };
}

/** The price object of a plan object, and its declaration; null for a plan with its own price. */
export function pricesOf(
  plan: ObjectDefinition,
): { object: ObjectDefinition; declared: PlanPricesDefinition } | null {
  const declared = plan.sellable?.recurring?.prices;
  if (!declared) return null;
  const object = getObject(declared.object);
  return object ? { object, declared } : null;
}

const readerOf =
  (object: ObjectDefinition, row: AnyRow, at?: ReadonlyMap<string, unknown>): Reader =>
  (name) => {
    if (name && at?.has(name)) return at.get(name);
    const field = name ? object.fields.find((f) => f.name === name) : undefined;
    const column = field ? viewColumnOf(field) : null;
    return column ? (row[column] ?? null) : null;
  };

/** A price as the plan's records say, with what the sale window needs. */
interface PriceRow {
  id: string;
  /** Who it is for, when only for some people (stage 170), and the price they move to after. */
  who: WhoCanValues | null;
  after: string | null;
  price: PlanPrice | { problem: string };
  window: { from: unknown; until: unknown };
}

/**
 * Every live price of `planId`, read org-wide as the host, by id; those `buyer` may buy are in
 * `buyable` (everything, for staff or the host itself).
 */
async function readRows(
  db: Kysely<CoreDatabase>,
  plan: ObjectDefinition,
  planId: string,
  currency: string,
  buyer: Principal | undefined,
  location: string | null | undefined,
): Promise<{ rows: Map<string, PriceRow>; buyable: ReadonlySet<string> }> {
  const found = pricesOf(plan);
  if (!found) return { rows: new Map(), buyable: new Set() };
  const { object, declared } = found;
  const planField = object.fields.find((f) => f.name === declared.plan);
  const planColumn = planField ? viewColumnOf(planField) : null;
  if (!planColumn) return { rows: new Map(), buyable: new Set() };
  const raw = (await db
    .selectFrom(visibleSource(orgReader(db), object))
    .selectAll()
    .where(sql.ref(planColumn), "=", planId)
    .orderBy("id")
    .limit(MAX_PRICES)
    .execute()) as AnyRow[];
  const own = await ownPrices(db, object, raw, location);
  const rows = new Map<string, PriceRow>();
  const nextOf = new Map<string, unknown>();
  for (const row of raw) {
    const id = String(row.id);
    const read = readerOf(object, row, own.get(id));
    const values = Object.fromEntries(object.fields.map((f) => [f.name, read(f.name)]));
    const who = whoCanIn(object, values);
    const after = read(declared.after);
    rows.set(id, {
      id,
      who: who.who.length ? who : null,
      after: after == null || after === "" ? null : String(after),
      price: readPrice(declared, id, read, currency),
      window: { from: read(declared.saleWindow?.from), until: read(declared.saleWindow?.until) },
    });
    nextOf.set(id, read(declared.next));
  }
  // The price each moves to, of the same plan only: another plan's is not one it may move to.
  for (const [id, row] of rows) {
    const to = nextOf.get(id);
    if (to == null || to === "" || "problem" in row.price) continue;
    const next = rows.get(String(to))?.price;
    row.price = withNext(row.price, next && !("problem" in next) ? next : null);
  }
  if (!buyer || buyer.kind === "staff") return { rows, buyable: new Set(rows.keys()) };
  let buyable: ReadonlySet<string>;
  try {
    const seen = await db
      .selectFrom(buyableSource({ principal: buyer }, object))
      .select("id")
      .where("id", "in", [...rows.keys(), ""])
      .execute();
    buyable = new Set(seen.map((r) => String(r.id)));
  } catch {
    // The object is not one this caller reads at all.
    buyable = new Set();
  }
  return { rows, buyable };
}

/** What one location's prices say of their own (ADR 2283), by price record and field. */
async function ownPrices(
  db: Kysely<CoreDatabase>,
  object: ObjectDefinition,
  rows: readonly AnyRow[],
  location: string | null | undefined,
): Promise<Map<string, Map<string, unknown>>> {
  const out = new Map<string, Map<string, unknown>>();
  if (!location || !rows.length || !byLocationFields(object).length) return out;
  const ids = rows.map((r) => String(r.id));
  for (const v of await everyValue(db, object.name, ids)) {
    if (v.location !== location) continue;
    const fields = out.get(v.record) ?? new Map<string, unknown>();
    fields.set(v.field, v.value);
    out.set(v.record, fields);
  }
  return out;
}

/** The most prices one plan's are read of. */
export const MAX_PRICES = 100;

function withNext(price: PlanPrice, next: PlanPrice | null): PlanPrice | { problem: string } {
  if (!next) return { problem: "the price it moves to cannot be sold" };
  if (!price.every || !next.every) return { problem: "a price paid once does not move" };
  if (!price.length) return { problem: "it does not say when it moves to the next price" };
  if (price.stops) return { problem: "it stops and moves to another price" };
  if (next.id === price.id) return { problem: "it moves to itself" };
  return { ...price, next: { ...next, next: null } };
}

/** Whether a sale window's ends (a record's own values) let it be sold now. */
export type PriceWindow = (from: unknown, until: unknown) => boolean;

/**
 * What one price of a plan is at a location, as its record says now, or null when it is gone or
 * cannot be sold: what a running subscription moves to with its holder's home (ADR 2283).
 */
export async function priceAt(
  db: Kysely<CoreDatabase>,
  plan: ObjectDefinition,
  planId: string,
  priceId: string,
  options: { currency: string; location: string | null },
): Promise<PlanPrice | null> {
  const { rows } = await readRows(db, plan, planId, options.currency, undefined, options.location);
  const price = rows.get(priceId)?.price;
  return price && !("problem" in price) ? price : null;
}

/** The prices of a plan `buyer` may choose now, in the order the business set; `forSome`: not anybody's. */
export async function planPrices(
  db: Kysely<CoreDatabase>,
  plan: ObjectDefinition,
  planId: string,
  options: {
    currency: string;
    buyer?: Principal | undefined;
    onSale: PriceWindow;
    /** The home location whose own prices are read (ADR 2283); none: the usual ones. */
    location?: string | null | undefined;
  },
): Promise<(PlanPrice & { forSome: boolean })[]> {
  const { rows, buyable } = await readRows(
    db,
    plan,
    planId,
    options.currency,
    options.buyer,
    options.location,
  );
  return [...rows.values()]
    .flatMap((r) =>
      "problem" in r.price || !buyable.has(r.id) || !options.onSale(r.window.from, r.window.until)
        ? []
        : [{ ...r.price, forSome: r.who !== null }],
    )
    .sort((a, b) => a.position - b.position || a.amount - b.amount);
}

/** A plan's price as a record who-can-have-it is asked of; none for a plan with one price of its own. */
export function priceItem(
  plan: string,
  priceId: string | null | undefined,
): { object: string; id: string }[] {
  const object = getObject(plan);
  const found = object ? pricesOf(object) : null;
  return found && priceId ? [{ object: found.object.name, id: priceId }] : [];
}

/** How a deal sees a plan paid upfront: `"set"` when its price is only for some people. */
export async function planLine(
  db: Kysely<CoreDatabase>,
  plan: string,
  planId: string,
  priceId: string | null,
  currency: string,
): Promise<true | "set"> {
  const object = getObject(plan);
  return object && (await priceForSome(db, object, planId, priceId, currency, null)) ? "set" : true;
}

/** A price only some people can have, and what they pay once they stop being one of them. */
export interface PriceForSome {
  who: WhoCanValues;
  object: ObjectDefinition;
  /** The price the business chose, else the plan's usual one; null: there is none to move to. */
  after: PlanPrice | null;
}

/**
 * Who `priceId` is for, when only for some people; null when it is anybody's. The usual price is the
 * first one, in the order the business set, that is anybody's, goes on, and is paid as often; else
 * the first that goes on.
 */
export async function priceForSome(
  db: Kysely<CoreDatabase>,
  plan: ObjectDefinition,
  planId: string,
  priceId: string | null | undefined,
  currency: string,
  /** The home location whose own prices are read (ADR 2283); null: the usual ones. */
  location: string | null,
): Promise<PriceForSome | null> {
  const found = pricesOf(plan);
  if (!found || !priceId) return null;
  const { rows } = await readRows(db, plan, planId, currency, undefined, location);
  const row = rows.get(priceId);
  if (!row?.who || "problem" in row.price) return null;
  const { every } = row.price;
  const goesOn = (r: PriceRow | undefined): PlanPrice | null =>
    r && !r.who && !("problem" in r.price) && r.price.every && !r.price.next && r.price.amount > 0
      ? r.price
      : null;
  const chosen = row.after ? goesOn(rows.get(row.after)) : null;
  const usual = [...rows.values()]
    .flatMap((r) => goesOn(r) ?? [])
    .sort(
      (a, b) => Number(b.shown) - Number(a.shown) || a.position - b.position || a.amount - b.amount,
    );
  const alike = usual.find(
    (p) => p.every?.interval === every?.interval && p.every?.count === every?.count,
  );
  return { who: row.who, object: found.object, after: chosen ?? alike ?? usual[0] ?? null };
}

/**
 * The price a start, a change or an order names, or refused. Left out, it is the plan's only one
 * that fits (`choose_price` when there are several).
 *
 * - `join`: a price paid every so often. `change`: one of those that does not move to another (such
 *   a price is for joining only). `once`: one paid once, upfront, for an order's line.
 */
export async function choosePrice(
  db: Kysely<CoreDatabase>,
  plan: ObjectDefinition,
  planId: string,
  options: {
    priceId?: string | undefined;
    currency: string;
    buyer?: Principal | undefined;
    onSale: PriceWindow;
    purpose: "join" | "change" | "once";
    /** The home location whose own prices are read (ADR 2283); none: the usual ones. */
    location?: string | null | undefined;
  },
): Promise<PlanPrice> {
  const { priceId, purpose } = options;
  const { rows, buyable } = await readRows(
    db,
    plan,
    planId,
    options.currency,
    options.buyer,
    options.location,
  );
  const fits = (price: PlanPrice) =>
    purpose === "once" ? !price.every : price.every !== null && (purpose === "join" || !price.next);
  if (priceId !== undefined) {
    const row = rows.get(priceId);
    // One answer for a price that does not exist, another plan's and one this caller may not see.
    if (!row || !buyable.has(priceId)) return refuse("not_for_sale", "This price cannot be bought");
    if ("problem" in row.price) {
      return refuse(
        "price_incomplete",
        options.buyer?.kind === "staff" || !options.buyer
          ? `This price cannot be sold: ${row.price.problem}`
          : "This price cannot be bought yet",
      );
    }
    if (!options.onSale(row.window.from, row.window.until)) {
      return refuse("sale_window", "This price is not on sale now");
    }
    if (!fits(row.price)) {
      if (purpose === "once") {
        return refuse("not_for_sale", "This price is paid every period: subscribe to it instead");
      }
      if (!row.price.every) {
        return refuse("once_price", "This price is paid once: it is bought with an order");
      }
      return refuse(
        "joining_price",
        "This price is for joining: it moves to another price by itself, so a running subscription cannot change to it",
      );
    }
    return row.price;
  }
  const open = [...rows.values()].flatMap((r) =>
    "problem" in r.price ||
    !buyable.has(r.id) ||
    !options.onSale(r.window.from, r.window.until) ||
    !fits(r.price)
      ? []
      : [r.price],
  );
  const [only] = open;
  if (open.length === 1 && only) return only;
  return open.length
    ? refuse("choose_price", "This plan has several prices: choose one", {
        prices: open.map((p) => p.id),
      })
    : refuse("not_for_sale", "This plan has no price on sale");
}
