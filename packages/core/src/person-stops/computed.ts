// Money owed as a reason (stage 146, ADR 2060; stage 160, ADR 2202): worked out whenever the
// question is asked, from what is owed now (owing/owed.ts), so it is gone the moment it is paid.
// Off until the business sets how many days ("Money owed for more than 7 days stops bookings").
//
// It stops the Person who owes, and whoever the plan that was not paid for is for. Their children
// are stopped only when the business says so, also from a plan of the child's own.
// A location's own rule at the door (stage 169) asks the same of the same debts, with its own days.
import type { CoreDatabase } from "@composable-os/db";
import { formatMinor } from "@composable-os/sdk/display";
import { type Kysely, sql } from "kysely";
import { loadOwingHold } from "../owing/hold-settings.ts";
import { debts, totals } from "../owing/owed.ts";
import { jsonList } from "../records/common.ts";
import { GUARDIAN_LINK } from "../visibility/guardians.ts";
import { addComputedReason, type StopReason } from "./may.ts";

/** What someone who is stopped owes themselves, by currency; empty when someone else pays for them. */
export type Owed = ReturnType<typeof totals>;

/** Whose debts can stop them: their own, their parents', and whoever pays for their plan. */
export async function payersFor(
  db: Kysely<CoreDatabase>,
  personIds: readonly string[],
  now: string,
): Promise<{ parents: { guardian_id: string; dependant_id: string }[]; payers: string[] }> {
  const asked = jsonList(personIds);
  const [parents, paidFor] = await Promise.all([
    db
      .selectFrom("core_person_link")
      .select(["guardian_id", "dependant_id"])
      .where("dependant_id", "in", asked)
      .where("kind", "=", GUARDIAN_LINK)
      .where("ended_at", "is", null)
      // A grown child is not held for a parent's debt (stage 163, ADR 2234).
      .where(
        sql<boolean>`core_person_link_open(dependant_id, kept_at, CAST(${now} AS timestamptz))`,
      )
      .execute(),
    db
      .selectFrom("core_subscription")
      .select("payer_person_id")
      .where("holder_person_id", "in", asked)
      .where("state", "in", ["past_due", "unpaid"])
      .execute(),
  ]);
  const payers = [
    ...new Set([
      ...personIds,
      ...parents.map((p) => p.guardian_id),
      ...paidFor.flatMap((s) => (s.payer_person_id ? [s.payer_person_id] : [])),
    ]),
  ];
  return { parents, payers };
}

/**
 * Who of `personIds` is stopped by money owed for more than `days` days (0: at once), and what they
 * owe in all. `children`: whether a parent's debt stops their children too.
 */
export async function overdueOf(
  db: Kysely<CoreDatabase>,
  personIds: readonly string[],
  now: string,
  days: number,
  children: boolean,
): Promise<Map<string, Owed>> {
  const out = new Map<string, Owed>();
  const { parents, payers } = await payersFor(db, personIds, now);
  const owed = await debts(db, now, payers);
  if (!owed.length) return out;
  const before = new Date(Date.parse(now) - days * 86_400_000).toISOString();
  const late = owed.filter((debt) => (days === 0 ? debt.since <= now : debt.since < before));
  for (const id of new Set(personIds)) {
    if (late.some((debt) => debt.personId === id)) {
      out.set(id, totals(owed.filter((debt) => debt.personId === id)));
      continue;
    }
    const guardians = parents.filter((p) => p.dependant_id === id).map((p) => p.guardian_id);
    const stopped = late.some((debt) =>
      guardians.includes(debt.personId) ? children : debt.holderId === id,
    );
    if (stopped) out.set(id, []);
  }
  return out;
}

async function owing(
  db: Kysely<CoreDatabase>,
  personIds: readonly string[],
  now: string,
): Promise<Map<string, StopReason[]>> {
  const out = new Map<string, StopReason[]>();
  const { owingDays: days, owingChildren, owingEntry } = await loadOwingHold(db);
  if (days === null) return out;
  // Someone else pays: there is nothing in their own account to pay, and how much is not theirs.
  const theirs: StopReason = {
    id: null,
    kind: "owing",
    covers: owingEntry ? "both" : "bookings",
    words: "A payment is overdue.",
    until: null,
    step: "message",
  };
  for (const [id, amounts] of await overdueOf(db, personIds, now, days, owingChildren)) {
    const words = amounts.map((t) => formatMinor(t.amount, t.currency)).join(" and ");
    const verb = amounts.length > 1 ? "are" : "is";
    out.set(id, [
      amounts.length ? { ...theirs, words: `${words} ${verb} owed.`, step: "pay" } : theirs,
    ]);
  }
  return out;
}

addComputedReason(owing);
