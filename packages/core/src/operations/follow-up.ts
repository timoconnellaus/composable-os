// Follow-ups (stage 103 step 2, ADR 1370): what a step of a pipeline sends or asks staff to do.
// Staff only (none is open to customers or the public, ADR 0402).
//
//   followUp.plan.get          staff (records:read)            a step's follow-ups
//   followUp.plan.save         admins (a person)               the words: nobody else writes them
//   followUp.start             a shipped pack's code only      a card reached a step
//   followUp.stop              a shipped pack's code only      a card ended
//   followUp.list              staff (records:read)            coming up, sent, not sent
//   followUp.forGroups         staff (records:read)            each card's next one, and contact times
//   followUp.skip              staff (records:write, a person) one is not sent
//   followUp.stopGroup         staff (records:write, a person) a card's are stopped
//   followUp.send              staff (texts:send, a person)    one text goes now
//   followUp.settings.get      staff (records:read)
//   followUp.settings.update   admins (a person)               sending by themselves, the limit
//
// Who writes what goes out: a person. `followUp.plan.save`, `followUp.send` and
// `followUp.settings.update` are `actors: ["human"]`, so the assistant, MCP, an automation and an
// extension are refused whatever they hold. A pack says only which card reached which step.
import type { CoreDatabase } from "@composable-os/db";
import { TEXT_MAX_SEGMENTS, textSegments, wrapText } from "@composable-os/sdk";
import type { Selectable } from "kysely";
import { z } from "zod";
import { offersAnswers, offersFrom } from "../contact/offers.ts";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import {
  FOLLOW_UP_MAX,
  FOLLOW_UP_REASONS,
  FOLLOW_UP_SETTING,
  type FollowUpReason,
  fillFollowUps,
  followUpItemSchema,
  followUpSettingsSchema,
  followUpText,
  loadFollowUpPlan,
  loadFollowUpSettings,
  OUTREACH_WEEK_MAX,
  sendFollowUpNow,
  startFollowUps,
  stopFollowUps,
  unfilledWords,
} from "../follow-ups/index.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { holdsPermission } from "../principals.ts";
import { bookingLinkOf, loadRoutineMailSettings } from "../routine-mail/index.ts";
import { fillText, textDetailValues } from "../texts/send.ts";
import { visibleSource } from "../visibility/index.ts";

const planKey = z
  .string()
  .regex(/^[a-z][a-z0-9]*\.[a-z][a-zA-Z0-9]*:[A-Za-z0-9_-]{1,80}$/)
  .describe("The plan's key: <pack>.<what>:<id>, e.g. pipelines.step:rec_…");
const groupKey = z
  .string()
  .regex(/^[a-z][a-z0-9]*\.[a-z][a-zA-Z0-9]*:[A-Za-z0-9_:-]{1,120}$/)
  .describe("What the follow-ups are lined up for: <pack>.<what>:<id>:<round>");
const personId = z.string().startsWith("per_").max(64);

const planSchema = z.object({
  key: z.string(),
  items: z.array(followUpItemSchema),
  stopOnReply: z.boolean().describe("A reply from the person stops what is left"),
  marketing: z
    .boolean()
    .describe(
      "True: texts after the first are offers and need the person's yes. False: they are about the person's own enquiry, quote or job",
    ),
  updatedAt: z.string().nullable(),
});

/** The pack whose code is calling: a tool's run or an automation's. */
function callingPack(ctx: HandlerContext): string {
  const id = ctx.extension?.id ?? (ctx.actor === "automation" ? ctx.origin.extensionId : undefined);
  if (!id) throw new ForbiddenError("Only a pack's own code says which card reached which step");
  return id;
}

/** A key belongs to the pack that made it: `pipelines.step:…` is Pipelines' alone. */
function ownKey(ctx: HandlerContext, key: string, field: string): void {
  const pack = callingPack(ctx);
  if (!key.startsWith(`${pack}.`)) {
    throw new ForbiddenError(`${key} is not one of ${pack}'s`, { field });
  }
}

