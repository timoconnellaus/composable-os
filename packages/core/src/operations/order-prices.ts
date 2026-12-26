// What things on sale cost, for a page that lists them (stage 183, ADR 2430).
import { z } from "zod";
import { requireQuotable } from "../locations/home-move.ts";
import { defineOperation } from "../operation.ts";
import { loadOrderCurrency } from "../orders/settings.ts";
import { shownPrices } from "../orders/shown-prices.ts";
import { callerOf } from "../records/transitions.ts";
import { ownOrDependant, requireSeen } from "./ages.ts";

const amount = z.number().int().nullable();

export const orderPrices = defineOperation({
  name: "order.prices",
  description:
    "What things on sale cost, for a list of them: what everybody pays, what people on a plan pay, and " +
    "what the person asked about would pay for one now. A visitor pays what everybody pays. A " +
    "signed-in customer asks for themselves or someone they act for; staff name a person. Before " +
    "any offer (discount.onSale); what a purchase comes to is order.quote's. Plans are not " +
    "answered. Amounts are in the currency's minor unit; 0 is free. Read-only.",
  input: z.object({
    object: z.string().min(1).max(81).describe("What is sold, e.g. ticketing.tickettype"),
    ids: z.array(z.string().min(1).max(64)).min(1).max(100),
    personId: z.string().min(1).max(64).optional().describe("Who it is for (per_…)"),
    location: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe("The home location to price them at; left out, the person's own"),
  }),
  output: z.object({
    currency: z.string().nullable(),
    items: z.array(
      z.object({
        id: z.string(),
        price: amount.describe("What everybody pays; null: it has no price yet"),
        member: amount.describe("What people on a plan pay; null: the same as everybody"),
        somePlans: z.boolean().describe("Only some plans get the lower price"),
        yours: amount.describe("What this person pays for one"),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  publicLimit: { tier: "read" },
  hostInternal: true,
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const caller = callerOf(ctx);
    let personId = input.personId ?? null;
    if (caller.kind === "customer") {
      personId = (await ownOrDependant(ctx, input.personId)).personId;
    } else if (caller.kind === "public") personId = null;
    else if (personId) await requireSeen(ctx, personId);
    await requireQuotable(ctx, input.location);
    return {
      currency: await loadOrderCurrency(ctx.db),
      items: await shownPrices(ctx, input.object, input.ids, personId, input.location),
    };
  },
});
