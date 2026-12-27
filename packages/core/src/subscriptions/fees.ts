// Joining fees (stage 160, ADR 2200). A plan object that declares `sellable.recurring.joiningFees`
// keeps each fee as a record of its own: a name and an amount, on a plan or on one of its prices.
// They are charged once, with the first payment, each as its own line.
//
// Read here for the quote, the start and an order for a plan paid once, so what someone is shown
// and what they are charged come from the same place. What was agreed is kept on the checkout: a
// fee changed later touches nobody who has started.
//
// Nobody is charged one again while they stay: a person who already holds a plan of the same kind,
// or whose last one ended within a day, moves without a fee. A visitor who only typed an address
// is new to the host (as for a trial, ADR 0489): signed in, they are known.
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { getObject } from "../fields/index.ts";
import type { JoiningFeesDefinition, ObjectDefinition } from "../fields/types.ts";
import { homeOf } from "../locations/home.ts";
import { byLocationFields, everyValue } from "../locations/values.ts";
import { toMinorUnits } from "../orders/settings.ts";
import { viewColumnOf } from "../records/columns.ts";
import { type AnyRow, orgReader, visibleSource } from "../visibility/index.ts";

type Db = Kysely<CoreDatabase>;

/** What an order's line for a fee names as its object: the host's own line, priced by the host. */
export const FEE_LINE = "fee";
/** The finance category a fee's money is counted in. */
export const FEE_CATEGORY = { key: "fees", label: "Fees" };
/** The most fees charged at one start: what the provider's page is given (its limit is 20 lines). */
export const MAX_JOINING_FEES = 10;
/** How long after one plan ends the next still counts as staying. */
export const NO_BREAK_MS = 24 * 60 * 60 * 1000;

/** One joining fee, in minor units, as its record says now or as it was agreed. */
export interface JoiningFee {
  id: string;
  name: string;
  amount: number;
  /** Not given back when they leave in the cooling-off days (ADR 2214). */
  kept?: true;
}

export const feesTotal = (fees: readonly { amount: number }[]): number =>
  fees.reduce((sum, fee) => sum + fee.amount, 0);

function feesOf(
  plan: ObjectDefinition,
): { object: ObjectDefinition; declared: JoiningFeesDefinition } | null {
  const declared = plan.sellable?.recurring?.joiningFees;
  const object = declared ? getObject(declared.object) : undefined;
  return declared && object ? { object, declared } : null;
}

/** The fees of a plan bought at `priceId`: the plan's own and that price's, in their order. */
export async function joiningFees(
  db: Db,
  plan: ObjectDefinition,
  planId: string,
  priceId: string | null,
  currency: string,
  /** The home location whose own amounts are read (ADR 2283); null: the usual ones. */
  location: string | null,
): Promise<JoiningFee[]> {
  const found = feesOf(plan);
  if (!found) return [];
  const { object, declared } = found;
  const columnOf = (name: string | undefined) => {
    const field = name ? object.fields.find((f) => f.name === name) : undefined;
    return field ? viewColumnOf(field) : null;
  };
  const planColumn = columnOf(declared.plan);
  if (!planColumn) return [];
  const rows = (await db
    .selectFrom(visibleSource(orgReader(db), object))
    .selectAll()
    .where(sql.ref(planColumn), "=", planId)
    .orderBy("id")
    .limit(100)
    .execute()) as AnyRow[];
  const read = (row: AnyRow, name: string | undefined) => {
    const column = columnOf(name);
    return column ? (row[column] ?? null) : null;
  };
  const differs = byLocationFields(object).includes(declared.amount);
  const own = new Map(
    (location && differs
      ? await everyValue(
          db,
          object.name,
          rows.map((row) => String(row.id)),
        )
      : []
    )
      .filter((v) => v.location === location && v.field === declared.amount)
      .map((v) => [v.record, v.value]),
  );
  return rows
    .flatMap((row) => {
      const on = read(row, declared.price);
      if (on !== null && on !== "" && on !== priceId) return [];
      const amount = toMinorUnits(own.get(String(row.id)) ?? read(row, declared.amount), currency);
      const name = String(read(row, declared.name) ?? "").trim();
      if (amount === null || amount <= 0 || !name) return [];
      const kept = read(row, declared.kept);
      return [
        {
          id: String(row.id),
          name,
          amount,
          ...(kept === true || kept === 1 ? { kept: true as const } : {}),
          order: Number(read(row, declared.order) ?? 0),
        },
      ];
    })
    .sort((a, b) => a.order - b.order)
    .slice(0, MAX_JOINING_FEES)
    .map(({ order: _order, ...fee }) => fee);
}

