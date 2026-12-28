// Paying by card in the phone app (stage 171, ADR 2310): a customer tool's share of it. The host
// makes the record held and starts its order in one step, as for a drop-in on the website (ADR
// 0560): it holds every rule, keeps the place for a few minutes and gives it back when nobody
// paid. Here is only what every such tool says the same way: a class, a one to one, a room (the
// Bookings pack) and a place in a challenge (Community).
import { z } from "zod";
import type { ExtensionContext } from "./contract.ts";

/** What a tool answers with when the record is held and waits to be paid for. */
export const heldFields = {
  orderId: z.string().describe("Pay it with order.payInApp"),
  total: z.number().describe("In the currency's minor unit"),
  currency: z.string(),
  expiresAt: z.string().nullable().describe("When the held place goes back if it is not paid for"),
};

export const payNowInput = z
  .boolean()
  .default(false)
  .describe(
    "Pay by card in the phone app: the place is held for a few minutes (the business's number) " +
      "and booked once the payment has gone through. Answers pending, with the order to pay.",
  );

interface Held {
  id: string;
  recordId: string;
  total: number;
  currency: string;
  expiresAt: string | null;
}

/**
 * Gives up what this person was holding in the app and has not paid for, so that picking another
 * time never counts, or blocks, the first. One whose payment is going through is not given up:
 * the host refuses, in words the person can be shown.
 */
async function letGoOfOthers(
  ctx: ExtensionContext,
  object: string,
  filter: { field: string; op: string; value: string }[],
) {
  const held = await ctx.ops.call<{ items: { values: Record<string, unknown> }[] }>("my.list", {
    object,
    filter: { and: [...filter, { field: "state", op: "eq", value: "pending" }] },
    limit: 10,
  });
  for (const one of held.items) {
    const orderId = one.values.paidOrder ?? one.values.dropInOrder;
    if (typeof orderId === "string" && orderId) await ctx.ops.call("order.letGo", { id: orderId });
  }
}

/** Holds a record for the signed-in customer, or a child of theirs, and starts its order. */
export async function holdToPay(
  ctx: ExtensionContext,
  input: {
    object: string;
    values: Record<string, unknown>;
    /** In the major unit, where the host does not read it from the record itself. */
    price?: number;
    forPersonId?: string | undefined;
    /** Which of theirs that wait to be paid for this one stands in place of. */
    instead: { field: string; op: string; value: string }[];
  },
) {
  await letGoOfOthers(ctx, input.object, input.instead);
  const held = await ctx.ops.call<Held>("order.startHeld", {
    object: input.object,
    values: input.values,
    inApp: true,
    ...(input.price === undefined ? {} : { price: input.price }),
    ...(input.forPersonId ? { forPersonId: input.forPersonId } : {}),
  });
  return {
    recordId: held.recordId,
    said: {
      result: "pending" as const,
      orderId: held.id,
      total: held.total,
      currency: held.currency,
      expiresAt: held.expiresAt,
    },
  };
}
