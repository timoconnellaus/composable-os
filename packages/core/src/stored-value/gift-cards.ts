// Gift cards (stage 155, ADR 2152): credit with a code instead of a Person.
//
// - The business sets the amounts. A buyer picks one, says who it is for and the day it is sent.
//   Its order is an ordinary one, priced by the host; the card holds nothing until it is paid.
// - The code is made when the card's email is sent (mail.ts) and is only in that email: the host
//   keeps its hash. Nobody can read a code back, staff included; sending again makes a new one.
// - Whoever has the code uses it: added to their own credit, once, or towards a guest's order.
//   Tries are limited for a caller and for a code (`ctx.guesses`, ADR 0940), and a wrong, used,
//   stopped or run-out code is one answer.
// - Its order is refunded only while nothing of the card is used, and whole: the card stops then.
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, type Selectable, sql } from "kysely";
import { sha256Hex } from "../digest.ts";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { newId } from "../ids.ts";
import { notifyStatements } from "../notifications/send.ts";
import type { HandlerContext } from "../operation.ts";
import {
  createOrder,
  type OrderRow,
  type PricedLine,
  type StartedOrder,
} from "../orders/orders.ts";
import { loadGiftCardAmounts } from "../orders/settings.ts";
import { type MoveHook, onRecordMove } from "../records/move-hooks.ts";
import { loadGeneralSettings } from "../settings.ts";
import { localDay, parseLocalDate, wallClockOf, wallClockToIso } from "../time/local.ts";
import { giftCardExpiry } from "./expiry.ts";
import {
  availableLots,
  type Draw,
  drawn,
  ensureCredit,
  heldFor,
  hold,
  issue,
  release,
  take,
  voidAll,
  writeEntry,
} from "./ledger.ts";
import { creditRefused, GIFT_CARD_LINE } from "./pay.ts";

type Db = Kysely<CoreDatabase>;
/** Whether any gift card has money on it: whether there is a code anybody could type. */
export const giftCardsExist = sql<boolean>`EXISTS (SELECT 1 FROM core_stored_value
  WHERE kind = 'gift_card' AND balance > 0)`;

export async function giftCardsInUse(db: Kysely<CoreDatabase>): Promise<boolean> {
  const { rows } = await sql<{ some: boolean }>`SELECT ${giftCardsExist} AS some`.execute(db);
  return Boolean(rows[0]?.some);
}

export type GiftCardRow = Selectable<CoreDatabase["core_gift_card"]>;

/** How far ahead a card may be sent. */
export const GIFT_CARD_MAX_DAYS_AHEAD = 365;
/** The hour of its day a card is emailed, in the business's time zone. */
export const GIFT_CARD_HOUR = 8;

// --- Codes ---------------------------------------------------------------------------------------

/** No 0, O, 1, I or L: a code is read aloud and typed. */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const CODE_LENGTH = 16;

/** A new code, as it is written in the email: `K7QM-…`, about 79 bits. */
export function newGiftCode(): string {
  let code = "";
  while (code.length < CODE_LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(32))) {
      // The bytes past the last whole round would favour the first letters.
      if (byte < 256 - (256 % ALPHABET.length) && code.length < CODE_LENGTH) {
        code += ALPHABET[byte % ALPHABET.length];
      }
    }
  }
  return (code.match(/.{4}/g) as string[]).join("-");
}

/** A code as it is hashed: its letters and digits, upper case. Null when it cannot be one. */
export function readGiftCode(typed: string): string | null {
  const code = typed.toUpperCase().replace(/[\s-]/g, "");
  return code.length === CODE_LENGTH && [...code].every((c) => ALPHABET.includes(c)) ? code : null;
}

export const hashGiftCode = (code: string) => sha256Hex(`gift-card\n${code}`);

// --- Buying --------------------------------------------------------------------------------------

export interface GiftCardRequest {
  amount: number;
  toName: string;
  toEmail: string;
  fromName: string;
  message?: string | undefined;
  /** The day it is sent (YYYY-MM-DD), in the business's time zone. Left out: today. */
  sendOn?: string | undefined;
}

/**
 * Starts the order for a gift card, in the calling operation's batch. The amount is one the
 * business sells: a caller picks it, and the host prices the line.
 */
