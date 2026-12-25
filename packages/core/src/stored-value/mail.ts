// A gift card's email (stage 155, ADR 2152), and what the minute cron does for credit.
//
// The email goes to whoever the card is for, on its day, from the business's own email channel. It
// is the only place the code is ever written: made here, its hash stored first, never logged. One
// sender per card at a time (the row is claimed in one statement); an outcome nobody knows is
// never tried again by itself, so staff are told and send it again, which stops the codes before.
import type { CoreDatabase, CrmDb } from "@composable-os/db";
import { formatDay } from "@composable-os/sdk/display";
import { type Kysely, sql } from "kysely";
import {
  adminNotice,
  askAgainAt,
  businessName,
  type CopyDeps,
  type CopyRun,
  errorCategory,
  errorText,
  later,
  MAX_ATTEMPTS,
  oneLine,
  QUEUE_FULL_WAIT_MS,
  retryAt,
  STALE_MS,
  SWEEP,
} from "../agreements/copy.ts";
import { resolveChannelTarget } from "../notifications/channels.ts";
import { loadDeliverySettings } from "../notifications/preferences.ts";
import type { HandlerContext } from "../operation.ts";
import { type PaymentEventDeps, sendOrderConfirmation } from "../orders/events.ts";
import { sendHostEmail } from "../orders/gateway.ts";
import { hashOrderToken, newOrderToken } from "../orders/guests.ts";
import { dueOrders } from "../orders/late.ts";
import { formatMoney } from "../orders/orders.ts";
import { hashGiftCode, loadCard, newGiftCode, readGiftCode } from "./gift-cards.ts";
import { voidAll, writeEntry } from "./ledger.ts";
import { releaseHolds } from "./pay.ts";

type Db = Kysely<CoreDatabase>;

/** How many lots or holds one tick settles. */
export const CREDIT_SWEEP = 100;
/** A part-paid order's hold is given back this long after its page was opened: the page is gone. */
export const HOLD_HOURS = 25;

/** What the email says. The code is on a line of its own; there is no link that holds it. */
export function giftCardMessage(card: {
  business: string;
  amount: string;
  toName: string | null;
  fromName: string | null;
  message: string | null;
  code: string;
  lastDay: string | null;
}): { subject: string; text: string } {
  const from = card.fromName || "Someone";
  return {
    subject: oneLine(`${from} sent you a gift card for ${card.business}`, 150),
    text: [
      card.toName ? `Hi ${card.toName},` : "Hi,",
      "",
      `${from} sent you a ${card.amount} gift card for ${card.business}.`,
      ...(card.message ? ["", `"${card.message}"`] : []),
      "",
      `Your code: ${card.code}`,
      "",
      "To use it, enter the code when you pay online. If you have an account, you can also add it to your credit in the app or on the website. Or show it at the desk.",
      "",
      ...(card.lastDay ? [`It can be used until ${card.lastDay}.`] : []),
      "It can't be swapped for cash.",
      "",
      "Anyone with the code can use it, so keep this email safe.",
    ].join("\n"),
  };
}

/** Whether a gift card's email is due: one read of an index. */
function dueCardsQuery(db: Db, at: string, only?: string) {
  const query = db
    .selectFrom("core_gift_card")
    .select("id")
    .where("mail", "in", ["queued", "sending", "waiting"])
    .where("mail_next_at", "<=", at)
    .orderBy("mail_next_at")
    .limit(SWEEP);
  return only ? query.where("id", "=", only) : query;
}