export const followUpPlanGet = defineOperation({
  name: "followUp.plan.get",
  description:
    "The follow-ups of one step: each a text or a task, how long after a card arrives it is due " +
    "(minutes), its words, and whether a reply from the person stops what is left. A step with " +
    "none answers an empty list. Read-only.",
  input: z.object({ key: planKey }).strict(),
  output: planSchema,
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    return loadFollowUpPlan(ctx.db, input.key);
  },
});

export const followUpPlanSave = defineOperation({
  name: "followUp.plan.save",
  description:
    "Saves the follow-ups of one step as a whole: at most eight, each a text or a task, due at " +
    "once or 1 or 2 hours, 1, 2, 3 or 5 days or a week after a card arrives. A text's words may " +
    "hold {first name}, {business name}, {my first name} and {booking link}, and the blanks a pack declares for " +
    "the record that moves cards here (`journey.signals` lists them); the host adds the " +
    "business's name first and the stop line last, and it must fit two texts. Cards already on the step keep " +
    "what was lined up for them. `marketing` (true unless a person says otherwise): every text " +
    "after the one that answers the enquiry is an offer and needs the person's yes to offers by " +
    "text; false says the step's texts are about the person's own enquiry, quote or job, which " +
    "need no yes (a STOP still stops them). Admins only, and only a person: these words go out " +
    "with nobody pressing Send, and which texts are marketing is a legal matter.",
  input: z
    .object({
      key: planKey,
      items: z.array(followUpItemSchema).max(FOLLOW_UP_MAX),
      stopOnReply: z.boolean().default(true),
      marketing: z.boolean().optional(),
    })
    .strict(),
  output: planSchema,
  permission: "settings:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const ids = new Set(input.items.map((item) => item.id));
    if (ids.size !== input.items.length) {
      throw new ValidationError("Two follow-ups have the same id", { field: "items" });
    }
    const bookingLink =
      bookingLinkOf(await loadRoutineMailSettings(ctx.db)) ?? "www.example.com/book";
    for (const [i, item] of input.items.entries()) {
      if (item.kind !== "text") continue;
      // Checked with the longest a detail is likely to be, so a text that fits here fits a person.
      const filled = fillText(item.words, {
        "first name": "Christopher",
        "business name": "The business",
        "my first name": "Christopher",
        "booking link": bookingLink,
      });
      if (filled.segments > 2) {
        throw new ValidationError("That text is too long: it must fit two texts", {
          field: `items.${i}.words`,
        });
      }
    }
    const before = await loadFollowUpPlan(ctx.db, input.key);
    const items = [...input.items].sort((a, b) => a.after - b.after);
    const value = JSON.stringify(items);
    const stop = input.stopOnReply ? 1 : 0;
    // Left out, what the step already says; a new step's texts are offers until a person says not.
    const marketing = input.marketing ?? before.marketing;
    const offers = marketing ? 1 : 0;
    // A step switched back to offers: what was lined up while it was not needs a yes again.
    if (marketing && !before.marketing) {
      ctx.write(
        ctx.db
          .updateTable("core_follow_up")
          .set({ answers: 0, updated_at: ctx.now })
          .where("plan_key", "=", input.key)
          .where("kind", "=", "text")
          .where("status", "in", ["due", "held"]),
      );
    }
    ctx.write(
      ctx.db
        .insertInto("core_follow_up_plan")
        .values({
          key: input.key,
          items: value,
          stop_on_reply: stop,
          marketing: offers,
          updated_at: ctx.now,
          updated_by: ctx.user.id,
        })
        .onConflict((oc) =>
          oc.column("key").doUpdateSet({
            items: value,
            stop_on_reply: stop,
            marketing: offers,
            updated_at: ctx.now,
            updated_by: ctx.user.id,
          }),
        ),
    );
    ctx.recordChange({
      object: "settings",
      id: `follow_up_plan:${input.key}`,
      action: "update",
      before: {
        items: before.items,
        stopOnReply: before.stopOnReply,
        marketing: before.marketing,
      },
      after: { items, stopOnReply: input.stopOnReply, marketing },
    });
    return {
      key: input.key,
      items,
      stopOnReply: input.stopOnReply,
      marketing,
      updatedAt: ctx.now,
    };
  },
});

