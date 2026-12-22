// Follow-ups (stage 103 step 2, ADR 1370): what a step of a pipeline sends, or asks staff to do,
// once a card reaches it. The host's own, kept apart from the pack that has the cards.
//
// - A plan is a person's words (`followUp.plan.save`): at most eight items on a step, each a
//   text or a task, due some time after the card arrives.
// - A pack says only "this card reached this step" (`startFollowUps`) and "this card ended"
//   (`stopFollowUps`). It never holds the words or a number, and it cannot send.
// - The minute's step (`runFollowUpsDue`) settles what is due. A task is made. A text is decided
//   here, in this order (`followUpDecision`), and only then handed to the gatekeeper:
//     1. the words: details filled, the business's name first and the stop line last, two texts
//        at most;
//     2. the register and the number: the one text that answers the enquiry needs no yes, every
//        other needs the person's yes to offers by text; a no or a STOP is final;
//     3. quiet hours: it waits for their end;
//     4. the limit shared with campaigns (`outreachRoom`): it waits for the next free day;
//     5. the switch "follow-ups send by themselves": off, it is held for a person to send.
// - A reply stops what is left for that person where the step says so, and gives whoever looks
//   after the card a task. A STOP stops every text still lined up for them.
import type { CoreDatabase, CrmDb } from "@composable-os/db";
import { jsonColumn, jsonColumnOf } from "@composable-os/db";
import { TEXT_MAX_SEGMENTS, textSegments, wrapText } from "@composable-os/sdk";
import type { Kysely } from "kysely";
import { z } from "zod";
import { offersChoice, offersYesCounts } from "../contact/offers.ts";
import { newId } from "../ids.ts";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import { invokeByName } from "../invoke.ts";
import { loadRoutineMailSettings } from "../routine-mail/index.ts";
import { deliverText, fillText, textDetailValues, textStanding } from "../texts/send.ts";
import { SYSTEM_USER } from "../users.ts";

type Db = Kysely<CoreDatabase>;

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

/** When a follow-up may be due, in minutes after the card arrives: at once to a week. */
export const FOLLOW_UP_DELAYS = [0, 60, 120, 1440, 2880, 4320, 7200, 10080] as const;
/** The most follow-ups one step holds. */
export const FOLLOW_UP_MAX = 8;
/** The most texts a week one person gets from follow-ups and campaigns together. */
export const OUTREACH_WEEK_MAX = 3;

export const followUpItemSchema = z
  .object({
    id: z
      .string()
      .regex(/^[a-z0-9_-]{1,40}$/i)
      .describe("The item's own id within the plan, kept when it is edited"),
    after: z
      .number()
      .int()
      .refine((n) => (FOLLOW_UP_DELAYS as readonly number[]).includes(n), {
        message: "Not one of the times a follow-up can be due",
      })
      .describe("Minutes after the card arrives: 0, 60, 120, 1440, 2880, 4320, 7200 or 10080"),
    kind: z.enum(["text", "task"]),
    words: z.string().trim().min(1).max(600).describe("The text, or the task's title"),
    assigneeId: z
      .string()
      .max(64)
      .nullish()
      .describe("A task: the staff member it is for; left out, whoever looks after the card"),
  })
  .strict();
export type FollowUpItem = z.infer<typeof followUpItemSchema>;

export interface FollowUpPlan {
  key: string;
  items: FollowUpItem[];
  /** A reply from the person stops what is left of this step's follow-ups. */
  stopOnReply: boolean;
  /**
   * Its texts after the first are offers, which need the person's yes to offers by text (the
   * default). False: they are about the person's own enquiry, quote or job, and need no yes.
   */
  marketing: boolean;
  updatedAt: string | null;
}

export async function loadFollowUpPlan(db: Db, key: string): Promise<FollowUpPlan> {
  const row = await db
    .selectFrom("core_follow_up_plan")
    .selectAll()
    .where("key", "=", key)
    .executeTakeFirst();
  if (!row) return { key, items: [], stopOnReply: true, marketing: true, updatedAt: null };
  const parsed = z.array(followUpItemSchema).safeParse(jsonColumn(row.items));
  return {
    key,
    items: parsed.success ? parsed.data : [],
    stopOnReply: Number(row.stop_on_reply) === 1,
    marketing: Number(row.marketing) !== 0,
    updatedAt: row.updated_at,
  };
}

// --- Settings ----------------------------------------------------------------------------------

