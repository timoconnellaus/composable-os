// Reads a pack's tools make about what is counted towards something (stage 184, ADRs 2440 and 2441):
// a customer's own count in a challenge, its board, and how everybody in it is doing for staff. The
// seam answers all of them (visibility/tally.ts): what counts, and who is shown to whom.
import { z } from "zod";
import { ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import { defineOperation } from "../operation.ts";
import {
  BOARD_SHOWN,
  LAST_SHOWN,
  ownTallies,
  readBoard,
  staffTallies,
} from "../visibility/tally.ts";

const object = z
  .string()
  .min(1)
  .max(81)
  .describe("Your extension's object whose records put people in it, e.g. `community.entry`");
const target = z.string().min(1).max(64).describe("What they are in: a challenge's record id");
const value = z.number().describe("How many that count, or the total, or the best result");

/** Who is in one, and how they are doing, is told to the extension whose object it is and no other. */
function ownOnly(
  ctx: {
    callingTool?: { extension: string } | undefined;
    extension?: { id: string } | undefined;
  },
  name: string,
) {
  const caller = ctx.callingTool?.extension ?? ctx.extension?.id;
  if (!caller || getObject(name)?.extension !== caller) {
    throw new ValidationError("An extension asks only about its own object");
  }
}

export const tallyMine = defineOperation({
  name: "tally.mine",
  description:
    "From a tool called by a customer: how they are doing in each of these challenges they may " +
    "read, worked out now, with the last ones that counted. Also for one they are not in yet: " +
    "what they did in its days counts when they join. `people` is how many are in it. Read-only.",
  input: z.object({
    object,
    of: z.array(target).min(1).max(20),
    last: z.number().int().min(0).max(LAST_SHOWN).default(0).describe("How many of the last ones"),
  }),
  output: z.object({
    tallies: z.array(
      z.object({
        id: target,
        in: z.boolean().describe("They are in it"),
        member: z.boolean().describe("They hold a plan or pass that is running"),
        people: z.number().int().describe("How many people are in it"),
        value,
        has: z.boolean().describe("Something of theirs counted"),
        ends: z.string().nullable().describe("The first moment that no longer counts"),
        last: z.array(
          z.object({
            title: z.string().nullable().describe("What it was: the class type's name"),
            at: z.string().describe("The moment, or the day (YYYY-MM-DD)"),
            amount: z.number(),
            added: z.boolean().describe("A number somebody put in, not something they did"),
          }),
        ),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["customer"],
  toolOnly: true,
  // It counts how many people are in each, of whom it names none.
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    ownOnly(ctx, input.object);
    const reader = { db: ctx.db, principal: ctx.principal };
    return { tallies: await ownTallies(reader, input.object, input.of, input.last) };
  },
});

export const tallyBoard = defineOperation({
  name: "tally.board",
  description:
    "From a tool called by a customer: the board of one challenge they are in: whoever is in it " +
    "and said yes to boards, by picture and short name, with their place and number, or only " +
    "their band where the business chose bands. Never a child, never anyone they blocked or who " +
    `blocked them; up to ${BOARD_SHOWN}, and the caller's own row. Null when they are not in it, ` +
    "are a child, or it has no board. Read-only.",
  input: z.object({ object, of: target }),
  output: z.object({
    board: z
      .object({
        rows: z.array(
          z.object({
            name: z.string(),
            picture: z
              .string()
              .nullable()
              .describe("Their picture (mfl_…): photo.open gives its address"),
            you: z.boolean(),
            place: z.number().int().nullable().describe("Equal ones share a place"),
            value: value.nullable(),
            band: z.number().nullable().describe("In bands: at least this many"),
          }),
        ),
        count: z.number().int().describe("How many are on it"),
        you: z.boolean().describe("The caller said they may be shown on it"),
      })
      .nullable(),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["customer"],
  toolOnly: true,
  // It reads what others did and chose, of which it says only what they said yes to.
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    ownOnly(ctx, input.object);
    const reader = { db: ctx.db, principal: ctx.principal };
    return { board: await readBoard(reader, input.object, input.of) };
  },
});

export const tallyList = defineOperation({
  name: "tally.list",
  description:
    "From a tool called by staff: how everybody in one challenge is doing, worked out now, with " +
    "the last time something counted and, for whoever said yes to shout-outs, the name to use; and `ways`, what " +
    "this business can count. What someone did in private is in their number and is not told of. " +
    "Read-only.",
  input: z.object({
    object,
    of: target.nullable().describe("Null: only what this business can count"),
  }),
  output: z.object({
    people: z.array(
      z.object({
        person: z.string(),
        value,
        last: z.string().nullable().describe("The moment, or the day (YYYY-MM-DD)"),
        shoutOut: z
          .string()
          .nullable()
          .describe("The name to say in a shout-out; null: never name them, they did not say yes"),
      }),
    ),
    ways: z.array(z.string()),
    ends: z.string().nullable(),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff"],
  toolOnly: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    ownOnly(ctx, input.object);
    const principal = ctx.onBehalfOf ?? ctx.principal;
    return staffTallies({ db: ctx.db, principal }, input.object, input.of);
  },
});

export const tallyOperations = [tallyMine, tallyBoard, tallyList] as const;