export const followUpStart = defineOperation({
  name: "followUp.start",
  description:
    "A pack's code says a card reached a step: the step's follow-ups are lined up for it, and " +
    "what was still due for the card from another step is stopped. Said twice for the same card " +
    "and step, nothing more is lined up. Only a shipped pack's own code calls it, for its own " +
    "keys; it sends nothing itself.",
  input: z
    .object({
      plan: planKey,
      group: groupKey,
      personId,
      label: z.string().max(200).nullish().describe("The step's name"),
      about: z.string().max(200).nullish().describe("The pipeline's name"),
      ownerId: z.string().max(64).nullish().describe("Whoever looks after the card"),
      record: z.object({ object: z.string().max(81), id: z.string().max(100) }).nullish(),
      subject: z
        .object({ object: z.string().max(81), id: z.string().max(100) })
        .nullish()
        .describe(
          "The person's record the words are about (a service come due): the blanks its pack " +
            "declares are filled from it when a follow-up is due",
        ),
      enquiry: z
        .boolean()
        .default(false)
        .describe(
          "True only when the person made this enquiry themselves (a form they sent, a new " +
            "person staff added as an enquiry): the step's first text may then go without a " +
            "yes to offers by text. Never for a person already on file added by hand, a card " +
            "another pack's event made, or a card that came back",
        ),
    })
    .strict(),
  output: z.object({ started: z.number().int(), stopped: z.number().int() }),
  permission: "records:write",
  risk: "write",
  mcp: { expose: false },
  async handler(input, ctx) {
    ownKey(ctx, input.plan, "plan");
    ownKey(ctx, input.group, "group");
    const person = await ctx.db
      .selectFrom("core_person")
      .select("id")
      .where("id", "=", input.personId)
      .where("deleted_at", "is", null)
      .executeTakeFirst();
    if (!person) throw new NotFoundError("person", input.personId);
    // An enquiry is a person's word: of a tool a person called themselves, never an AI's run,
    // an MCP client's or an automation's, whatever the pack's code passed.
    const byPerson =
      ctx.actor === "extension" &&
      ctx.markStanding !== "ai" &&
      ctx.extension?.tool?.calledBy?.actor === "human";
    const enquiry = input.enquiry && byPerson;
    return ctx.afterCommit(() => startFollowUps(ctx.db, { ...input, enquiry }, ctx.now));
  },
});

export const followUpStop = defineOperation({
  name: "followUp.stop",
  description:
    "A pack's code says a card ended: what was still lined up for it is stopped and listed as " +
    "not sent, with the ending's name. With `record` in place of `group`, everything lined up " +
    "for that record, every round of it: for a card that was deleted. Only a shipped pack's own " +
    "code calls it, for its own keys.",
  input: z
    .object({
      group: groupKey.optional(),
      record: z
        .object({ object: z.string().max(81), id: z.string().max(100) })
        .optional()
        .describe("The pack's own record the follow-ups were lined up for"),
      reason: z.enum(["ended", "moved"]).default("ended"),
      detail: z.string().max(200).nullish().describe("The ending's name"),
    })
    .strict()
    .refine((input) => !!input.group !== !!input.record, "Give a group or a record, not both"),
  output: z.object({ stopped: z.number().int() }),
  permission: "records:write",
  risk: "write",
  mcp: { expose: false },
  async handler(input, ctx) {
    if (input.group) ownKey(ctx, input.group, "group");
    if (input.record) ownKey(ctx, input.record.object, "record");
    return ctx.afterCommit(() => stopFollowUps(ctx.db, input, ctx.now));
  },
});

