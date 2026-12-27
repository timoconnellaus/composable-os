// capacity.* operations (stage 26, ADR 0433): how many places a record has left. Staff see the
// real numbers (places, held, taken, available, and the pool's); a customer or the public see
// only what the object's `show` allows, worked out in the host by the visibility seam
// (visibility/capacity.ts). Claims are never made here: whatever needs places (an order, later a
// booking) claims them in its own write's batch.
import { WAITLIST_WAYS } from "@composable-os/sdk";
import { z } from "zod";
import { defineOperation } from "../operation.ts";

const numbers = z.object({
  object: z.string(),
  id: z.string(),
  places: z.number().nullable(),
  held: z.number(),
  taken: z.number(),
  available: z.number().nullable(),
});

export const capacityViewSchema = z.object({
  object: z.string(),
  id: z.string(),
  status: z
    .enum(["available", "low", "sold_out"])
    .describe("`low` only when the object shows a low-stock warning and few are left"),
  available: z
    .number()
    .nullable()
    .optional()
    .describe("Places left; null when unlimited. Shown to outsiders only when `show` allows"),
  places: z.number().nullable().optional(),
  held: z.number().optional(),
  taken: z.number().optional(),
  show: z.enum(["exact", "low", "availability"]).optional(),
  lowAt: z.number().nullable().optional(),
  pool: numbers.nullable().optional(),
  waitlist: z
    .object({
      waiting: z.number().int().describe("How many wait for a place (never who)"),
      closesAt: z
        .string()
        .nullable()
        .describe(
          "When the waitlist stops moving people in (ISO 8601); null when it cannot be worked out",
        ),
      way: z
        .enum(WAITLIST_WAYS)
        .optional()
        .describe(
          "What happens to a place that comes free before then: next (the next person is moved " +
            "in), ask (they are asked, and it is kept while they decide), all (everyone waiting " +
            "is told, and the first to take it has it)",
        ),
      answerMinutes: z
        .number()
        .nullable()
        .optional()
        .describe("With ask: how long somebody has to say yes, in minutes"),
      most: z.number().nullable().optional().describe("The most who may wait; null for no limit"),
      freeMinutes: z
        .number()
        .nullable()
        .optional()
        .describe(
          "How long somebody moved in close to the start may still cancel for free, in minutes; " +
            "null when no longer than anyone",
        ),
    })
    .optional()
    .describe("Only on a record something can wait for (a class whose bookings have a waitlist)"),
  requests: z
    .record(z.string(), z.string().nullable())
    .optional()
    .describe(
      "Only when what takes the places declares requests (a booking's cancel): until when each, " +
        "made by one holding a place, enters its first state (cancelled in time), ISO 8601; null " +
        "when that has no end or cannot be worked out",
    ),
  gives: z
    .record(
      z.string(),
      z.object({ opensAt: z.string().nullable(), closesAt: z.string().nullable() }),
    )
    .optional()
    .describe(
      "Only when one holding a place is given something on the day (a class's online link): when " +
        "it opens and closes (ISO 8601), never what it is (my.given answers whom it is for)",
    ),
});

export const capacityGet = defineOperation({
  name: "capacity.get",
  description:
    "How many places a record of an object with a capacity has left (a ticket type, a class). " +
    "Staff get places, held (while someone pays), taken (paid), available, and the pool's " +
    "numbers when the record draws on a parent's places. Customers and the public get only " +
    "what the object shows: the number left, a low-stock warning, or available / sold out. " +
    "A record something can wait for (a class) also says how many wait, never who, and when " +
    "its waitlist stops moving people in, and until when a place taken now may be cancelled in " +
    "time. With show exact, outsiders are also told how many places it has. " +
    "Read-only; claims nothing.",
  input: z.object({
    object: z.string().min(1).max(80).describe("An extension object that declares a capacity"),
    id: z.string().min(1).max(64),
  }),
  output: capacityViewSchema,
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  mcp: { idempotent: true },
  async handler(input, ctx) {
    return ctx.records.capacity(input.object, input.id);
  },
});

export const capacityOperations = [capacityGet] as const;