export const FOLLOW_UP_SETTING = "follow_ups";

export const followUpSettingsSchema = z.object({
  /** Follow-up texts go when they are due. Off: each is held for a person to send. */
  sendOnOwn: z.boolean().default(false),
  /** The most texts a week one person gets from follow-ups and campaigns: 1, 2 or 3. */
  weekLimit: z.number().int().min(1).max(OUTREACH_WEEK_MAX).default(OUTREACH_WEEK_MAX),
  /** Accepted terms count as a yes to offers by text. Off unless a human admin turns it on. */
  termsCount: z.boolean().default(false),
  /** The line in the business's terms that says so: the words kept with a yes from terms. */
  termsLine: z.string().trim().max(500).default(""),
});
export type FollowUpSettings = z.infer<typeof followUpSettingsSchema>;

export async function loadFollowUpSettings(db: Db): Promise<FollowUpSettings> {
  const row = await db
    .selectFrom("core_settings")
    .select("value")
    .where("key", "=", FOLLOW_UP_SETTING)
    .executeTakeFirst();
  const parsed = followUpSettingsSchema.safeParse(row ? jsonColumnOf(db, row.value) : {});
  return parsed.success ? parsed.data : followUpSettingsSchema.parse({});
}

// --- The limit shared with campaigns ------------------------------------------------------------

/**
 * Whether one more text from a follow-up or a campaign may go to the person now: at most
 * `weekLimit` in seven days and one in a day, counted from the texts that went. A staff member's
 * own text and a routine message are not counted. When there is no room, `until` is when there is.
 */
export async function outreachRoom(
  db: Db,
  personId: string,
  now: string,
  weekLimit: number,
): Promise<{ ok: true } | { ok: false; until: string; why: "day" | "week" }> {
  const at = Date.parse(now);
  const went = await db
    .selectFrom("core_text_message")
    .select("occurred_at")
    .where("person_id", "=", personId)
    .where("direction", "=", "out")
    .where("source", "in", ["follow_up", "campaign"])
    .where("status", "in", ["sending", "sent", "delivered"])
    .where("occurred_at", ">", new Date(at - 7 * DAY_MS).toISOString())
    .orderBy("occurred_at")
    .execute();
  const times = went.map((row) => Date.parse(row.occurred_at));
  const limit = Math.min(Math.max(1, weekLimit), OUTREACH_WEEK_MAX);
  let until = 0;
  let why: "day" | "week" = "day";
  if (times.length >= limit) {
    // Room again when the oldest of the last `limit` is a week old.
    until = (times[times.length - limit] as number) + 7 * DAY_MS;
    why = "week";
  }
  const latest = times.at(-1);
  if (latest !== undefined && at - latest < DAY_MS && latest + DAY_MS > until) {
    until = latest + DAY_MS;
    why = "day";
  }
  return until > at ? { ok: false, until: new Date(until).toISOString(), why } : { ok: true };
}

// --- Starting and stopping ----------------------------------------------------------------------

export const FOLLOW_UP_REASONS = [
  "moved",
  "ended",
  "replied",
  "skipped",
  "stopped",
  "no_consent",
  "said_no",
  "stopped_texts",
  "no_number",
  "texts_off",
  "not_set_up",
  "too_long",
  "missing_detail",
  "failed",
  "child",
] as const;
export type FollowUpReason = (typeof FOLLOW_UP_REASONS)[number];

export interface FollowUpStart {
  /** The plan's key (`pipelines.step:<id>`). */
  plan: string;
  /** The card and its round. */
  group: string;
  personId: string;
  /** The step's name, and the pipeline's: what the lists show a follow-up under. */
  label?: string | null | undefined;
  about?: string | null | undefined;
  /** Whoever looks after the card: tasks are theirs, and a reply is theirs to answer. */
  ownerId?: string | null | undefined;
  record?: { object: string; id: string } | null | undefined;
}

/**
 * Lines up a plan's follow-ups for a card that reached its step, and stops what was still due
 * for the card from any other step. Run twice for the same card and step it lines up nothing
 * more: a follow-up goes once per card and step.
 */