// --- Reads --------------------------------------------------------------------------------------

type Row = Selectable<CoreDatabase["core_follow_up"]>;

const REASON_WORDS: Record<FollowUpReason, (row: Row, by: string | null, name: string) => string> =
  {
    moved: (row) => (row.detail ? `Moved to ${row.detail} first` : "Moved to another step first"),
    ended: (row) => (row.detail ? `Ended as ${row.detail} first` : "The card ended first"),
    replied: (_row, _by, name) => `${name} replied first`,
    skipped: (_row, by) => (by ? `Skipped by ${by}` : "Skipped"),
    stopped: (_row, by) => (by ? `Stopped by ${by}` : "Stopped"),
    no_consent: () => "Not asked about offers by text",
    said_no: () => "Said no to offers by text",
    stopped_texts: () => "Asked for no texts",
    no_number: () => "No mobile number",
    texts_off: () => "Turned texts off",
    not_set_up: () => "Texts are not set up",
    too_long: () => "The text is too long",
    missing_detail: (row) => row.detail ?? "A detail had nothing to fill it",
    failed: (row) => row.detail ?? "It did not go",
    child: () => "A child is not sent offers",
  };

const followUpSchema = z.object({
  id: z.string(),
  kind: z.enum(["text", "task"]),
  words: z
    .string()
    .describe(
      "The words with their details filled for the person, as the caller may read them; one with " +
        "nothing to fill it reads [missing: first name]. Of one that went, the text or the task " +
        "itself, or where that cannot be read the words with each detail's name and no value",
    ),
  personId: z.string(),
  personName: z.string(),
  label: z.string().nullable().describe("The step"),
  about: z.string().nullable().describe("The pipeline"),
  group: z.string(),
  record: z.object({ object: z.string(), id: z.string() }).nullable(),
  dueAt: z.string(),
  waitUntil: z.string().nullable().describe("Quiet hours or the weekly limit hold it until then"),
  status: z.enum(["due", "held", "sending", "sent", "done", "not_sent"]),
  held: z.boolean().describe("Due, and waiting for a person to send it"),
  reason: z.enum(FOLLOW_UP_REASONS).nullable(),
  why: z.string().nullable().describe("Why it was not sent, in words"),
  from: z
    .string()
    .nullable()
    .describe("For one stopped by their no to offers: where that no came from, in words"),
  settledAt: z.string().nullable(),
});

/**
 * Each row's words as staff read them. A follow-up that went shows what went: the text as it was
 * handed over (for a caller who reads texts) or the task as it is now. Where that cannot be read,
 * never today's values in its place. Anything else is filled as the send fills it, read as the
 * caller.
 */
async function wordsOf(ctx: HandlerContext, rows: Row[]): Promise<Map<string, string>> {
  // A text that was tried has its row too, whether or not it is known to have gone.
  const tried = rows.filter((r) => r.kind === "text" && !["due", "held"].includes(r.status));
  const taskIds = rows.flatMap((row) => (row.task_id ? [row.task_id] : []));
  const [texts, tasks] = await Promise.all([
    tried.length
      ? ctx.db
          .selectFrom("core_text_message")
          .select(["source_ref", "body"])
          .where("person_id", "in", [...new Set(tried.map((row) => row.person_id))])
          .where("source", "=", "follow_up")
          .where(
            "source_ref",
            "in",
            tried.map((row) => row.id),
          )
          .execute()
      : [],
    taskIds.length
      ? ctx.db
          .selectFrom(visibleSource(ctx, "task"))
          .select(["id", "title"])
          .where("id", "in", taskIds)
          .execute()
      : [],
  ]);
  const readsTexts = holdsPermission(ctx.user, ctx.permissionGrants, "texts:read");
  const body = new Map(texts.map((text) => [text.source_ref, text.body]));
  const title = new Map(tasks.map((task) => [task.id, task.title]));
  const words = new Map<string, string>();
  const coming: Row[] = [];
  for (const row of rows) {
    const went = row.status === "sent" || row.status === "done" || body.has(row.id);
    if (!went) {
      coming.push(row);
      continue;
    }
    const kept = row.task_id ? title.get(row.task_id) : readsTexts ? body.get(row.id) : undefined;
    words.set(row.id, kept ?? unfilledWords(row.words));
  }
  const filled = await fillFollowUps(ctx, coming.map(followUpText));
  for (const [i, row] of coming.entries()) words.set(row.id, filled[i]?.text ?? "");
  return words;
}

