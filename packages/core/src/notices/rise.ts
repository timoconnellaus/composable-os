// A new price for people who have already joined (stage 188, ADR 2481). One plan's price, a higher
// amount and a day. Each membership on that price is judged by itself: told now, told later, or
// left out, with why. Who pays is told what they pay now, what they will pay and the day of the
// first payment at it, and that payment is what the host asks the provider for: the message and the
// charge are made from the same facts (`facts`).
//
//   told now      it is paid at the price as it was, and nothing stands in the way
//   told later    in a contract, on hold, suspended with payments stopped, waiting to start, or with
//                 another change under way: looked at again when that is over, and given the whole
//                 notice from then
//   left out      leaving; paying a price of their own (kept, or an offer); joined too lately; paid
//                 for by a child, who is never written to
//
// Nothing is written on a membership until its payer has been told (`follow.ts`), and somebody no
// channel reached goes on paying what they paid.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely, Selectable } from "kysely";
import { peopleFacts } from "../agreements/due.ts";
import { rowValues } from "../allowance/records.ts";
import { ValidationError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import { homesOf, mainLocation } from "../locations/home.ts";
import { everyValue } from "../locations/values.ts";
import { loadOrderCurrency, toMinorUnits } from "../orders/settings.ts";
import { waitingAmong } from "../subscriptions/health-wait.ts";
import { noticeDay, storedLeaveTerms } from "../subscriptions/leaving-terms.ts";
import type { PriceInterval } from "../subscriptions/prices.ts";
import { MAX_PRICES, priceAt, pricesOf } from "../subscriptions/prices.ts";
import { addPeriods } from "../subscriptions/terms.ts";
import { addLocalDays, localDateStart, localParts } from "../time/local.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { paymentsStopped } from "../warnings/standing.ts";
import { monthsBefore, ON_PLAN_STATES } from "../who-can/facts.ts";

type Db = Kysely<CoreDatabase>;
export type SubscriptionRow = Selectable<CoreDatabase["core_subscription"]>;
export type RiseRow = Selectable<CoreDatabase["core_price_rise"]>;

const DAY = 86_400_000;

/** Why somebody is told later, or not at all. */
export const RISE_REASONS = [
  "contract",
  "changing",
  "paused",
  "suspended",
  "not_started",
  "leaving",
  "own_price",
  "joined_lately",
  "no_one",
  "child",
] as const;
export type RiseReason = (typeof RISE_REASONS)[number];

/** What one payer's message says, and what they are then charged. Amounts in minor units. */
export interface RiseFacts {
  plan: string;
  from: number;
  to: number;
  currency: string;
  every: { interval: PriceInterval; count: number };
  /** The first payment at the new price. */
  on: string;
  /** They can leave before this day (YYYY-MM-DD) with no fee. */
  leaveBefore: string;
}

export type RiseAnswer =
  | { tell: "now"; payer: string; facts: RiseFacts }
  | { tell: "later"; payer: string; reason: RiseReason; again: string }
  | { tell: "never"; payer: string | null; reason: RiseReason };

/** What a rise is judged by, planned or sent. */
export type RiseTerms = Pick<
  RiseRow,
  | "plan_id"
  | "price_id"
  | "location_id"
  | "from_amount"
  | "to_amount"
  | "starts_at"
  | "skip_contracts"
  | "joined_months"
  | "notice_days"
  | "leave_days"
>;

const dateText = (d: { year: number; month: number; day: number }) =>
  `${String(d.year).padStart(4, "0")}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;

/** The business's date `days` after the day of `at`. */
export function dateAfter(at: string, days: number, zone: string): string {
  return dateText(addLocalDays(localParts(at, zone), days));
}

/** When a business's day (YYYY-MM-DD) begins. */
export function dayStart(day: string, zone: string): string {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  return new Date(localDateStart({ year, month, day: date }, zone)).toISOString();
}

/** The soonest a price can start for somebody told at `at`: whole days of notice. */
export const soonestStart = (at: string, noticeDays: number, zone: string): string =>
  dateAfter(at, noticeDays, zone);

/** The first payment on or after `day`: the end of what is paid by then. */
export function firstPayment(
  row: Pick<SubscriptionRow, "current_period_end" | "interval" | "interval_count">,
  day: string,
): string | null {
  const end = row.current_period_end;
  if (!end) return null;
  const from = Date.parse(day);
  // Counted from the end known each time, so a clamped month does not drift.
  for (let n = 0; n < 600; n += 1) {
    const at = n === 0 ? end : addPeriods(end, row.interval, Number(row.interval_count) * n);
    if (Date.parse(at) >= from) return at;
  }
  return null;
}

/** Whether `on` is still the day of a payment: free time or a pause may have moved them all. */
export function onPayment(row: Parameters<typeof firstPayment>[0], on: string): boolean {
  const from = Date.parse(on) - DAY / 2;
  const next = firstPayment(row, new Date(from).toISOString());
  return next !== null && Date.parse(next) < from + DAY;
}

/**
 * The soonest somebody told at `at` can pay a new price: whole days of the business's notice, or the
 * notice their plan asks of them when that is longer (ADR 2481). Notice in payments is so many more
 * at the price as it is.
 */
export function soonestFor(
  row: Pick<
    SubscriptionRow,
    "leave_terms" | "current_period_start" | "current_period_end" | "interval" | "interval_count"
  >,
  noticeDays: number,
  at: string,
  zone: string,
): string {
  const least = dayStart(soonestStart(at, noticeDays, zone), zone);
  const notice = storedLeaveTerms(row.leave_terms)?.notice;
  if (!notice) return least;
  const { unit, count } = notice;
  let theirs: string;
  if (unit === "payments") {
    const { current_period_start: from, current_period_end: end } = row;
    // The first payment after they were told: one already taken by now, when it was read since.
    const next = from && Date.parse(from) > Date.parse(at) ? from : end;
    if (!next) return least;
    theirs = addPeriods(next, row.interval, Number(row.interval_count) * count);
  } else theirs = dayStart(dateText(noticeDay(at, { unit, count }, zone)), zone);
  return Date.parse(theirs) > Date.parse(least) ? theirs : least;
}

/** The memberships on the price a rise is of, at the location it is of. */
export async function ridersOf(
  db: Db,
  rise: Pick<RiseTerms, "plan_id" | "price_id" | "location_id"> & { plan_object: string },
): Promise<SubscriptionRow[]> {
  const rows = await db
    .selectFrom("core_subscription")
    .selectAll()
    .where("plan_object", "=", rise.plan_object)
    .where("plan_id", "=", rise.plan_id)
    .where("state", "in", [...ON_PLAN_STATES])
    .where((eb) =>
      eb.or([eb("price_id", "=", rise.price_id), eb("then_price_id", "=", rise.price_id)]),
    )
    .orderBy("id")
    .execute();
  const own = await locationsWithOwn(db, rise.plan_object, rise.price_id);
  if (!own.size && !rise.location_id) return rows;
  const holders = rows.flatMap((r) => (r.holder_person_id ? [r.holder_person_id] : []));
  const [homes, main] = await Promise.all([homesOf(db, holders), mainLocation(db)]);
  return rows.filter((r) => {
    const home = (r.holder_person_id && homes.get(r.holder_person_id)?.location) || main;
    return rise.location_id ? home === rise.location_id : !home || !own.has(home);
  });
}

/** The locations with their own amount for a price. */
async function locationsWithOwn(
  db: Db,
  planObject: string,
  priceId: string,
): Promise<Map<string, number>> {
  const plan = getObject(planObject);
  const prices = plan ? pricesOf(plan) : null;
  if (!prices) return new Map();
  const values = await everyValue(db, prices.object.name, [priceId]);
  return new Map(
    values
      .filter((v) => v.field === prices.declared.amount)
      .map((v) => [v.location, Number(v.value)]),
  );
}

/** Judges each membership; `now` is when its payer would be told. */
export async function judgeRiders(
  db: Db,
  rise: RiseTerms,
  rows: readonly SubscriptionRow[],
  now: string,
  zone: string,
): Promise<Map<string, RiseAnswer>> {
  const out = new Map<string, RiseAnswer>();
  if (!rows.length) return out;
  const ids = rows.map((r) => r.id);
  const payerOf = (row: SubscriptionRow) => row.payer_person_id ?? row.holder_person_id;
  const holders = rows.flatMap((r) => r.holder_person_id ?? []);
  const [people, changes, free, deals, leavings, unstarted, stopped] = await Promise.all([
    peopleFacts(db, [...new Set(rows.flatMap((r) => payerOf(r) ?? []))], now),
    db
      .selectFrom("core_subscription_change")
      .select(["subscription_id"])
      .where("subscription_id", "in", ids)
      .where("state", "in", ["requested", "waiting"])
      .where("expires_at", ">", now)
      .execute(),
    // Free time being added moves the payment a message would name (ADR 2491).
    db
      .selectFrom("core_reward")
      .select(["subscription_id"])
      .where("subscription_id", "in", ids)
      .where("state", "=", "waiting")
      .where("moved_to", "is not", null)
      .execute(),
    db
      .selectFrom("core_subscription_deal")
      .select(["subscription_id"])
      .where("subscription_id", "in", ids)
      .where("state", "=", "running")
      .where("payments", "is", null)
      .execute(),
    db
      .selectFrom("core_subscription_leaving")
      .select(["subscription_id", "state"])
      .where("subscription_id", "in", ids)
      .where("state", "in", ["asked", "leaving"])
      .execute(),
    waitingAmong(db, ids),
    paymentsStopped(db, holders, now),
  ]);
  const changing = new Set([...changes, ...free].map((c) => c.subscription_id));
  const leaving = new Map(leavings.map((l) => [l.subscription_id, l.state]));
  const dealt = new Set(deals.map((d) => d.subscription_id));
  const tomorrow = new Date(Date.parse(now) + DAY).toISOString();
  const lately = rise.joined_months ? monthsBefore(now, Number(rise.joined_months)) : null;
  for (const row of rows) {
    const payer = payerOf(row);
    const person = payer ? people.get(payer) : undefined;
    const never = (reason: RiseReason) => out.set(row.id, { tell: "never", payer, reason });
    const later = (reason: RiseReason, again = tomorrow) =>
      out.set(row.id, { tell: "later", payer: payer as string, reason, again });
    const left = leaving.get(row.id);
    if (!payer) never("no_one");
    else if (person?.child || person?.marked) never("child");
    else if (Number(row.cancel_at_period_end) || row.cancel_at || left === "leaving")
      never("leaving");
    else if (lately && row.created_at > lately) never("joined_lately");
    else if (dealt.has(row.id)) never("own_price");
    else if (row.moves_at !== null) {
      const again = row.moves_at > tomorrow ? row.moves_at : tomorrow;
      // A short price on its way to this one: told once it is what they pay.
      if (row.then_price_id === rise.price_id && row.price_id !== rise.price_id) {
        later("changing", again);
      } else if (Number(row.then_amount) === Number(rise.from_amount)) {
        later("changing", again);
      } else never("own_price");
    } else if (Number(row.amount) !== Number(rise.from_amount)) never("own_price");
    else if (unstarted.has(row.id)) later("not_started");
    else if (rise.skip_contracts && row.committed_until && row.committed_until > now) {
      later("contract", row.committed_until);
    } else if (row.holder_person_id && stopped.has(row.holder_person_id)) later("suspended");
    else if (row.state === "paused") later("paused");
    // Staff have still to answer whether they may go.
    else if (left) later("changing");
    else {
      // The whole notice from when they are told, however long ago the rise was planned.
      const least = soonestFor(row, Number(rise.notice_days), now, zone);
      const day = Date.parse(least) > Date.parse(rise.starts_at) ? least : rise.starts_at;
      const on = changing.has(row.id) ? null : firstPayment(row, day);
      if (!on) later("changing");
      else {
        out.set(row.id, {
          tell: "now",
          payer,
          facts: {
            plan: row.plan_title,
            from: Number(rise.from_amount),
            to: Number(rise.to_amount),
            currency: row.currency,
            every: { interval: row.interval, count: Number(row.interval_count) },
            on,
            // The last whole day is the one that many days after they are told.
            leaveBefore: dateAfter(now, Number(rise.leave_days) + 1, zone),
          },
        });
      }
    }
  }
  return out;
}

/** The one location a price is at when it is not the usual one, checked by `requirePrice`. */
export type PriceAt = { price: string; location: string | null };

/** One price that can go up, as staff pick it. */
export interface RisingPrice {
  planObject: string;
  planId: string;
  plan: string;
  priceId: string;
  /** The location whose own price it is; null: the usual one. */
  location: string | null;
  amount: number;
  currency: string;
  every: { interval: PriceInterval; count: number };
}

/** Every price paid each period, of every plan that is not in the Trash, with each location's own. */
export async function risingPrices(db: Db): Promise<RisingPrice[]> {
  const currency = await loadOrderCurrency(db);
  if (!currency) return [];
  const out: RisingPrice[] = [];
  for (const plan of listObjects()) {
    const prices = pricesOf(plan);
    if (!prices) continue;
    const { object, declared } = prices;
    const read = async (of: typeof plan) =>
      // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
      (await (db as Kysely<any>)
        .selectFrom(visibleSource(orgReader(db), of))
        .selectAll()
        .orderBy("id")
        .limit(MAX_PRICES * 10)
        .execute()) as ({ id: string } & Record<string, unknown>)[];
    const plans = new Map(
      (await read(plan)).map((r) => [
        r.id,
        String(rowValues(plan, r)[plan.titleField ?? "name"] ?? ""),
      ]),
    );
    const rows = await read(object);
    const own = await everyValue(
      db,
      object.name,
      rows.map((r) => r.id),
    );
    for (const row of rows) {
      const values = rowValues(object, row);
      const planId = String(values[declared.plan] ?? "");
      const unit = values[declared.unit];
      const amount = toMinorUnits(values[declared.amount], currency);
      if (!plans.has(planId) || !amount) continue;
      if (unit !== "week" && unit !== "month" && unit !== "year") continue;
      const base = {
        planObject: plan.name,
        planId,
        plan: plans.get(planId) ?? "",
        priceId: row.id,
        currency,
        every: { interval: unit, count: Number(values[declared.count] ?? 1) || 1 } as const,
      };
      out.push({ ...base, location: null, amount });
      for (const v of own) {
        if (v.record !== row.id || v.field !== declared.amount) continue;
        const there = toMinorUnits(v.value, currency);
        if (there) out.push({ ...base, location: v.location, amount: there });
      }
    }
  }
  return out.sort((a, b) => a.plan.localeCompare(b.plan) || a.amount - b.amount);
}

/** The price a rise names, as it is now, or refused. */
export async function requirePrice(db: Db, input: PriceAt): Promise<RisingPrice> {
  const found = (await risingPrices(db)).find(
    (p) => p.priceId === input.price && p.location === input.location,
  );
  const plan = found ? getObject(found.planObject) : undefined;
  if (!found || !plan) {
    throw new ValidationError("That price is not there any more. Pick another one.", {
      field: "price",
      rule: "price_gone",
    });
  }
  const now = await priceAt(db, plan, found.planId, found.priceId, {
    currency: found.currency,
    location: found.location,
  });
  return now ? { ...found, amount: now.amount } : found;
}