export async function startFollowUps(
  db: Db,
  input: FollowUpStart,
  now = new Date().toISOString(),
): Promise<{ started: number; stopped: number }> {
  const stopped = await db
    .updateTable("core_follow_up")
    .set({
      status: "not_sent",
      reason: "moved",
      detail: input.label ?? null,
      settled_at: now,
      updated_at: now,
    })
    .where("group_key", "=", input.group)
    .where("plan_key", "<>", input.plan)
    .where("status", "in", ["due", "held"])
    .executeTakeFirst();
  const plan = await loadFollowUpPlan(db, input.plan);
  if (!plan.items.length) return { started: 0, stopped: Number(stopped.numUpdatedRows) };
  // The one text that answers the enquiry: an at-once text of the first step a card is put on.
  const before = await db
    .selectFrom("core_follow_up")
    .select("id")
    .where("group_key", "=", input.group)
    .limit(1)
    .executeTakeFirst();
  const answering = before
    ? null
    : (plan.items.find((item) => item.kind === "text" && item.after === 0)?.id ?? null);
  const at = Date.parse(now);
  const written = await db
    .insertInto("core_follow_up")
    .values(
      plan.items.map((item) => ({
        id: newId("followUp"),
        plan_key: input.plan,
        item_id: item.id,
        group_key: input.group,
        person_id: input.personId,
        kind: item.kind,
        words: item.words,
        assignee_id: item.kind === "task" ? (item.assigneeId ?? null) : null,
        owner_id: input.ownerId ?? null,
        label: input.label?.slice(0, 200) ?? null,
        about: input.about?.slice(0, 200) ?? null,
        record_object: input.record?.object ?? null,
        record_id: input.record?.id ?? null,
        // No yes is needed by the text that answers the enquiry, nor by any text of a step a
        // person marked as about the person's own matter.
        answers: item.id === answering || !plan.marketing ? 1 : 0,
        stop_on_reply: plan.stopOnReply ? 1 : 0,
        due_at: new Date(at + item.after * MINUTE_MS).toISOString(),
        status: "due" as const,
        created_at: now,
        updated_at: now,
      })),
    )
    .onConflict((oc) => oc.columns(["group_key", "plan_key", "item_id"]).doNothing())
    .returning("id")
    .execute();
  return { started: written.length, stopped: Number(stopped.numUpdatedRows) };
}

/** Stops what is still lined up for a card, or one follow-up of it, with the reason. */
export async function stopFollowUps(
  db: Db,
  input: {
    group?: string | undefined;
    id?: string | undefined;
    reason: FollowUpReason;
    detail?: string | null | undefined;
    by?: string | null | undefined;
  },
  now = new Date().toISOString(),
): Promise<{ stopped: number }> {
  if (!input.group && !input.id) return { stopped: 0 };
  let query = db
    .updateTable("core_follow_up")
    .set({
      status: "not_sent",
      reason: input.reason,
      detail: input.detail?.slice(0, 500) ?? null,
      settled_at: now,
      settled_by: input.by ?? null,
      updated_at: now,
    })
    .where("status", "in", ["due", "held"]);
  if (input.group) query = query.where("group_key", "=", input.group);
  if (input.id) query = query.where("id", "=", input.id);
  const done = await query.executeTakeFirst();
  return { stopped: Number(done.numUpdatedRows) };
}

/**
 * A person texted the business. What is left of their follow-ups stops where the step says a
 * reply stops them, and whoever looks after each card gets one task to answer. A STOP stops every
 * text still lined up for them, whatever the step says.
 */
export async function followUpsOnReply(
  crm: CrmDb,
  personId: string,
  keyword: "stop" | "start" | "help" | null,
  now = new Date().toISOString(),
): Promise<{ stopped: number; tasks: number }> {
  const db = crm.query;
  if (keyword === "start" || keyword === "help") return { stopped: 0, tasks: 0 };
  if (keyword === "stop") {
    const done = await db
      .updateTable("core_follow_up")
      .set({ status: "not_sent", reason: "stopped_texts", settled_at: now, updated_at: now })
      .where("person_id", "=", personId)
      .where("kind", "=", "text")
      .where("status", "in", ["due", "held"])
      .executeTakeFirst();
    return { stopped: Number(done.numUpdatedRows), tasks: 0 };
  }
  const stopped = await db
    .updateTable("core_follow_up")
    .set({ status: "not_sent", reason: "replied", settled_at: now, updated_at: now })
    .where("person_id", "=", personId)
    .where("stop_on_reply", "=", 1)
    .where("status", "in", ["due", "held"])
    .returning(["group_key", "owner_id", "record_object", "record_id"])
    .execute();
  // One task a card, for whoever looks after it.
  const cards = new Map<string, (typeof stopped)[number]>();
  for (const row of stopped) if (!cards.has(row.group_key)) cards.set(row.group_key, row);
  let tasks = 0;
  if (cards.size) {
    const person = await db
      .selectFrom("core_person")
      .select(["given_name", "display_name"])
      .where("id", "=", personId)
      .executeTakeFirst();
    const name = person?.given_name?.trim() || person?.display_name || "Someone";
    for (const card of cards.values()) {
      if (!card.owner_id) continue;
      await makeTask(crm, {
        title: `${name} replied: answer them`,
        assigneeId: card.owner_id,
        personId,
        record:
          card.record_object && card.record_id
            ? { object: card.record_object, id: card.record_id }
            : null,
      });
      tasks += 1;
    }
  }
  return { stopped: stopped.length, tasks };
}

