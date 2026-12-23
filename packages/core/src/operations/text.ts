// A person's texts (stage 98, ADR 1320). Staff only (none is open to customers or the public,
// ADR 0402), and people only: an AI caller reads no text and sends none.
//
//   text.thread      staff (texts:read)             a person's texts, in and out, in order
//   text.send        staff (texts:send, a person)   one text to one person, decided by the host
//   text.unmatched   admins (texts:read)            replies matched to nobody
//   text.assign      admins (texts:read, a person)  an unmatched number's replies to a person
//   text.people      staff (texts:read)             who the business has texts with, newest first
//   text.preview     staff (texts:read and :send)   one text for many, as each would get it
//
// Who reads (decision 9, the strictest version): admins and members. A viewer, an account with a
// pack's role (a coach, a technician) and a customer hold no `texts:read`; it is not grantable;
// `actors: ["human"]` refuses the assistant, MCP, automations and extensions whatever they hold.

import { TEXT_MAX_SEGMENTS, TEXT_STOP_LINE } from "@composable-os/sdk";
import { sql } from "kysely";
import { z } from "zod";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { base64UrlDecode, base64UrlEncode } from "../list.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { looksAfterPerson } from "../pack-role-looks-after.ts";
import { loadStaffRights } from "../pack-roles.ts";
import { holdsPermission } from "../principals.ts";
import { loadRoutineMailSettings } from "../routine-mail/index.ts";
import { fillStaffTextBlanks } from "../texts/blanks.ts";
import { TEXT_STATUSES } from "../texts/history.ts";
import {
  fillText,
  sendStaffText,
  staffTextRefusal,
  TEXT_REFUSALS,
  textDetailList,
  textDetailSchema,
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
    .array(textDetailSchema)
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
    details: textDetailList(values),
  };
}

export const textThread = defineOperation({
  name: "text.thread",
  description:
    "Every text to and from one person, oldest first: the business's texts (each with what sent " +
    "it: a staff member, a campaign, a follow-up or an automatic message) and the person's " +
    "replies, with where each stands (scheduled, sent, delivered, failed and why). Returns the " +
    "latest page; pass earlierCursor back as cursor for the texts before it. People only. " +
    "An account with a pack role (a coach) reads only the people it looks after, and never " +
    "writes one (writer is null). Read-only.",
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
      number: z
        .string()
        .nullable()
        .describe(
          "Their first phone number as it was typed, to show and to call; null: none, or the " +
            "caller holds a pack role",
        ),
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
    // A pack role (a coach): only the People its holder looks after, and to read. Anyone else's
    // texts are not found, as a record about them is not (ADR 0889).
    const { packRole } = await loadStaffRights(ctx.db, ctx.user.id);
    if (packRole) {
      const limit = packRole.looksAfter;
      const theirs =
        limit !== undefined &&
        (await looksAfterPerson(ctx.db, { ...limit, userId: ctx.user.id }, person.id));
      if (!theirs) throw new NotFoundError("person", input.personId);
    }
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
    const phone = await ctx.db
      .selectFrom("core_person_phones")
      .select("number")
      .where("person_id", "=", person.id)
      .orderBy("is_primary", "desc")
      .orderBy("position")
      .limit(1)
      .executeTakeFirst();
    return {
      person: {
        id: person.id,
        name: person.display_name,
        firstName: person.given_name,
        // A pack role is given no number here: what it sees of a person's phone is `person.basics`'.
        number: packRole ? null : (phone?.number ?? null),
      },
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
      // A pack role reads only: it is given no box to write in.
      writer: input.cursor || packRole ? null : await writerOf(ctx, person.id),
    };
  },
});

/** The record a text is about (ADR 1471): an extension object's registry name and a record's id. */
export const textAboutSchema = z
  .object({
    object: z
      .string()
      .regex(/^[a-z][a-z0-9-]{0,39}\.[a-z][a-zA-Z0-9]{0,39}$/)
      .describe("The object's name: jobs.visit"),
    id: z.string().min(1).max(64).describe("The record's id"),
  })
  .strict();

