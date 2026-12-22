// A person's texts (stage 98, ADR 1320). Staff only (none is open to customers or the public,
// ADR 0402), and people only: an AI caller reads no text and sends none.
//
//   text.thread      staff (texts:read)             a person's texts, in and out, in order
//   text.send        staff (texts:send, a person)   one text to one person, decided by the host
//   text.unmatched   admins (texts:read)            replies matched to nobody
//   text.assign      admins (texts:read, a person)  an unmatched number's replies to a person
//
// Who reads (decision 9, the strictest version): admins and members. A viewer, an account with a
// pack's role (a coach, a technician) and a customer hold no `texts:read`; it is not grantable;
// `actors: ["human"]` refuses the assistant, MCP, automations and extensions whatever they hold.

import { sql } from "kysely";
import { z } from "zod";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { base64UrlDecode, base64UrlEncode } from "../list.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { holdsPermission } from "../principals.ts";
import { TEXT_STATUSES } from "../texts/history.ts";
import {
  sendStaffText,
  TEXT_DETAILS,
  TEXT_REFUSALS,
  textDetailValues,
  textStanding,
} from "../texts/send.ts";

const personId = z.string().startsWith("per_").max(64).describe("Person id (per_…)");

export const textMessageSchema = z.object({
  id: z.string(),
  direction: z.enum(["in", "out"]).describe("in: from the person; out: from the business"),
  body: z.string().describe("The words as sent or received"),
  source: z
    .enum(["person", "staff", "campaign", "follow_up", "program"])
    .describe(
      "What sent it: the person (a reply), a staff member, a campaign, a follow-up the business " +
        "set up, or an automatic message of the product",
    ),
  sourceLabel: z
    .string()
    .nullable()
    .describe("The campaign's, follow-up's or automatic message's name"),
  author: z
    .object({ id: z.string(), name: z.string().nullable() })
    .nullable()
    .describe("The staff member who wrote it"),
  status: z.enum(TEXT_STATUSES),
  error: z.string().nullable().describe("Why it did not go"),
  keyword: z.enum(["stop", "start", "help"]).nullable(),
  segments: z.number().int().describe("How many texts long it is"),
  sendAfter: z.string().nullable().describe("When a scheduled text will go"),
  occurredAt: z.string(),
  deliveredAt: z.string().nullable(),
});
export type TextMessage = z.infer<typeof textMessageSchema>;

type Row = {
  seq: number | string;
  id: string;
  direction: "in" | "out";
  body: string;
  source: TextMessage["source"];
  source_label: string | null;
  author_user_id: string | null;
  author_name: string | null;
  status: TextMessage["status"];
  error: string | null;
  keyword: TextMessage["keyword"];
  segments: number | string;
  send_after: string | null;
  occurred_at: string;
  delivered_at: string | null;
  routine_status: string | null;
  routine_error: string | null;
  approval_status: string | null;
};

const iso = (value: string | Date | null): string | null =>
  value === null ? null : new Date(value).toISOString();

/**
 * Where a routine text that waited for a person's yes stands now: its row in the routine log
 * knows (approved and sent, turned down, stopped), so the history reads it from there.
 */
function standing(row: Row): Pick<TextMessage, "status" | "error"> {
  if (row.status !== "scheduled" || row.routine_status === null) {
    return { status: row.status, error: row.error };
  }
  switch (row.routine_status) {
    case "sent":
      return { status: "sent", error: null };
    case "delivered":
      return { status: "delivered", error: null };
    case "waiting":
      // Put to a person: the approval says what came of it (the routine row is not moved on).
      switch (row.approval_status) {
        case "applied":
          return { status: "sent", error: null };
        case "rejected":
        case "skipped":
          return { status: "failed", error: "it was not approved" };
        case "expired":
          return { status: "failed", error: "nobody approved it in time" };
        case "failed":
          return { status: "failed", error: "the text provider did not take it" };
        default:
          return { status: "scheduled", error: null };
      }
    case "held":
    case "ready":
    case "sending":
      return { status: "scheduled", error: null };
    case "denied":
      return { status: "failed", error: "it was not approved" };
    default:
      return { status: "failed", error: row.routine_error ?? "it did not go" };
  }
}

function toMessage(row: Row): TextMessage {
  return {
    id: row.id,
    direction: row.direction,
    body: row.body,
    source: row.source,
    sourceLabel: row.source_label,
    author: row.author_user_id ? { id: row.author_user_id, name: row.author_name } : null,
    ...standing(row),
    keyword: row.keyword,
    segments: Number(row.segments),
    sendAfter: iso(row.send_after),
    occurredAt: iso(row.occurred_at) as string,
    deliveredAt: iso(row.delivered_at),
  };
}