async function makeTask(
  crm: CrmDb,
  task: {
    title: string;
    assigneeId: string | null;
    personId: string;
    record: { object: string; id: string } | null;
  },
): Promise<string | null> {
  const context = {
    actor: "automation" as const,
    user: SYSTEM_USER,
    origin: { surface: "system" as const, automationId: "system.followUps" },
    db: crm,
  };
  const person = { object: "person", id: task.personId };
  const create = (links: { object: string; id: string }[]) =>
    invokeByName(
      "task.create",
      { title: task.title.slice(0, 200), assigneeId: task.assigneeId, links },
      context,
    ) as Promise<{ id: string }>;
  try {
    return (await create(task.record ? [person, task.record] : [person])).id;
  } catch {
    // The card went meanwhile: the task is still about the person.
    if (!task.record) return null;
    try {
      return (await create([person])).id;
    } catch {
      return null;
    }
  }
}

// --- The send decision --------------------------------------------------------------------------

type Row = {
  id: string;
  person_id: string;
  kind: "text" | "task";
  words: string;
  assignee_id: string | null;
  owner_id: string | null;
  label: string | null;
  about: string | null;
  record_object: string | null;
  record_id: string | null;
  answers: number;
};

export type FollowUpDecision =
  | {
      send: true;
      body: string;
      segments: number;
      standing: Extract<Awaited<ReturnType<typeof textStanding>>, { ok: true }>;
    }
  | { send: false; wait: string; why: "quiet_hours" | "day" | "week" }
  | { send: false; reason: FollowUpReason; detail: string };

/** The owner's name, for `{my first name}`. */
async function ownerName(db: Db, userId: string | null): Promise<string | null> {
  if (!userId) return null;
  const row = await db
    .selectFrom("core_user")
    .select("name")
    .where("id", "=", userId)
    .executeTakeFirst();
  return row?.name ?? null;
}

/**
 * Whether one follow-up text may go to its person now, and as what words. The one decision for a
 * text nobody pressed Send on: a campaign's text asks it too (`purpose: "news_and_offers"`).
 */
export async function followUpDecision(
  db: Db,
  text: { personId: string; words: string; answers: boolean; ownerId: string | null },
  now: string,
  settings?: FollowUpSettings,
): Promise<FollowUpDecision> {
  const routine = await loadRoutineMailSettings(db);
  const business = routine.senderName?.trim();
  if (!business) {
    return {
      send: false,
      reason: "not_set_up",
      detail: "the name texts begin with is not set",
    };
  }
  const values = await textDetailValues(db, text.personId, await ownerName(db, text.ownerId));
  const filled = fillText(text.words, { ...values, "business name": business });
  if (filled.missing.length) {
    return {
      send: false,
      reason: "missing_detail",
      detail: `nothing to put in {${filled.missing[0]}} for this person`,
    };
  }
  const body = wrapText(business, filled.text);
  const segments = textSegments(body).segments;
  if (!filled.text || segments > TEXT_MAX_SEGMENTS) {
    return {
      send: false,
      reason: "too_long",
      detail: filled.text
        ? `with the business's name and the stop line it is ${segments} texts long; the most is ${TEXT_MAX_SEGMENTS}`
        : "the text has no words",
    };
  }
  const standing = await textStanding(
    db,
    text.personId,
    now,
    text.answers ? "follow_up" : "news_and_offers",
  );
  if (!standing.ok) {
    const { refusal, reason } = standing;
    const why: FollowUpReason =
      refusal.code === "not_set_up"
        ? "not_set_up"
        : reason === "child"
          ? "child"
          : reason === "no_consent"
            ? refusal.detail.startsWith("they said no")
              ? "said_no"
              : "no_consent"
            : reason === "stopped" || reason === "suppressed"
              ? "stopped_texts"
              : reason === "off"
                ? "texts_off"
                : "no_number";
    return { send: false, reason: why, detail: refusal.detail };
  }
  const limits = settings ?? (await loadFollowUpSettings(db));
  // A yes that came from accepted terms counts only while the business says terms count.
  if (!text.answers && !limits.termsCount) {
    const choice = await offersChoice(db, text.personId);
    if (!offersYesCounts(choice, false)) {
      return {
        send: false,
        reason: "no_consent",
        detail: "their yes came from accepted terms, which do not count as a yes",
      };
    }
  }
  if (standing.quietUntil) return { send: false, wait: standing.quietUntil, why: "quiet_hours" };
  const room = await outreachRoom(db, text.personId, now, limits.weekLimit);
  if (!room.ok) return { send: false, wait: room.until, why: room.why };
  return { send: true, body, segments, standing };
}

