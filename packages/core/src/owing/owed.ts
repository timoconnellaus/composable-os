// What people owe (stage 160, ADR 2202), in one place: the hold on bookings, the "Owes money" list
// and a member's own account all read it here, so they never disagree.
//
//   a payment that failed   one row in `core_owed_payment` for each of the provider's invoices,
//                           written when it fails and settled when it is paid. The provider goes on
//                           trying it on its own schedule.
//   an order past its date  a balance, an unpaid invoice, or an amount with no payment coming
//   a failing subscription  one that was failing before this release wrote rows for it
import type { CoreDatabase, CorePaymentOffTable, CorePendingChargeTable } from "@composable-os/db";
import { formatDay } from "@composable-os/sdk/display";
import { type Kysely, type Selectable, sql } from "kysely";
import { paperCopyAddress } from "../agreements/copy.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import type { PaymentsEvent, ProviderInvoice } from "../orders/gateway.ts";
import { jsonList } from "../records/common.ts";
import { loadTimezone } from "../settings.ts";
import { loadOwingHold } from "./hold-settings.ts";
import { loadOwingSettings } from "./settings.ts";

type Db = Kysely<CoreDatabase>;
type SubscriptionEvent = Extract<PaymentsEvent, { kind: "subscription" }>;

/** The most debts one read of everybody's returns. */
export const DEBTS_LIMIT = 500;

export interface Debt {
  kind: "payment" | "order" | "subscription";
  /** The owed payment's, the order's or the subscription's id. */
  id: string;
  personId: string;
  /** Who the plan that was not paid for is for, when it is someone else. */
  holderId: string | null;
  /** The subscription whose payment it is. */
  subscriptionId: string | null;
  title: string;
  /** Minor units. */
  amount: number;
  currency: string;
  since: string;
  attempts: number | null;
  nextAttemptAt: string | null;
  /** The provider's page to pay it on; null for an order (paid from the account) or when unknown. */
  payUrl: string | null;
}

/** What is owed now by `personIds`, or by everybody, longest first. */
export async function debts(
  db: Db,
  now: string,
  personIds: readonly string[] | null = null,
): Promise<Debt[]> {
  const who = personIds ? jsonList(personIds) : null;
  const payments = await db
    .selectFrom("core_owed_payment as p")
    .leftJoin("core_subscription as s", "s.id", "p.subscription_id")
    .selectAll("p")
    .select("s.holder_person_id")
    .where("p.settled_at", "is", null)
    .$if(who !== null, (q) => q.where("p.person_id", "in", who ?? []))
    .orderBy("p.owed_since")
    .limit(DEBTS_LIMIT)
    .execute();
  const orders = await db
    .selectFrom("core_order as o")
    .leftJoin("core_order_line as l", (j) =>
      j.onRef("l.order_id", "=", "o.id").on("l.position", "=", 0),
    )
    .select(["o.id", "o.person_id", "o.currency", "o.total", "o.paid", "o.credited"])
    .select(["o.balance_due_at", "l.title"])
    .where("o.person_id", "is not", null)
    .where("o.balance_due_at", "<=", now)
    // As `overdueOrders` reads them, and an order made for an amount with no payment coming: owed
    // from when it was made, and never expiring.
    .where((eb) =>
      eb.or([
        eb("o.state", "=", "part_paid"),
        eb.and([eb("o.state", "=", "pending"), eb("o.expires_at", "is", null)]),
      ]),
    )
    .$if(who !== null, (q) => q.where("o.person_id", "in", who ?? []))
    .orderBy("o.balance_due_at")
    .limit(DEBTS_LIMIT)
    .execute();
  const failing = await db
    .selectFrom("core_subscription as s")
    .select(["s.id", "s.payer_person_id", "s.holder_person_id", "s.plan_title", "s.amount"])
    .select(["s.currency", "s.failing_since", "s.failed_in_row", "s.action_url"])
    .where("s.state", "in", ["past_due", "unpaid"])
    .where("s.failing_since", "is not", null)
    .where("s.payer_person_id", "is not", null)
    .where(
      sql<boolean>`NOT EXISTS (SELECT 1 FROM core_owed_payment p WHERE p.subscription_id = s.id
        AND (p.settled_at IS NULL OR p.settled_at >= s.failing_since))`,
    )
    .$if(who !== null, (q) => q.where("s.payer_person_id", "in", who ?? []))
    .orderBy("s.failing_since")
    .limit(DEBTS_LIMIT)
    .execute();
  const forSomeoneElse = (payer: string | null, holder: string | null) =>
    holder && holder !== payer ? holder : null;
  return [
    ...payments.map((p) => ({
      kind: "payment" as const,
      id: p.id,
      personId: String(p.person_id),
      holderId: forSomeoneElse(p.person_id, p.holder_person_id),
      subscriptionId: p.subscription_id,
      title: p.title,
      amount: Number(p.amount),
      currency: p.currency,
      since: p.owed_since,
      attempts: Number(p.attempts),
      nextAttemptAt: p.next_attempt_at && p.next_attempt_at > now ? p.next_attempt_at : null,
      payUrl: p.pay_url,
    })),
    ...orders.map((o) => ({
      kind: "order" as const,
      id: o.id,
      personId: String(o.person_id),
      holderId: null,
      subscriptionId: null,
      title: o.title ?? "",
      amount: Number(o.total) - Number(o.paid) - Number(o.credited),
      currency: o.currency,
      since: String(o.balance_due_at),
      attempts: null,
      nextAttemptAt: null,
      payUrl: null,
    })),
    ...failing.map((s) => ({
      kind: "subscription" as const,
      id: s.id,
      personId: String(s.payer_person_id),
      holderId: forSomeoneElse(s.payer_person_id, s.holder_person_id),
      subscriptionId: s.id,
      title: s.plan_title,
      amount: Number(s.amount),
      currency: s.currency,
      since: String(s.failing_since),
      attempts: Number(s.failed_in_row),
      nextAttemptAt: null,
      payUrl: s.action_url,
    })),
  ]
    .filter((debt) => debt.amount > 0)
    .sort((a, b) => (a.since < b.since ? -1 : a.since > b.since ? 1 : 0));
}

