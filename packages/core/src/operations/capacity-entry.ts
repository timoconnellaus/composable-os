// capacity.entry and capacity.clashes (stage 153, ADRs 2130 and 2131): when someone may take a
// place on a record (a class), the limits they would pass, and who a change of its time would put
// in two places at once. Reads only; the write judges again, by the same code, in its own batch.
import { LIMIT_RULES } from "@composable-os/sdk";
import { z } from "zod";
import { defineOperation } from "../operation.ts";
import { readClashes } from "../visibility/entry.ts";

const heldRecord = z.object({
  id: z.string(),
  title: z.string().nullable().describe("What it is of (the class)"),
  startsAt: z.string(),
  endsAt: z.string(),
});

export const limitPassedSchema = z.object({
  rule: z
    .enum(LIMIT_RULES)
    .describe(
      "overlap: another at the same time; in_row: straight after or before another; in_day: the most in a day; at_once: the most at once",
    ),
  most: z.number().describe("The limit's number; minutes for in_row"),
  count: z.number().int().describe("How many of theirs count towards it now"),
  other: heldRecord.optional().describe("The one it is at the same time as, or next to"),
});

export const capacityEntry = defineOperation({
  name: "capacity.entry",
  description:
    "When a person may take a place on each of some records (classes), and which booking limits " +
    "taking one would pass: opensAt and closesAt (ISO 8601) by the class's own rules, the " +
    "organisation's, and the plan or pass the person holds; limits as the most at once, the most " +
    "in a day, two at the same time, two in a row. Staff may name any person, and are not bound " +
    "by either; a signed-in customer asks about themselves or a child they act for; the public " +
    "get the times for someone holding nothing. Read-only.",
  input: z.object({
    object: z.string().min(1).max(80).describe("The object whose places are taken (a class)"),
    ids: z.array(z.string().min(1).max(64)).min(1).max(200),
    person: z.string().min(1).max(64).optional().describe("Left out: the customer asking"),
    leaving: z
      .string()
      .min(1)
      .max(64)
      .optional()
      .describe("A record of theirs given up for the new one (a booking being moved): not counted"),
  }),
  output: z.object({
    entries: z.array(
      z.object({
        id: z.string(),
        opensAt: z.string().nullable(),
        closesAt: z.string().nullable(),
        limits: z.array(limitPassedSchema),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  mcp: { idempotent: true },
  async handler(input, ctx) {
    return {
      entries: await ctx.records.entries(input.object, input.ids, {
        now: ctx.now,
        person: input.person,
        leaving: input.leaving,
      }),
    };
  },
});

export const capacityClashes = defineOperation({
  name: "capacity.clashes",
  description:
    "Who holds a place on a record (a class) and has another at a time: for telling staff who a " +
    "change of its time puts in two places at once. Changes nothing, at most 100 people.",
  input: z.object({
    object: z.string().min(1).max(80),
    id: z.string().min(1).max(64),
    startsAt: z.string().datetime({ offset: true }),
    endsAt: z.string().datetime({ offset: true }),
  }),
  output: z.object({
    clashes: z.array(
      z.object({ person: z.object({ id: z.string(), name: z.string() }), other: heldRecord }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const { object, id, startsAt, endsAt } = input;
    return { clashes: await readClashes(ctx, object, id, startsAt, endsAt) };
  },
});

export const capacityEntryOperations = [capacityEntry, capacityClashes] as const;