// --- The minute's step --------------------------------------------------------------------------

interface SendDeps {
  db: Db;
  integrations: IntegrationRuntime | undefined;
}
interface Deps {
  db: CrmDb;
  integrations: IntegrationRuntime | undefined;
}

/** How many due follow-ups one minute settles. */
const DUE_BATCH = 50;

async function settle(
  db: Db,
  id: string,
  from: "due" | "held" | "sending",
  values: {
    status: "sent" | "done" | "not_sent" | "held" | "due";
    reason?: FollowUpReason | null;
    detail?: string | null;
    text_id?: string | null;
    task_id?: string | null;
    wait_until?: string | null;
    settled_by?: string | null;
  },
  now: string,
) {
  const final = values.status !== "held" && values.status !== "due";
  await db
    .updateTable("core_follow_up")
    .set({
      ...values,
      detail: values.detail?.slice(0, 500) ?? null,
      reason: values.reason ?? null,
      ...(final ? { settled_at: now } : {}),
      updated_at: now,
    })
    .where("id", "=", id)
    .where("status", "=", from)
    .execute();
}

/** Sends one decided follow-up text. The row is claimed first, so two runs send one text. */
async function sendOne(
  deps: SendDeps,
  row: Row,
  from: "due" | "held",
  decided: Extract<FollowUpDecision, { send: true }>,
  by: string | null,
  now: string,
): Promise<"sent" | "failed" | "taken"> {
  const { db } = deps;
  const claimed = await db
    .updateTable("core_follow_up")
    .set({ status: "sending", updated_at: now })
    .where("id", "=", row.id)
    .where("status", "=", from)
    .executeTakeFirst();
  if (!Number(claimed.numUpdatedRows)) return "taken";
  const textId = newId("textMessage");
  const result = await deliverText(
    { db, integrations: deps.integrations },
    {
      id: textId,
      personId: row.person_id,
      userId: by,
      body: decided.body,
      segments: decided.segments,
      existing: false,
      source: "follow_up",
      sourceRef: row.id,
      sourceLabel: [row.about, row.label].filter(Boolean).join(": ") || "Follow-up",
    },
    decided.standing,
    now,
  );
  if (result.status === "sent") {
    await settle(db, row.id, "sending", { status: "sent", text_id: textId, settled_by: by }, now);
    return "sent";
  }
  const detail =
    result.status === "refused"
      ? result.refusal.detail
      : (("error" in result ? result.error : null) ?? "the text did not go");
  await settle(
    db,
    row.id,
    "sending",
    {
      status: "not_sent",
      reason:
        result.status === "refused" && result.refusal.code === "not_set_up"
          ? "not_set_up"
          : "failed",
      detail,
      settled_by: by,
    },
    now,
  );
  return "failed";
}

const ROW = [
  "id",
  "person_id",
  "kind",
  "words",
  "assignee_id",
  "owner_id",
  "label",
  "about",
  "record_object",
  "record_id",
  "answers",
] as const;

/**
 * Settles the follow-ups that are due (the minute's step): a task is made, a text is decided and
 * sent, held, kept waiting or listed as not sent with its reason. Every check is asked at this
 * moment, never when the card arrived. A quiet minute is one indexed read.
 */