/** One or more amounts in words, a currency at a time: `$64.00`. */
export function totals(list: readonly Pick<Debt, "amount" | "currency">[]) {
  const by = new Map<string, number>();
  for (const { amount, currency } of list) by.set(currency, (by.get(currency) ?? 0) + amount);
  return [...by].map(([currency, amount]) => ({ currency, amount }));
}

// --- What an invoice carries beside the plan --------------------------------------------------------

/** One line of a paid invoice that is not the plan's. */
export interface InvoiceExtra {
  recordId: string;
  title: string;
  amount: number;
}

export interface InvoiceExtras {
  lines: InvoiceExtra[];
  /** The charges among them (`core_pending_charge`), taken by this invoice. */
  charges: Selectable<CorePendingChargeTable>[];
  /** What a reward took off it (stage 189, ADR 2491), used by this invoice. */
  offs: Selectable<CorePaymentOffTable>[];
  /** What came off altogether. */
  off: number;
  /** The lines, less what came off: the rest of the invoice is the plan's. */
  total: number;
}

export const NO_EXTRAS: InvoiceExtras = { lines: [], charges: [], offs: [], off: 0, total: 0 };

/**
 * The joining fees and waiting charges on an invoice: the fees agreed at its checkout, on its first
 * invoice alone, and the charges the provider says it carries. In any other currency than the
 * invoice's there are none: it is recorded whole, as not agreed.
 */
export async function invoiceExtras(
  db: Db,
  subscription: { id: string | null; currency: string; fees: readonly InvoiceFee[] },
  invoice: Pick<ProviderInvoice, "billingReason" | "currency" | "charges">,
): Promise<InvoiceExtras> {
  if (invoice.currency !== subscription.currency) return NO_EXTRAS;
  const fees = invoice.billingReason === "subscription_create" ? subscription.fees : [];
  const ids = (invoice.charges ?? []).map((c) => c.chargeId);
  const charges = ids.length
    ? await db
        .selectFrom("core_pending_charge")
        .selectAll()
        .where("id", "in", ids)
        .where("currency", "=", invoice.currency)
        .orderBy("created_at")
        .orderBy("id")
        .execute()
    : [];
  const lines = [
    ...fees.map((f) => ({ recordId: f.id, title: f.name, amount: f.amount })),
    ...charges.map((c) => ({ recordId: c.id, title: c.title, amount: Number(c.amount) })),
  ];
  const offs = ids.length
    ? await db
        .selectFrom("core_payment_off")
        .selectAll()
        .where("id", "in", ids)
        .where("currency", "=", invoice.currency)
        .orderBy("id")
        .execute()
    : [];
  const off = offs.reduce((sum, one) => sum + Number(one.amount), 0);
  const total = lines.reduce((sum, line) => sum + line.amount, 0) - off;
  return { lines, charges, offs, off, total };
}

/** A joining fee as agreed (subscriptions/fees.ts). */
interface InvoiceFee {
  id: string;
  name: string;
  amount: number;
}

// --- A payment that failed ---------------------------------------------------------------------------

/** Whether the business has set anything about a payment that fails: nothing new happens until then. */
export async function owingInUse(db: Db): Promise<boolean> {
  const [hold, settings] = await Promise.all([loadOwingHold(db), loadOwingSettings(db)]);
  return hold.owingDays !== null || settings.failedFee !== null || settings.tellStaffDays !== null;
}

