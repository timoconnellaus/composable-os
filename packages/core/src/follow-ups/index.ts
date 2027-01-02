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
import { type ExpressionBuilder, type Kysely, sql } from "kysely";
import { z } from "zod";
import { offersChoice, offersYesCounts } from "../contact/offers.ts";
import { ConflictError, NotFoundError } from "../errors.ts";
import { newId } from "../ids.ts";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import { invokeByName } from "../invoke.ts";
import { loadRoutineMailSettings } from "../routine-mail/index.ts";
import {
  blanksReader,
  declaredBlankKeys,
  fillTextBlanks,
  mayHoldBlanks,
  recordOver,
  type TextBlank,
} from "../texts/blanks.ts";
import { TEXT_BODY_MAX } from "../texts/history.ts";
import {
  deliverText,
  fillText,
  noDetail,
  SENDING_GIVE_UP_MINUTES,
  type TextDetailValues,
  textDetailsOf,
  textStanding,
} from "../texts/send.ts";
import { SYSTEM_USER } from "../users.ts";
import { isChild } from "../visibility/guardians.ts";
import { orgReader, type Reader, visibleSource } from "../visibility/index.ts";

type Db = Kysely<CoreDatabase>;

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
/** The text rows that count against a person's limit: one waiting to be handed over counts too. */
const COUNTED = ["scheduled", "sending", "sent", "delivered"] as const;

/** When a follow-up may be due, in minutes after the card arrives: at once to 90 days. */
export const FOLLOW_UP_DELAYS = [
  0, 60, 120, 1440, 2880, 4320, 7200, 10080, 20160, 30240, 43200, 64800, 86400, 129600,
] as const;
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
      .describe(`Minutes after the card arrives, one of: ${FOLLOW_UP_DELAYS.join(", ")}`),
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
    .where("status", "in", [...COUNTED])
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
  /**
   * The record the words are about (a service come due): the blanks its pack declares are filled
   * from it when a follow-up is due (ADR 1471), and only when it is the person's own.
   */
  subject?: { object: string; id: string } | null | undefined;
  /**
   * The person made this enquiry themselves (a form they sent, a new person staff added as an
   * enquiry). Only then may the step's first text go without a yes. A card staff added for
   * someone on file, one made by another pack's event and one that came back are not.
   */
  enquiry?: boolean | undefined;
}

/**
 * What waited for a yes waits no longer: its card moved on or ended, or the person replied. The
 * log keeps why it was not sent.
 */
async function forgetOnYes(
  db: Db,
  of: {
    group?: string | undefined;
    record?: { object: string; id: string } | undefined;
    personId?: string | undefined;
    /** Only where the step says a reply stops them. */
    onReply?: boolean | undefined;
  },
  now: string,
): Promise<void> {
  let query = db
    .updateTable("core_follow_up")
    .set({ on_yes: 0, updated_at: now })
    .where("on_yes", "=", 1);
  if (of.group) query = query.where("group_key", "=", of.group);
  if (of.record) {
    query = query
      .where("record_object", "=", of.record.object)
      .where("record_id", "=", of.record.id);
  }
  if (of.personId) query = query.where("person_id", "=", of.personId);
  if (of.onReply) query = query.where("stop_on_reply", "=", 1);
  await query.execute();
}

/**
 * A person said yes to offers by text: of what did not go because nobody had asked them, each
 * card's latest is due now and the rest wait no longer. Every check is asked again when it goes.
 * The statements, in order, for the batch that writes the yes.
 */
export function followUpsOnYes(db: Db, personId: string, now: string) {
  return [
    db
      .updateTable("core_follow_up")
      .set({
        status: "due",
        reason: null,
        detail: null,
        settled_at: null,
        settled_by: null,
        wait_until: null,
        on_yes: 0,
        due_at: now,
        updated_at: now,
      })
      .where("seq", "in", (eb) =>
        eb
          .selectFrom("core_follow_up")
          .select((x) => x.fn.max("seq").as("seq"))
          .where("person_id", "=", personId)
          .where("on_yes", "=", 1)
          .groupBy("group_key"),
      ),
    db
      .updateTable("core_follow_up")
      .set({ on_yes: 0, updated_at: now })
      .where("person_id", "=", personId)
      .where("on_yes", "=", 1),
  ] as const;
}

