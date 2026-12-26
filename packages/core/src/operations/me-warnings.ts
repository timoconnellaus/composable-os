// What a signed-in customer sees of a warning, theirs or their child's (stage 180, ADR 2400):
//
//   me.warnings         which house rule, what they were told, until when, and what was said since
//   me.warning.answer   tell the business their side
//
// `hostInternal`: they read the host's own rows for the caller, taken from the principal. What
// happened, as staff wrote it, its photo, who gave it and why it was taken back are not answered,
// and nor is anything that was only written down.
import { sql } from "kysely";
import { z } from "zod";
import { ConflictError, NotFoundError, OperationError, RateLimitedError } from "../errors.ts";
import { newId } from "../ids.ts";
import { notifyStatements } from "../notifications/send.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { packPermissionHolders } from "../staffing/rosterers.ts";
import { ownersWhere } from "../visibility/guardians.ts";
import { messagesOf } from "../warnings/store.ts";
import { MESSAGES_MOST, warningId, wordsInput } from "./warning.ts";

const LISTED = 50;
const DAY = 86_400_000;
/** The most somebody writes about one warning in a day. */
const ANSWERS_PER_DAY = 5;

/** The caller's own warnings, and those of a child linked to them now; never a note. */
function ownWarnings(ctx: HandlerContext) {
  const me = ctx.principal;
  if (me.kind !== "customer") {
    throw new OperationError("internal", `${ctx.operation} is for a customer's call`);
  }
  return ctx.db
    .selectFrom("core_warning as w")
    .innerJoin("core_person as p", "p.id", "w.person_id")
    .where("p.deleted_at", "is", null)
    .where("w.does", "!=", "note")
    .where(sql<boolean>`${ownersWhere("w.person_id", me.personId, true)}`);
}

export const meWarnings = defineOperation({
  name: "me.warnings",
  description:
    "The warnings, suspensions and set fees you were given, as a signed-in customer, or a child " +
    "linked to you was, the newest first: which house rule, what you were told, until when, " +
    "whether it was taken back, and what you and the business said since. Read-only.",
  input: z.object({}),
  output: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        person: z.object({ id: z.string(), name: z.string(), self: z.boolean() }),
        does: z.enum(["warn", "suspend", "end", "fee"]),
        about: z.string().nullable().describe("The house rule, or the fee's name"),
        told: z.string().nullable(),
        at: z.string(),
        from: z.string().nullable(),
        until: z.string().nullable().describe("When a suspension ends; null: when staff say"),
        live: z.boolean().describe("It stops them booking and coming in now"),
        over: z.boolean().describe("A suspension that has ended"),
        fee: z.object({ amount: z.number(), currency: z.string() }).nullable(),
        takenBackAt: z.string().nullable(),
        mayAnswer: z.boolean(),
        messages: z.array(
          z.object({
            mine: z.boolean().describe("You wrote it"),
            name: z
              .string()
              .nullable()
              .describe("Who else on your side wrote it; null: you, or the business"),
            words: z.string(),
            at: z.string(),
          }),
        ),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["customer"],
  hostInternal: true,
  redactResult: ["told", "words"],
  mcp: { expose: false },
  async handler(_input, ctx) {
    const rows = await ownWarnings(ctx)
      .selectAll("w")
      .select(["p.given_name", "p.display_name"])
      .orderBy("w.given_at", "desc")
      .orderBy("w.id", "desc")
      .limit(LISTED)
      .execute();
    const messages = await messagesOf(
      ctx.db,
      rows.map((r) => r.id),
    );
    const me = ctx.principal.kind === "customer" ? ctx.principal.personId : null;
    const names = await firstNames(
      ctx,
      [...messages.values()].flat().flatMap((m) => (m.by_staff ? [] : [m.author_id])),
    );
    return {
      items: rows.map((r) => {
        const said = messages.get(r.id) ?? [];
        const holds = r.does === "suspend" || r.does === "end";
        const over =
          r.ended_at !== null ||
          r.let_back_at !== null ||
          (r.ends_at !== null && r.ends_at <= ctx.now);
        return {
          id: r.id,
          person: {
            id: r.person_id,
            name: r.given_name || r.display_name,
            self: r.person_id === me,
          },
          does: r.does as "warn" | "suspend" | "end" | "fee",
          about: r.about,
          told: r.told,
          at: r.given_at,
          from: r.starts_at,
          until: r.ends_at,
          live:
            holds && !over && !r.taken_back_at && r.starts_at !== null && r.starts_at <= ctx.now,
          over: holds && over,
          fee:
            r.amount !== null && r.currency
              ? { amount: Number(r.amount), currency: r.currency }
              : null,
          takenBackAt: r.taken_back_at,
          mayAnswer: !r.taken_back_at && said.length < MESSAGES_MOST,
          messages: said.map((m) => {
            const mine = !m.by_staff && m.author_id === me;
            return {
              mine,
              name: m.by_staff || mine ? null : (names.get(m.author_id ?? "") ?? "Someone else"),
              words: m.words,
              at: m.at,
            };
          }),
        };
      }),
    };
  },
});

