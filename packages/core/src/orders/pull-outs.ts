// Giving one place up (stage 183, ADR 2434): what it gives back by how long before, worked out by the
// function the screens ask too (sdk/pull-out.ts), and the writes that do it, all in one batch: the
// ticket is void, its place is free, and the money is owed or the credit is given.
//
// - Money goes back as any refund the host owes does (refund-due.ts): asked for after the batch, and
//   sent once a person approves it. What was paid in cash or by transfer a person pays back.
// - Credit is on the buyer's account at once. What credit had paid goes back onto it either way.
// - One place's share is what its line cost after money off, split evenly over the line's places.
// - An order stays paid while somebody on it is still going, even when all its money has gone back:
//   a friend's paid place given up never takes the free ones with it.
import type { PullOutGives, PullOutSteps } from "@composable-os/sdk";
import {
  type PullOutStep,
  pullOutAmount,
  pullOutNow,
  pullOutSteps,
} from "@composable-os/sdk/pull-out";
import { releaseOneStatements } from "../capacity/holds.ts";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { newId } from "../ids.ts";
import { notifyStatements } from "../notifications/send.ts";
import type { HandlerContext } from "../operation.ts";
import { viewColumnOf } from "../records/columns.ts";
import { pathReader, UNREADABLE } from "../records/windows.ts";
import { SYSTEM_USER } from "../users.ts";
import { type AnyRow, orgReader, visibleSource } from "../visibility/index.ts";
import { adultGivesUp } from "./adults.ts";
import { GIFT_LINE } from "./gifts.ts";
import { voidGranted } from "./grants.ts";
import { ORDER_CLAIM_TYPE } from "./holds.ts";
import { hostView } from "./moves.ts";
import { formatMoney, loadOrderRow, type OrderRow } from "./orders.ts";
import { refundAsCredit, refundablePayments, requestRefund } from "./refunds.ts";
import { viewRow } from "./sellable.ts";

export interface PullOutQuote {
  orderId: string;
  /** What it was, in the order's words. */
  title: string;
  currency: string;
  /** What this one cost. */
  paid: number;
  /** The step they are in. Null: they cannot give it up themselves (any more). */
  gives: PullOutGives | null;
  amount: number;
  /** When this step is over, and every step in order. */
  until: string | null;
  steps: (PullOutStep & { amount: number })[];
  startsAt: string | null;
  /** Why not, when `gives` is null. */
  reason: "used" | "started" | "staff" | "deposit" | null;
}

interface Place {
  order: OrderRow;
  quote: PullOutQuote;
  granted: ObjectDefinition;
  recordId: string;
  line: { id: string; object_type: string; record_id: string };
  /** It was used (a ticket ticked in), and not given up. */
  used: boolean;
}

const moment = (value: unknown): string | null => {
  if (value === null || value === undefined || value === UNREADABLE || value === "") return null;
  const at = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
};
const whole = (value: unknown): number | null => {
  if (value === null || value === undefined || value === UNREADABLE || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/** What a record's steps are now, and when it starts. */
export async function stepsOfRecord(
  ctx: Pick<HandlerContext, "db">,
  object: ObjectDefinition,
  recordId: string,
): Promise<{ steps: PullOutSteps; startsAt: string | null } | null> {
  const spec = object.sellable?.pullOut;
  if (!spec) return null;
  const org = orgReader(ctx.db);
  const row = await viewRow(ctx.db, visibleSource(org, object), recordId);
  if (!row) return null;
  const reader = pathReader(org, object, valuesOf(object, row));
  const read = (path: string | undefined) => (path ? reader.read(path) : Promise.resolve(null));
  const [at, moneyDays, moneyPart, creditHours, creditPart] = await Promise.all(
    [spec.at, spec.moneyDays, spec.moneyPart, spec.creditHours, spec.creditPart].map(read),
  );
  return {
    startsAt: moment(at),
    steps: {
      moneyDays: whole(moneyDays),
      moneyPart: whole(moneyPart),
      creditHours: whole(creditHours),
      creditPart: whole(creditPart),
    },
  };
}

function valuesOf(object: ObjectDefinition, row: AnyRow): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const field of object.fields) {
    const column = viewColumnOf(field);
    if (column) values[field.name] = row[column] ?? null;
  }
  return values;
}

/** One unit's share of what its line cost: the odd cents are the first units'. */
export const unitShare = (net: number, quantity: number, unit: number): number =>
  Math.floor(net / quantity) + (unit < net % quantity ? 1 : 0);