/** What a card left behind when it reached `input`'s step: its other steps' and earlier rounds'. */
function lineLeft(
  eb: ExpressionBuilder<CoreDatabase, "core_follow_up">,
  input: Pick<FollowUpStart, "group" | "plan" | "record">,
) {
  const otherStep = eb.and([eb("group_key", "=", input.group), eb("plan_key", "<>", input.plan)]);
  if (!input.record) return otherStep;
  return eb.or([
    otherStep,
    eb.and([
      eb("record_object", "=", input.record.object),
      eb("record_id", "=", input.record.id),
      eb("group_key", "<>", input.group),
    ]),
  ]);
}

/**
 * A person said no to offers by text. Every text of theirs still lined up that a no refuses stops
 * now, not when it comes up: each needing a yes, and the one that answers an enquiry on a step
 * whose texts are offers. One about their own quote or job still goes. Nothing waits for a yes any
 * more. The statements, in order, for the batch that writes the no.
 */
export function followUpsOnNo(db: Db, personId: string, now: string) {
  return [
    db
      .updateTable("core_follow_up")
      .set({
        status: "not_sent",
        reason: "said_no",
        detail: "they said no to offers by text",
        settled_at: now,
        wait_until: null,
        updated_at: now,
      })
      .where("person_id", "=", personId)
      .where("kind", "=", "text")
      .where("status", "in", ["due", "held"])
      .where((eb) =>
        eb.or([
          eb("answers", "=", 0),
          // A plan with no row is an offers one, as `loadFollowUpPlan` reads it.
          eb.not(
            eb.exists(
              eb
                .selectFrom("core_follow_up_plan as p")
                .select("p.key")
                .whereRef("p.key", "=", "core_follow_up.plan_key")
                .where("p.marketing", "=", 0),
            ),
          ),
        ]),
      ),
    db
      .updateTable("core_follow_up")
      .set({ on_yes: 0, updated_at: now })
      .where("person_id", "=", personId)
      .where("on_yes", "=", 1),
  ] as const;
}

/**
 * Lines up a plan's follow-ups for a card that reached its step, and stops what was still due
 * for the card from any other step, and from any earlier round of the same card (a quote revised
 * while its card was still on the step). Run twice for the same card and step it lines up nothing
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
    .where((eb) => lineLeft(eb, input))
    .where("status", "in", ["due", "held"])
    .executeTakeFirst();
  await db
    .updateTable("core_follow_up")
    .set({ on_yes: 0, updated_at: now })
    .where((eb) => lineLeft(eb, input))
    .where("on_yes", "=", 1)
    .execute();
  const plan = await loadFollowUpPlan(db, input.plan);
  if (!plan.items.length) return { started: 0, stopped: Number(stopped.numUpdatedRows) };
  // The one text that answers the enquiry: an at-once text of the first step of a card the
  // person's own enquiry made. Whoever made the card says so; nothing else gets one.
  const before = input.enquiry
    ? await db
        .selectFrom("core_follow_up")
        .select("id")
        .where("group_key", "=", input.group)
        .limit(1)
        .executeTakeFirst()
    : null;
  const answering =
    !input.enquiry || before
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
        subject_object: input.subject?.object ?? null,
        subject_id: input.subject?.id ?? null,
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
    /** Every round of one record's follow-ups: a card that was deleted. */
    record?: { object: string; id: string } | undefined;
    id?: string | undefined;
    reason: FollowUpReason;
    detail?: string | null | undefined;
    by?: string | null | undefined;
  },
  now = new Date().toISOString(),
): Promise<{ stopped: number }> {
  if (!input.group && !input.id && !input.record) return { stopped: 0 };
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
  if (input.record) {
    query = query
      .where("record_object", "=", input.record.object)
      .where("record_id", "=", input.record.id);
  }
  const done = await query.executeTakeFirst();
  if (input.group || input.record) {
    await forgetOnYes(db, { group: input.group, record: input.record }, now);
  }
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
  await forgetOnYes(db, { personId, onReply: keyword !== "stop" }, now);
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
  plan_key: string;
  assignee_id: string | null;
  owner_id: string | null;
  label: string | null;
  about: string | null;
  record_object: string | null;
  record_id: string | null;
  subject_object: string | null;
  subject_id: string | null;
  answers: number;
};

