// Money owed as a reason (stage 146, ADR 2060): worked out whenever the question is asked, from
// what is overdue now, so it is gone the moment it is paid. Off until the business sets how many
// days ("Money owed for more than 7 days stops bookings").
//
// It stops the Person who owes: the buyer of an order whose balance or invoice is past its date,
// the payer of a subscription whose payments fail, and whoever that subscription is for.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { z } from "zod";
import { loadSetting } from "../orders/settings.ts";
import { jsonList } from "../records/common.ts";
import { addComputedReason, type StopReason } from "./may.ts";

/** How many days money may be owed before it stops bookings (0: at once); no row: never. */
export const OWING_DAYS_SETTING = "person_stop_owing_days";
export const owingDaysSchema = z.number().int().min(0).max(365);
/** Whether the children of whoever owes it are held too; no row: they are not. */
export const OWING_CHILDREN_SETTING = "person_stop_owing_children";
/** Whether it stops them getting in as well as booking; no row: it does not. */
export const OWING_ENTRY_SETTING = "person_stop_owing_entry";

export interface OwingHold {
  owingDays: number | null;
  owingChildren: boolean;
  owingEntry: boolean;
}

export async function loadOwingHold(db: Kysely<CoreDatabase>): Promise<OwingHold> {
  const [days, children, entry] = await Promise.all([
    loadSetting(db, OWING_DAYS_SETTING, owingDaysSchema),
    loadSetting(db, OWING_CHILDREN_SETTING, z.boolean()),
    loadSetting(db, OWING_ENTRY_SETTING, z.boolean()),
  ]);
  return { owingDays: days, owingChildren: children ?? false, owingEntry: entry ?? false };
}

const OWING: StopReason = {
  id: null,
  kind: "owing",
  covers: "bookings",
  words: "A payment is overdue.",
  until: null,
  step: "pay",
};

async function owing(
  db: Kysely<CoreDatabase>,
  personIds: readonly string[],
  now: string,
): Promise<Map<string, StopReason[]>> {
  const out = new Map<string, StopReason[]>();
  const { owingDays: days } = await loadOwingHold(db);
  if (days === null) return out;
  const before = new Date(Date.parse(now) - days * 86_400_000).toISOString();
  const people = jsonList(personIds);
  // As `overdueOrders` reads them: a part-paid balance, or an unpaid invoice, past its date.
  const orders = await db
    .selectFrom("core_order")
    .select("person_id")
    .where("person_id", "in", people)
    .where("balance_due_at", "<", before)
    .where((eb) =>
      eb.or([
        eb("state", "=", "part_paid"),
        eb.and([eb("state", "=", "pending"), eb("invoice_id", "is not", null)]),
      ]),
    )
    .execute();
  const failing = await db
    .selectFrom("core_subscription")
    .select(["payer_person_id", "holder_person_id"])
    .where("state", "in", ["past_due", "unpaid"])
    .where("failing_since", "<", before)
    .where((eb) =>
      eb.or([eb("payer_person_id", "in", people), eb("holder_person_id", "in", people)]),
    )
    .execute();
  const wanted = new Set(personIds);
  const add = (id: string | null, reason: StopReason) => {
    if (id && wanted.has(id)) out.set(id, [reason]);
  };
  // Someone else pays for them: there is nothing in their own account to pay.
  for (const s of failing) add(s.holder_person_id, { ...OWING, step: "message" });
  for (const s of failing) add(s.payer_person_id, OWING);
  for (const o of orders) add(o.person_id, OWING);
  return out;
}

addComputedReason(owing);