/**
 * Whether `personId` holds a plan of `planObject` now, or held one until less than a day ago:
 * moving from it is not joining. One that never started (its first payment did not go through) is
 * not held. Only this Person: a child whose parent is a member still joins.
 */
export async function alreadyMember(
  db: Db,
  personId: string,
  planObject: string,
  now: string,
): Promise<boolean> {
  const since = new Date(Date.parse(now) - NO_BREAK_MS).toISOString();
  const running = await db
    .selectFrom("core_subscription")
    .select("id")
    .where("holder_person_id", "=", personId)
    .where("plan_object", "=", planObject)
    .where((eb) =>
      eb.or([
        eb("state", "in", ["trialing", "active", "past_due", "unpaid", "paused"]),
        eb.and([eb("state", "=", "ended"), eb("ended_at", ">", since)]),
      ]),
    )
    .executeTakeFirst();
  if (running) return true;
  // A plan paid once, upfront: what its order covers.
  const upfront = await db
    .selectFrom("core_order as o")
    .innerJoin("core_order_line as l", "l.order_id", "o.id")
    .select("o.id")
    // Bought for a child, it is the child who joined, not the parent who paid (ADR 2231).
    .where((eb) => eb(eb.fn.coalesce("o.for_person_id", "o.person_id"), "=", personId))
    .where("o.state", "=", "paid")
    .where("o.period_end", ">", since)
    .where("l.price_id", "is not", null)
    .where("l.object_type", "=", planObject)
    .executeTakeFirst();
  return Boolean(upfront);
}

/** Who is joining, for whether the fees are theirs to pay. */
export interface Joiner {
  /** Who will hold the plan; null: nobody the host knows (a visitor). */
  personId: string | null;
  /** Fees staff left out for this person. */
  leaveOut?: readonly string[] | undefined;
  /** The home location they join at (ADR 2283); left out, the one they have. */
  location?: string | null | undefined;
}

/** The fees this person is charged on joining. */
export async function feesFor(
  db: Db,
  plan: ObjectDefinition,
  bought: { planId: string; priceId: string | null; currency: string; now: string },
  joiner: Joiner,
): Promise<JoiningFee[]> {
  const location = joiner.location ?? (await homeOf(db, joiner.personId));
  const { planId, priceId, currency } = bought;
  const fees = await joiningFees(db, plan, planId, priceId, currency, location);
  if (!fees.length) return [];
  if (joiner.personId && (await alreadyMember(db, joiner.personId, plan.name, bought.now))) {
    return [];
  }
  return fees.filter((fee) => !joiner.leaveOut?.includes(fee.id));
}

/** The fees kept on a checkout, as they were agreed. */
export function agreedFees(stored: unknown): JoiningFee[] {
  const value = typeof stored === "string" ? (JSON.parse(stored) as unknown) : stored;
  return Array.isArray(value) ? (value as JoiningFee[]) : [];
}

/** Whether two lists of fees charge the same things. */
export const sameFees = (a: readonly JoiningFee[], b: readonly JoiningFee[]): boolean =>
  a.length === b.length &&
  a.every(
    (fee, i) => fee.id === b[i]?.id && fee.amount === b[i]?.amount && fee.name === b[i]?.name,
  );
