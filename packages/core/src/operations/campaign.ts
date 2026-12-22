// Campaigns (stage 103 step 7, ADR 1370 decision 13): one text written once for many people.
// Staff only (none is open to customers or the public, ADR 0402).
//
//   campaign.check   staff (texts:send)             who it would go to and who is left out, and why
//   campaign.send    staff (texts:send, a person)   it goes; it cannot be taken back
//   campaign.list    staff (records:read)           the campaigns sent
//   campaign.get     staff (records:read)           one campaign and each person's outcome
//
// Who writes what goes out: a person. `campaign.send` is `actors: ["human"]`, so the assistant,
// MCP, an automation and an extension are refused whatever they hold. Who a campaign names is
// the caller's list; whether the text may go to each is the host's answer (`campaignAnswer`).
import { z } from "zod";
import {
  CAMPAIGN_MAX_PEOPLE,
  CAMPAIGN_REASONS,
  type CampaignReason,
  campaignAnswer,
  sendCampaign,
} from "../campaigns/index.ts";
import { ConflictError, NotFoundError } from "../errors.ts";
import { loadFollowUpSettings } from "../follow-ups/index.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { visibleSource } from "../visibility/index.ts";

const DAY_MS = 86_400_000;
/** A text in or out this recently is a conversation going on now. */
const RECENT_MS = 2 * DAY_MS;

const personId = z.string().startsWith("per_").max(64);
const people = z.array(personId).min(1).max(CAMPAIGN_MAX_PEOPLE);
const words = z.string().trim().min(1).max(600);

const REASON_WORDS: Record<CampaignReason, string> = {
  left_out: "You left them out",
  no_consent: "Not asked about offers by text",
  said_no: "Said no to offers by text",
  stopped_texts: "Asked for no texts",
  no_number: "No mobile number",
  texts_off: "Turned texts off",
  not_set_up: "Texts are not set up",
  too_long: "The text is too long for them",
  missing_detail: "A detail in the text is missing for them",
  child: "Under 18",
  over_limit: "Had this week's texts already",
  failed: "The text did not go",
};

async function namesOf(ctx: HandlerContext, ids: readonly string[]) {
  if (!ids.length) return new Map<string, string>();
  // Only people the caller may see, never one in the Trash.
  const rows = await ctx.db
    .selectFrom(visibleSource(ctx, "person"))
    .select(["id", "display_name"])
    .where("id", "in", [...ids])
    .execute();
  return new Map(rows.map((row) => [row.id, row.display_name ?? ""]));
}

/** Each person's latest text, in or out, for "in a conversation with you now". */
async function latestTexts(ctx: HandlerContext, ids: readonly string[]) {
  const latest = new Map<string, { direction: "in" | "out"; at: string }>();
  if (!ids.length) return latest;
  const rows = await ctx.db
    .selectFrom("core_text_message")
    .select(["person_id", "direction", "occurred_at"])
    .where("person_id", "in", [...ids])
    .where("status", "in", ["sending", "sent", "delivered", "received"])
    .orderBy("occurred_at", "desc")
    .orderBy("seq", "desc")
    .execute();
  for (const row of rows) {
    if (row.person_id && !latest.has(row.person_id)) {
      latest.set(row.person_id, { direction: row.direction, at: row.occurred_at });
    }
  }
  return latest;
}

const checked = z.object({
  personId: z.string(),
  name: z.string(),
  goes: z.boolean(),
  reason: z.enum(CAMPAIGN_REASONS).nullable(),
  why: z.string().nullable().describe("Why they are left out, in words"),
  text: z.string().nullable().describe("The text as they would get it"),
  texts: z.number().int().describe("How many texts long it is for them"),
  lastTextAt: z.string().nullable(),
  recent: z
    .enum(["replied", "texted"])
    .nullable()
    .describe("A text in the last two days: they replied last, or the business texted last"),
});