const subjectOf = (row: Pick<Row, "subject_object" | "subject_id">) =>
  row.subject_object && row.subject_id ? { object: row.subject_object, id: row.subject_id } : null;

/** What a stored follow-up's words are filled from. */
export const followUpText = (
  row: Pick<Row, "person_id" | "words" | "owner_id" | "subject_object" | "subject_id">,
): FollowUpText => ({
  personId: row.person_id,
  words: row.words,
  ownerId: row.owner_id,
  subject: subjectOf(row),
});

export type FollowUpDecision =
  | {
      send: true;
      body: string;
      segments: number;
      standing: Extract<Awaited<ReturnType<typeof textStanding>>, { ok: true }>;
    }
  | { send: false; wait: string; why: "quiet_hours" | "day" | "week" }
  | { send: false; reason: FollowUpReason; detail: string };

/** Why a text to a person in the Trash did not go. */
export const IN_TRASH = "the person is in the Trash";

/** What a follow-up's blanks are filled from. */
type FollowUpText = {
  personId: string;
  words: string;
  /** Whoever looks after the card, for `{my first name}`. */
  ownerId: string | null;
  /** The record the words are about, whose blanks go in them. */
  subject?: { object: string; id: string } | null;
};

/** What a blank with nothing in it is called where staff read the words. */
const blankName = (key: string) => (key === "my first name" ? "staff first name" : key);

/** Words whose values are not known any more: each blank by its name, with nothing in it. */
export const unfilledWords = (words: string): string =>
  words.replace(/\{([a-z ]{1,40})\}/g, (_whole, key: string) => `[${blankName(key.trim())}]`);

/**
 * Follow-ups' words with their blanks filled, in the order given: the one filling behind a text
 * that goes, a task that is made and the lists staff read. `reader` is the host when a follow-up
 * is due (ADR 1471: nobody is at the keyboard, and only the fields a shipped pack declared, of a
 * record of this person's, go in) and the caller when staff read a list, so a list shows nobody a
 * name or a field they may not read.
 *
 * `missing` says why the first blank with nothing to put in it has nothing: such a text does not
 * go. In `text` each of those reads `[missing: first name]`. What the follow-ups share is read
 * once, however many there are.
 */
export async function fillFollowUps(
  reader: Reader,
  followUps: readonly FollowUpText[],
): Promise<{ text: string; missing: string | null }[]> {
  const asking = followUps.filter((f) => mayHoldBlanks(f.words));
  if (!asking.length) {
    return followUps.map((f) => ({ text: fillText(f.words, {}).text, missing: null }));
  }
  const { db } = reader;
  const ownerIds = [...new Set(asking.flatMap((f) => (f.ownerId ? [f.ownerId] : [])))];
  const [people, owners, settings, declared] = await Promise.all([
    db
      .selectFrom(visibleSource(reader, "person"))
      .select(["id", "display_name", "given_name"])
      .where("id", "in", [...new Set(asking.map((f) => f.personId))])
      .execute(),
    ownerIds.length
      ? db.selectFrom("core_user").select(["id", "name"]).where("id", "in", ownerIds).execute()
      : [],
    loadRoutineMailSettings(db),
    declaredBlankKeys(db),
  ]);
  const person = new Map(people.map((p) => [p.id, p]));
  const owner = new Map(owners.map((u) => [u.id, u.name]));
  const blanksFor = blanksReader(reader);
  return Promise.all(
    followUps.map(async ({ personId, words, ownerId, subject }) => {
      let blanks: TextBlank[] = [];
      // Only the host's own details, or braces that are no blank: no record to read.
      if (subject && fillTextBlanks(words, [], declared).missing.length) {
        try {
          blanks = await blanksFor(personId, subject);
        } catch (error) {
          // Deleted since, or another person's: there is nothing to take the words from.
          if (!(error instanceof NotFoundError || error instanceof ConflictError)) throw error;
        }
      }
      const staffName = (ownerId && owner.get(ownerId)) || null;
      return fillWords(words, {
        blanks,
        declared,
        values: textDetailsOf(person.get(personId), settings, staffName),
      });
    }),
  );
}

