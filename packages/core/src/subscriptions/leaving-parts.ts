// Paid invoices that are a part of a period because somebody is leaving (stage 161, ADR 2212): the
// days up to the last one, and the rest of that period when they stay after all.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import type { ProviderInvoice } from "../orders/gateway.ts";
import type { SubscriptionRow } from "./events.ts";
import { amountUntil } from "./leaving-terms.ts";
import type { ExpectedPart } from "./periods.ts";
import { addPeriods } from "./terms.ts";

const DAY = 86_400_000;
/** The provider counts to the second and rounds its own way. */
const ABOUT = 1;
/** The rest of the last period is charged as they stay; its event may take a while. */
const STAYED_MATCH_MS = 3 * DAY;

/** What `invoice` is for when it is one of these; null for any other. */
export async function expectedLeaving(
  db: Kysely<CoreDatabase>,
  row: SubscriptionRow,
  invoice: Pick<ProviderInvoice, "amountPaid" | "periodStart" | "billingReason">,
  now: string,
): Promise<ExpectedPart | null> {
  if (invoice.billingReason === "subscription_update") {
    const stayed = await db
      .selectFrom("core_subscription_leaving")
      .select("ends_at")
      .where("subscription_id", "=", row.id)
      .where("state", "=", "kept")
      .where("closed_at", ">", new Date(Date.parse(now) - STAYED_MATCH_MS).toISOString())
      .orderBy("closed_at", "desc")
      .limit(1)
      .executeTakeFirst();
    return stayed && invoice.amountPaid < row.amount
      ? { title: `${row.plan_title}: the rest of the period`, planId: row.plan_id }
      : null;
  }
  const last = row.cancel_at;
  const from = invoice.periodStart;
  if (!last || !from || invoice.billingReason !== "subscription_cycle") return null;
  // The period the last day is in, as long as it would have been.
  const to = addPeriods(from, row.interval, row.interval_count);
  if (Date.parse(last) <= Date.parse(from) || Date.parse(last) >= Date.parse(to)) return null;
  const amount = amountUntil(row.amount, from, last, to);
  return Math.abs(amount - invoice.amountPaid) <= ABOUT
    ? { title: `${row.plan_title}: the last days`, planId: row.plan_id, until: last }
    : null;
}