export const campaignCheck = defineOperation({
  name: "campaign.check",
  description:
    "Says, for each person a campaign names, whether its text would go to them now and as what " +
    "words, or why they are left out: no mobile number, they asked for no texts, they have not " +
    "said yes to offers by text, they have had this week's texts from follow-ups and campaigns, " +
    "or the text is too long. Also each person's latest text, so someone already in a " +
    "conversation is seen before sending. Sends nothing. Read-only.",
  input: z
    .object({
      words,
      people,
      leaveOut: z.array(personId).max(CAMPAIGN_MAX_PEOPLE).default([]),
    })
    .strict(),
  output: z.object({
    people: z.array(checked),
    goesTo: z.number().int(),
    texts: z.number().int().describe("The most texts it is long for anyone"),
    quietUntil: z.string().nullable().describe("Quiet hours for texts: nothing goes until then"),
  }),
  permission: "texts:send",
  risk: "read",
  // Who said no and who asked for no texts: people only (ADR 0678).
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const ids = [...new Set(input.people)];
    const left = new Set(input.leaveOut);
    const [names, latest, settings] = await Promise.all([
      namesOf(ctx, ids),
      latestTexts(ctx, ids),
      loadFollowUpSettings(ctx.db),
    ]);
    const at = Date.parse(ctx.now);
    let quietUntil: string | null = null;
    const out: z.infer<typeof checked>[] = [];
    for (const id of ids) {
      if (!names.has(id)) continue;
      const last = latest.get(id) ?? null;
      const base = {
        personId: id,
        name: names.get(id) ?? "",
        lastTextAt: last?.at ?? null,
        recent:
          last && at - Date.parse(last.at) < RECENT_MS
            ? last.direction === "in"
              ? ("replied" as const)
              : ("texted" as const)
            : null,
      };
      const answer = await campaignAnswer(
        ctx.db,
        { personId: id, words: input.words, userId: ctx.user.id },
        ctx.now,
        settings,
      );
      if (!answer.goes && "reason" in answer) {
        out.push({
          ...base,
          goes: false,
          reason: answer.reason,
          why: REASON_WORDS[answer.reason],
          text: null,
          texts: 0,
        });
        continue;
      }
      // Quiet hours hold the whole campaign, not this person.
      if (!answer.goes) quietUntil = answer.quietUntil;
      if (left.has(id)) {
        out.push({
          ...base,
          goes: false,
          reason: "left_out",
          why: REASON_WORDS.left_out,
          text: null,
          texts: 0,
        });
        continue;
      }
      out.push({
        ...base,
        goes: true,
        reason: null,
        why: null,
        text: answer.goes ? answer.body : null,
        texts: answer.goes ? answer.segments : 0,
      });
    }
    out.sort((a, b) => a.name.localeCompare(b.name));
    return {
      people: out,
      goesTo: out.filter((p) => p.goes).length,
      texts: Math.max(0, ...out.map((p) => p.texts)),
      quietUntil,
    };
  },
});

export const campaignSend = defineOperation({
  name: "campaign.send",
  description:
    "Sends a campaign: one text to each person named, as the staff member calling. Every person " +
    "is decided at this moment (the number, a STOP, their yes to offers by text, two texts at " +
    "most, the weekly limit shared with follow-ups); who cannot get it is left out and listed " +
    "with why. Refused in quiet hours. It cannot be taken back. People only.",
  input: z
    .object({
      name: z.string().trim().min(1).max(120),
      words,
      people,
      leaveOut: z.array(personId).max(CAMPAIGN_MAX_PEOPLE).default([]),
    })
    .strict(),
  output: z.object({
    id: z.string(),
    sent: z.number().int(),
    pending: z.number().int().describe("Still going: sent over the next minutes"),
    leftOut: z.number().int(),
    failed: z.number().int(),
  }),
  permission: "texts:send",
  risk: "outbound",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const integrations = ctx.integrations;
    // Only people the caller may see: never one in the Trash, never an id from somewhere else.
    const seen = await namesOf(ctx, [...new Set(input.people)]);
    const people = input.people.filter((id) => seen.has(id));
    return ctx.afterCommit(async () => {
      const result = await sendCampaign(
        { db: ctx.db, integrations },
        { ...input, people },
        ctx.user.id,
        ctx.now,
      );
      if (result.status === "quiet_hours") {
        throw new ConflictError("It is quiet hours for texts", {
          rule: "quiet_hours",
          until: result.until,
        });
      }
      const { status: _status, ...sent } = result;
      return sent;
    });
  },
});

const summary = z.object({
  id: z.string(),
  name: z.string(),
  words: z.string(),
  sentAt: z.string(),
  sentBy: z.string().nullable(),
  sent: z.number().int(),
  pending: z.number().int(),
  leftOut: z.number().int(),
  failed: z.number().int(),
});