export interface FailedPayment {
  /** What the fee is added for, once for each invoice. */
  occasion: string;
  personId: string;
  title: string;
}

/**
 * Keeps a renewal that failed as owed, in the event's batch, with its email, and answers what its
 * fee would be for. Null when nothing new failed: the first payment of a plan that never started,
 * an upgrade's charge, an invoice already paid, or another try of one already here.
 */
export async function oweFailedPayment(
  ctx: HandlerContext,
  sub: { id: string; payer_person_id: string | null; email: string | null; plan_title: string },
  event: SubscriptionEvent,
  invoice: ProviderInvoice,
): Promise<FailedPayment | null> {
  const db = ctx.db as Db;
  const { provider } = event;
  if (
    invoice.status !== "open" ||
    invoice.amountDue <= 0 ||
    invoice.billingReason === "subscription_create" ||
    invoice.billingReason === "subscription_update"
  ) {
    return null;
  }
  // Its payment arrived first: events come in any order.
  const paid = await db
    .selectFrom("core_order")
    .select("id")
    .where("provider", "=", provider)
    .where("invoice_ref", "=", invoice.ref)
    .executeTakeFirst();
  if (paid) return null;
  const known = await db
    .selectFrom("core_owed_payment")
    .select("id")
    .where("provider", "=", provider)
    .where("invoice_ref", "=", invoice.ref)
    .executeTakeFirst();
  const id = known?.id ?? newId("owedPayment");
  ctx.write(
    db
      .insertInto("core_owed_payment")
      .values({
        id,
        provider,
        invoice_ref: invoice.ref,
        subscription_id: sub.id,
        person_id: sub.payer_person_id,
        amount: invoice.amountDue,
        currency: invoice.currency,
        title: sub.plan_title,
        attempts: invoice.attemptCount,
        next_attempt_at: invoice.nextAttemptAt,
        pay_url: invoice.hostedUrl,
        owed_since: ctx.now,
        observed_at: ctx.now,
      })
      // An event delivered late never takes a later try back.
      .onConflict((c) =>
        c.columns(["provider", "invoice_ref"]).doUpdateSet((eb) => ({
          amount: eb.ref("excluded.amount"),
          attempts: sql<number>`GREATEST(core_owed_payment.attempts, excluded.attempts)`,
          next_attempt_at: sql<
            string | null
          >`CASE WHEN excluded.attempts >= core_owed_payment.attempts THEN excluded.next_attempt_at
            ELSE core_owed_payment.next_attempt_at END`,
          pay_url: sql<string | null>`COALESCE(excluded.pay_url, core_owed_payment.pay_url)`,
          observed_at: eb.ref("excluded.observed_at"),
        })),
      ),
  );
  const carried = (invoice.charges ?? []).map((c) => c.chargeId);
  if (carried.length) {
    ctx.write(
      db
        .updateTable("core_pending_charge")
        .set({ invoice_ref: invoice.ref })
        .where("id", "in", carried)
        .where("state", "=", "waiting"),
    );
  }
  if (carried.length) {
    ctx.write(
      db
        .updateTable("core_payment_off")
        .set({ invoice_ref: invoice.ref })
        .where("id", "in", carried)
        .where("state", "=", "waiting"),
    );
  }
  if (known || !sub.payer_person_id || !(await owingInUse(db))) return null;
  const address = (await paperCopyAddress(db, sub.payer_person_id)) ?? sub.email;
  if (address) {
    const mail = newId("owingMail");
    ctx.write(
      db.insertInto("core_owing_mail").values({
        id: mail,
        person_id: sub.payer_person_id,
        what: "failed",
        owed_id: id,
        to_address: address,
        state: "queued",
        send_key: `owing:${mail}`,
        next_at: ctx.now,
        created_at: ctx.now,
      }),
    );
  }
  const { timezone } = await loadTimezone(db);
  return {
    occasion: `payment_failed:${provider}:${invoice.ref}`,
    personId: sub.payer_person_id,
    title: `Failed payment fee (${formatDay(ctx.now, { zone: timezone, year: false })})`,
  };
}

/** The invoice was paid: nothing is owed on it any more, in its payment's batch. */
export function settleOwed(ctx: HandlerContext, provider: string, invoiceRef: string): void {
  ctx.write(
    (ctx.db as Db)
      .updateTable("core_owed_payment")
      .set({ settled_at: ctx.now, settled_how: "paid" })
      .where("provider", "=", provider)
      .where("invoice_ref", "=", invoiceRef)
      .where("settled_at", "is", null),
  );
}