export async function buyGiftCard(
  ctx: HandlerContext,
  request: GiftCardRequest,
  buyer: {
    personId: string | null;
    email: string;
    placedAs: "customer" | "public" | "staff";
    accessHash: string | null;
    currency: string;
  },
): Promise<StartedOrder & { cardId: string; sendOn: string }> {
  const amounts = await loadGiftCardAmounts(ctx.db);
  if (!amounts.includes(request.amount)) {
    throw new ValidationError(
      amounts.length
        ? "Choose one of the amounts gift cards are sold for"
        : "Gift cards are not for sale here",
      { field: "amount", rule: "not_for_sale", amounts },
    );
  }
  const { timezone } = await loadGeneralSettings(ctx.db);
  const today = localDay(ctx.now, timezone).date;
  const sendOn = request.sendOn ?? today;
  const lastDay = localDay(ctx.now, timezone, GIFT_CARD_MAX_DAYS_AHEAD).date;
  if (!parseLocalDate(sendOn) || sendOn < today || sendOn > lastDay) {
    throw new ValidationError("Choose a day from today, up to a year away", {
      field: "sendOn",
      rule: "send_on",
    });
  }
  const cardId = newId("storedValue");
  const orderId = newId("order");
  const line: PricedLine = {
    id: newId("orderLine"),
    position: 0,
    object: GIFT_CARD_LINE,
    recordId: cardId,
    title: "Gift card",
    quantity: 1,
    unitPrice: request.amount,
    total: request.amount,
    discount: 0,
    deposit: null,
  };
  const started = await createOrder(ctx, {
    id: orderId,
    priced: [line],
    lines: [{ object: GIFT_CARD_LINE, id: cardId, quantity: 1 }],
    personId: buyer.personId,
    email: buyer.email,
    placedAs: buyer.placedAs,
    pay: "full",
    accessHash: buyer.accessHash,
    noDeal: true,
  });
  ctx.write(
    ctx.db.insertInto("core_stored_value").values({
      id: cardId,
      kind: "gift_card",
      person_id: null,
      currency: buyer.currency,
      created_at: ctx.now,
      updated_at: ctx.now,
    }),
    ctx.db.insertInto("core_gift_card").values({
      id: cardId,
      order_id: orderId,
      amount: request.amount,
      state: "unpaid",
      buyer_person_id: buyer.personId,
      from_name: request.fromName,
      to_name: request.toName,
      to_email: request.toEmail,
      message: request.message ?? null,
      send_on: sendOn,
      mail: "none",
      created_at: ctx.now,
      updated_at: ctx.now,
    }),
  );
  return { ...started, cardId, sendOn };
}

export async function cardOfOrder(db: Db, orderId: string): Promise<GiftCardRow | null> {
  return (
    (await db
      .selectFrom("core_gift_card")
      .selectAll()
      .where("order_id", "=", orderId)
      .executeTakeFirst()) ?? null
  );
}

/** Paid: the card holds its money, and its email is lined up for its day. */
async function goLive(ctx: HandlerContext, card: GiftCardRow): Promise<void> {
  const { timezone } = await loadGeneralSettings(ctx.db);
  // One for today goes now, however early it is; one for a later day goes that morning.
  const later = card.send_on > localDay(ctx.now, timezone).date;
  const sendAt = later
    ? wallClockToIso(wallClockOf(card.send_on, GIFT_CARD_HOUR * 60), timezone)
    : ctx.now;
  issue(ctx, {
    storedValueId: card.id,
    amount: card.amount,
    rule: "bought",
    expiresAt: await giftCardExpiry(ctx.db, ctx.now),
    orderId: card.order_id,
  });
  ctx.write(
    ctx.db
      .updateTable("core_gift_card")
      .set({
        state: "live",
        mail: "queued",
        mail_key: `gift-card:${card.id}:1`,
        mail_next_at: sendAt,
        updated_at: ctx.now,
      })
      .where("id", "=", card.id),
  );
}

/** Stops a card: nothing left on it, no code opens it and no email goes. */
export async function stopCard(
  ctx: HandlerContext,
  card: Pick<GiftCardRow, "id" | "order_id">,
): Promise<void> {
  await voidAll(ctx, [card.id], "refund", { orderId: card.order_id });
  ctx.write(
    ctx.db
      .updateTable("core_gift_card")
      .set((eb) => ({
        state: "void" as const,
        mail: eb
          .case()
          .when("mail", "in", ["queued", "sending"])
          .then("cancelled" as const)
          .else(eb.ref("mail"))
          .end(),
        mail_next_at: null,
        updated_at: ctx.now,
      }))
      .where("id", "=", card.id),
    ctx.db
      .updateTable("core_gift_card_code")
      .set({ stopped_at: ctx.now })
      .where("gift_card_id", "=", card.id)
      .where("stopped_at", "is", null),
  );
}

/**
 * The refunds of a gift card's own payment that are asked for and may still go through: waiting
 * for a person, or approved and on their way. One turned down, run out or failed is not here
 * (as `refundablePayments`), so its card works again by itself. Narrow it to an order.
 */