async function summaries(ctx: HandlerContext, id?: string) {
  let query = ctx.db
    .selectFrom("core_campaign")
    .select(["id", "name", "words", "sent_by", "sent_at"])
    .orderBy("seq", "desc")
    .limit(200);
  if (id) query = query.where("id", "=", id);
  const rows = await query.execute();
  if (!rows.length) return [];
  const [counts, users] = await Promise.all([
    ctx.db
      .selectFrom("core_campaign_recipient")
      .select(["campaign_id", "outcome"])
      .select((eb) => eb.fn.countAll<number>().as("n"))
      .where(
        "campaign_id",
        "in",
        rows.map((row) => row.id),
      )
      .groupBy(["campaign_id", "outcome"])
      .execute(),
    ctx.db
      .selectFrom("core_user")
      .select(["id", "name"])
      .where("id", "in", [...new Set(rows.map((row) => row.sent_by))])
      .execute(),
  ]);
  const user = new Map(users.map((u) => [u.id, u.name]));
  const count = (campaignId: string, outcomes: readonly string[]) =>
    counts
      .filter((c) => c.campaign_id === campaignId && outcomes.includes(c.outcome))
      .reduce((sum, c) => sum + Number(c.n), 0);
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    words: row.words,
    sentAt: row.sent_at,
    sentBy: user.get(row.sent_by) ?? null,
    sent: count(row.id, ["sent"]),
    pending: count(row.id, ["pending", "sending"]),
    leftOut: count(row.id, ["left_out"]),
    failed: count(row.id, ["failed"]),
  }));
}

export const campaignList = defineOperation({
  name: "campaign.list",
  description:
    "Lists the campaigns sent, newest first: each one's name, words, who sent it and when, and " +
    "how many people it went to, is still going to, left out and failed for. Read-only.",
  input: z.object({}).strict(),
  output: z.object({ items: z.array(summary) }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    return { items: await summaries(ctx) };
  },
});

export const campaignGet = defineOperation({
  name: "campaign.get",
  description:
    "One campaign: its name, words, who sent it and when, each person it named with whether " +
    "the text went or why they were left out, and how many have replied or asked for no texts " +
    "since. Read-only.",
  input: z.object({ id: z.string().startsWith("cmp_").max(64) }).strict(),
  output: summary.extend({
    replied: z.number().int(),
    stopped: z.number().int().describe("Asked for no texts after it"),
    people: z.array(
      z.object({
        personId: z.string(),
        name: z.string(),
        outcome: z.enum(["pending", "sent", "left_out", "failed"]),
        reason: z.enum(CAMPAIGN_REASONS).nullable(),
        why: z.string().nullable(),
        replied: z.boolean(),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  // Who said no and who asked for no texts: people only (ADR 0678).
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const [campaign] = await summaries(ctx, input.id);
    if (!campaign) throw new NotFoundError("campaign", input.id);
    const rows = await ctx.db
      .selectFrom("core_campaign_recipient")
      .select(["person_id", "outcome", "reason", "settled_at"])
      .where("campaign_id", "=", input.id)
      .execute();
    const ids = rows.map((row) => row.person_id);
    const sentAt = new Map(
      rows
        .filter((row) => row.outcome === "sent" && row.settled_at)
        .map((row) => [row.person_id, row.settled_at as string]),
    );
    const [names, replies] = await Promise.all([
      namesOf(ctx, ids),
      sentAt.size
        ? ctx.db
            .selectFrom("core_text_message")
            .select(["person_id", "keyword", "occurred_at"])
            .where("person_id", "in", [...sentAt.keys()])
            .where("direction", "=", "in")
            .where("occurred_at", ">=", campaign.sentAt)
            .execute()
        : [],
    ]);
    const replied = new Set<string>();
    const stopped = new Set<string>();
    for (const reply of replies) {
      const after = reply.person_id ? sentAt.get(reply.person_id) : undefined;
      if (!reply.person_id || !after || reply.occurred_at < after) continue;
      if (reply.keyword === "stop") stopped.add(reply.person_id);
      else replied.add(reply.person_id);
    }
    return {
      ...campaign,
      replied: replied.size,
      stopped: stopped.size,
      people: rows
        .map((row) => {
          const reason = row.reason as CampaignReason | null;
          return {
            personId: row.person_id,
            name: names.get(row.person_id) ?? "",
            outcome: row.outcome === "sending" ? ("pending" as const) : row.outcome,
            reason,
            why: reason ? REASON_WORDS[reason] : null,
            replied: replied.has(row.person_id),
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  },
});

export const campaignOperations = [campaignCheck, campaignSend, campaignList, campaignGet];