/** The first names of those who wrote on the person's side: them, and their guardians. */
async function firstNames(ctx: HandlerContext, ids: readonly (string | null)[]) {
  const wanted = [...new Set(ids.filter((id) => id !== null))];
  if (!wanted.length) return new Map<string, string>();
  const rows = await ctx.db
    .selectFrom("core_person")
    .select(["id", "given_name", "display_name"])
    .where("id", "in", wanted)
    .execute();
  return new Map(rows.map((r) => [r.id, r.given_name || r.display_name]));
}

export const meWarningAnswer = defineOperation({
  name: "me.warning.answer",
  description:
    "Tell the business your side of a warning you were given, or a child linked to you was. Staff " +
    "who may put people on hold read it and can answer.",
  input: z.object({ id: warningId, words: wordsInput }),
  output: z.object({ id: z.string() }),
  permission: "records:write",
  risk: "write",
  audiences: ["customer"],
  actors: ["human"],
  hostInternal: true,
  redact: ["words"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const row = await ownWarnings(ctx)
      .select(["w.id", "w.person_id", "w.given_by", "w.taken_back_at", "p.display_name"])
      .where("w.id", "=", input.id)
      .executeTakeFirst();
    if (!row) throw new NotFoundError("warning", input.id);
    if (row.taken_back_at) {
      throw new ConflictError("This was taken back, so there is nothing to answer.", {
        rule: "warning_taken_back",
      });
    }
    const said = (await messagesOf(ctx.db, [row.id])).get(row.id) ?? [];
    const dayAgo = new Date(Date.parse(ctx.now) - DAY).toISOString();
    const today = said.filter((m) => !m.by_staff && m.at > dayAgo).length;
    if (today >= ANSWERS_PER_DAY || said.length >= MESSAGES_MOST) {
      throw new RateLimitedError("You've written a lot about this. We'll read it and answer.", {
        reason: "warning_answers",
      });
    }
    ctx.write(
      ctx.db.insertInto("core_warning_message").values({
        id: newId("warningMessage"),
        warning_id: row.id,
        by_staff: false,
        author_id: ctx.principal.kind === "customer" ? ctx.principal.personId : null,
        words: input.words,
        at: ctx.now,
      }),
    );
    // Whoever gave it, and owners. Never what was said: it is read on the person's page, by those
    // who may.
    const giver = row.given_by ? await mayStillRead(ctx, row.given_by) : null;
    const plan = await notifyStatements(
      ctx.db,
      {
        to: [{ role: "admin" }, ...(giver ? [{ userId: giver }] : [])],
        type: "system.message",
        title: `${row.display_name}: an answer about a warning`,
        body: "Open Warnings on their page to read it and answer.",
        link: { kind: "record", object: "person", id: row.person_id },
        dedupeKey: `warning.answer:${row.id}:${said.length}`,
        humanOnly: true,
        source: { actor: "system" },
      },
      ctx.now,
    );
    ctx.write(...plan.statements);
    return { id: row.id };
  },
});

/** The staff account `id`, while it can still read warnings. */
async function mayStillRead(ctx: HandlerContext, id: string): Promise<string | null> {
  const holders = await packPermissionHolders(ctx.db, ["people:hold"], null);
  return holders.includes(id) ? id : null;
}

export const meWarningsOperations = [meWarnings, meWarningAnswer] as const;