export function openRefundOf(db: Db, now: string) {
  return db
    .selectFrom("core_order_refund as r")
    .innerJoin("core_pending_action as p", "p.id", "r.pending_action_id")
    .select("r.id")
    .where("r.status", "=", "requested")
    .where((eb) =>
      eb.or([
        eb("p.status", "=", "applied"),
        eb.and([eb("p.status", "=", "pending"), eb("p.expires_at", ">", now)]),
      ]),
    )
    .where((eb) =>
      eb.exists(
        eb
          .selectFrom("core_order_payment as o")
          .select("o.event_id")
          .whereRef("o.order_id", "=", "r.order_id")
          .whereRef("o.payment_ref", "=", "r.payment_ref")
          .where("o.outcome", "=", "applied"),
      ),
    );
}

export async function refundAsked(db: Db, orderId: string, now: string): Promise<boolean> {
  return !!(await openRefundOf(db, now).where("r.order_id", "=", orderId).executeTakeFirst());
}

/**
 * Before what a gift card's order was paid goes back (orders/refunds.ts): only the whole of it, and
 * only while nothing of the card has been used or is held for an order. While the refund is open no
 * code opens the card and no email goes; it stops for good when the money goes back (below), and
 * works again if the refund is turned down.
 */
export async function assertCardRefundable(
  ctx: HandlerContext,
  row: OrderRow,
  amount: number,
): Promise<void> {
  const card = await cardOfOrder(ctx.db, row.id);
  if (!card || card.state === "void") return;
  const left = drawn(await availableLots(ctx.db, [card.id], ctx.now));
  if (left < card.amount) {
    throw new ConflictError(
      "This gift card has been used, or it has run out, so what was paid for it can't go back",
      { rule: "gift_card_used", order: row.id },
    );
  }
  if (amount < row.paid - row.refunded) {
    throw new ValidationError("A gift card is refunded in full, or not at all", {
      field: "amount",
      rule: "gift_card_whole",
      available: row.paid - row.refunded,
    });
  }
  // Used in the same moment: whichever commits second is refused.
  ctx.write(sql`SELECT core_gift_card_whole(${card.id}, ${card.amount})`.compile(ctx.db));
}

const orderGiftCard: MoveHook = async (ctx, move) => {
  const from = move.from?.id ?? null;
  const to = move.to.id;
  if (to !== "paid" && to !== "expired" && to !== "cancelled" && to !== "refunded") return;
  if (from === null || from === to) return;
  const card = await cardOfOrder(ctx.db, move.id);
  if (!card) return;
  if (to === "paid") {
    // From pending, or an expired order whose late payment staff honour.
    if (from === "pending" || from === "expired" || from === "part_paid") await goLive(ctx, card);
    return;
  }
  // Closed unpaid, or everything paid for it went back (at the provider, without being asked for
  // here): whatever is left on it stops.
  if (card.state === "live") {
    const left = drawn(await availableLots(ctx.db, [card.id], ctx.now));
    await stopCard(ctx, card);
    if (left < card.amount) {
      const plan = await notifyStatements(
        ctx.db,
        {
          to: [{ role: "admin" }],
          type: "system.message",
          title: "A gift card was refunded after it was used",
          body:
            "What was paid for a gift card went back at the payment provider, and some of the card " +
            "had already been used. Nothing is left on it now. Look at its order.",
          link: { kind: "record", object: "order", id: move.id },
          dedupeKey: `gift-card.refunded-used:${card.id}`,
          source: { actor: "system" },
        },
        ctx.now,
      );
      ctx.write(...plan.statements);
    }
  } else if (card.state === "unpaid" && to === "cancelled") {
    ctx.write(
      ctx.db
        .updateTable("core_gift_card")
        .set({ state: "void", updated_at: ctx.now })
        .where("id", "=", card.id),
    );
  }
};

onRecordMove("order", orderGiftCard);

// --- Using ---------------------------------------------------------------------------------------

/** The one answer to a code that opens nothing, whatever the reason. */
export const GIFT_CODE_NOT_VALID =
  "That code doesn't work. Check it against the email, or ask us for help.";

const notValid = () =>
  new ValidationError(GIFT_CODE_NOT_VALID, { rule: "gift_code_not_valid", field: "code" });