async function shaped(ctx: HandlerContext, rows: Row[]): Promise<z.infer<typeof followUpSchema>[]> {
  const personIds = [...new Set(rows.map((row) => row.person_id))];
  const userIds = [
    ...new Set(rows.map((row) => row.settled_by).filter((id): id is string => !!id)),
  ];
  const [people, users] = await Promise.all([
    personIds.length
      ? ctx.db
          .selectFrom(visibleSource(ctx, "person"))
          .select(["id", "display_name", "given_name"])
          .where("id", "in", personIds)
          .execute()
      : [],
    userIds.length
      ? ctx.db.selectFrom("core_user").select(["id", "name"]).where("id", "in", userIds).execute()
      : [],
  ]);
  const person = new Map(people.map((p) => [p.id, p]));
  const user = new Map(users.map((u) => [u.id, u.name]));
  // Where the no in force came from; a person who has said yes since has none to show.
  const refused = [
    ...new Set(rows.filter((row) => row.reason === "said_no").map((row) => row.person_id)),
  ];
  const noes = refused.length
    ? (await offersAnswers(ctx.db, refused)).filter((a) => a.answer === "no")
    : [];
  const [from, words] = await Promise.all([offersFrom(ctx.db, noes), wordsOf(ctx, rows)]);
  return rows.map((row) => {
    const who = person.get(row.person_id);
    const by = row.settled_by ? (user.get(row.settled_by)?.split(/\s+/)[0] ?? null) : null;
    const reason = row.reason as FollowUpReason | null;
    return {
      id: row.id,
      kind: row.kind,
      words: words.get(row.id) ?? "",
      personId: row.person_id,
      personName: who?.display_name ?? "",
      label: row.label,
      about: row.about,
      group: row.group_key,
      record:
        row.record_object && row.record_id
          ? { object: row.record_object, id: row.record_id }
          : null,
      dueAt: row.due_at,
      waitUntil: row.wait_until,
      status: row.status,
      held: row.status === "held",
      reason,
      why: reason
        ? REASON_WORDS[reason](row, by, who?.given_name?.trim() || who?.display_name || "They")
        : null,
      from: reason === "said_no" ? (from.get(row.person_id) ?? null) : null,
      settledAt: row.settled_at,
    };
  });
}

export const followUpList = defineOperation({
  name: "followUp.list",
  description:
    "Follow-ups across every card, or one card's (group): coming up (soonest first; held ones " +
    "are due and wait for a person to send them), sent (texts that went and tasks that were " +
    "made, newest first) or not sent (newest first, each with why in words). Read-only.",
  input: z
    .object({
      tab: z.enum(["coming", "sent", "not_sent"]).default("coming"),
      group: groupKey.optional(),
      limit: z.number().int().min(1).max(200).default(50),
    })
    .strict(),
  output: z.object({ items: z.array(followUpSchema), more: z.boolean() }),
  permission: "records:read",
  risk: "read",
  // Why a text did not go says what a person answered (said no, asked for no texts): people
  // only, as `contact.offers` is (ADR 0678).
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    let query = ctx.db.selectFrom("core_follow_up").selectAll();
    if (input.group) query = query.where("group_key", "=", input.group);
    if (input.tab === "coming") {
      query = query.where("status", "in", ["due", "held", "sending"]).orderBy("due_at");
    } else if (input.tab === "sent") {
      query = query.where("status", "in", ["sent", "done"]).orderBy("settled_at", "desc");
    } else {
      query = query.where("status", "=", "not_sent").orderBy("settled_at", "desc");
    }
    const rows = await query
      .orderBy("seq")
      .limit(input.limit + 1)
      .execute();
    return {
      items: await shaped(ctx, rows.slice(0, input.limit)),
      more: rows.length > input.limit,
    };
  },
});

