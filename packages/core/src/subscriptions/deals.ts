// What a membership is paid instead of its usual price (stage 170, ADR 2302): an offer, or a price
// only some people can have. Worked out when it starts (`joiningDeal`), kept in
// `core_subscription_deal` beside its checkout, and followed for as long as it runs.
//
// An offer on the first few payments is a price that moves by itself (ADR 2111): the provider is
// asked for the lower price, and later for the usual one. Free first payments are free time: the
// first charge is the day they are over. Neither is looked at again.
//
// One that stands on something (proof that has an end, a place in a family, another plan) is looked
// at every day by `sweepDeals`, for the next payment day: whether it will still stand that day, and
// what that payment comes to. A change is written as a price move for that day, the payer is told
// first, and the provider is only asked in the last two days, so what changes back before then never
// reaches them. Nothing a person has paid for changes: only the next payment.
import type { CoreDatabase } from "@composable-os/db";
import { jsonColumn } from "@composable-os/db";
import { type Kysely, type Selectable, sql } from "kysely";
import { businessDayAt } from "../ages/store.ts";
import { CODE_NOT_VALID, type DealBuyer, type FamilySteps, stepFor } from "../discounts/deal.ts";
import {
  amountWith,
  type DealHolds,
  holdsOf,
  type OffKind,
  type PlanCodeOutcome,
  type PlanDeal,
  workOutPlanDeal,
} from "../discounts/plan-deal.ts";
import { giveGift } from "../discounts/uses.ts";
import { ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { Guesses } from "../guesses.ts";
import { newId } from "../ids.ts";
import { homeOf } from "../locations/home.ts";
import type { HandlerContext } from "../operation.ts";
import type { PaymentsTarget } from "../orders/gateway.ts";
import { queuePriceMail } from "../proof/mail.ts";
import { whoFits } from "../who-can/enforce.ts";
import { childNumber, ON_PLAN_STATES, PersonFacts } from "../who-can/facts.ts";
import type { SubscriptionRow } from "./events.ts";
import {
  type PlanPrice,
  type PriceForSome,
  type PriceInterval,
  priceAt,
  priceForSome,
} from "./prices.ts";
import { addPeriods, type JoiningTerms, joiningTerms } from "./terms.ts";
import { closePage } from "./trial.ts";

type Db = Kysely<CoreDatabase>;
export type DealRow = Selectable<CoreDatabase["core_subscription_deal"]>;

const DAY = 86_400_000;
/** The provider is asked for a new price at most this long before the payment it is for. */
export const DEAL_ASK_WITHIN_MS = 2 * DAY;
/** A payer is told of a higher price at least this long before it is charged. */
export const DEAL_NOTICE_MS = 3 * DAY;
/** The most deals one tick looks at. */
export const DEALS_A_TICK = 50;

/** What joining on a price comes to, with the one deal on it. */
export interface JoiningDeal {
  /** The price as it is asked for: the offer's, moving to the usual one, or the price itself. */
  price: PlanPrice;
  /** The price as the business sells it: what the contract is, and what it goes back to. */
  usual: PlanPrice;
  deal: PlanDeal | null;
  /** A price only some people can have, and what it stands on (null: it stays theirs). */
  forSome: (PriceForSome & { holds: DealHolds | null }) | null;
  code: PlanCodeOutcome;
}

/** What a price for some people goes on standing on; null when it stays theirs, or ends by itself. */
export const standing = ({ usual, forSome }: JoiningDeal): DealHolds | null =>
  usual.next ? null : (forSome?.holds ?? null);

/** The price an offer makes of `price`. Free payments are free time instead (`dealTerms`). */
function priceWith(price: PlanPrice, deal: PlanDeal | null): PlanPrice {
  if (!deal || deal.gift || deal.amount === 0) return price;
  if (deal.payments === null) return { ...price, amount: deal.amount };
  return {
    ...price,
    amount: deal.amount,
    length: { unit: "payments", count: deal.payments },
    next: { ...price, length: null, next: null },
  };
}

/** The deal on a plan's price for whoever will hold it. Reads only. */
export async function joiningDeal(
  ctx: Pick<HandlerContext, "db" | "now">,
  input: {
    plan: ObjectDefinition;
    planId: string;
    price: PlanPrice;
    buyer: DealBuyer;
    code?: string | undefined;
    currency: string;
    guesses?: Guesses | undefined;
    /** A running plan being changed: only what is on every payment. */
    standing?: boolean | undefined;
    only?: string | undefined;
    ownSubscriptions?: readonly string[] | undefined;
    /** Where `price` was read (ADR 2283); left out, the home of whoever will hold it. */
    location?: string | null | undefined;
  },
): Promise<JoiningDeal> {
  const { plan, planId, price, buyer, currency } = input;
  const location = input.location ?? (await homeOf(ctx.db, buyer.holderId ?? buyer.personId));
  const some = await priceForSome(ctx.db, plan, planId, price.id, currency, location);
  let forSome: JoiningDeal["forSome"] = null;
  if (some) {
    const holder = buyer.holderId ?? buyer.personId;
    const facts =
      buyer.placedAs !== "public" && holder ? new PersonFacts(ctx.db, holder, ctx.now) : null;
    const answer = await whoFits(some.who, facts);
    // Let past by staff: it is theirs, and nothing it stood on can end.
    forSome = { ...some, holds: answer.fits ? holdsFor(some, answer.by) : null };
  }
  const { deal, code } = await workOutPlanDeal(
    ctx.db,
    { object: plan.name, id: planId },
    price,
    buyer,
    input.code,
    ctx.now,
    currency,
    {
      onlyForSome: some !== null,
      guesses: input.guesses,
      standing: input.standing,
      only: input.only,
      ownSubscriptions: input.ownSubscriptions,
    },
  );
  return { price: priceWith(price, deal), usual: price, deal, forSome, code };
}

const holdsFor = (some: PriceForSome, by: Parameters<typeof holdsOf>[2]) => {
  const spec = some.object.whoCan;
  if (!spec) return null;
  const { who } = some;
  return holdsOf(
    some.object,
    {
      [spec.who]: who.who,
      [spec.proofs]: who.proofs,
      ...(spec.plans ? { [spec.plans]: who.plans } : {}),
    },
    by,
  );
};

/** What the terms are worked out from: all of the deal that a waiting start keeps (health-wait.ts). */
export interface AgreedPrice {
  price: PlanPrice;
  usual: PlanPrice;
  deal: Pick<PlanDeal, "gift" | "amount" | "payments"> | null;
}

export const agreedPrice = ({ price, usual, deal }: JoiningDeal): AgreedPrice => ({
  price,
  usual,
  deal: deal && { gift: deal.gift, amount: deal.amount, payments: deal.payments },
});

/** What joining means with the deal on it: `joiningTerms`, the contract still the price's own. */
export function dealTerms(
  joined: AgreedPrice,
  terms: Omit<Parameters<typeof joiningTerms>[0], "price">,
): JoiningTerms {
  const { deal, usual, price } = joined;
  if (deal && !deal.gift && deal.amount === 0 && deal.payments && usual.every) {
    // Free payments are free time, after the trial when there is one too.
    const { startsAt = null } = terms;
    const from = terms.trialDays
      ? new Date(Date.parse(startsAt ?? terms.now) + terms.trialDays * DAY).toISOString()
      : (startsAt ?? terms.freeUntil ?? terms.now);
    const free = joiningTerms({
      ...terms,
      price: usual,
      trialDays: null,
      startsAt: null,
      freeUntil: addPeriods(from, usual.every.interval, usual.every.count * deal.payments),
    });
    // From the day they chose to start (ADR 2213), when that is not today.
    return { ...free, startsLater: startsAt };
  }
  const worked = joiningTerms({ ...terms, price });
  if (price === usual || !deal || deal.gift) return worked;
  const { committedUntil, stopsAt } = joiningTerms({ ...terms, price: usual });
  return { ...worked, committedUntil, stopsAt };
}

/** Whether this start's page must be given its free time as a date, not the plan's trial days. */
export const freeByOffer = (joined: JoiningDeal): boolean =>
  joined.deal !== null && !joined.deal.gift && joined.deal.amount === 0;

/** A code that does not apply is refused, with one answer whatever the reason (ADR 0693). */
export function refuseCode(ctx: HandlerContext, { code }: JoiningDeal): void {
  if (!code.given || code.valid) return;
  throw new ValidationError(CODE_NOT_VALID, {
    rule: "code_not_valid",
    field: "code",
    ...(ctx.principal.kind === "staff" ? { reason: code.reason } : {}),
  });
}

// --- Starting ----------------------------------------------------------------------------------

/**
 * Checkouts of this holder that hold an offer and were never confirmed. Only their own: someone
 * counted as the same person (a shared mobile) may have a page open that is not theirs to close.
 */
export async function openHolds(db: Db, holderId: string): Promise<{ id: string; ref: string }[]> {
  const rows = await db
    .selectFrom("core_discount_use as u")
    .innerJoin("core_subscription_checkout as c", "c.id", "u.subscription_id")
    .select(["c.id", "c.ref"])
    .where("u.person_id", "=", holderId)
    .where("u.state", "=", "held")
    .where("c.subscription_ref", "is", null)
    .execute();
  return rows;
}

/**
 * Gives back the offers this person's own earlier pages hold, closing each page first so it cannot
 * be paid as well. One that was paid, or that the provider cannot answer for, keeps its use.
 */
export async function releaseOwnHolds(
  ctx: HandlerContext,
  target: PaymentsTarget,
  holderId: string,
): Promise<string[]> {
  const released: string[] = [];
  for (const { id, ref } of await openHolds(ctx.db, holderId)) {
    if ((await closePage(ctx, target, ref)) !== "expired") continue;
    ctx.write(
      ctx.db
        .updateTable("core_discount_use")
        .set({ state: "released", updated_at: ctx.now })
        .where("subscription_id", "=", id)
        .where("state", "=", "held"),
    );
    released.push(id);
  }
  return released;
}

/** A deal's own columns, as worked out on one plan's price; null when there is nothing to keep. */
function dealColumns(planId: string, joined: JoiningDeal) {
  const { deal, forSome, usual } = joined;
  const { every } = usual;
  if (!every) return null;
  const base = {
    plan_id: planId,
    price_id: usual.id,
    interval: every.interval,
    interval_count: every.count,
  };
  if (deal && !deal.gift) {
    return {
      ...base,
      source: "offer" as const,
      kind: deal.kind,
      discount_object: deal.discountObject,
      discount_id: deal.discountId,
      title: deal.title,
      off_kind: deal.off.kind,
      off_value: deal.off.value,
      amount: deal.amount,
      usual_amount: usual.amount,
      usual_price_id: usual.id,
      usual_interval: every.interval,
      usual_interval_count: every.count,
      payments: deal.payments,
      holds: deal.holds ? JSON.stringify(deal.holds) : null,
      steps: deal.steps ? JSON.stringify({ ...deal.steps, plans: deal.stepPlans }) : null,
      child: deal.child,
    };
  }
  // A price only some people can have, that they may stop being able to: with one to go to. One that
  // moves by itself was agreed whole, as an offer on the first payments is: nothing else moves it.
  if (standing(joined) && forSome?.after?.every) {
    const { after } = forSome;
    return {
      ...base,
      source: "price" as const,
      kind: null,
      discount_object: null,
      discount_id: null,
      title: forSome.who.title,
      off_kind: "price" as const,
      off_value: usual.amount,
      amount: usual.amount,
      usual_amount: after.amount,
      usual_price_id: after.id,
      usual_interval: forSome.after.every.interval,
      usual_interval_count: forSome.after.every.count,
      payments: null,
      holds: JSON.stringify(standing(joined)),
      steps: null,
      child: null,
    };
  }
  return null;
}
type DealColumns = NonNullable<ReturnType<typeof dealColumns>>;

/** Keeps the deal with its checkout, and holds the offer's use while its page can be paid. */
export function writeJoiningDeal(
  ctx: HandlerContext,
  input: {
    subscriptionId: string;
    planId: string;
    holderId: string;
    joined: JoiningDeal;
    /** When the provider's page closes. */
    expiresAt: string | null;
  },
): void {
  const { subscriptionId, planId, holderId, joined, expiresAt } = input;
  const { deal } = joined;
  const columns = dealColumns(planId, joined);
  if (columns) {
    ctx.write(
      ctx.db.insertInto("core_subscription_deal").values({
        ...columns,
        subscription_id: subscriptionId,
        state: "opened",
        created_at: ctx.now,
        updated_at: ctx.now,
      }),
    );
  }
  if (!deal) return;
  ctx.write(
    ctx.db.insertInto("core_discount_use").values({
      id: newId("discountUse"),
      discount_object: deal.discountObject,
      discount_id: deal.discountId,
      code_object: deal.codeObject,
      code_id: deal.codeId,
      kind: deal.kind,
      person_id: holderId,
      order_id: null,
      subscription_id: subscriptionId,
      state: "held",
      // What it takes off in the first year; a gift takes off nothing.
      amount: deal.gift ? 0 : deal.saves,
      gift: deal.gift?.words ?? null,
      gift_object: deal.gift?.item?.object ?? null,
      gift_id: deal.gift?.item?.id ?? null,
      max_uses: deal.limits.maxUses,
      max_per_person: deal.limits.maxPerPerson,
      code_max_uses: deal.limits.codeMaxUses,
      // An hour past the page: a payment made in its last minute still finds its offer held.
      expires_at: new Date(
        (expiresAt ? Date.parse(expiresAt) : Date.parse(ctx.now) + DAY) + 3_600_000,
      ).toISOString(),
      created_at: ctx.now,
      updated_at: ctx.now,
    }),
  );
}

/** The provider confirmed the subscription: its deal runs, its offer is used, its gift is given. */
export async function followDealStart(ctx: HandlerContext, row: SubscriptionRow): Promise<void> {
  const [deal, uses] = await Promise.all([
    dealOf(ctx.db, row.id),
    ctx.db
      .selectFrom("core_discount_use")
      .selectAll()
      .where("subscription_id", "=", row.id)
      .where("state", "=", "held")
      .execute(),
  ]);
  if (deal) {
    ctx.write(
      ctx.db
        .updateTable("core_subscription_deal")
        .set({
          state: "running",
          check_at: deal.holds ? ctx.now : null,
          updated_at: ctx.now,
        })
        .where("subscription_id", "=", row.id),
    );
  }
  for (const use of uses) {
    ctx.write(
      ctx.db
        .updateTable("core_discount_use")
        .set({ state: "used", updated_at: ctx.now })
        .where("id", "=", use.id),
    );
    await giveGift(ctx, use);
  }
  // Another child's plan has started: nothing of theirs changes, but who is second may have.
  await lookAgainAtFamily(ctx, row.holder_person_id);
}

// --- While it runs -----------------------------------------------------------------------------

export async function dealOf(db: Db, subscriptionId: string): Promise<DealRow | null> {
  const row = await db
    .selectFrom("core_subscription_deal")
    .selectAll()
    .where("subscription_id", "=", subscriptionId)
    .executeTakeFirst();
  return row ?? null;
}

const holdsIn = (deal: Pick<DealRow, "holds">) => jsonColumn(deal.holds) as DealHolds | null;
const stepsIn = (deal: Pick<DealRow, "steps">) =>
  jsonColumn(deal.steps) as (FamilySteps & { plans?: string[] }) | null;

/** Looks at the running deals of these People again at the next tick. */
export function lookAgain(ctx: HandlerContext, personIds: readonly string[]): void {
  if (!personIds.length) return;
  ctx.write(
    ctx.db
      .updateTable("core_subscription_deal")
      .set({ check_at: ctx.now })
      .where("state", "=", "running")
      .where("holds", "is not", null)
      .where("subscription_id", "in", (eb) =>
        eb
          .selectFrom("core_subscription")
          .select("id")
          .where("holder_person_id", "in", [...personIds]),
      ),
  );
}

/** Someone's family, themselves included: who a family offer counts. */
export async function lookAgainAtFamily(ctx: HandlerContext, personId: string | null) {
  if (!personId) return;
  const { rows } = await sql<{ id: string }>`SELECT DISTINCT theirs.dependant_id AS id
    FROM core_person_link mine JOIN core_person_link theirs ON theirs.guardian_id = mine.guardian_id
    WHERE mine.dependant_id = ${personId}`.execute(ctx.db);
  lookAgain(
    ctx,
    rows.map((row) => row.id),
  );
}

export interface DealPrice {
  amount: number;
  priceId: string | null;
  interval: PriceInterval;
  count: number;
}

/** Whether what a deal stands on is still true on the day of `at`, and which child they are. */
async function standsOn(
  db: Db,
  deal: DealRow,
  sub: SubscriptionRow,
  at: string,
  now: string,
): Promise<{ stands: boolean; child: number | null }> {
  const holds = holdsIn(deal);
  const holder = sub.holder_person_id;
  if (!holds) return { stands: true, child: null };
  if (!holder) return { stands: false, child: null };
  const steps = stepsIn(deal);
  if (steps) {
    const child = await childNumber(db, holder, steps.plans ?? [], at, now);
    return { stands: stepFor(steps, child) > 0, child };
  }
  if (holds.proofs) {
    const day = await businessDayAt(db, at);
    let query = db
      .selectFrom("core_person_proof")
      .select("id")
      .where("person_id", "=", holder)
      .where("state", "=", "approved")
      .where("good_until", ">=", day);
    if (holds.proofs.length) query = query.where("kind_id", "in", holds.proofs);
    if (await query.limit(1).executeTakeFirst()) return { stands: true, child: null };
  }
  const facts = new PersonFacts(db, holder, now);
  if (holds.families && (await facts.family(at))) return { stands: true, child: null };
  if (holds.plans) {
    const others = await db
      .selectFrom("core_subscription")
      .select("plan_id")
      .where("holder_person_id", "=", holder)
      .where("id", "!=", sub.id)
      .where("state", "in", [...ON_PLAN_STATES])
      .execute();
    const on = new Set(others.map((row) => row.plan_id));
    if (holds.plans.length ? holds.plans.some((plan) => on.has(plan)) : on.size > 0) {
      return { stands: true, child: null };
    }
  }
  return { stands: false, child: null };
}

/** What the payment on `at` comes to: the deal's price while it stands, else the usual one. */
async function priceOn(db: Db, deal: DealRow, sub: SubscriptionRow, at: string, now: string) {
  const { stands, child } = await standsOn(db, deal, sub, at, now);
  const usual: DealPrice = {
    amount: deal.usual_amount,
    priceId: deal.usual_price_id,
    interval: deal.usual_interval,
    count: deal.usual_interval_count,
  };
  if (!stands) return { price: usual, stands, child };
  const steps = stepsIn(deal);
  const amount =
    deal.source === "price"
      ? Number(deal.off_value)
      : amountWith(
          {
            kind: (deal.off_kind ?? "percent") as OffKind,
            value: steps && child ? stepFor(steps, child) : Number(deal.off_value),
          },
          deal.usual_amount,
        );
  return {
    price: {
      amount,
      priceId: deal.price_id,
      interval: deal.interval,
      count: deal.interval_count,
    },
    stands,
    child,
  };
}

/** What a deal is worked out from once its holder's home is elsewhere, kept in its row. */
export type DealWithHome = Partial<Pick<DealRow, "amount" | "usual_amount" | "off_value">>;

/**
 * A running deal with its holder's home at `location` (ADR 2283): the offer comes off that
 * location's price, and a price for some people is that location's own. Null: there is no deal to
 * follow (none, one on the first payments, or one whose price cannot be read there).
 */
export async function dealWithHome(
  db: Db,
  sub: SubscriptionRow,
  plan: ObjectDefinition,
  location: string,
  at: string,
  now: string,
): Promise<{ want: DealPrice; set: DealWithHome } | null> {
  const deal = dealNow(await dealOf(db, sub.id), sub);
  if (deal?.state !== "running" || deal.payments !== null) return null;
  const there = async (id: string | null) =>
    id ? await priceAt(db, plan, sub.plan_id, id, { currency: sub.currency, location }) : null;
  const usual = await there(deal.usual_price_id);
  const own = deal.source === "price" ? await there(deal.price_id) : usual;
  if (!usual || !own) return null;
  const set: DealWithHome = {
    usual_amount: usual.amount,
    ...(deal.source === "price" ? { off_value: own.amount } : {}),
  };
  const { price, stands } = await priceOn(db, { ...deal, ...set }, sub, at, now);
  return { want: price, set: { ...set, ...(stands ? { amount: price.amount } : {}) } };
}

/** Whether what is paid now is an offer on the first payments: the price it moves to is next. */
export async function onFirstPayments(db: Db, sub: SubscriptionRow): Promise<boolean> {
  if (sub.moves_at === null) return false;
  const deal = dealNow(await dealOf(db, sub.id), sub);
  return deal?.source === "offer" && deal.payments !== null && deal.amount === sub.amount;
}

/** More to pay, or paid at other times: said before it is charged. */
const needsNotice = (from: DealPrice, to: DealPrice) =>
  to.amount > from.amount || to.interval !== from.interval || to.count !== from.count;

const samePrice = (a: DealPrice, b: DealPrice) =>
  a.amount === b.amount && a.interval === b.interval && a.count === b.count;

/** What a plan changed to is paid, with the deal that goes on. */
export interface ChangedDeal {
  joined: JoiningDeal;
  kept: DealRow | null;
}

/**
 * The deal on the plan someone changes to: the offer they have on every payment, when it is for
 * that plan too, or the plan's own price for people like them. Changing plan is not a new purchase:
 * it brings no new offer, and one on the first few payments ends.
 */
export async function changedDeal(
  ctx: Pick<HandlerContext, "db" | "now">,
  row: SubscriptionRow,
  to: {
    object: string;
    recordId: string;
    unitPrice: number;
    price?: PlanPrice | null | undefined;
    recurring?: { interval: PriceInterval; count: number } | undefined;
  },
): Promise<ChangedDeal> {
  const kept = await dealOf(ctx.db, row.id);
  const usual: PlanPrice = to.price ?? {
    id: null,
    amount: to.unitPrice,
    every: to.recurring ? { interval: to.recurring.interval, count: to.recurring.count } : null,
    length: null,
    next: null,
    shown: true,
    position: 0,
  };
  const plan = getObject(to.object);
  const joined: JoiningDeal = plan
    ? await joiningDeal(ctx, {
        plan,
        planId: to.recordId,
        price: usual,
        buyer: {
          personId: row.holder_person_id,
          holderId: row.holder_person_id,
          placedAs: "customer",
        },
        currency: row.currency,
        standing: true,
        only: (kept?.state === "running" && kept.payments === null && kept.discount_id) || NO_OFFER,
        ownSubscriptions: [row.id],
      })
    : { price: usual, usual, deal: null, forSome: null, code: { given: false } };
  return { joined, kept };
}
/** No record's id: nothing new is taken up. */
const NO_OFFER = "-";

/** Keeps what `changedDeal` worked out: this deal's own once the change is made (`sweepDeals`). */
export function writeNextDeal(
  ctx: HandlerContext,
  row: SubscriptionRow,
  planId: string,
  { joined, kept }: ChangedDeal,
  at: string,
): void {
  const next = dealColumns(planId, joined);
  if (kept && kept.state !== "over") {
    ctx.write(
      ctx.db
        .updateTable("core_subscription_deal")
        .set({
          next: next ? JSON.stringify(next) : null,
          ...(next ? { check_at: at } : {}),
          updated_at: ctx.now,
        })
        .where("subscription_id", "=", row.id),
    );
    return;
  }
  if (!next) return;
  const values = {
    ...next,
    state: "running" as const,
    next: null,
    check_at: at,
    told_amount: null,
    updated_at: ctx.now,
  };
  ctx.write(
    ctx.db
      .insertInto("core_subscription_deal")
      .values({ ...values, subscription_id: row.id, created_at: ctx.now })
      .onConflict((oc) => oc.column("subscription_id").doUpdateSet(values)),
  );
}

const nextOf = (deal: DealRow) => jsonColumn(deal.next) as DealColumns | null;

/** The deal as it is on the plan the subscription is on now; null when it is on another. */
export function dealNow(deal: DealRow | null, sub: Pick<SubscriptionRow, "plan_id" | "price_id">) {
  if (!deal || deal.state === "over") return null;
  if (deal.plan_id === sub.plan_id && [deal.price_id, deal.usual_price_id].includes(sub.price_id)) {
    return deal;
  }
  const next = nextOf(deal);
  if (next && next.plan_id === sub.plan_id && next.price_id === sub.price_id) {
    return { ...deal, ...next, next: null } as DealRow;
  }
  return null;
}

/**
 * The offer that came off a period paid at `amount`, for its order: the usual price, less what the
 * offer took. Null when what was paid is a price of the plan's own.
 */
export async function offOf(
  db: Db,
  sub: { id: string | null; plan_id: string; price_id: string | null },
  amount: number,
): Promise<{
  kind: "code" | "automatic";
  object: string;
  id: string;
  percent: number | null;
  amount: number;
} | null> {
  const deal = sub.id ? dealNow(await dealOf(db, sub.id), sub) : null;
  if (!deal?.kind || !deal.discount_object || !deal.discount_id) return null;
  if (deal.amount !== amount || deal.usual_amount <= amount) return null;
  return {
    kind: deal.kind,
    object: deal.discount_object,
    id: deal.discount_id,
    percent: deal.off_kind === "percent" && !deal.steps ? Number(deal.off_value) : null,
    amount: deal.usual_amount - amount,
  };
}

/** The deals due a look now. */
const dueDeals = (db: Db, now: string) =>
  db
    .selectFrom("core_subscription_deal")
    .selectAll()
    .where("state", "=", "running")
    .where("check_at", "<=", now)
    .orderBy("check_at")
    .orderBy("subscription_id")
    .limit(DEALS_A_TICK);

export async function anyDealDue(db: Db, now: string): Promise<boolean> {
  return (await dueDeals(db, now).execute()).length > 0;
}

/**
 * The host step (`subscription.dealSweep`): for each deal due a look, what its next payment comes
 * to, written as a price move for that day when it differs from what would be charged.
 */
export async function sweepDeals(
  ctx: HandlerContext,
): Promise<{ looked: number; changed: number }> {
  let changed = 0;
  const due = await dueDeals(ctx.db, ctx.now).execute();
  for (const kept of due) {
    const sub = await ctx.db
      .selectFrom("core_subscription")
      .selectAll()
      .where("id", "=", kept.subscription_id)
      .executeTakeFirst();
    const save = (set: Partial<DealRow>) =>
      ctx.write(
        ctx.db
          .updateTable("core_subscription_deal")
          // biome-ignore lint/suspicious/noExplicitAny: a row's own columns, as read.
          .set({ ...(set as any), updated_at: ctx.now })
          .where("subscription_id", "=", kept.subscription_id),
      );
    const deal = sub ? dealNow(kept, sub) : null;
    const tomorrow = new Date(Date.parse(ctx.now) + DAY).toISOString();
    // A change of plan or price under way first: what this deal comes to is decided after it.
    const open = await ctx.db
      .selectFrom("core_subscription_change")
      .select("id")
      .where("subscription_id", "=", kept.subscription_id)
      .where("state", "in", ["requested", "waiting"])
      .where("expires_at", ">", ctx.now)
      .limit(1)
      .executeTakeFirst();
    if (sub && open) {
      save({ check_at: tomorrow });
      continue;
    }
    if (!sub || !deal || sub.state === "ended" || sub.state === "expired") {
      save({ state: "over", check_at: null });
      continue;
    }
    // Taken over to the plan they changed to: kept as this deal's own.
    if (deal !== kept) {
      const { subscription_id: _id, created_at: _at, updated_at: _to, ...own } = deal;
      save({ ...own, check_at: deal.holds ? ctx.now : null });
      continue;
    }
    // Agreed for so many payments, or for good: nothing changes it.
    if (!deal.holds) {
      save({ check_at: null });
      continue;
    }
    const end = sub.current_period_end;
    if (
      sub.state !== "active" ||
      !end ||
      end <= ctx.now ||
      sub.cancel_at !== null ||
      sub.cancel_at_period_end
    ) {
      save({ check_at: tomorrow });
      continue;
    }
    const { price: want, stands, child } = await priceOn(ctx.db, deal, sub, end, ctx.now);
    const paid: DealPrice = {
      amount: sub.amount,
      priceId: sub.price_id,
      interval: sub.interval,
      count: sub.interval_count,
    };
    const next: DealPrice =
      sub.moves_at !== null && sub.then_amount !== null && sub.then_interval !== null
        ? {
            amount: sub.then_amount,
            priceId: sub.then_price_id,
            interval: sub.then_interval,
            count: sub.then_interval_count ?? 1,
          }
        : paid;
    if (samePrice(want, next)) {
      save({ check_at: tomorrow, child: child ?? deal.child });
      continue;
    }
    const soon = Date.parse(end) - Date.parse(ctx.now) < DEAL_NOTICE_MS;
    // Dearer, and too late to say so before it is charged: from the payment after. A deal that still
    // stands may be dearer too (the third child is the second now).
    if (
      soon &&
      needsNotice(paid, want) &&
      (stands || !(await toldOfProof(ctx.db, sub, deal, end)))
    ) {
      save({ check_at: new Date(Date.parse(end) + 3_600_000).toISOString() });
      continue;
    }
    const stays = samePrice(want, paid);
    ctx.write(
      ctx.db
        .updateTable("core_subscription")
        .set({
          moves_at: stays ? null : end,
          then_price_id: stays ? null : want.priceId,
          then_amount: stays ? null : want.amount,
          then_interval: stays ? null : want.interval,
          then_interval_count: stays ? null : want.count,
          // One written from an older read is refused, with everything here (core_subscription_stale):
          // the next tick looks again.
          state: sub.state,
          updated_at: ctx.now,
          version: sub.version + 1,
        })
        .where("id", "=", sub.id),
    );
    save({
      check_at: tomorrow,
      child: child ?? deal.child,
      told_amount: want.amount,
      ...(stands && deal.source === "offer" ? { amount: want.amount } : {}),
    });
    await queuePriceMail(ctx, sub, { from: paid, to: want, on: end, title: deal.title });
    changed += 1;
  }
  return { looked: due.length, changed };
}

/**
 * Whether they were told, in time for the payment on `at`, that the proof this stands on ends before
 * it: of the last to run out, so a notice of last year's says nothing of this year's, and one that
 * staff ended early was never told of.
 */
async function toldOfProof(
  db: Db,
  sub: SubscriptionRow,
  deal: DealRow,
  at: string,
): Promise<boolean> {
  const holds = holdsIn(deal);
  if (!holds?.proofs || !sub.holder_person_id) return false;
  let query = db
    .selectFrom("core_person_proof")
    .select(["good_until", "told_at"])
    .where("person_id", "=", sub.holder_person_id)
    .where("state", "in", ["approved", "ended"])
    .where("good_until", "is not", null);
  if (holds.proofs.length) query = query.where("kind_id", "in", holds.proofs);
  const last = await query
    .orderBy("good_until", "desc")
    .orderBy("decided_at", "desc")
    .limit(1)
    .executeTakeFirst();
  return (
    last?.told_at != null &&
    String(last.good_until) < (await businessDayAt(db, at)) &&
    Date.parse(at) - Date.parse(last.told_at) >= DEAL_NOTICE_MS
  );
}