/** The place a granted record is, and what giving it up gives now. Not found to anybody but its buyer and staff. */
export async function loadPlace(
  ctx: HandlerContext,
  objectName: string,
  recordId: string,
): Promise<Place> {
  const missing = () => new NotFoundError(objectName, recordId);
  const granted = getObject(objectName);
  const grant = await ctx.db
    .selectFrom("core_order_grant")
    .selectAll()
    .where("object_type", "=", objectName)
    .where("record_id", "=", recordId)
    .executeTakeFirst();
  if (!granted?.states || !grant) throw missing();
  const order = await loadOrderRow(ctx.db, grant.order_id);
  const { principal } = ctx;
  // Who bought it gives it up: the money is theirs.
  if (
    principal.kind !== "staff" &&
    !(principal.kind === "customer" && order.person_id === principal.personId)
  ) {
    throw missing();
  }
  const [line, siblings, person, record] = await Promise.all([
    ctx.db
      .selectFrom("core_order_line")
      .selectAll()
      .where("id", "=", grant.line_id)
      .executeTakeFirstOrThrow(),
    ctx.db
      .selectFrom("core_order_grant")
      .select("record_id")
      .where("line_id", "=", grant.line_id)
      .orderBy("record_id")
      .execute(),
    ctx.db
      .selectFrom("core_order_person")
      .select("unit")
      .where("object_type", "=", objectName)
      .where("record_id", "=", recordId)
      .executeTakeFirst(),
    viewRow(ctx.db, visibleSource(orgReader(ctx.db), granted), recordId),
  ]);
  const item = getObject(line.object_type);
  if (!record || !item) throw missing();
  const unit = person?.unit ?? siblings.findIndex((s) => s.record_id === recordId);
  const paid = unitShare(line.line_total - line.line_discount, line.quantity, Number(unit));
  const found = await stepsOfRecord(ctx, item, line.record_id);
  const startsAt = found?.startsAt ?? null;
  const steps = found ? pullOutSteps(found.steps, startsAt) : [];
  const stateField = granted.fields.find((f) => f.name === granted.states?.field);
  const stateColumn = stateField ? viewColumnOf(stateField) : null;
  const state = stateColumn ? record[stateColumn] : null;
  const over = startsAt !== null && startsAt <= ctx.now;
  let now: PullOutStep | null = found ? pullOutNow(found.steps, startsAt, ctx.now) : null;
  let reason: PullOutQuote["reason"] = null;
  if (state !== granted.states.initial) reason = "used";
  else if (over) reason = "started";
  else if (order.state === "part_paid") reason = "deposit";
  else if (!now && found && paid === 0) {
    // Nothing was paid, so there is nothing to decide: a free one is given up until it starts.
    now = { gives: "nothing", part: 0, until: startsAt ?? "" };
  } else if (!now) reason = "staff";
  if (order.state !== "paid" && order.state !== "part_paid") reason = "used";
  const gives = reason || !now ? null : paid === 0 ? "nothing" : now.gives;
  const { initial, moves } = granted.states;
  const ended = moves.some((move) => move.final && move.to === state);
  return {
    order,
    used: state !== initial && !ended,
    granted,
    recordId,
    line: { id: line.id, object_type: line.object_type, record_id: line.record_id },
    quote: {
      orderId: order.id,
      title: line.title,
      currency: order.currency,
      paid,
      gives,
      amount: gives && now ? pullOutAmount(paid, now) : 0,
      until: gives ? now?.until || null : null,
      steps: steps.map((step) => ({ ...step, amount: pullOutAmount(paid, step) })),
      startsAt,
      reason,
    },
  };
}

export interface PullOutChoice {
  why: "buyer" | "staff" | "called_off";
  gives: PullOutGives;
  amount: number;
  reason: string | null;
}

/** Gives a place up, in the calling batch. The caller has decided who may and what it gives. */
export async function pullOut(
  ctx: HandlerContext,
  place: Place,
  choice: PullOutChoice,
): Promise<{ byHand: number }> {
  const { order, granted, recordId, line, quote } = place;
  if (order.state !== "paid") {
    throw new ConflictError("Cancel this order instead: it is not paid in full.", {
      rule: "pull_out_deposit",
      order: order.id,
    });
  }
  if (choice.why !== "called_off") {
    await adultGivesUp(ctx, { object: granted.name, id: recordId });
  }
  const going = await ctx.db
    .selectFrom("core_order_person")
    .select("record_id")
    .where("order_id", "=", order.id)
    .where("state", "=", "going")
    .execute();
  const others = going.filter((row) => row.record_id !== recordId).length;
  let { gives, amount } = choice;
  if (choice.why === "called_off" && !others) amount += await giftsOn(ctx, order.id);
  if (gives === "nothing") amount = 0;
  if (!amount) gives = "nothing";
  const by = ctx.principal.kind === "staff" ? ctx.user.id : null;
  // First, so a place given up twice at once is given up once.
  ctx.write(
    ctx.db.insertInto("core_pull_out").values({
      object_type: granted.name,
      record_id: recordId,
      order_id: order.id,
      line_id: line.id,
      gives,
      amount,
      paid: quote.paid,
      currency: order.currency,
      why: choice.why,
      by_user: by,
      reason: choice.reason,
      created_at: ctx.now,
    }),
    ctx.db
      .updateTable("core_order_person")
      .set({ state: "gone", token_hash: null, token_until: null, updated_at: ctx.now })
      .where("object_type", "=", granted.name)
      .where("record_id", "=", recordId),
    ...releaseOneStatements(
      {
        for: { type: ORDER_CLAIM_TYPE, id: order.id },
        object: line.object_type,
        record: line.record_id,
      },
      ctx.now,
    ),
  );
  // The host's write: its buyer may read a guest's ticket nowhere.
  await voidGranted(hostView(ctx), granted.name, [recordId]);
  const reason = choice.why === "called_off" ? "Called off" : "Gave their place up";
  if (gives === "credit") {
    await giveCredit(ctx, order, amount, reason, others > 0);
    return { byHand: 0 };
  }
  if (gives === "money") return { byHand: await oweMoney(ctx, place, amount, reason) };
  return { byHand: 0 };
}