export const followUpForGroups = defineOperation({
  name: "followUp.forGroups",
  description:
    "For a board of cards: each card's next follow-up (what it is, when it is due, whether it " +
    "is held for a person to send) and whether its person replied and stopped the rest; and, " +
    "for the people given, when a staff member last texted them and when they last texted the " +
    "business. Times only, never a text's words. Read-only.",
  input: z
    .object({
      groups: z.array(groupKey).max(1000),
      people: z.array(personId).max(1000).default([]),
    })
    .strict(),
  output: z.object({
    groups: z.array(
      z.object({
        group: z.string(),
        next: z
          .object({
            id: z.string(),
            kind: z.enum(["text", "task"]),
            dueAt: z.string(),
            held: z.boolean(),
          })
          .nullable(),
        coming: z.number().int(),
        replied: z.boolean(),
      }),
    ),
    people: z.array(
      z.object({
        personId: z.string(),
        lastStaffTextAt: z.string().nullable(),
        lastReplyAt: z.string().nullable(),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const rows = input.groups.length
      ? await ctx.db
          .selectFrom("core_follow_up")
          .select(["id", "group_key", "kind", "due_at", "wait_until", "status", "reason"])
          .where("group_key", "in", input.groups)
          .where((eb) => eb.or([eb("status", "in", ["due", "held"]), eb("reason", "=", "replied")]))
          .orderBy("due_at")
          .execute()
      : [];
    const groups = new Map<
      string,
      {
        group: string;
        next: { id: string; kind: "text" | "task"; dueAt: string; held: boolean } | null;
        coming: number;
        replied: boolean;
      }
    >();
    for (const row of rows) {
      const entry = groups.get(row.group_key) ?? {
        group: row.group_key,
        next: null,
        coming: 0,
        replied: false,
      };
      if (row.reason === "replied") entry.replied = true;
      else {
        entry.coming += 1;
        entry.next ??= {
          id: row.id,
          kind: row.kind,
          dueAt: row.wait_until && row.wait_until > row.due_at ? row.wait_until : row.due_at,
          held: row.status === "held",
        };
      }
      groups.set(row.group_key, entry);
    }
    const texts = input.people.length
      ? await ctx.db
          .selectFrom("core_text_message")
          .select((eb) => ["person_id", "source", eb.fn.max("occurred_at").as("at")])
          .where("person_id", "in", input.people)
          .where("source", "in", ["staff", "person"])
          .where("status", "in", ["sent", "delivered", "received"])
          .groupBy(["person_id", "source"])
          .execute()
      : [];
    const people = new Map<
      string,
      { personId: string; lastStaffTextAt: string | null; lastReplyAt: string | null }
    >();
    for (const row of texts) {
      if (!row.person_id) continue;
      const entry = people.get(row.person_id) ?? {
        personId: row.person_id,
        lastStaffTextAt: null,
        lastReplyAt: null,
      };
      const at = row.at ? new Date(row.at as string).toISOString() : null;
      if (row.source === "staff") entry.lastStaffTextAt = at;
      else entry.lastReplyAt = at;
      people.set(row.person_id, entry);
    }
    return { groups: [...groups.values()], people: [...people.values()] };
  },
});

// --- A person's own acts ------------------------------------------------------------------------

export const followUpSkip = defineOperation({
  name: "followUp.skip",
  description:
    "Skips one follow-up that is still to come: it is not sent and is listed under not sent " +
    "with who skipped it. The rest of the card's stay. People only.",
  input: z.object({ id: z.string().startsWith("fup_").max(64) }).strict(),
  output: z.object({ stopped: z.number().int() }),
  permission: "records:write",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    return ctx.afterCommit(async () => {
      const done = await stopFollowUps(
        ctx.db,
        { id: input.id, reason: "skipped", by: ctx.user.id },
        ctx.now,
      );
      if (!done.stopped) throw new ConflictError("That follow-up has already gone or stopped");
      return done;
    });
  },
});

export const followUpStopGroup = defineOperation({
  name: "followUp.stopGroup",
  description:
    "Stops every follow-up still to come for one card: none is sent, and each is listed under " +
    "not sent with who stopped it. The card stays where it is. People only.",
  input: z.object({ group: groupKey }).strict(),
  output: z.object({ stopped: z.number().int() }),
  permission: "records:write",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    return ctx.afterCommit(() =>
      stopFollowUps(ctx.db, { group: input.group, reason: "stopped", by: ctx.user.id }, ctx.now),
    );
  },
});

export const followUpSend = defineOperation({
  name: "followUp.send",
  description:
    "Sends one follow-up text now, as the staff member calling: one that is held because " +
    "follow-ups do not send by themselves, or one still to come. Every check is asked again " +
    "(the number, a STOP, the person's yes to offers by text, two texts at most, quiet hours, " +
    "the weekly limit): a refusal lists it under not sent with why; quiet hours and the limit " +
    "leave it where it was and say when it may go. People only.",
  input: z.object({ id: z.string().startsWith("fup_").max(64) }).strict(),
  output: z.object({
    status: z.enum(["sent", "not_sent"]),
    why: z.string().nullable(),
  }),
  permission: "texts:send",
  risk: "outbound",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const integrations = ctx.integrations;
    return ctx.afterCommit(async () => {
      const result = await sendFollowUpNow(
        { db: ctx.db, integrations },
        input.id,
        ctx.user.id,
        ctx.now,
      );
      if (result.status === "gone") {
        throw new ConflictError("That follow-up has already gone or stopped");
      }
      if (result.status === "wait") {
        throw new ConflictError(
          result.why === "quiet_hours"
            ? "It is quiet hours for texts"
            : result.why === "day"
              ? "They have had a text from a follow-up or a campaign today"
              : "They have had this week's texts from follow-ups and campaigns",
          { rule: result.why, until: result.until },
        );
      }
      if (result.status === "sent") return { status: "sent" as const, why: null };
      const [row] = await ctx.db
        .selectFrom("core_follow_up")
        .selectAll()
        .where("id", "=", input.id)
        .execute();
      const [shown] = row ? await shaped(ctx, [row]) : [];
      return { status: "not_sent" as const, why: shown?.why ?? result.detail };
    });
  },
});

export const followUpPreview = defineOperation({
  name: "followUp.preview",
  description:
    "One follow-up text as one person would get it: the business's name first, the details " +
    "filled, the stop line last, and how many texts long it is. With no person, as a made-up " +
    "one would. Sends nothing. Read-only.",
  input: z
    .object({
      words: z.string().trim().min(1).max(600),
      personId: personId.optional(),
    })
    .strict(),
  output: z.object({
    text: z.string(),
    segments: z.number().int(),
    tooLong: z.boolean(),
    missing: z.array(z.string()),
  }),
  permission: "records:read",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const settings = await loadRoutineMailSettings(ctx.db);
    const business = settings.senderName?.trim() || "Your business";
    const values = input.personId
      ? await textDetailValues(ctx.db, input.personId, ctx.user.name)
      : {
          "first name": "Noah",
          "my first name": ctx.user.name?.split(/\s+/)[0] ?? "Sam",
          "booking link": bookingLinkOf(settings),
        };
    const filled = fillText(input.words, { ...values, "business name": business });
    const text = wrapText(business, filled.text);
    const segments = textSegments(text).segments;
    return { text, segments, tooLong: segments > TEXT_MAX_SEGMENTS, missing: filled.missing };
  },
});

