// Someone's next payments (stage 160, ADR 2201): what each will take and what every line of it is
// for, so that a member and staff read it before it is taken.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { isOpen } from "../subscriptions/changes.ts";
import { amountUntil } from "../subscriptions/leaving-terms.ts";
import { pausedNextPayment } from "../subscriptions/pausing.ts";
import { addPeriods } from "../subscriptions/terms.ts";

export interface NextPayment {
  subscriptionId: string;
  title: string;
  at: string;
  currency: string;
  /** What the plan takes, in minor units; 0 when it ends then. */
  plan: number;
  /** `id` null: a pause's fee, still being counted. */
  charges: { id: string | null; title: string; amount: number }[];
  total: number;
}

/** The next payment of each subscription `personId` pays for, soonest first. */
export async function nextPayments(
  db: Kysely<CoreDatabase>,
  personId: string,
  now: string,
): Promise<NextPayment[]> {
  const rows = await db
    .selectFrom("core_subscription")
    .selectAll()
    .where("payer_person_id", "=", personId)
    .where("state", "in", ["trialing", "active", "past_due"])
    .where("current_period_end", ">", now)
    .orderBy("current_period_end")
    .execute();
  const again = await afterPauses(db, personId, now);
  if (!rows.length) return again;
  const ids = rows.map((row) => row.id);
  const [waiting, changes] = await Promise.all([
    db
      .selectFrom("core_pending_charge")
      .select(["id", "title", "amount", "subscription_id"])
      .where("state", "=", "waiting")
      // On an invoice already: that one is owed, not coming.
      .where("invoice_ref", "is", null)
      .where("subscription_id", "in", ids)
      .orderBy("created_at")
      .orderBy("id")
      .execute(),
    db
      .selectFrom("core_subscription_change")
      .selectAll()
      .where("subscription_id", "in", ids)
      .where("state", "in", ["requested", "waiting"])
      .execute(),
  ]);
  const next = rows.flatMap((row) => {
    const at = String(row.current_period_end);
    const charges = waiting
      .filter((c) => c.subscription_id === row.id)
      .map((c) => ({ id: c.id, title: c.title, amount: Number(c.amount) }));
    const change = changes.find((c) => c.subscription_id === row.id && isOpen(c, now));
    const ends = Boolean(row.cancel_at_period_end) || (row.cancel_at && row.cancel_at <= at);
    let plan = Number(row.amount);
    // Paused from its end, or ending then: nothing of the plan is taken.
    if (ends || (change?.kind === "pause" && !(change.pause_from && change.pause_from > at))) {
      plan = 0;
    }
    // The last days before a price moves, the price it moves to, or a cheaper plan asked for.
    else if (change?.kind === "move" && change.part_amount !== null)
      plan = Number(change.part_amount);
    else if (change?.kind === "downgrade" && change.to_amount !== null)
      plan = Number(change.to_amount);
    else if (row.moves_at && row.moves_at <= at && row.then_amount !== null) {
      plan = Number(row.then_amount);
    } else if (row.cancel_at) {
      // Leaving during the period it starts: only the days until then (ADR 2212).
      plan = amountUntil(
        plan,
        at,
        row.cancel_at,
        addPeriods(at, row.interval, Number(row.interval_count)),
      );
    }
    const total = plan + charges.reduce((sum, c) => sum + c.amount, 0);
    if (total === 0) return [];
    return [
      {
        subscriptionId: row.id,
        title: row.plan_title,
        at,
        currency: row.currency,
        plan,
        charges,
        total,
      },
    ];
  });
  return [...next, ...again].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** The payment that starts each paused one again, on the day they are back (stage 162). */
async function afterPauses(
  db: Kysely<CoreDatabase>,
  personId: string,
  now: string,
): Promise<NextPayment[]> {
  const rows = await db
    .selectFrom("core_subscription")
    .selectAll()
    .where("payer_person_id", "=", personId)
    .where("state", "=", "paused")
    .orderBy("id")
    .execute();
  const out = await Promise.all(rows.map((row) => pausedNextPayment(db, row, now)));
  return out.filter((payment) => payment !== null);
}