/** The card a typed code opens and what is left on it. One refusal for every other code. */
export async function openCard(
  ctx: HandlerContext,
  typed: string,
  /** What an order holds already: a card on it is still the right code, with nothing left. */
  held: readonly Draw[] = [],
): Promise<{ card: GiftCardRow; currency: string; lots: Draw[]; expiresAt: string | null }> {
  await ctx.guesses?.check();
  const code = readGiftCode(typed);
  const found = code
    ? await ctx.db
        .selectFrom("core_gift_card_code as c")
        .innerJoin("core_stored_value as s", "s.id", "c.gift_card_id")
        .select(["c.gift_card_id", "s.currency"])
        .where("c.code_hash", "=", await hashGiftCode(code))
        .where("c.stopped_at", "is", null)
        .executeTakeFirst()
    : undefined;
  const card = found
    ? await ctx.db
        .selectFrom("core_gift_card")
        .selectAll()
        .where("id", "=", found.gift_card_id)
        .where("state", "=", "live")
        .executeTakeFirst()
    : undefined;
  const lots =
    card && !(await refundAsked(ctx.db, card.order_id, ctx.now))
      ? await availableLots(ctx.db, [card.id], ctx.now)
      : [];
  const onIt = held.some((h) => h.storedValueId === card?.id);
  if (!found || !card || (!lots.length && !onIt)) {
    await ctx.guesses?.wrong();
    throw notValid();
  }
  await ctx.guesses?.right();
  if (lots.length) {
    ctx.write(sql`SELECT core_gift_card_usable(${card.id}, ${ctx.now})`.compile(ctx.db));
  }
  const lot = await ctx.db
    .selectFrom("core_stored_value_lot")
    .select("expires_at")
    .where("stored_value_id", "=", card.id)
    .orderBy("expires_at")
    .executeTakeFirst();
  return { card, currency: found.currency, lots, expiresAt: lot?.expires_at ?? null };
}

/**
 * Moves everything left on a card to a Person's credit, in the calling batch. It keeps the date the
 * card had. Two at once: the second is refused by the database, as spending is.
 */
export async function addCardToCredit(
  ctx: HandlerContext,
  typed: string,
  personId: string,
): Promise<{ amount: number; currency: string; cardId: string }> {
  const { card, currency, lots } = await openCard(ctx, typed);
  const to = await ensureCredit(ctx, personId, currency);
  const expiries = new Map(
    (
      await ctx.db
        .selectFrom("core_stored_value_lot")
        .select(["id", "expires_at"])
        .where("stored_value_id", "=", card.id)
        .execute()
    ).map((l) => [l.id, l.expires_at]),
  );
  for (const lot of lots) {
    writeEntry(ctx, {
      stored_value_id: card.id,
      lot_id: lot.lotId,
      kind: "spend",
      amount: -lot.amount,
      rule: "gift_card",
    });
    issue(ctx, {
      storedValueId: to,
      amount: lot.amount,
      rule: "gift_card",
      expiresAt: expiries.get(lot.lotId) ?? null,
      fromId: card.id,
    });
  }
  return { amount: drawn(lots), currency, cardId: card.id };
}

/**
 * Holds what a card has towards an order nothing has been paid on, up to what is still to pay: the
 * payment page then asks for the rest.
 */
export async function holdCard(
  ctx: HandlerContext,
  row: OrderRow,
  typed: string,
): Promise<{ held: number }> {
  if (row.state !== "pending") {
    throw new ConflictError("A gift card is used before the first payment on an order", {
      rule: "charge_state",
      state: row.state,
    });
  }
  const refused = await creditRefused(ctx.db, row);
  if (refused) {
    throw new ConflictError(
      refused === "plan"
        ? "A gift card can't pay for a plan"
        : refused === "gift_card"
          ? "A gift card can't buy another gift card"
          : "A gift card can't pay an invoice",
      { rule: "credit_not_here", reason: refused },
    );
  }
  const held = await heldFor(ctx.db, row.id);
  const { currency, lots } = await openCard(ctx, typed, held);
  if (currency !== row.currency) throw notValid();
  if (!lots.length) return { held: 0 };
  const due = row.pay === "deposit" ? (row.deposit as number) : row.total;
  const left = due - drawn(held);
  if (left <= 0) {
    throw new ConflictError("There is nothing left to pay on this order", {
      rule: "nothing_left",
      order: row.id,
    });
  }
  const draws = take(lots, left);
  hold(ctx, row.id, draws);
  return { held: drawn(draws) };
}

/** Takes the gift cards off an order nothing has been paid on: what they held goes back to them. */
export async function takeCardsOff(ctx: HandlerContext, row: OrderRow): Promise<number> {
  const page = await ctx.db
    .selectFrom("core_order_checkout")
    .select("ref")
    .where("order_id", "=", row.id)
    .where("credit", ">", 0)
    .executeTakeFirst();
  if (page) {
    throw new ConflictError(
      "The payment page is already open with the gift card on it. Pay there, or start again.",
      { rule: "checkout_open", order: row.id },
    );
  }
  const held = (await heldFor(ctx.db, row.id)).filter((h) => h.card);
  release(ctx, row.id, held);
  return drawn(held);
}

/** A card for staff, or the refusal that it is not there. */
export async function loadCard(db: Db, id: string): Promise<GiftCardRow> {
  const card = await db
    .selectFrom("core_gift_card")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst();
  if (!card) throw new NotFoundError("gift card", id);
  return card;
}