export const textSend = defineOperation({
  name: "text.send",
  description:
    "Sends one text to one person from the business's number, as the staff member calling. " +
    "words may hold the details {first name}, {business name}, {my first name} and " +
    "{booking link} (the page where a customer books, when the business has set one), filled by " +
    "the host, and with about the blanks its pack declares for that record. The host checks the number can be texted, that it has not replied STOP, that " +
    "the person has not turned texts off, that it is at most two texts long, quiet hours, and " +
    "the day's and the month's limits; a refusal says which (code) and sends nothing. In quiet " +
    "hours it is refused with the time it may go: pass when 'after_quiet_hours' to send it " +
    "then. No business name or STOP line is added. People only. Returns the text.",
  input: z
    .object({
      personId,
      words: z.string().trim().min(1).max(1000).describe("The words, plain text"),
      when: z.enum(["now", "after_quiet_hours"]).default("now"),
      about: textAboutSchema
        .optional()
        .describe(
          "The record the text is about, when its words hold a blank its pack declares " +
            "({day of the visit}): the host fills each from this record, read as the caller. " +
            "The record must be this person's. text.blanks lists them",
        ),
    })
    .strict(),
  output: textMessageSchema,
  permission: "texts:send",
  // A text leaves the business: outbound, so setup, a builder tool and an AI's own approval
  // never reach it. A person's own send is not held (every preset lets a person's act through).
  risk: "outbound",
  actors: ["human"],
  mcp: { expose: false },
  // The words are a person's text: never in the audit row, and the row is for people to read.
  redact: ["words"],
  auditForPeople: true,
  async handler(input, ctx) {
    const person = await requireTextPerson(ctx, input.personId);
    const integrations = ctx.integrations;
    // A pack's blanks first (ADR 1471), from the record the text is about, read as the caller: one
    // with nothing to fill it refuses the text here, before anything is sent or counted.
    const blanks = await fillStaffTextBlanks(ctx, {
      personId: person.id,
      words: input.words,
      about: input.about,
    });
    if ("refusal" in blanks) {
      throw new ConflictError(`This text was not sent: ${blanks.refusal.detail}`, {
        refusal: blanks.refusal,
      });
    }
    const words = blanks.words;
    const asked = {
      personId: person.id,
      user: { id: ctx.user.id, name: ctx.user.name },
      words,
      when: input.when,
      now: ctx.now,
    };
    // Refused here, before the commit, so the audit row records the refusal and not a send.
    const refusal = await staffTextRefusal({ db: ctx.db, integrations }, asked);
    if (refusal) {
      throw new ConflictError(`This text was not sent: ${refusal.detail}`, { refusal });
    }
    return ctx.afterCommit(async () => {
      const result = await sendStaffText(
        { db: ctx.db, integrations },
        {
          personId: person.id,
          user: { id: ctx.user.id, name: ctx.user.name },
          words,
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

/** How long after a text a person is still "in a conversation" with the business. */
const IN_CONVERSATION_MS = 2 * 86_400_000;

type LastRow = {
  person_id: string;
  display_name: string;
  direction: "in" | "out";
  body: string;
  source: TextMessage["source"];
  source_label: string | null;
  author_name: string | null;
  keyword: string | null;
  occurred_at: string | Date;
};

/** The newest text of each person asked for (or of everyone with a text), newest first. */
async function lastTexts(ctx: HandlerContext, people: string[] | null, limit: number) {
  const only =
    people === null ? sql`` : sql`AND t.person_id IN (${sql.join(people.length ? people : [""])})`;
  const rows = await sql<LastRow>`
    SELECT * FROM (
      SELECT DISTINCT ON (t.person_id)
        t.person_id, p.display_name, t.direction, t.body, t.source, t.source_label,
        u.name AS author_name, t.keyword, t.occurred_at, t.seq
      FROM core_text_message t
      JOIN core_person p ON p.id = t.person_id AND p.deleted_at IS NULL
      LEFT JOIN core_user u ON u.id = t.author_user_id
      WHERE t.person_id IS NOT NULL ${only}
      ORDER BY t.person_id, t.occurred_at DESC, t.seq DESC
    ) last
    ORDER BY last.occurred_at DESC, last.seq DESC
    LIMIT ${limit}
  `.execute(ctx.db);
  return rows.rows;
}

/** A reply the business has not answered: the newest text is theirs, and not STOP, START or HELP. */
const needsReply = (row: Pick<LastRow, "direction" | "keyword">) =>
  row.direction === "in" && row.keyword === null;

const lastSchema = z.object({
  direction: z.enum(["in", "out"]),
  body: z.string(),
  source: textMessageSchema.shape.source,
  sourceLabel: z.string().nullable(),
  authorName: z.string().nullable(),
  occurredAt: z.string(),
});

const toLast = (row: LastRow): z.infer<typeof lastSchema> => ({
  direction: row.direction,
  body: row.body,
  source: row.source,
  sourceLabel: row.source_label,
  authorName: row.author_name,
  occurredAt: iso(row.occurred_at) as string,
});

export const textPeople = defineOperation({
  name: "text.people",
  description:
    "The people the business has texts with, the one with the newest text first, each with " +
    "that text and whether it is a reply nobody has answered (needsReply). needsReply: true " +
    "lists only those. Up to 200. People only. Read-only.",
  input: z
    .object({
      needsReply: z.boolean().default(false),
      limit: z.number().int().min(1).max(200).default(100),
    })
    .strict(),
  output: z.object({
    items: z.array(
      z.object({
        person: z.object({ id: z.string(), name: z.string() }),
        last: lastSchema,
        needsReply: z.boolean(),
      }),
    ),
    waiting: z.number().int().describe("How many of those listed need a reply"),
  }),
  permission: "texts:read",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const rows = await lastTexts(ctx, null, 200);
    const all = rows.map((row) => ({
      person: { id: row.person_id, name: row.display_name },
      last: toLast(row),
      needsReply: needsReply(row),
    }));
    return {
      items: (input.needsReply ? all.filter((item) => item.needsReply) : all).slice(0, input.limit),
      waiting: all.filter((item) => item.needsReply).length,
    };
  },
});

export const textPreview = defineOperation({
  name: "text.preview",
  description:
    "What one text written for many people would be for each of them, before anything is sent: " +
    "the words with that person's details filled in, how many texts long it is, whether they " +
    "would be left out and why, and what was last said between them and the business " +
    "(lastSaid: 'replied_not_answered', 'texted' or 'none'). People in a conversation with the " +
    "business in the last two days come first. leaveOut names people the sender leaves out: " +
    "they stay listed and are not counted. campaign: true asks as a campaign does (the " +
    "person's yes to news and offers) and adds the business's name and 'Reply STOP to stop'. " +
    "Sends nothing. People only. Read-only.",
  input: z
    .object({
      words: z.string().trim().min(1).max(1000),
      personIds: z.array(personId).min(1).max(200),
      campaign: z.boolean().default(true),
      leaveOut: z
        .array(personId)
        .max(200)
        .default([])
        .describe("People the sender chose to leave out: listed, and not counted"),
    })
    .strict(),
  output: z.object({
    items: z.array(
      z.object({
        person: z.object({ id: z.string(), name: z.string() }),
        text: z.string().describe("As this person would get it"),
        texts: z.number().int().describe("How many texts long"),
        leftOut: refusalSchema.nullable().describe("Why they would not get it, or null"),
        lastSaid: z.enum(["replied_not_answered", "texted", "none"]),
        last: lastSchema.nullable(),
        inConversation: z.boolean().describe("A text either way in the last two days"),
      }),
    ),
    going: z.number().int().describe("How many would get it"),
    each: z.number().int().describe("How many texts long it is for the person it is longest for"),
    texts: z.number().int().describe("How many texts in all, for those who would get it"),
    priceMinor: z.number().int().nullable().describe("The price of one text, when it is set"),
    costMinor: z
      .number()
      .int()
      .nullable()
      .describe("What sending it would cost, when a price is set"),
  }),
  permission: "texts:read",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  redact: ["words"],
  async handler(input, ctx) {
    if (!holdsPermission(ctx.user, ctx.permissionGrants, "texts:send")) {
      throw new ForbiddenError("Checking a text before it is sent needs texts:send", {
        permission: "texts:send",
      });
    }
    const ids = [...new Set(input.personIds)];
    const [people, last, settings] = await Promise.all([
      ctx.db
        .selectFrom("core_person")
        .select(["id", "display_name"])
        .where("id", "in", ids)
        .where("deleted_at", "is", null)
        .execute(),
      lastTexts(ctx, ids, ids.length),
      loadRoutineMailSettings(ctx.db),
    ]);
    const lastOf = new Map(last.map((row) => [row.person_id, row]));
    const business = settings.senderName?.trim() || null;
    const now = Date.parse(ctx.now);
    const items = [];
    for (const person of people) {
      const [standing, values] = await Promise.all([
        textStanding(ctx.db, person.id, ctx.now, input.campaign ? "news_and_offers" : "follow_up"),
        textDetailValues(ctx.db, person.id, ctx.user.name),
      ]);
      const filled = fillText(
        input.campaign
          ? `${business ? `${business}: ` : ""}${input.words} ${TEXT_STOP_LINE}`
          : input.words,
        values,
      );
      const row = lastOf.get(person.id) ?? null;
      let leftOut: z.infer<typeof refusalSchema> | null = standing.ok ? null : standing.refusal;
      if (!leftOut && filled.missing.length) {
        leftOut = {
          code: "missing_detail",
          detail: `nothing to put in for ${filled.missing.join(", ")}`,
        };
      }
      if (!leftOut && filled.segments > TEXT_MAX_SEGMENTS) {
        leftOut = {
          code: "too_long",
          detail: `this is ${filled.segments} texts long; the most is ${TEXT_MAX_SEGMENTS}`,
        };
      }
      items.push({
        person: { id: person.id, name: person.display_name },
        text: filled.text,
        texts: filled.segments,
        leftOut,
        lastSaid: !row
          ? ("none" as const)
          : needsReply(row)
            ? ("replied_not_answered" as const)
            : ("texted" as const),
        last: row ? toLast(row) : null,
        inConversation:
          row !== null && now - new Date(row.occurred_at).getTime() <= IN_CONVERSATION_MS,
      });
    }
    // Those mid-conversation first (the ones it would be awkward to text), then by name.
    items.sort(
      (a, b) =>
        Number(b.inConversation) - Number(a.inConversation) ||
        Number(b.lastSaid === "replied_not_answered") -
          Number(a.lastSaid === "replied_not_answered") ||
        a.person.name.localeCompare(b.person.name),
    );
    const chosenOut = new Set(input.leaveOut);
    const going = items.filter((item) => item.leftOut === null && !chosenOut.has(item.person.id));
    const total = going.reduce((n, item) => n + item.texts, 0);
    const price = settings.textSegmentPriceMinor || null;
    return {
      items,
      going: going.length,
      each: going.reduce((most, item) => Math.max(most, item.texts), 0),
      texts: total,
      priceMinor: price,
      costMinor: price === null ? null : total * price,
    };
  },
});

export const textOperations = [
  textThread,
  textSend,
  textUnmatched,
  textAssign,
  textPeople,
  textPreview,
] as const;