function fillWords(
  words: string,
  from: { blanks: TextBlank[]; declared: ReadonlySet<string>; values: TextDetailValues },
): { text: string; missing: string | null } {
  const record = fillTextBlanks(words, from.blanks, from.declared);
  const own = fillText(record.words, from.values);
  const first = record.missing[0];
  const missing = first
    ? `nothing to put in {${first.key}}: ${first.why}`
    : own.missing[0]
      ? noDetail(own.missing[0])
      : null;
  if (!missing) return { text: own.text, missing };
  const mark = (key: string) => `[missing: ${blankName(key)}]`;
  const marked = fillTextBlanks(
    words,
    [
      ...from.blanks.filter((blank) => blank.value !== null),
      ...record.missing.map(({ key }) => ({ ...NO_BLANK, key, value: mark(key) })),
    ],
    from.declared,
  );
  const values = { ...from.values };
  for (const key of own.missing) values[key] = mark(key);
  return { text: fillText(marked.words, values).text, missing };
}
const NO_BLANK = { name: "", group: "", problem: null };

/** One follow-up's words, filled by the host as it falls due. */
const fillDue = async (db: Db, text: FollowUpText) =>
  (await fillFollowUps(orgReader(db), [text]))[0] as { text: string; missing: string | null };

/**
 * Whether one follow-up text may go to its person now, and as what words. The one decision for a
 * text nobody pressed Send on: a campaign's text asks it too (`purpose: "news_and_offers"`).
 */