function messages(ctx: HandlerContext) {
  return ctx.db
    .selectFrom("core_text_message as t")
    .leftJoin("core_user as u", "u.id", "t.author_user_id")
    .leftJoin("core_routine_mail as r", (join) =>
      join.on(sql<boolean>`t.external_key LIKE 'routine:%' AND r.id = substr(t.external_key, 9)`),
    )
    .leftJoin("core_pending_action as pa", "pa.id", "r.pending_action_id")
    .select([
      "pa.status as approval_status",
      "t.seq",
      "t.id",
      "t.direction",
      "t.body",
      "t.source",
      "t.source_label",
      "t.author_user_id",
      "u.name as author_name",
      "t.status",
      "t.error",
      "t.keyword",
      "t.segments",
      "t.send_after",
      "t.occurred_at",
      "t.delivered_at",
      "r.status as routine_status",
      "r.error as routine_error",
    ]);
}

/** The person, when they are there and not in the Trash. */
export async function requireTextPerson(ctx: HandlerContext, id: string) {
  const person = await ctx.db
    .selectFrom("core_person")
    .select(["id", "display_name", "given_name"])
    .where("id", "=", id)
    .where("deleted_at", "is", null)
    .executeTakeFirst();
  if (!person) throw new NotFoundError("person", id);
  return person;
}

interface Cursor {
  at: string;
  seq: number;
}

function readCursor(value: string): Cursor {
  try {
    const parsed = JSON.parse(base64UrlDecode(value)) as Partial<Cursor>;
    if (typeof parsed.at === "string" && Number.isSafeInteger(parsed.seq)) {
      return { at: parsed.at, seq: parsed.seq as number };
    }
  } catch {}
  throw new ValidationError("Invalid cursor");
}

const refusalSchema = z.object({
  code: z.enum(TEXT_REFUSALS),
  detail: z.string().describe("Why, in words"),
  sendAt: z.string().optional().describe("quiet_hours: when it may go"),
});

const writerSchema = z.object({
  canText: z.boolean(),
  refusal: refusalSchema.nullable().describe("Why not, when canText is false"),
  quietUntil: z.string().nullable().describe("Inside quiet hours: when they end"),
  mayAnswerNow: z
    .boolean()
    .describe("The person texted in the last hour, so a text may go inside quiet hours"),
  details: z
    .array(z.object({ key: z.enum(TEXT_DETAILS), value: z.string().nullable() }))
    .describe("The details a text may hold, written {first name}, with this person's values"),
});

async function writerOf(ctx: HandlerContext, person: string) {
  if (!holdsPermission(ctx.user, ctx.permissionGrants, "texts:send")) return null;
  const [standing, values] = await Promise.all([
    textStanding(ctx.db, person, ctx.now),
    textDetailValues(ctx.db, person, ctx.user.name),
  ]);
  return {
    canText: standing.ok,
    refusal: standing.ok ? null : standing.refusal,
    quietUntil: standing.ok ? standing.quietUntil : null,
    mayAnswerNow: standing.ok ? standing.mayAnswerNow : false,
    details: TEXT_DETAILS.map((key) => ({ key, value: values[key] ?? null })),
  };
}

export const textThread = defineOperation({
  name: "text.thread",
  description:
    "Every text to and from one person, oldest first: the business's texts (each with what sent " +
    "it: a staff member, a campaign, a follow-up or an automatic message) and the person's " +
    "replies, with where each stands (scheduled, sent, delivered, failed and why). Returns the " +
    "latest page; pass earlierCursor back as cursor for the texts before it. People only. " +
    "Read-only.",
  input: z
    .object({
      personId,
      cursor: z.string().max(500).optional(),
      limit: z.number().int().min(1).max(200).default(100),
    })
    .strict(),
  output: z.object({
    person: z.object({
      id: z.string(),
      name: z.string(),
      firstName: z.string().nullable(),
    }),
    items: z.array(textMessageSchema).describe("Oldest first"),
    earlierCursor: z.string().nullable().describe("Set when there are earlier texts"),
    writer: writerSchema
      .nullable()
      .describe("Whether the caller may text this person now; null when they may not send texts"),
  }),
  permission: "texts:read",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const person = await requireTextPerson(ctx, input.personId);
    let query = messages(ctx).where("t.person_id", "=", person.id);
    if (input.cursor) {
      const cursor = readCursor(input.cursor);
      query = query.where(
        sql<boolean>`(t.occurred_at, t.seq) < (CAST(${cursor.at} AS timestamptz), CAST(${cursor.seq} AS bigint))`,
      );
    }
    const rows = (await query
      .orderBy("t.occurred_at", "desc")
      .orderBy("t.seq", "desc")
      .limit(input.limit + 1)
      .execute()) as Row[];
    const page = rows.slice(0, input.limit);
    const oldest = page.at(-1);
    return {
      person: { id: person.id, name: person.display_name, firstName: person.given_name },
      items: page.reverse().map(toMessage),
      earlierCursor:
        rows.length > input.limit && oldest
          ? base64UrlEncode(
              JSON.stringify({
                at: iso(oldest.occurred_at) as string,
                seq: Number(oldest.seq),
              } satisfies Cursor),
            )
          : null,
      writer: input.cursor ? null : await writerOf(ctx, person.id),
    };
  },
});