/** Sends the gift cards that are due: `only` (right after it was paid for), or what is waiting. */
export async function sendGiftCards(deps: CopyDeps, only?: string): Promise<CopyRun> {
  const run: CopyRun = { sent: 0, waiting: 0, failed: 0, retrying: 0, notSetUp: null };
  const db = deps.db;
  const now = deps.clock?.() ?? new Date();
  const at = now.toISOString();
  const due = (await dueCardsQuery(db, at, only).execute()).map((r) => r.id);
  if (!due.length) return run;
  const settings = await loadDeliverySettings(db);
  const channel = settings.email
    ? await resolveChannelTarget(db, "email", settings.email)
    : { problem: "no email channel is set in Settings, Notification delivery" };
  if ("problem" in channel) {
    run.notSetUp = channel.problem;
    await adminNotice(db, at, {
      title: "Gift cards are waiting to be emailed",
      body: "No email channel is set, so gift cards people have paid for can't be sent. Set one in Settings, Notification delivery; they go out once it is set.",
      dedupeKey: "gift-card:no-channel",
    });
    return run;
  }
  const business = await businessName(db);
  for (const id of due) {
    const { rows } = await sql<{ mail_key: string; mail_attempts: number }>`
      UPDATE core_gift_card
      SET mail = 'sending', mail_claimed_at = ${at}, mail_next_at = ${later(now, STALE_MS)},
        mail_attempts = mail_attempts + 1
      WHERE id = ${id} AND state = 'live' AND to_email IS NOT NULL
        AND mail IN ('queued', 'sending', 'waiting') AND mail_next_at <= ${at}
      RETURNING mail_key, mail_attempts`.execute(db);
    const claimed = rows[0];
    if (!claimed) continue;
    const attempts = Number(claimed.mail_attempts);
    const settle = (set: {
      mail: "queued" | "sent" | "waiting" | "failed";
      mail_error?: string | null;
      mail_attempts?: number;
      mail_next_at: string | null;
      mail_key?: string;
      mail_action_id?: string | null;
      sent_at?: string;
    }) =>
      db
        .updateTable("core_gift_card")
        .set({ mail_claimed_at: null, updated_at: at, ...set })
        .where("id", "=", id)
        .where("mail", "=", "sending")
        .execute();
    const card = await loadCard(db, id);
    const lot = await db
      .selectFrom("core_stored_value_lot as l")
      .innerJoin("core_stored_value as s", "s.id", "l.stored_value_id")
      .select(["l.expires_at", "s.currency"])
      .where("l.stored_value_id", "=", id)
      .orderBy("l.expires_at", "desc")
      .executeTakeFirst();
    // Its hash first: a code that was sent and is not known here would be worth nothing.
    const code = newGiftCode();
    await db
      .insertInto("core_gift_card_code")
      .values({
        code_hash: await hashGiftCode(readGiftCode(code) as string),
        gift_card_id: id,
        created_at: at,
      })
      .execute();
    const message = giftCardMessage({
      business: business.name,
      amount: formatMoney(card.amount, lot?.currency ?? ""),
      toName: card.to_name,
      fromName: card.from_name,
      message: card.message,
      code,
      lastDay: lot?.expires_at
        ? formatDay(new Date(Date.parse(lot.expires_at) - 1).toISOString(), {
            zone: business.timezone,
          })
        : null,
    });
    const fail = async (why: string) => {
      await settle({ mail: "failed", mail_error: why, mail_next_at: null });
      run.failed += 1;
      await adminNotice(db, at, {
        title: "A gift card was not emailed",
        body: "A gift card someone paid for could not be sent, or nobody knows if it was. Open Gift cards in Payments and send it again.",
        dedupeKey: `gift-card:failed:${id}:${attempts}`,
      });
    };
    let result: Awaited<ReturnType<typeof sendHostEmail>>;
    try {
      result = await sendHostEmail(deps.integrations, channel.target, {
        to: card.to_email as string,
        subject: message.subject,
        text: message.text,
        idempotencyKey: claimed.mail_key,
      });
    } catch (error) {
      const category = errorCategory(errorText(error));
      if (category === "queue_full") {
        await settle({
          mail: "queued",
          mail_error: category,
          mail_next_at: later(now, QUEUE_FULL_WAIT_MS),
          mail_attempts: attempts - 1,
        });
        run.retrying += 1;
      } else if (category === "invalid" || category === "turned_down" || attempts >= MAX_ATTEMPTS) {
        await fail(category);
      } else {
        await settle({
          mail: "queued",
          mail_error: category,
          mail_next_at: retryAt(attempts, now),
        });
        run.retrying += 1;
      }
      continue;
    }
    const pending = result.pending[0];
    const failed = result.failed?.[0];
    const receipt = result.value as { status?: unknown } | null;
    if (result.applied.length || receipt?.status === "sent") {
      await settle({ mail: "sent", sent_at: at, mail_error: null, mail_next_at: null });
      run.sent += 1;
    } else if (result.denied?.length) {
      await fail("floor_denied");
    } else if (pending) {
      await settle({
        mail: "waiting",
        mail_action_id: pending.actionId,
        mail_error: null,
        mail_next_at: askAgainAt(attempts, now),
      });
      run.waiting += 1;
    } else if (failed?.outcome === "retryable" && attempts < MAX_ATTEMPTS) {
      // Known not sent: a new key, since this one now names a send that failed.
      await settle({
        mail: "queued",
        mail_error: "rate_limited",
        mail_next_at: retryAt(attempts, now),
        mail_key: `gift-card:${id}:r${attempts + 1}-${now.getTime()}`,
      });
      run.retrying += 1;
    } else if (failed) {
      await fail(failed.outcome === "unknown" ? "outcome_unknown" : "refused");
    } else {
      await settle({
        mail: "waiting",
        mail_error: "not_decided",
        mail_next_at: askAgainAt(attempts, now),
      });
      run.waiting += 1;
    }
  }
  return run;
}

// --- Running out, and holds nobody came back for --------------------------------------------------

/**
 * What of the orders' work the minute has: an order whose time to pay has run out (`expire`), and
 * credit's. One statement, each part a row of an index at most, read outside any operation, so an
 * idle host pays one read for all and the cron calls (and audits) an operation only when it has work.
 */