async function giftsOn(ctx: HandlerContext, orderId: string): Promise<number> {
  const rows = await ctx.db
    .selectFrom("core_order_line")
    .select("line_total")
    .where("order_id", "=", orderId)
    .where("object_type", "=", GIFT_LINE)
    .execute();
  return rows.reduce((sum, row) => sum + row.line_total, 0);
}

/** What the host already owes on the order and has not asked for: not to be promised twice. */
async function owedAlready(ctx: HandlerContext, orderId: string): Promise<number> {
  const rows = await ctx.db
    .selectFrom("core_sellable_refund_due")
    .select("amount")
    .where("order_id", "=", orderId)
    .where("state", "in", ["due", "asking"])
    .execute();
  return rows.reduce((sum, row) => sum + Number(row.amount ?? 0), 0);
}

async function oweMoney(
  ctx: HandlerContext,
  place: Place,
  amount: number,
  reason: string,
): Promise<number> {
  const { order, granted, recordId } = place;
  const [payments, owed] = await Promise.all([
    refundablePayments(ctx, order.id, "applied"),
    owedAlready(ctx, order.id),
  ]);
  const sent = payments
    .filter((p) => p.method === "provider" || p.method === "stored_value")
    .reduce((sum, p) => sum + p.refundable, 0);
  const due = Math.max(0, Math.min(amount, sent - owed));
  if (due) {
    ctx.write(
      ctx.db.insertInto("core_sellable_refund_due").values({
        id: newId("refundDue"),
        order_id: order.id,
        object_type: granted.name,
        record_id: recordId,
        amount: due,
        entered: "pulled_out",
        reason,
        state: "due",
        created_at: ctx.now,
        updated_at: ctx.now,
      }),
    );
  }
  const byHand = amount - due;
  if (byHand) {
    const plan = await notifyStatements(
      ctx.db,
      {
        to: [{ role: "admin" }],
        type: "system.message",
        title: "Pay somebody back by hand",
        body:
          `${formatMoney(byHand, order.currency)} of order ${order.id} is owed back for a place ` +
          "given up, and it was not paid by card. Pay it back, then record it on the order.",
        link: { kind: "record", object: "order", id: order.id },
        dedupeKey: `order.pulled_out:${granted.name}:${recordId}`,
        source: { actor: "system" },
      },
      ctx.now,
    );
    ctx.write(...plan.statements);
  }
  return byHand;
}

/** Credit for what was paid another way, and what credit paid back onto it. */
async function giveCredit(
  ctx: HandlerContext,
  order: OrderRow,
  amount: number,
  reason: string,
  staysOpen: boolean,
): Promise<void> {
  if (!order.person_id) {
    throw new ValidationError("Say whose order this is first: credit belongs to a person", {
      rule: "no_person",
      order: order.id,
    });
  }
  // A buyer's own call has no user of the organisation's to name.
  const as =
    ctx.principal.kind === "staff"
      ? ctx
      : (Object.create(hostView(ctx), { user: { value: SYSTEM_USER } }) as HandlerContext);
  const [payments, owed] = await Promise.all([
    refundablePayments(ctx, order.id, "applied"),
    owedAlready(ctx, order.id),
  ]);
  const other = payments
    .filter((p) => p.method !== "stored_value")
    .reduce((sum, p) => sum + p.refundable, 0);
  const first = Math.max(0, Math.min(amount, other - owed));
  let row = order;
  if (first) row = (await refundAsCredit(as, row, { amount: first, reason, staysOpen })).order;
  if (amount > first) {
    await requestRefund(as, row, {
      amount: amount - first,
      reason,
      credit: true,
      onlyCredit: true,
      staysOpen,
    });
  }
}