export const textSend = defineOperation({
  name: "text.send",
  description:
    "Sends one text to one person from the business's number, as the staff member calling. " +
    "words may hold the details {first name}, {business name} and {my first name}, filled by " +
    "the host. The host checks the number can be texted, that it has not replied STOP, that " +
    "the person has not turned texts off, that it is at most two texts long, quiet hours, and " +
    "the day's and the month's limits; a refusal says which (code) and sends nothing. In quiet " +
    "hours it is refused with the time it may go: pass when 'after_quiet_hours' to send it " +
    "then. No business name or STOP line is added. People only. Returns the text.",
  input: z
    .object({
      personId,
      words: z.string().trim().min(1).max(1000).describe("The words, plain text"),
      when: z.enum(["now", "after_quiet_hours"]).default("now"),
    })
    .strict(),
  output: textMessageSchema,
  permission: "texts:send",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const person = await requireTextPerson(ctx, input.personId);
    const integrations = ctx.integrations;
    return ctx.afterCommit(async () => {
      const result = await sendStaffText(
        { db: ctx.db, integrations },
        {
          personId: person.id,
          user: { id: ctx.user.id, name: ctx.user.name },
          words: input.words,
          when: input.when,
          now: ctx.now,
        },
      );
      if (result.status === "refused") {
        throw new ConflictError(`This text was not sent: ${result.refusal.detail}`, {
          refusal: result.refusal,
        });
      }
      const row = (await messages(ctx)
        .where("t.id", "=", result.id)
        .executeTakeFirstOrThrow()) as Row;
      return toMessage(row);
    });
  },
});

function requireAdmin(ctx: HandlerContext, what: string): void {
  if (ctx.user.role !== "admin") throw new ForbiddenError(`Only an admin ${what}`);
}

export const textUnmatched = defineOperation({
  name: "text.unmatched",
  description:
    "Replies that came from a number no person could be matched to (nobody holds it, or several " +
    "people do and none was texted), newest first, with the number. Admins only, people only. " +
    "Read-only.",
  input: z.object({ limit: z.number().int().min(1).max(100).default(50) }).strict(),
  output: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        from: z.string().describe("The number it came from"),
        body: z.string(),
        occurredAt: z.string(),
      }),
    ),
  }),
  permission: "texts:read",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    requireAdmin(ctx, "reads replies matched to nobody");
    const rows = await ctx.db
      .selectFrom("core_text_message")
      .select(["id", "from_number", "body", "occurred_at"])
      .where("person_id", "is", null)
      .orderBy("occurred_at", "desc")
      .orderBy("seq", "desc")
      .limit(input.limit)
      .execute();
    return {
      items: rows.map((row) => ({
        id: row.id,
        from: row.from_number ?? "",
        body: row.body,
        occurredAt: iso(row.occurred_at) as string,
      })),
    };
  },
});

export const textAssign = defineOperation({
  name: "text.assign",
  description:
    "Gives the replies from one unmatched number to a person: the reply named and every other " +
    "unmatched reply from the same number move to that person's texts. Admins only, people " +
    "only. Returns how many moved.",
  input: z
    .object({
      id: z.string().startsWith("txm_").max(64).describe("An unmatched reply (txm_…)"),
      personId,
    })
    .strict(),
  output: z.object({ moved: z.number().int() }),
  permission: "texts:read",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    requireAdmin(ctx, "gives an unmatched reply to a person");
    const person = await requireTextPerson(ctx, input.personId);
    const reply = await ctx.db
      .selectFrom("core_text_message")
      .select(["id", "number_hash"])
      .where("id", "=", input.id)
      .where("person_id", "is", null)
      .executeTakeFirst();
    if (!reply) throw new NotFoundError("textMessage", input.id);
    const waiting = await ctx.db
      .selectFrom("core_text_message")
      .select((eb) => eb.fn.countAll<number>().as("n"))
      .where("person_id", "is", null)
      .where("number_hash", "=", reply.number_hash)
      .executeTakeFirstOrThrow();
    ctx.write(
      ctx.db
        .updateTable("core_text_message")
        .set({ person_id: person.id, from_number: null, updated_at: ctx.now })
        .where("person_id", "is", null)
        .where("number_hash", "=", reply.number_hash),
    );
    return { moved: Number(waiting.n) };
  },
});

export const textOperations = [textThread, textSend, textUnmatched, textAssign] as const;