export async function runFollowUpsDue(
  deps: Deps,
  now = new Date().toISOString(),
): Promise<{ tasks: number; sent: number; held: number; waiting: number; notSent: number }> {
  const out = { tasks: 0, sent: 0, held: 0, waiting: 0, notSent: 0 };
  const db = deps.db.query;
  const due = (await db
    .selectFrom("core_follow_up")
    .select(ROW)
    .where("status", "=", "due")
    .where("due_at", "<=", now)
    .where((eb) => eb.or([eb("wait_until", "is", null), eb("wait_until", "<=", now)]))
    .orderBy("due_at")
    .limit(DUE_BATCH)
    .execute()) as Row[];
  if (!due.length) return out;
  const settings = await loadFollowUpSettings(db);
  for (const row of due) {
    if (row.kind === "task") {
      const values = await textDetailValues(db, row.person_id, null);
      const title = fillText(row.words, values).text || row.words;
      const taskId = await makeTask(deps.db, {
        title,
        assigneeId: row.assignee_id ?? row.owner_id,
        personId: row.person_id,
        record:
          row.record_object && row.record_id
            ? { object: row.record_object, id: row.record_id }
            : null,
      });
      await settle(
        db,
        row.id,
        "due",
        taskId
          ? { status: "done", task_id: taskId }
          : { status: "not_sent", reason: "failed", detail: "the task could not be made" },
        now,
      );
      if (taskId) out.tasks += 1;
      else out.notSent += 1;
      continue;
    }
    const decided = await followUpDecision(
      db,
      {
        personId: row.person_id,
        words: row.words,
        answers: Number(row.answers) === 1,
        ownerId: row.owner_id,
      },
      now,
      settings,
    );
    if (!decided.send && "reason" in decided) {
      await settle(
        db,
        row.id,
        "due",
        { status: "not_sent", reason: decided.reason, detail: decided.detail },
        now,
      );
      out.notSent += 1;
      continue;
    }
    if (!decided.send) {
      await settle(db, row.id, "due", { status: "due", wait_until: decided.wait }, now);
      out.waiting += 1;
      continue;
    }
    if (!settings.sendOnOwn) {
      await settle(db, row.id, "due", { status: "held" }, now);
      out.held += 1;
      continue;
    }
    const sent = await sendOne(
      { db, integrations: deps.integrations },
      row,
      "due",
      decided,
      null,
      now,
    );
    if (sent === "sent") out.sent += 1;
    else if (sent === "failed") out.notSent += 1;
  }
  return out;
}

export type HeldSendResult =
  | { status: "sent" }
  | { status: "not_sent"; reason: FollowUpReason; detail: string }
  | { status: "wait"; until: string; why: "quiet_hours" | "day" | "week" }
  | { status: "gone" };

/**
 * A person sends a follow-up text that was held, or one still to come, now. Every check is asked
 * again: a refusal lists it as not sent; quiet hours and the limit leave it where it was and say
 * when it may go.
 */
export async function sendFollowUpNow(
  deps: SendDeps,
  id: string,
  userId: string,
  now = new Date().toISOString(),
): Promise<HeldSendResult> {
  const { db } = deps;
  const row = (await db
    .selectFrom("core_follow_up")
    .select([...ROW, "status"])
    .where("id", "=", id)
    .where("kind", "=", "text")
    .where("status", "in", ["due", "held"])
    .executeTakeFirst()) as (Row & { status: "due" | "held" }) | undefined;
  if (!row) return { status: "gone" };
  const decided = await followUpDecision(
    db,
    {
      personId: row.person_id,
      words: row.words,
      answers: Number(row.answers) === 1,
      ownerId: row.owner_id,
    },
    now,
  );
  if (!decided.send && "reason" in decided) {
    await settle(
      db,
      row.id,
      row.status,
      { status: "not_sent", reason: decided.reason, detail: decided.detail, settled_by: userId },
      now,
    );
    return { status: "not_sent", reason: decided.reason, detail: decided.detail };
  }
  if (!decided.send) return { status: "wait", until: decided.wait, why: decided.why };
  const sent = await sendOne(deps, row, row.status, decided, userId, now);
  if (sent === "sent") return { status: "sent" };
  if (sent === "taken") return { status: "gone" };
  const after = await db
    .selectFrom("core_follow_up")
    .select(["reason", "detail"])
    .where("id", "=", id)
    .executeTakeFirst();
  return {
    status: "not_sent",
    reason: (after?.reason as FollowUpReason | null) ?? "failed",
    detail: after?.detail ?? "the text did not go",
  };
}
