// Moving a Person's home location, and what they pay with it (stage 168, ADRs 2282 and 2283). Apart
// from home.ts, which rules and prices read: this one changes subscriptions.
import { sql } from "kysely";
import { ConflictError, ForbiddenError, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import { type HandlerContext, recordHostChange } from "../operation.ts";
import { NO_MOVE } from "../subscriptions/changes.ts";
import { MOVE_ASK_AGAIN_MS } from "../subscriptions/moves.ts";
import { priceAt, pricesOf } from "../subscriptions/prices.ts";
import { addPeriods } from "../subscriptions/terms.ts";
import { rowUserId } from "../users.ts";
import { homesOf, loadHomeSettings, mainLocation, mayMoveHome } from "./home.ts";
import type { HomeSettings } from "./home-settings.ts";
import { byLocationFields } from "./values.ts";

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
}

/**
 * What a Person's running memberships would cost with their home at `location`. A membership moves
 * only when some location has its own price for it: with none, what was agreed stays agreed.
 */
export async function pricesWithHome(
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
    .where("state", "in", ["trialing", "active", "past_due", "unpaid", "paused"])
    .execute();
  const out: PlannedPrice[] = [];
  for (const row of rows) {
    const plan = getObject(row.plan_object);
    const prices = plan ? pricesOf(plan)?.object : undefined;
    if (!plan || !prices || !byLocationFields(prices).length) continue;
    if (!row.current_period_end || row.cancel_at_period_end || row.cancel_at) continue;
    // A price that is on its way to another was agreed at joining: the one it moves to is what
    // follows the home. A move this made before is this one's to make again.
    const joining =
      row.moves_at !== null && row.then_price_id !== null && row.then_price_id !== row.price_id;
    const priceId = joining ? row.then_price_id : row.price_id;
    if (!priceId) continue;
    const differs = await ctx.db
      .selectFrom("core_location_value")
      .select("location_id")
      .where("owner", "=", prices.name)
      .where("record_id", "=", priceId)
      .limit(1)
      .executeTakeFirst();
    if (!differs) continue;
    const price = await priceAt(ctx.db, plan, row.plan_id, priceId, {
      currency: row.currency,
      location,
    });
    if (!price?.every) continue;
    const was = joining ? (row.then_amount ?? price.amount) : row.amount;
    const pending = !joining && row.moves_at !== null ? row.then_amount : null;
    if (price.amount === (pending ?? was)) continue;
    const every = {
      interval: joining && row.then_interval ? row.then_interval : row.interval,
      count: joining && row.then_interval_count ? row.then_interval_count : row.interval_count,
    };
    const next = row.current_period_end;
    const from = joining
      ? (row.moves_at as string)
      : settings.priceStarts === "payment_after"
        ? addPeriods(next, row.interval, row.interval_count)
        : next;
    out.push({
      subscriptionId: row.id,
      title: row.plan_title,
      was,
      amount: price.amount,
      currency: row.currency,
      every,
      from,
      priceId,
      payer: row.payer_person_id,
      joining,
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
  const target = await ctx.db
    .selectFrom("core_location")
    .select(["id", "name", "state", "public"])
    .where("id", "=", location)
    .executeTakeFirst();
  if (!target || (by === "member" && !target.public)) {
    throw new ValidationError("There is no such location", { field: "location" });
  }
  if (target.state !== "open") {
    throw new ValidationError(`${target.name} is closed`, {
      field: "location",
      rule: "location_closed",
    });
  }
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
  const prices = moving
    ? await pricesWithHome(ctx, personId, location, await loadHomeSettings(ctx.db))
    : [];
  if (by === "member") assertAgreed(ctx, prices, agreed);
  const set = {
    location_id: location,
    set_at: ctx.now,
    set_by: by === "staff" && ctx.principal.kind === "staff" ? rowUserId(ctx.user) : null,
    ...(by === "member" && moving ? { moved_at: ctx.now } : {}),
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
    after: { homeLocation: location },
  });
  await movePrices(ctx, prices);
  return { from, prices };
}

function assertAgreed(
  ctx: HandlerContext,
  prices: readonly PlannedPrice[],
  agreed: AgreedPrices,
): void {
  const { principal } = ctx;
  const caller = principal.kind === "customer" ? principal.personId : null;
  const others = prices.find((p) => p.payer !== null && p.payer !== caller);
  if (others) {
    throw new ForbiddenError(
      `Someone else pays for ${others.title}, and its price would change. Ask us to move it.`,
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
 * have none. Someone who has one changes it as anyone does, never by joining. A visitor only typed
 * an address, so nothing is written for a Person who may already have something here.
 */
export async function joiningHome(
  ctx: HandlerContext,
  personId: string,
  asked: string | undefined,
): Promise<string | null> {
  if (asked === undefined) return null;
  const held = (await homesOf(ctx.db, [personId])).get(personId)?.location;
  if (held) {
    if (held === asked || ctx.principal.kind === "public") return held;
    throw new ValidationError("They already have a home location: change it first.", {
      field: "location",
      rule: "home_location",
      home: held,
    });
  }
  if (ctx.principal.kind === "public") {
    const known = await ctx.db
      .selectFrom("core_person as p")
      .select("p.id")
      .where("p.id", "=", personId)
      .where(({ or, exists, selectFrom }) =>
        or([
          exists(
            selectFrom("core_customer as c").select("c.id").whereRef("c.person_id", "=", "p.id"),
          ),
          exists(
            selectFrom("core_allowance as a")
              .select("a.record_id")
              .whereRef("a.person_id", "=", "p.id"),
          ),
        ]),
      )
      .executeTakeFirst();
    if (known) return asked;
  }
  await moveHome(ctx, personId, asked, "staff");
  return asked;
}
