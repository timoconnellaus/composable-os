// Moving a Person's home location, and what they pay with it (stage 168, ADRs 2282 and 2283). Apart
// from home.ts, which rules and prices read: this one changes subscriptions.
import { sql } from "kysely";
import { ConflictError, ForbiddenError, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import { type HandlerContext, recordHostChange } from "../operation.ts";
import { NO_MOVE } from "../subscriptions/changes.ts";
import { type DealWithHome, dealWithHome, onFirstPayments } from "../subscriptions/deals.ts";
import { MOVE_ASK_AGAIN_MS } from "../subscriptions/moves.ts";
import { priceAt, pricesOf } from "../subscriptions/prices.ts";
import { addPeriods } from "../subscriptions/terms.ts";
import { rowUserId } from "../users.ts";
import { isChild } from "../visibility/guardians.ts";
import { homeOf, homesOf, loadHomeSettings, mainLocation, mayMoveHome } from "./home.ts";
import type { HomeSettings } from "./home-settings.ts";
import { byLocationFields } from "./values.ts";

/** The states of a membership somebody has now. */
const RUNNING = ["trialing", "active", "past_due", "unpaid", "paused"] as const;

/** What someone pays that moves with their home. */
export interface HomePrice {
  subscriptionId: string;
  title: string;
  was: number;
  amount: number;
  currency: string;
  every: { interval: "week" | "month" | "year"; count: number };
  /** The payment the new amount starts with. */
  from: string;
}

interface PlannedPrice extends HomePrice {
  priceId: string;
  payer: string | null;
  /** Its price already moves to another one agreed at joining: that one follows, not this one. */
  joining: boolean;
  /** What a running offer, or a price for some people, is worked out from there. */
  deal: DealWithHome | null;
  /** What they pay stays the same. */
  same: boolean;
}

/**
 * What a Person's running memberships would cost with their home at `location`. A membership moves
 * only when some location has its own price for it: with none, what was agreed stays agreed.
 */
export async function pricesWithHome(
  ...from: Parameters<typeof planWithHome>
): Promise<PlannedPrice[]> {
  return (await planWithHome(...from)).filter((p) => !p.same);
}

/** The same, with the memberships whose offer is worked out anew and comes to what it was. */
async function planWithHome(
  ctx: Pick<HandlerContext, "db" | "now">,
  personId: string,
  location: string,
  settings: HomeSettings,
): Promise<PlannedPrice[]> {
  if (settings.priceStarts === "keep") return [];
  const rows = await ctx.db
    .selectFrom("core_subscription")
    .selectAll()
    .where("holder_person_id", "=", personId)
    .where("state", "in", RUNNING)
    .execute();
  const out: PlannedPrice[] = [];
  for (const row of rows) {
    const plan = getObject(row.plan_object);
    const prices = plan ? pricesOf(plan)?.object : undefined;
    if (!plan || !prices || !byLocationFields(prices).length) continue;
    if (!row.current_period_end || row.cancel_at_period_end || row.cancel_at) continue;
    // A price that is on its way to another was agreed at joining: the one it moves to is what
    // follows the home. A move this made before is this one's to make again.
    const next = row.current_period_end;
    const starts =
      settings.priceStarts === "payment_after"
        ? addPeriods(next, row.interval, row.interval_count)
        : next;
    // An offer that goes on comes off the new location's price; one on the first payments was
    // agreed, and the usual price it moves to follows.
    const deal = await dealWithHome(ctx.db, row, plan, location, starts, ctx.now);
    const joining =
      !deal &&
      row.moves_at !== null &&
      row.then_price_id !== null &&
      (row.then_price_id !== row.price_id || (await onFirstPayments(ctx.db, row)));
    const priceId = joining ? row.then_price_id : row.price_id;
    if (!priceId) continue;
    const differs = await ctx.db
      .selectFrom("core_location_value")
      .select("location_id")
      .where("owner", "=", prices.name)
      .where("record_id", "in", [priceId, deal?.want.priceId ?? priceId])
      .limit(1)
      .executeTakeFirst();
    if (!differs) continue;
    const there = await priceAt(ctx.db, plan, row.plan_id, priceId, {
      currency: row.currency,
      location,
    });
    if (!there?.every) continue;
    const price = deal?.want ?? there;
    const was = joining ? (row.then_amount ?? price.amount) : row.amount;
    const pending = !joining && row.moves_at !== null ? row.then_amount : null;
    const same = price.amount === (pending ?? was);
    if (same && !deal) continue;
    const every = deal
      ? { interval: deal.want.interval, count: deal.want.count }
      : {
          interval: joining && row.then_interval ? row.then_interval : row.interval,
          count: joining && row.then_interval_count ? row.then_interval_count : row.interval_count,
        };
    const from = joining ? (row.moves_at as string) : starts;
    out.push({
      subscriptionId: row.id,
      title: row.plan_title,
      was,
      amount: price.amount,
      currency: row.currency,
      every,
      from,
      priceId: deal?.want.priceId ?? priceId,
      payer: row.payer_person_id,
      joining,
      deal: deal?.set ?? null,
      same,
    });
  }
  return out;
}

/** Sets the moves `pricesWithHome` planned: the host asks the provider for each when it is due. */
async function movePrices(ctx: HandlerContext, planned: readonly PlannedPrice[]): Promise<void> {
  for (const p of planned) {
    // The provider may have been asked for the last move already: ask it again, for this one.
    const open = await ctx.db
      .selectFrom("core_subscription_change")
      .select(["id", "kind"])
      .where("subscription_id", "=", p.subscriptionId)
      .where("state", "in", ["requested", "waiting"])
      .executeTakeFirst();
    if (open && open.kind !== "move") {
      throw new ConflictError(
        `${p.title} has a change under way: move the home location when it is done.`,
        { rule: "home_change_open", subscriptionId: p.subscriptionId },
      );
    }
    if (p.deal) {
      ctx.write(
        ctx.db
          .updateTable("core_subscription_deal")
          .set({ ...p.deal, updated_at: ctx.now })
          .where("subscription_id", "=", p.subscriptionId),
      );
    }
    if (p.same) continue;
    ctx.write(
      ctx.db
        .updateTable("core_subscription")
        .set({
          ...(p.joining
            ? { then_amount: p.amount }
            : // Back to what they pay already, before anybody was asked: nothing moves.
              p.amount === p.was && !open
              ? NO_MOVE
              : {
                  moves_at: p.from,
                  then_price_id: p.priceId,
                  then_amount: p.amount,
                  then_interval: p.every.interval,
                  then_interval_count: p.every.count,
                }),
          version: sql<number>`version + 1`,
          updated_at: ctx.now,
        })
        .where("id", "=", p.subscriptionId),
    );
    if (open) {
      ctx.write(
        ctx.db
          .updateTable("core_subscription_change")
          .set({
            to_amount: p.amount,
            call_outcome: null,
            updated_at: new Date(Date.parse(ctx.now) - MOVE_ASK_AGAIN_MS).toISOString(),
          })
          .where("id", "=", open.id),
      );
    }
    recordHostChange(ctx, {
      object: "subscription",
      id: p.subscriptionId,
      action: "update",
      before: { amount: p.was },
      after: { movesAt: p.from, thenAmount: p.amount, why: "home_location" },
    });
  }
}

/** What a member was shown they would pay after moving, by subscription. */
export type AgreedPrices = readonly { subscriptionId: string; amount: number }[];

/**
 * Moves a Person's home, and what they pay with it. `by`: a member moving their own waits as the
 * business says, and agreed to the prices they were shown; one that someone else pays is not
 * theirs to change.
 */
export async function moveHome(
  ctx: HandlerContext,
  personId: string,
  location: string,
  by: "member" | "staff",
  agreed: AgreedPrices = [],
): Promise<{ from: string | null; prices: PlannedPrice[] }> {
  await requireOpen(ctx, location, by === "member");
  const held = (await homesOf(ctx.db, [personId])).get(personId) ?? null;
  const from = held?.location ?? (await mainLocation(ctx.db));
  if (from === location && held) return { from, prices: [] };
  // Saying for the first time that home is where it already is is no move.
  const moving = from !== location;
  if (by === "member" && moving) {
    const may = await mayMoveHome(ctx, personId);
    if (!may.can) {
      throw new ForbiddenError(
        may.from ? "Your home location can't change yet." : "Ask us to change your home location.",
        {
          rule: may.from ? "home_too_soon" : "home_by_staff",
          ...(may.from ? { from: may.from } : {}),
        },
      );
    }
  }
  const planned = moving
    ? await planWithHome(ctx, personId, location, await loadHomeSettings(ctx.db))
    : [];
  const prices = planned.filter((p) => !p.same);
  if (by === "member") assertAgreed(ctx, prices, agreed);
  keepHome(ctx, personId, { from, to: location, moved: by === "member" && moving });
  await movePrices(ctx, planned);
  return { from, prices };
}

/** A home can be put at an open location; `shown`: only at one the public is shown. */
export async function requireOpen(
  ctx: Pick<HandlerContext, "db">,
  location: string,
  shown: boolean,
): Promise<void> {
  const target = await ctx.db
    .selectFrom("core_location")
    .select(["name", "state", "public"])
    .where("id", "=", location)
    .executeTakeFirst();
  if (!target || (shown && !target.public)) {
    throw new ValidationError("There is no such location", { field: "location" });
  }
  if (target.state !== "open") {
    throw new ValidationError(`${target.name} is closed`, {
      field: "location",
      rule: "location_closed",
    });
  }
}

/** Prices are told at a location the caller is shown, or at a customer's own home. */
export async function requireQuotable(
  ctx: Pick<HandlerContext, "db" | "principal">,
  location: string | undefined,
): Promise<void> {
  const { principal } = ctx;
  if (location === undefined || principal.kind === "staff") return;
  if (principal.kind === "customer" && location === (await homeOf(ctx.db, principal.personId))) {
    return;
  }
  await requireOpen(ctx, location, true);
}

/** Writes where home is. `moved`: a member moved it themselves, which starts their wait. */
function keepHome(
  ctx: HandlerContext,
  personId: string,
  { from, to, moved = false }: { from: string | null; to: string; moved?: boolean },
): void {
  const set = {
    location_id: to,
    set_at: ctx.now,
    set_by: ctx.principal.kind === "staff" ? rowUserId(ctx.user) : null,
    ...(moved ? { moved_at: ctx.now } : {}),
  };
  ctx.write(
    ctx.db
      .insertInto("core_person_location")
      .values({ person_id: personId, moved_at: null, ...set })
      .onConflict((oc) => oc.column("person_id").doUpdateSet(set)),
  );
  recordHostChange(ctx, {
    object: "person",
    id: personId,
    action: "update",
    before: { homeLocation: from },
    after: { homeLocation: to },
  });
}

/** Which of them the signed-in customer pays, and which somebody else does. */
export function paidBy(
  { principal }: Pick<HandlerContext, "principal">,
  prices: readonly PlannedPrice[],
): { own: PlannedPrice[]; others: PlannedPrice[] } {
  const caller = principal.kind === "customer" ? principal.personId : null;
  return {
    own: prices.filter((p) => caller !== null && p.payer === caller),
    others: prices.filter((p) => caller === null || p.payer !== caller),
  };
}

function assertAgreed(
  ctx: HandlerContext,
  prices: readonly PlannedPrice[],
  agreed: AgreedPrices,
): void {
  const [other] = paidBy(ctx, prices).others;
  if (other) {
    throw new ForbiddenError(
      `Someone else pays for ${other.title}, and its price would change. Ask us to move it.`,
      { rule: "home_paid_by_other" },
    );
  }
  const same = prices.every((p) =>
    agreed.some((a) => a.subscriptionId === p.subscriptionId && a.amount === p.amount),
  );
  if (!same) {
    throw new ConflictError("The price changes with your location. Check it, then try again.", {
      rule: "home_prices",
      prices: prices.map(({ subscriptionId, amount }) => ({ subscriptionId, amount })),
    });
  }
}

/**
 * The home of someone starting something, where they say it (ADR 2282): kept as theirs when they
 * have none and nothing here yet. Joining never moves a home, so it never changes what anybody
 * already pays: someone who has a home, or who already holds something and so lives at the main
 * location, changes it as anyone does (`me.location.set`, `person.location.set`), whoever asks. A
 * visitor only typed an address, so nothing is written for a Person who may have something here.
 */
export async function joiningHome(
  ctx: HandlerContext,
  personId: string | null,
  asked: string | undefined,
): Promise<string | null> {
  if (asked === undefined) return null;
  const { principal } = ctx;
  const held = personId ? (await homesOf(ctx.db, [personId])).get(personId)?.location : undefined;
  // Their own home stays theirs, whether or not the public is shown it.
  if (held === asked && principal.kind !== "public") return held;
  await requireOpen(ctx, asked, principal.kind !== "staff");
  if (!personId) return asked;
  if (principal.kind === "public") {
    if (held) return held;
    if (await hasSomething(ctx, personId, { account: true })) return asked;
  } else {
    const own = principal.kind === "customer" && principal.personId === personId;
    const settled =
      held ??
      ((await hasSomething(ctx, personId)) ||
      // Which location a child's prices come from is their parent's to say.
      (own && (await isChild(ctx.db, personId)))
        ? await mainLocation(ctx.db)
        : null);
    if (settled === asked) return settled;
    if (settled) {
      throw new ValidationError("They already have a home location: change it first.", {
        field: "location",
        rule: "home_location",
        home: settled,
      });
    }
  }
  keepHome(ctx, personId, { from: await mainLocation(ctx.db), to: asked });
  return asked;
}

/**
 * Whether a Person already has a membership running or anything held here (a pass, a plan paid
 * once), or, with `account`, only an account.
 */
async function hasSomething(
  ctx: Pick<HandlerContext, "db">,
  personId: string,
  { account = false } = {},
): Promise<boolean> {
  const row = await ctx.db
    .selectFrom("core_person as p")
    .select("p.id")
    .where("p.id", "=", personId)
    .where(({ or, exists, selectFrom }) =>
      or([
        exists(
          selectFrom("core_subscription as s")
            .select("s.id")
            .whereRef("s.holder_person_id", "=", "p.id")
            .where("s.state", "in", RUNNING),
        ),
        exists(
          selectFrom("core_allowance as a")
            .select("a.record_id")
            .whereRef("a.person_id", "=", "p.id"),
        ),
        ...(account
          ? [
              exists(
                selectFrom("core_customer as c")
                  .select("c.id")
                  .whereRef("c.person_id", "=", "p.id"),
              ),
            ]
          : []),
      ]),
    )
    .executeTakeFirst();
  return row !== undefined;
}