export async function ordersWorkDue(
  db: Db,
  now: string,
): Promise<{ expire: boolean; sweep: boolean; cards: boolean; confirm: boolean }> {
  const row = await db
    .selectNoFrom((eb) => [
      eb.exists(dueOrders(db, now).select("id").limit(1)).as("expire"),
      eb
        .or([
          eb.exists(expiredLots(db, now, 1)),
          eb.exists(erasedCreditQuery(db, 1)),
          eb.exists(staleHoldsQuery(db, now, 1)),
        ])
        .as("sweep"),
      eb.exists(dueCardsQuery(db, now)).as("cards"),
      eb.exists(unconfirmedQuery(db, now)).as("confirm"),
    ])
    .executeTakeFirstOrThrow();
  return {
    expire: Boolean(row.expire),
    sweep: Boolean(row.sweep),
    cards: Boolean(row.cards),
    confirm: Boolean(row.confirm),
  };
}

function expiredLots(db: Db, now: string, limit: number) {
  return db
    .selectFrom("core_stored_value_lot")
    .select(["id", "stored_value_id", "remaining"])
    .where("remaining", ">", 0)
    .where("expires_at", "<=", now)
    .orderBy("expires_at")
    .limit(limit);
}

/**
 * Credit left on a row nobody holds any more: an order of an erased Person gave back what it held,
 * or was refunded (stored-value/people.ts).
 */
function erasedCreditQuery(db: Db, limit: number) {
  return db
    .selectFrom("core_stored_value")
    .select("id")
    .where("kind", "=", "credit")
    .where("person_id", "is", null)
    .where("balance", ">", 0)
    .limit(limit);
}

/** Part-paid orders holding credit whose latest hold is over HOLD_HOURS old. */
function staleHoldsQuery(db: Db, now: string, limit: number) {
  const before = new Date(Date.parse(now) - HOLD_HOURS * 3_600_000).toISOString();
  return db
    .selectFrom("core_stored_value_entry as e")
    .innerJoin("core_order as o", "o.id", "e.order_id")
    .select("o.id")
    .where("o.state", "=", "part_paid")
    .where("e.kind", "in", ["hold", "release"])
    .groupBy("o.id")
    .having((eb) => eb.fn.sum<number>("e.amount"), "<", 0)
    .having((eb) => eb.fn.max("e.created_at"), "<", before)
    .limit(limit);
}

/** Takes off what has run out and gives back stale holds, in the calling operation's batch. */
export async function sweepCredit(
  ctx: HandlerContext,
): Promise<{ ranOut: number; released: number }> {
  const erased = (await erasedCreditQuery(ctx.db, CREDIT_SWEEP).execute()).map((r) => r.id);
  await voidAll(ctx, erased, "erased");
  const gone = new Set(erased);
  const lots = (await expiredLots(ctx.db, ctx.now, CREDIT_SWEEP).execute()).filter(
    (lot) => !gone.has(lot.stored_value_id),
  );
  for (const lot of lots) {
    writeEntry(ctx, {
      stored_value_id: lot.stored_value_id,
      lot_id: lot.id,
      kind: "expire",
      amount: -lot.remaining,
      rule: "expired",
    });
  }
  const orders = (await staleHoldsQuery(ctx.db, ctx.now, CREDIT_SWEEP).execute()).map((r) => r.id);
  for (const id of orders) await releaseHolds(ctx, id);
  return { ranOut: lots.length, released: orders.length };
}

/** Orders that credit paid in full in the last two hours and no confirmation email has claimed. */
function unconfirmedQuery(db: Db, now: string) {
  return db
    .selectFrom("core_stored_value_entry as e")
    .innerJoin("core_order as o", "o.id", "e.order_id")
    .select("o.id")
    .distinct()
    .where("e.created_at", ">", new Date(Date.parse(now) - 2 * 3_600_000).toISOString())
    .where("e.kind", "=", "spend")
    .where("o.state", "=", "paid")
    .where("o.placed_as", "!=", "staff")
    .where("o.email", "is not", null)
    .where("o.email_link_hash", "is", null)
    .limit(SWEEP);
}

/**
 * The confirmation email of an order credit or a gift card paid in full: no payment event sends it
 * (orders/events.ts), so the minute cron does, once (the link's hash is set by one sender).
 */
export async function confirmCreditOrders(deps: PaymentEventDeps): Promise<number> {
  const db = (deps.crm as CrmDb).query;
  const now = (deps.clock?.() ?? new Date()).toISOString();
  const orders = await unconfirmedQuery(db, now).execute();
  let sent = 0;
  for (const { id } of orders) {
    const token = newOrderToken();
    const claimed = await db
      .updateTable("core_order")
      .set({ email_link_hash: await hashOrderToken(token) })
      .where("id", "=", id)
      .where("email_link_hash", "is", null)
      .executeTakeFirst();
    if (Number(claimed.numUpdatedRows ?? 0) !== 1) continue;
    if ((await sendOrderConfirmation(deps, { orderId: id, token })) !== "skipped") sent += 1;
  }
  return sent;
}