export async function followUpDecision(
  db: Db,
  text: FollowUpText & {
    answers: boolean;
    /**
     * It answers the person's enquiry but its step's texts are offers: it needs no yes, and
     * still never goes to a person who said no or to a child.
     */
    offer?: boolean;
  },
  now: string,
  settings?: FollowUpSettings,
): Promise<FollowUpDecision> {
  // Nobody in the Trash is texted, whatever the text is for.
  const there = await db
    .selectFrom("core_person")
    .select("id")
    .where("id", "=", text.personId)
    .where("deleted_at", "is", null)
    .executeTakeFirst();
  if (!there) return { send: false, reason: "failed", detail: IN_TRASH };
  const routine = await loadRoutineMailSettings(db);
  const business = routine.senderName?.trim();
  if (!business) {
    return {
      send: false,
      reason: "not_set_up",
      detail: "the name texts begin with is not set",
    };
  }
  // The matter is over (a service marked not needed): whatever the words, there is nothing to say.
  const over = text.subject ? await recordOver(orgReader(db), text.subject) : null;
  if (over) return { send: false, reason: "missing_detail", detail: over };
  const filled = await fillDue(db, text);
  if (filled.missing) return { send: false, reason: "missing_detail", detail: filled.missing };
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
  if (text.answers && text.offer) {
    if (await isChild(db, text.personId)) {
      return { send: false, reason: "child", detail: "news and offers never go to a child" };
    }
    const choice = await offersChoice(db, text.personId);
    if (choice && choice.value !== "yes") {
      return { send: false, reason: "said_no", detail: "they said no to offers by text" };
    }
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

// --- The limit, held ----------------------------------------------------------------------------

/**
 * Writes a follow-up's or a campaign's text row only if the person still has room for it: one
 * statement, and every write holds the client's lock, so of two sends reaching one person at
 * the same moment one finds the other's row and is refused. The row waits as `scheduled` and
 * `deliverText` moves it on (`existing`). False when there was no room: nothing was written.
 */
export async function reserveOutreach(
  db: Db,
  text: {
    id: string;
    personId: string;
    userId: string | null;
    body: string;
    segments: number;
    source: "follow_up" | "campaign";
    sourceRef: string;
    sourceLabel: string | null;
    numberHash: string;
  },
  weekLimit: number,
  now: string,
): Promise<boolean> {
  const at = Date.parse(now);
  const limit = Math.min(Math.max(1, weekLimit), OUTREACH_WEEK_MAX);
  const dayAgo = new Date(at - DAY_MS).toISOString();
  const weekAgo = new Date(at - 7 * DAY_MS).toISOString();
  const counted = sql`m.person_id = ${text.personId} AND m.direction = 'out' AND m.source IN ('follow_up', 'campaign') AND m.status IN ('scheduled', 'sending', 'sent', 'delivered')`;
  const written = await sql<{ id: string }>`
    INSERT INTO core_text_message
      (id, person_id, direction, body, source, source_ref, source_label, author_user_id, status,
       segments, number_hash, external_key, send_after, occurred_at, created_at, updated_at)
    SELECT ${text.id}, ${text.personId}, 'out', ${text.body.slice(0, TEXT_BODY_MAX)}, ${text.source},
      ${text.sourceRef}, ${text.sourceLabel?.slice(0, 200) ?? null}, ${text.userId}, 'scheduled',
      ${Math.max(1, text.segments)}::bigint, ${text.numberHash}, ${`${text.source}:${text.id}`},
      ${now}::timestamptz, ${now}::timestamptz, ${now}::timestamptz, ${now}::timestamptz
    WHERE NOT EXISTS (SELECT 1 FROM core_text_message m WHERE ${counted} AND m.occurred_at > ${dayAgo}::timestamptz)
      AND (SELECT count(*) FROM core_text_message m WHERE ${counted} AND m.occurred_at > ${weekAgo}::timestamptz) < ${limit}::bigint
    RETURNING id`.execute(db);
  return written.rows.length > 0;
}

/**
 * Settles what a host that stopped left half done, as failed and not confirmed: a follow-up or a
 * campaign's person still `sending`, and their text row. Nothing is sent again. A text that
 * failed no longer counts against the person's limit.
 */
export async function settleStuckOutreach(db: Db, now = new Date().toISOString()): Promise<number> {
  const before = new Date(Date.parse(now) - SENDING_GIVE_UP_MINUTES * 60_000).toISOString();
  const error = "not confirmed: check before sending it again";
  // One read on a quiet minute, and no write: only a host that stopped leaves anything here.
  const found = await sql<{ stuck: boolean }>`
    SELECT (
      EXISTS (SELECT 1 FROM core_text_message WHERE source IN ('follow_up', 'campaign')
        AND direction = 'out' AND status IN ('scheduled', 'sending') AND updated_at < ${before}::timestamptz)
      OR EXISTS (SELECT 1 FROM core_follow_up WHERE status = 'sending' AND updated_at < ${before}::timestamptz)
      OR EXISTS (SELECT 1 FROM core_campaign_recipient WHERE outcome = 'sending' AND settled_at < ${before}::timestamptz)
    ) AS stuck`.execute(db);
  if (!found.rows[0]?.stuck) return 0;
  const texts = await db
    .updateTable("core_text_message")
    .set({ status: "failed", error, send_after: null, updated_at: now })
    .where("source", "in", ["follow_up", "campaign"])
    .where("direction", "=", "out")
    .where("status", "in", ["scheduled", "sending"])
    .where("updated_at", "<", before)
    .executeTakeFirst();
  const followUps = await db
    .updateTable("core_follow_up")
    .set({ status: "not_sent", reason: "failed", detail: error, settled_at: now, updated_at: now })
    .where("status", "=", "sending")
    .where("updated_at", "<", before)
    .executeTakeFirst();
  // A campaign's person, claimed (`settled_at` is when) and never settled.
  const people = await db
    .updateTable("core_campaign_recipient")
    .set({ outcome: "failed", reason: "failed", detail: error, settled_at: now })
    .where("outcome", "=", "sending")
    .where("settled_at", "<", before)
    .executeTakeFirst();
  return (
    Number(texts.numUpdatedRows) + Number(followUps.numUpdatedRows) + Number(people.numUpdatedRows)
  );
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
    on_yes?: number;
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
  weekLimit: number,
): Promise<"sent" | "failed" | "taken" | "waiting"> {
  const { db } = deps;
  const claimed = await db
    .updateTable("core_follow_up")
    .set({ status: "sending", updated_at: now })
    .where("id", "=", row.id)
    .where("status", "=", from)
    .executeTakeFirst();
  if (!Number(claimed.numUpdatedRows)) return "taken";
  const textId = newId("textMessage");
  const text = {
    id: textId,
    personId: row.person_id,
    userId: by,
    body: decided.body,
    segments: decided.segments,
    source: "follow_up" as const,
    sourceRef: row.id,
    sourceLabel: [row.about, row.label].filter(Boolean).join(": ") || "Follow-up",
  };
  const room = await reserveOutreach(
    db,
    { ...text, numberHash: decided.standing.numberHash },
    weekLimit,
    now,
  );
  if (!room) {
    // Another send reached the person first: this one waits for its next free day.
    const next = await outreachRoom(db, row.person_id, now, weekLimit);
    await settle(
      db,
      row.id,
      "sending",
      { status: from, wait_until: next.ok ? null : next.until },
      now,
    );
    return "waiting";
  }
  const result = await deliverText(
    { db, integrations: deps.integrations },
    { ...text, existing: true },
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

/**
 * What the decision is asked about one row. A text that needs no yes on a step whose texts are
 * offers is the one answering an enquiry (`offer`); the step is read now, not when it lined up.
 */
async function asked(db: Db, row: Row) {
  const answers = Number(row.answers) === 1;
  return {
    ...followUpText(row),
    answers,
    offer: answers && (await loadFollowUpPlan(db, row.plan_key)).marketing,
  };
}

const ROW = [
  "id",
  "plan_key",
  "person_id",
  "kind",
  "words",
  "assignee_id",
  "owner_id",
  "label",
  "about",
  "record_object",
  "record_id",
  "subject_object",
  "subject_id",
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
  // Every fifth minute is often enough for what waits ten, and keeps the idle minute cheap.
  if (new Date(now).getUTCMinutes() % 5 === 0) out.notSent += await settleStuckOutreach(db, now);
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
      const about = subjectOf(row);
      const over = about ? await recordOver(orgReader(db), about) : null;
      if (over) {
        const said = { status: "not_sent", reason: "missing_detail", detail: over } as const;
        await settle(db, row.id, "due", said, now);
        out.notSent += 1;
        continue;
      }
      // A task is for staff: one with nothing to put in a blank is made, and says what is missing.
      const title = (await fillDue(db, followUpText(row))).text || row.words;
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
    const decided = await followUpDecision(db, await asked(db, row), now, settings);
    if (!decided.send && "reason" in decided) {
      await settle(
        db,
        row.id,
        "due",
        {
          status: "not_sent",
          reason: decided.reason,
          detail: decided.detail,
          // Nobody has asked them: it goes if they say yes while the card is still here.
          on_yes: decided.reason === "no_consent" ? 1 : 0,
        },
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
      settings.weekLimit,
    );
    if (sent === "sent") out.sent += 1;
    else if (sent === "failed") out.notSent += 1;
    else if (sent === "waiting") out.waiting += 1;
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
  const settings = await loadFollowUpSettings(db);
  const decided = await followUpDecision(db, await asked(db, row), now, settings);
  if (!decided.send && "reason" in decided) {
    await settle(
      db,
      row.id,
      row.status,
      {
        status: "not_sent",
        reason: decided.reason,
        detail: decided.detail,
        settled_by: userId,
        on_yes: decided.reason === "no_consent" ? 1 : 0,
      },
      now,
    );
    return { status: "not_sent", reason: decided.reason, detail: decided.detail };
  }
  if (!decided.send) return { status: "wait", until: decided.wait, why: decided.why };
  const sent = await sendOne(deps, row, row.status, decided, userId, now, settings.weekLimit);
  if (sent === "sent") return { status: "sent" };
  if (sent === "taken") return { status: "gone" };
  if (sent === "waiting") {
    const room = await outreachRoom(db, row.person_id, now, settings.weekLimit);
    return {
      status: "wait",
      until: room.ok ? now : room.until,
      why: room.ok ? "day" : room.why,
    };
  }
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