// --- Settings -----------------------------------------------------------------------------------

const settingsOutput = z.object({
  sendOnOwn: z.boolean().describe("Follow-up texts go when due; off, each waits for a person"),
  weekLimit: z
    .number()
    .int()
    .describe("The most texts a week one person gets from follow-ups and campaigns"),
  termsCount: z.boolean().describe("Accepted terms count as a yes to offers by text"),
  termsLine: z.string().describe("The line in the business's terms that says so"),
});

export const followUpSettingsGet = defineOperation({
  name: "followUp.settings.get",
  description:
    "How follow-ups and campaigns send: whether follow-up texts go by themselves, the most " +
    "texts a week one person gets from follow-ups and campaigns together (also at most one a " +
    "day), and whether accepted terms count as a yes to offers by text. Read-only.",
  input: z.object({}).strict(),
  output: settingsOutput,
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    return loadFollowUpSettings(ctx.db);
  },
});

export const followUpSettingsUpdate = defineOperation({
  name: "followUp.settings.update",
  description:
    "Changes how follow-ups and campaigns send: sendOnOwn (follow-up texts go when due, with " +
    "nobody pressing Send), weekLimit (1, 2 or 3 texts a week to one person, never more) and " +
    "termsCount (accepted terms count as a yes to offers by text: get legal advice first; a no " +
    "or a STOP always beats the terms; it needs termsLine, the line in the terms that says " +
    "so). Only what you pass changes. Admins only, and only a " +
    "person can call it.",
  input: z
    .object({
      sendOnOwn: z.boolean().optional(),
      weekLimit: z.number().int().min(1).max(OUTREACH_WEEK_MAX).optional(),
      termsCount: z.boolean().optional(),
      termsLine: z
        .string()
        .trim()
        .max(500)
        .optional()
        .describe("The line in the terms: kept as the words of every yes that comes from them"),
    })
    .strict(),
  output: settingsOutput,
  permission: "settings:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    if (Object.values(input).every((v) => v === undefined)) {
      throw new ValidationError("Pass what to change");
    }
    const previous = await loadFollowUpSettings(ctx.db);
    const next = followUpSettingsSchema.parse({
      sendOnOwn: input.sendOnOwn ?? previous.sendOnOwn,
      weekLimit: input.weekLimit ?? previous.weekLimit,
      termsCount: input.termsCount ?? previous.termsCount,
      termsLine: input.termsLine ?? previous.termsLine,
    });
    if (next.termsCount && !next.termsLine) {
      throw new ValidationError("Write the line in your terms that says so", {
        field: "termsLine",
      });
    }
    const value = JSON.stringify(next);
    ctx.write(
      ctx.db
        .insertInto("core_settings")
        .values({ key: FOLLOW_UP_SETTING, value, updated_at: ctx.now, updated_by: ctx.user.id })
        .onConflict((oc) =>
          oc.column("key").doUpdateSet({ value, updated_at: ctx.now, updated_by: ctx.user.id }),
        ),
    );
    ctx.recordChange({
      object: "settings",
      id: FOLLOW_UP_SETTING,
      action: "update",
      before: previous,
      after: next,
    });
    return next;
  },
});

export const followUpOperations = [
  followUpPlanGet,
  followUpPlanSave,
  followUpStart,
  followUpStop,
  followUpList,
  followUpForGroups,
  followUpSkip,
  followUpStopGroup,
  followUpSend,
  followUpPreview,
  followUpSettingsGet,
  followUpSettingsUpdate,
];
