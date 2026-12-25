// Health answers that hold (stage 177, ADRs 2370 to 2374): what staff and the host do.
//
//   health.settings.get    staff              on or off, and how long things are good for and kept
//   health.settings.set    a human admin      change it; turning it on says a lawyer has looked
//   health.questions.get   staff              each health form's questions, and what a yes does
//   health.questions.set   a human admin      what a yes on one question does, and what it holds
//   health.waiting         agreements:health  what waits to be read, the oldest first
//   health.check.list      agreements:health  one person's, open and settled
//   health.check.get       agreements:health  one in full: the answers, the letters, what was said
//   health.decide          agreements:health  OK to train, OK with limits, or ask for more
//   health.hurt.start      people:hold        somebody was hurt here: wait for a letter or a form
//   health.opened          a human admin      who opened answers and letters lately
//   health.sweep           the host's cron    reminders, and what has waited more than a day
//   health.paymentSweep    the host's cron    first payments that waited (subscriptions/health-wait.ts)
//   health.purgeKept       the host's cron    what is past the day it was kept to
//
// Health information: a person only, never an AI, MCP, an automation or pack code; every read is
// audited, naming ids and nothing of what was read. What the person does is in me-health.ts.
import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { z } from "zod";
import { healthReaders } from "../agreements/accept.ts";
import { isMinor, peopleFacts, personFacts } from "../agreements/due.ts";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import {
  type HealthCheckRow,
  type HeldThing,
  isHolding,
  loadHealthHolds,
  onlyOf,
  wantsOf,
} from "../health/checks.ts";
import { addMonths } from "../health/dates.ts";
import { queueHealthMail } from "../health/mail.ts";
import { healthPurgeDue, PURGE_HEALTH_MAX, queuePurgeHealth } from "../health/people.ts";
import { READY_QUESTIONS } from "../health/ready.ts";
import { HEALTH_SETTING, healthSettingsSchema, loadHealthSettings } from "../health/settings.ts";
import { HEALTH_DOES } from "../health/types.ts";
import { newId } from "../ids.ts";
import { notifyStatements } from "../notifications/send.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";
import { loadTimezone } from "../settings.ts";
import { startWaitingFor, sweepHealthWaits } from "../subscriptions/health-wait.ts";
import { localDateStart, parseLocalDate } from "../time/local.ts";
import { readAnswers } from "./agreement-acceptance.ts";
import { limitChoices } from "./person-hold.ts";

const DAY = 86_400_000;
const checkId = z.string().min(1).max(64).describe("The health check (hck_…)");
const personId = z.string().min(1).max(64).describe("The person (per_…)");
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "A date, YYYY-MM-DD");
const HUMAN = { actors: ["human"] as const, mcp: { expose: false } };
const HEALTH = "agreements:health" as const;

const thing = z.object({ object: z.string().min(1).max(80), id: z.string().min(1).max(64) });
const namedThing = thing.extend({ title: z.string() });

/** The moment a day begins in the business's time; it must be later than today. */
async function dayStart(ctx: HandlerContext, on: string, field: string): Promise<string> {
  const date = parseLocalDate(on);
  if (!date) throw new ValidationError("That is not a date", { field });
  const { timezone } = await loadTimezone(ctx.db);
  const at = new Date(localDateStart(date, timezone)).toISOString();
  if (at <= ctx.now) {
    throw new ValidationError("Pick a day after today", { field, rule: "until_past" });
  }
  return at;
}

// --- Settings ------------------------------------------------------------------------------------

const settingsOut = healthSettingsSchema.required().extend({
  readers: z
    .array(z.object({ id: z.string(), name: z.string(), admin: z.boolean() }))
    .describe("Who reads answers and letters: every admin, and those given agreements:health"),
});

async function settingsNow(ctx: HandlerContext) {
  const ids = await healthReaders(ctx.db);
  const users = ids.length
    ? await ctx.db
        .selectFrom("core_user")
        .select(["id", "name", "role"])
        .where("id", "in", ids)
        .orderBy("name")
        .execute()
    : [];
  return {
    ...(await loadHealthSettings(ctx.db)),
    readers: users.map((u) => ({ id: u.id, name: u.name, admin: u.role === "admin" })),
  };
}

export const healthSettingsGet = defineOperation({
  name: "health.settings.get",
  description:
    "Whether a yes on a health form can hold bookings and the door, how long a doctor's letter is " +
    "good for, what the letter should say, how long answers and letters are kept after someone is " +
    "erased, and who on the staff reads them. No answer is here. Read-only.",
  input: z.object({}),
  output: settingsOut,
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    return settingsNow(ctx);
  },
});

export const healthSettingsSet = defineOperation({
  name: "health.settings.set",
  description:
    "Change the health settings; what is left out stays. Turning it on needs `lawyerLooked`: what " +
    "a business may turn someone away for, what it must offer instead and how long answers are " +
    "kept is the law's to say. Turned off, nobody is held by a health answer. How long things are " +
    "kept applies to whoever is erased from now on. Admins only, and only a human can call it.",
  input: healthSettingsSchema
    .partial()
    .extend({ lawyerLooked: z.boolean().optional().describe("A lawyer has looked at it") })
    .strict(),
  output: settingsOut,
  permission: "settings:manage",
  risk: "write",
  ...HUMAN,
  async handler(input, ctx) {
    const { lawyerLooked, ...changed } = input;
    const before = await loadHealthSettings(ctx.db);
    if (changed.on && !before.on && !lawyerLooked) {
      throw new ValidationError("Have a lawyer look before you turn this on, and say they have.", {
        field: "lawyerLooked",
        rule: "health_lawyer",
      });
    }
    const after = healthSettingsSchema.parse({
      ...before,
      ...Object.fromEntries(Object.entries(changed).filter(([, v]) => v !== undefined)),
    });
    const value = JSON.stringify(after);
    ctx.write(
      ctx.db
        .insertInto("core_settings")
        .values({ key: HEALTH_SETTING, value, updated_at: ctx.now, updated_by: ctx.user.id })
        .onConflict((oc) =>
          oc.column("key").doUpdateSet({ value, updated_at: ctx.now, updated_by: ctx.user.id }),
        ),
    );
    ctx.recordChange({ object: "settings", id: HEALTH_SETTING, action: "update", before, after });
    return { ...(await settingsNow(ctx)), ...after };
  },
});

const choicesOut = z.array(
  z.object({
    object: z.string(),
    label: z.string(),
    items: z.array(z.object({ id: z.string(), title: z.string() })),
  }),
);

export const healthQuestionsGet = defineOperation({
  name: "health.questions.get",
  description:
    "Each health form's questions with what a yes does: `tell` (staff who read answers are told, " +
    "nothing is held), `read` (held until they have read it), `letter` (held until they have read " +
    "a doctor's letter) or `days` (held for that many days); and what it holds: everything, the " +
    "door too, or only the things named. With what there is to choose from, and questions to " +
    "start from. No customer is here. Read-only.",
  input: z.object({}),
  output: z.object({
    forms: z.array(
      z.object({
        documentId: z.string(),
        title: z.string(),
        live: z.boolean(),
        askAgainMonths: z.number().nullable().describe("Asked again every this many months"),
        questions: z.array(
          z.object({
            key: z.string(),
            text: z.string(),
            does: z.enum(HEALTH_DOES),
            days: z.number().nullable(),
            only: z.array(namedThing).describe("What it holds; empty: everything"),
          }),
        ),
      }),
    ),
    choices: choicesOut.describe("What a question can hold, when not everything"),
    ready: z.array(
      z.object({
        key: z.string(),
        text: z.string(),
        childText: z.string(),
        noteOnYes: z.boolean(),
        does: z.enum(HEALTH_DOES).describe("What we suggest a yes does"),
        days: z.number().nullable(),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    const [documents, rules, choices] = await Promise.all([
      healthForms(ctx),
      ctx.db.selectFrom("core_health_question").selectAll().execute(),
      limitChoices(ctx),
    ]);
    const titled = titlesIn(choices);
    return {
      forms: documents.map((form) => ({
        documentId: form.id,
        title: form.title,
        live: form.live,
        askAgainMonths: form.askAgainMonths,
        questions: form.questions.map((q) => {
          const rule = rules.find((r) => r.document_id === form.id && r.question_key === q.key);
          return {
            key: q.key,
            text: q.text,
            does: rule?.does ?? ("tell" as const),
            days: rule?.days == null ? null : Number(rule.days),
            only: titled(rule ? jsonColumn<HeldThing[]>(rule.only_records) : []),
          };
        }),
      })),
      choices,
      ready: READY_QUESTIONS.map(({ suggests, ...q }) => ({
        ...q,
        does: suggests.does,
        days: suggests.days ?? null,
      })),
    };
  },
});

/** Each health form not retired, with the questions being asked (the draft's, when never live). */
async function healthForms(ctx: HandlerContext) {
  const { rows } = await sql<{
    id: string;
    title: string;
    questions: unknown;
    live: boolean;
    months: number | null;
  }>`SELECT d.id, coalesce(v.title, d.draft_title) AS title,
      coalesce(v.questions, d.draft_questions) AS questions, v.id IS NOT NULL AS live,
      v.ask_again_months AS months
    FROM core_agreement_document d
    LEFT JOIN LATERAL (SELECT * FROM core_agreement_version n
      WHERE n.document_id = d.id AND n.effective_from <= ${ctx.now}
      ORDER BY n.number DESC LIMIT 1) v ON true
    WHERE d.kind = 'health' AND d.state <> 'retired'
    ORDER BY d.created_at, d.id`.execute(ctx.db);
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    live: Boolean(r.live),
    askAgainMonths: r.months === null ? null : Number(r.months),
    questions: (r.questions ? jsonColumn(r.questions as string) : []) as {
      key: string;
      text: string;
    }[],
  }));
}

/** Names for things, from what there is to choose; one that is gone is left out. */
function titlesIn(choices: Awaited<ReturnType<typeof limitChoices>>) {
  const titles = new Map(
    choices.flatMap((c) => c.items.map((i) => [`${c.object}|${i.id}`, i.title] as const)),
  );
  return (things: readonly HeldThing[]) =>
    things.flatMap((t) => {
      const title = titles.get(`${t.object}|${t.id}`);
      return title === undefined ? [] : [{ object: t.object, id: t.id, title }];
    });
}

/** Refuses a thing that is not one a business can limit someone to. */
async function assertThings(ctx: HandlerContext, only: readonly HeldThing[]): Promise<void> {
  if (!only.length) return;
  const known = titlesIn(await limitChoices(ctx))(only);
  if (known.length !== only.length) {
    throw new ValidationError("One of these is not here any more. Look at the list again.", {
      field: "only",
      rule: "health_thing",
    });
  }
}

const daysOff = z.number().int().min(1).max(365);

export const healthQuestionsSet = defineOperation({
  name: "health.questions.set",
  description:
    "Set what a yes on one health question does, and what it holds: everything (bookings and the " +
    "door), or only the kinds of class, one to one or room named in `only`. It counts for answers " +
    "given from now on: an old answer never starts holding someone, and a hold already on stays " +
    "until staff read it. Admins only, and only a human can call it.",
  input: z.object({
    documentId: z.string().min(1).max(64).describe("The health form (agd_…)"),
    key: z.string().min(1).max(80).describe("The question's key"),
    does: z.enum(HEALTH_DOES),
    days: daysOff.optional().describe("With `days`: how many days off"),
    only: z.array(thing).max(100).default([]).describe("What it holds; empty: everything"),
  }),
  output: z.object({ documentId: z.string(), key: z.string(), does: z.enum(HEALTH_DOES) }),
  permission: "settings:manage",
  risk: "write",
  ...HUMAN,
  async handler(input, ctx) {
    const form = (await healthForms(ctx)).find((f) => f.id === input.documentId);
    if (!form?.questions.some((q) => q.key === input.key)) {
      throw new NotFoundError("health question", input.key);
    }
    if ((input.does === "days") !== (input.days !== undefined)) {
      throw new ValidationError("Say how many days off", { field: "days" });
    }
    await assertThings(ctx, input.only);
    const row = {
      does: input.does,
      days: input.days ?? null,
      only_records: JSON.stringify(input.does === "tell" ? [] : input.only),
      updated_at: ctx.now,
      updated_by: ctx.user.id,
    };
    ctx.write(
      ctx.db
        .insertInto("core_health_question")
        .values({ document_id: input.documentId, question_key: input.key, ...row })
        .onConflict((oc) => oc.columns(["document_id", "question_key"]).doUpdateSet(row)),
    );
    ctx.recordChange({
      object: "settings",
      id: `${HEALTH_SETTING}:${input.documentId}:${input.key}`,
      action: "update",
      after: { does: input.does, days: input.days ?? null, only: input.only },
    });
    return { documentId: input.documentId, key: input.key, does: input.does };
  },
});

// --- What waits, and what was said ---------------------------------------------------------------

const WHAT = ["letter", "words", "answers"] as const;

const itemOut = z.object({
  id: z.string(),
  personId: z.string(),
  name: z.string(),
  what: z.enum(WHAT).describe("What there is to read: a letter, their own words, or the form"),
  source: z.enum(["form", "hurt"]),
  since: z.string().nullable().describe("Since when it has waited; null: nothing to read yet"),
  held: z.boolean().describe("They can't book (what it holds) until it is read"),
  everything: z.boolean().describe("It holds everything, the door too"),
});

/** Checks as a list shows them: whose, and what there is to read, never what it says. */
async function listed(ctx: HandlerContext, rows: HealthCheckRow[]) {
  if (!rows.length) return [];
  const { on } = await loadHealthSettings(ctx.db);
  const names = await namesOf(
    ctx,
    rows.map((r) => r.person_id as string),
  );
  const { rows: sent } = await sql<{ id: string; letter: boolean }>`
    SELECT DISTINCT ON (s.check_id) s.check_id AS id, s.file_id IS NOT NULL AS letter
    FROM core_health_sent s JOIN core_health_check c ON c.id = s.check_id
    WHERE s.check_id IN ${jsonList(rows.map((r) => r.id))}
      AND s.sent_at >= coalesce(c.decided_at, c.opened_at)
    ORDER BY s.check_id, s.sent_at DESC, s.id DESC`.execute(ctx.db);
  const latest = new Map(sent.map((s) => [s.id, s.letter]));
  return rows.flatMap((row) => {
    const name = names.get(row.person_id as string);
    if (name === undefined) return [];
    const letter = latest.get(row.id);
    return [
      {
        id: row.id,
        personId: row.person_id as string,
        name,
        what: (letter === undefined
          ? "answers"
          : letter
            ? "letter"
            : "words") as (typeof WHAT)[number],
        source: row.source,
        since: row.waiting_since,
        held: on && isHolding(row, ctx.now),
        everything: onlyOf(row).length === 0,
      },
    ];
  });
}

async function namesOf(ctx: HandlerContext, ids: string[]): Promise<Map<string, string>> {
  const facts = await peopleFacts(ctx.db, ids, ctx.now);
  const live = ids.filter((id) => facts.get(id)?.exists && !facts.get(id)?.inTrash);
  if (!live.length) return new Map();
  const rows = await ctx.db
    .selectFrom("core_person")
    .select(["id", "display_name"])
    .where("id", "in", jsonList(live))
    .execute();
  return new Map(rows.map((r) => [r.id, r.display_name]));
}

export const healthWaiting = defineOperation({
  name: "health.waiting",
  description:
    "Health forms and doctors' letters waiting to be read, the one that has waited longest first " +
    "(at most 100): whose, what there is to read, since when, and whether they can't book until " +
    "it is. Nothing of what they say. A person on the staff with agreements:health only; every " +
    "read is audited. Read-only.",
  input: z.object({}),
  output: z.object({ items: z.array(itemOut), on: z.boolean() }),
  permission: HEALTH,
  risk: "read",
  ...HUMAN,
  auditReads: true,
  auditSummary: (output) => ({ count: output.items.length }),
  redactResult: ["items"],
  async handler(_input, ctx) {
    const { on } = await loadHealthSettings(ctx.db);
    if (!on) return { items: [], on };
    const rows = await ctx.db
      .selectFrom("core_health_check")
      .selectAll()
      .where("waiting_since", "is not", null)
      .where("person_id", "is not", null)
      .orderBy("waiting_since")
      .orderBy("id")
      .limit(100)
      .execute();
    return { items: await listed(ctx, rows), on };
  },
});

export const healthCheckList = defineOperation({
  name: "health.check.list",
  description:
    "One person's health checks, those waiting first, then the newest: what each waits for or " +
    "that it is settled, and until when. Nothing of the answers. A person on the staff with " +
    "agreements:health only; every read is audited. Read-only.",
  input: z.object({ personId }),
  output: z.object({
    items: z.array(
      itemOut.extend({
        state: z.enum(["open", "ok"]),
        wants: z.enum(["letter", "words", "staff", "days"]).nullable(),
        goodUntil: z.string().nullable(),
        until: z.string().nullable().describe("Days off: when they are over"),
        coachLine: z.string().nullable(),
      }),
    ),
    on: z.boolean(),
  }),
  permission: HEALTH,
  risk: "read",
  ...HUMAN,
  auditReads: true,
  auditSummary: (output, input) => ({ personId: input.personId, count: output.items.length }),
  redactResult: ["items"],
  async handler(input, ctx) {
    await requirePerson(ctx, input.personId);
    const rows = await ctx.db
      .selectFrom("core_health_check")
      .selectAll()
      .where("person_id", "=", input.personId)
      .orderBy(sql`waiting_since NULLS LAST`)
      .orderBy("opened_at", "desc")
      .limit(50)
      .execute();
    const items = await listed(ctx, rows);
    return {
      on: (await loadHealthSettings(ctx.db)).on,
      items: items.map((item) => {
        const row = rows.find((r) => r.id === item.id) as HealthCheckRow;
        return {
          ...item,
          state: row.state,
          wants: row.waiting_since || isHolding(row, ctx.now) ? wantsOf(row) : null,
          goodUntil: row.good_until,
          until: row.ends_at,
          coachLine: row.coach_line,
        };
      }),
    };
  },
});

/** A live Person staff may see, or not found. */
async function requirePerson(ctx: HandlerContext, id: string): Promise<void> {
  await ctx.records.get("person", id);
}

async function loadCheck(ctx: HandlerContext, id: string): Promise<HealthCheckRow> {
  const row = await ctx.db
    .selectFrom("core_health_check")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row?.person_id) throw new NotFoundError("health check", id);
  await requirePerson(ctx, row.person_id);
  return row;
}

export const healthCheckGet = defineOperation({
  name: "health.check.get",
  description:
    "One health check in full, for a person on the staff with agreements:health: every answer on " +
    "the form they said yes on, what they sent since (a letter opens with photo.open), what staff " +
    "have said before, and what it holds. Health information: every read is audited (whose, never " +
    "what), and no AI ever reads one. Read-only.",
  input: z.object({ id: checkId }),
  output: z.object({
    id: z.string(),
    rev: z.number().describe("Send it back with health.decide"),
    personId: z.string(),
    name: z.string(),
    child: z.boolean().describe("A parent or guardian answers for them"),
    source: z.enum(["form", "hurt"]),
    state: z.enum(["open", "ok"]),
    held: z.boolean(),
    everything: z.boolean(),
    only: z.array(namedThing),
    need: z.enum(["read", "letter", "form", "days"]),
    waitingSince: z.string().nullable(),
    openedAt: z.string(),
    openedBy: z.string().nullable(),
    until: z.string().nullable(),
    note: z.string().nullable().describe("What staff wrote when they started it"),
    form: z
      .object({
        acceptanceId: z.string(),
        acceptedAt: z.string(),
        answers: z.array(
          z.object({
            key: z.string(),
            text: z.string(),
            yes: z.boolean(),
            note: z.string().nullable(),
          }),
        ),
      })
      .nullable(),
    sent: z
      .array(
        z.object({
          id: z.string(),
          fileId: z.string().nullable().describe("The letter (mfl_…), for photo.open"),
          type: z.enum(["image/jpeg", "application/pdf"]).nullable(),
          words: z.string().nullable(),
          sentAt: z.string(),
        }),
      )
      .describe("The newest first"),
    decisions: z
      .array(
        z.object({
          what: z.enum(["ok", "limits", "more"]),
          by: z.string().nullable(),
          at: z.string(),
          goodUntil: z.string().nullable(),
          coachLine: z.string().nullable(),
          asked: z.string().nullable(),
        }),
      )
      .describe("The newest first"),
    suggestedUntil: z.string().describe("The day we suggest it is good until, YYYY-MM-DD"),
    paymentWaits: z.boolean().describe("Their first payment starts when they can train"),
  }),
  permission: HEALTH,
  risk: "read",
  ...HUMAN,
  auditReads: true,
  auditSummary: (output) => ({
    checkId: output.id,
    personId: output.personId,
    letters: output.sent.flatMap((s) => (s.fileId ? [s.fileId] : [])),
  }),
  redactResult: ["note", "form", "sent", "decisions", "only"],
  async handler(input, ctx) {
    const row = await loadCheck(ctx, input.id);
    const person = row.person_id as string;
    const [facts, names, settings, answers, sent, decisions, choices, waits] = await Promise.all([
      personFacts(ctx.db, person, ctx.now),
      namesOf(ctx, [person]),
      loadHealthSettings(ctx.db),
      row.acceptance_id ? answersOf(ctx, row.acceptance_id) : null,
      ctx.db
        .selectFrom("core_health_sent as s")
        .leftJoin("core_member_file as f", "f.id", "s.file_id")
        .select(["s.id", "s.file_id", "s.words", "s.sent_at", "f.type"])
        .where("s.check_id", "=", row.id)
        .orderBy("s.sent_at", "desc")
        .orderBy("s.id", "desc")
        .limit(50)
        .execute(),
      ctx.db
        .selectFrom("core_health_decision as d")
        .leftJoin("core_user as u", "u.id", "d.by_user")
        .select(["d.what", "d.at", "d.good_until", "d.coach_line", "d.asked", "u.name"])
        .where("d.check_id", "=", row.id)
        .orderBy("d.at", "desc")
        .orderBy("d.id", "desc")
        .limit(50)
        .execute(),
      limitChoices(ctx),
      ctx.db
        .selectFrom("core_health_wait as w")
        .innerJoin("core_subscription as s", "s.id", "w.subscription_id")
        .select("s.id")
        .where("w.state", "=", "waiting")
        .where("s.holder_person_id", "=", person)
        .executeTakeFirst(),
    ]);
    const opener = row.opened_by
      ? await ctx.db
          .selectFrom("core_user")
          .select("name")
          .where("id", "=", row.opened_by)
          .executeTakeFirst()
      : null;
    const { timezone } = await loadTimezone(ctx.db);
    return {
      id: row.id,
      rev: Number(row.rev),
      personId: person,
      name: names.get(person) ?? "",
      child: isMinor(facts),
      source: row.source,
      state: row.state,
      held: settings.on && isHolding(row, ctx.now),
      everything: onlyOf(row).length === 0,
      only: titlesIn(choices)(onlyOf(row)),
      need: row.need,
      waitingSince: row.waiting_since,
      openedAt: row.opened_at,
      openedBy: opener?.name ?? null,
      until: row.ends_at,
      note: row.note,
      form: answers,
      sent: sent.map((s) => ({
        id: s.id,
        fileId: s.type ? s.file_id : null,
        type: s.type ?? null,
        words: s.words,
        sentAt: s.sent_at,
      })),
      decisions: decisions.map((d) => ({
        what: d.what,
        by: d.name,
        at: d.at,
        goodUntil: d.good_until,
        coachLine: d.coach_line,
        asked: d.asked,
      })),
      suggestedUntil: addMonths(ctx.now, settings.letterMonths, timezone),
      paymentWaits: waits !== undefined,
    };
  },
});

/** The answers a check was read from, worded as agreement.answers.get words them; null when gone. */
async function answersOf(ctx: HandlerContext, acceptanceId: string) {
  try {
    const read = await readAnswers(ctx, acceptanceId);
    return {
      acceptanceId,
      acceptedAt: read.acceptedAt,
      answers: read.answers,
    };
  } catch (error) {
    if (error instanceof NotFoundError) return null;
    throw error;
  }
}

/** The write that settles a check, failing the batch when it moved since it was read. */
function changeCheck(
  ctx: HandlerContext,
  row: HealthCheckRow,
  set: Partial<Omit<HealthCheckRow, "id" | "rev">>,
): void {
  ctx.write(
    sql`INSERT INTO core_write_guard (kind, object_type, record_id, expected)
      SELECT 'unmoved', 'person', CAST(${row.person_id} AS text), -1
      WHERE NOT EXISTS (SELECT 1 FROM core_health_check WHERE id = ${row.id} AND rev = ${row.rev})`.compile(
      ctx.db,
    ),
    ctx.db
      .updateTable("core_health_check")
      .set({ ...set, rev: Number(row.rev) + 1 })
      .where("id", "=", row.id)
      .where("rev", "=", row.rev),
  );
}

export const healthDecide = defineOperation({
  name: "health.decide",
  description:
    "Say what comes of a health form or a letter: `ok` (they can train), `limits` (they can train, " +
    'with a line coaches and the person read, such as "No jumping until 1 May") or `more` (not ' +
    "yet: what you still need, in words the person reads). OK lifts the hold at once, starts a " +
    "first payment that waited, and tells them by email that their form was read, never what was " +
    "said. `goodUntil`: held again from that day unless it is read again; a letter's is 12 months " +
    "unless you say. A person on the staff with agreements:health only. Kept, and audited " +
    "without the words.",
  input: z.object({
    id: checkId,
    rev: z.number().int().describe("health.check.get's `rev`: refused if it changed since"),
    what: z.enum(["ok", "limits", "more"]),
    goodUntil: day
      .nullable()
      .optional()
      .describe("The day it is good until; null: no end; left out: the setting's for a letter"),
    coachLine: z
      .string()
      .trim()
      .min(1)
      .max(140)
      .optional()
      .describe("With `limits`: what coaches read beside their name. The person reads it too"),
    ask: z.string().trim().min(1).max(500).optional().describe("With `more`: what you need"),
    wants: z
      .enum(["letter", "words"])
      .optional()
      .describe("With `more`: a doctor's letter, or an answer in their own words"),
  }),
  output: z.object({
    id: z.string(),
    state: z.enum(["open", "ok"]),
    goodUntil: z.string().nullable(),
    canBook: z.boolean().describe("Nothing on their health form holds them from everything now"),
    paymentStarted: z.boolean().describe("A first payment that waited was started"),
    told: z.array(z.string()).describe("Who is emailed that it was read"),
  }),
  permission: HEALTH,
  risk: "write",
  ...HUMAN,
  redact: ["coachLine", "ask"],
  auditSummary: (output, input) => ({ checkId: output.id, what: input.what }),
  async handler(input, ctx) {
    const row = await loadCheck(ctx, input.id);
    const person = row.person_id as string;
    if (Number(row.rev) !== input.rev) {
      throw new ConflictError("This changed while you were reading it. Look at it again.", {
        rule: "health_changed",
      });
    }
    if (input.what === "limits" && !input.coachLine) {
      throw new ValidationError("Say what coaches should know", { field: "coachLine" });
    }
    if (input.what !== "limits" && input.coachLine) {
      throw new ValidationError("A line for coaches goes with limits", { field: "coachLine" });
    }
    if (input.what === "more" && !(input.ask && input.wants)) {
      throw new ValidationError("Say what you need from them", { field: "ask" });
    }
    const base = { decided_by: ctx.user.id, decided_at: ctx.now, waiting_since: null };
    let goodUntil: string | null = null;
    if (input.what === "more") {
      changeCheck(ctx, row, {
        ...base,
        state: "open",
        need: input.wants === "letter" ? "letter" : "form",
        asked: input.ask ?? null,
        ends_at: null,
        good_until: null,
        coach_line: null,
        told_at: null,
        reminded_at: null,
      });
    } else {
      const { timezone } = await loadTimezone(ctx.db);
      const on =
        input.goodUntil === undefined && row.need === "letter"
          ? addMonths(ctx.now, (await loadHealthSettings(ctx.db)).letterMonths, timezone)
          : (input.goodUntil ?? null);
      goodUntil = on ? await dayStart(ctx, on, "goodUntil") : null;
      changeCheck(ctx, row, {
        ...base,
        state: "ok",
        asked: null,
        ends_at: null,
        good_until: goodUntil,
        coach_line: input.coachLine ?? null,
        told_at: null,
        reminded_at: null,
      });
    }
    ctx.write(
      ctx.db.insertInto("core_health_decision").values({
        id: newId("healthDecision"),
        check_id: row.id,
        what: input.what,
        good_until: goodUntil,
        coach_line: input.coachLine ?? null,
        asked: input.what === "more" ? (input.ask ?? null) : null,
        by_user: ctx.user.id,
        at: ctx.now,
      }),
    );
    const told = await queueHealthMail(ctx, { id: row.id, personId: person }, "read");
    return ctx.afterCommit(async () => {
      let paymentStarted = false;
      let canBook = false;
      // Said and committed: a provider that does not answer now is asked again by the cron.
      try {
        canBook = !(await loadHealthHolds(ctx.db, [person], ctx.now)).has(person);
        if (canBook) paymentStarted = await startWaitingFor(ctx, person, ctx.now);
      } catch (error) {
        console.error("health.decide: the first payment is left to the cron", String(error));
      }
      return {
        id: row.id,
        state: input.what === "more" ? ("open" as const) : ("ok" as const),
        goodUntil,
        canBook,
        paymentStarted,
        told,
      };
    });
  },
});

export const healthHurtStart = defineOperation({
  name: "health.hurt.start",
  description:
    "Somebody was hurt or fell ill here: hold their bookings and the door, or only some things, " +
    "until staff read a doctor's `letter` or their own `words` that they are better, or for a " +
    "number of `days`. They read why under Your health, never your note. Their bookings stay; put " +
    "them on hold instead to cancel them. A person on the staff with people:hold only. Audited, " +
    "without the note.",
  input: z.object({
    personId,
    wants: z.enum(["letter", "words", "days"]),
    days: daysOff.optional(),
    only: z.array(thing).max(100).default([]).describe("What it holds; empty: everything"),
    note: z
      .string()
      .trim()
      .max(2000)
      .optional()
      .describe("What happened: for staff who read health answers only"),
    tell: z.boolean().default(true).describe("Email them that there is something to do"),
  }),
  output: z.object({ id: z.string(), until: z.string().nullable(), told: z.array(z.string()) }),
  permission: "people:hold",
  risk: "write",
  ...HUMAN,
  redact: ["note"],
  async handler(input, ctx) {
    await requirePerson(ctx, input.personId);
    if (!(await loadHealthSettings(ctx.db)).on) {
      throw new ConflictError("Turn on health holds in Settings, Health and waivers first.", {
        rule: "health_off",
      });
    }
    if ((input.wants === "days") !== (input.days !== undefined)) {
      throw new ValidationError("Say how many days off", { field: "days" });
    }
    await assertThings(ctx, input.only);
    const id = newId("healthCheck");
    const until = input.days
      ? new Date(Date.parse(ctx.now) + input.days * DAY).toISOString()
      : null;
    ctx.write(
      ctx.db.insertInto("core_health_check").values({
        id,
        person_id: input.personId,
        source: "hurt",
        need: input.wants === "words" ? "form" : input.wants,
        only_records: JSON.stringify(input.only),
        state: "open",
        opened_at: ctx.now,
        opened_by: ctx.user.id,
        note: input.note || null,
        ends_at: until,
      }),
    );
    const told = input.tell
      ? await queueHealthMail(ctx, { id, personId: input.personId }, "started")
      : [];
    return { id, until, told };
  },
});

export const healthHurtChoices = defineOperation({
  name: "health.hurt.choices",
  description:
    "What a hold for somebody hurt can be on, when it is not on everything, and whether health " +
    "holds are on here at all. No customer is named. Read-only.",
  input: z.object({}),
  output: z.object({ on: z.boolean(), choices: choicesOut }),
  permission: "people:hold",
  risk: "read",
  ...HUMAN,
  async handler(_input, ctx) {
    const { on } = await loadHealthSettings(ctx.db);
    return { on, choices: on ? await limitChoices(ctx) : [] };
  },
});

// --- Who opened what -----------------------------------------------------------------------------

export const healthOpened = defineOperation({
  name: "health.opened",
  description:
    "Who opened health answers and doctors' letters lately, the newest first (at most 50), and " +
    "who tried a letter they may not read. Names whose, never what was in it. Admins only. " +
    "Audited. Read-only.",
  input: z.object({}),
  output: z.object({
    items: z.array(
      z.object({
        at: z.string(),
        by: z.string().nullable(),
        what: z.enum(["answers", "letter", "tried"]),
        personId: z.string().nullable(),
        name: z.string().nullable(),
      }),
    ),
  }),
  permission: "audit:read",
  risk: "read",
  ...HUMAN,
  auditReads: true,
  auditSummary: (output) => ({ count: output.items.length }),
  redactResult: ["items"],
  async handler(_input, ctx) {
    const { rows } = await sql<{
      at: string;
      name: string | null;
      operation: string;
      outcome: string;
      person: string | null;
      refused: string | null;
    }>`SELECT a.at, u.name, a.operation, a.outcome,
        coalesce(CAST(a.result AS jsonb) ->> 'personId', f.person_id) AS person,
        CAST(a.result AS jsonb) #>> '{refused,0}' AS refused
      FROM core_audit a
      LEFT JOIN core_user u ON u.id = a.user_id
      LEFT JOIN core_member_file f ON f.object_type = 'health_letter' AND f.id = coalesce(
        CAST(a.result AS jsonb) #>> '{files,0}', CAST(a.result AS jsonb) #>> '{refused,0}')
      WHERE a.operation IN ('health.check.get', 'agreement.answers.get', 'photo.serve', 'photo.open')
        AND a.at > ${new Date(Date.parse(ctx.now) - 90 * DAY).toISOString()}
        AND (a.operation NOT IN ('photo.serve', 'photo.open') OR f.id IS NOT NULL)
        AND a.actor = 'human'
      ORDER BY a.at DESC, a.id DESC LIMIT 50`.execute(ctx.db);
    const names = await namesOf(
      ctx,
      rows.flatMap((r) => (r.person ? [r.person] : [])),
    );
    return {
      items: rows.map((r) => ({
        at: r.at,
        by: r.name,
        what:
          r.outcome !== "ok" || r.refused
            ? ("tried" as const)
            : r.operation === "photo.serve"
              ? ("letter" as const)
              : ("answers" as const),
        personId: r.person,
        name: r.person ? (names.get(r.person) ?? null) : null,
      })),
    };
  },
});

// --- The host's own steps ------------------------------------------------------------------------

const CRON = {
  actors: ["automation"] as const,
  // The host keeping a rule a person set: never queued under a floor.
  hostStep: true,
  mcp: { expose: false },
};

function hostOnly(ctx: HandlerContext): void {
  if (ctx.origin.surface !== "system") {
    throw new ForbiddenError("Only the host's own cron runs this");
  }
}

/** One that waits longer than this goes to the owner. */
export const WAITED_LONG_MS = DAY;
/** They are reminded this long before an OK runs out. */
export const REMIND_BEFORE_MS = 14 * DAY;

export const healthSweep = defineOperation({
  name: "health.sweep",
  description:
    "The host's minute step for health forms: tells admins of one that has waited more than a day " +
    "to be read (once, naming nobody), and emails a person two weeks before what was read runs " +
    "out. Nothing when nothing is due. The host's own cron only.",
  input: z.object({}),
  output: z.object({ told: z.number(), reminded: z.number() }),
  permission: "settings:manage",
  risk: "write",
  ...CRON,
  auditSummary: (output) => output,
  async handler(_input, ctx) {
    hostOnly(ctx);
    if (!(await loadHealthSettings(ctx.db)).on) return { told: 0, reminded: 0 };
    const late = await ctx.db
      .selectFrom("core_health_check")
      .select("id")
      .where("waiting_since", "<=", new Date(Date.parse(ctx.now) - WAITED_LONG_MS).toISOString())
      .where("told_at", "is", null)
      .where("person_id", "is not", null)
      .orderBy("waiting_since")
      .limit(100)
      .execute();
    if (late.length) {
      const plan = await notifyStatements(
        ctx.db,
        {
          to: [{ role: "admin" }],
          type: "system.message",
          title:
            late.length === 1
              ? "A health form has waited more than a day"
              : `${late.length} health forms have waited more than a day`,
          body: "Someone can't train until it's read. Open Today to see it.",
          dedupeKey: `health:late:${late[0]?.id}:${ctx.now.slice(0, 10)}`,
          humanOnly: true,
          source: { actor: "system" },
        },
        ctx.now,
      );
      ctx.write(
        ...plan.statements,
        ctx.db
          .updateTable("core_health_check")
          .set({ told_at: ctx.now })
          .where("id", "in", jsonList(late.map((l) => l.id))),
      );
    }
    const soon = await ctx.db
      .selectFrom("core_health_check")
      .select(["id", "person_id"])
      .where("state", "=", "ok")
      .where("good_until", "<=", new Date(Date.parse(ctx.now) + REMIND_BEFORE_MS).toISOString())
      .where("good_until", ">", ctx.now)
      .where("reminded_at", "is", null)
      .where("waiting_since", "is", null)
      .where("person_id", "is not", null)
      .orderBy("good_until")
      .limit(100)
      .execute();
    for (const row of soon) {
      await queueHealthMail(ctx, { id: row.id, personId: row.person_id as string }, "again");
    }
    if (soon.length) {
      ctx.write(
        ctx.db
          .updateTable("core_health_check")
          .set({ reminded_at: ctx.now })
          .where("id", "in", jsonList(soon.map((s) => s.id))),
      );
    }
    return { told: late.length, reminded: soon.length };
  },
});

/** Whether the minute step has anything to do: the cheap read before an operation runs. */
export async function healthSweepDue(db: Kysely<CoreDatabase>, now: string): Promise<boolean> {
  const { rows } = await sql<{ due: boolean }>`SELECT
    (EXISTS (SELECT 1 FROM core_health_check WHERE told_at IS NULL AND person_id IS NOT NULL
        AND waiting_since <= ${new Date(Date.parse(now) - WAITED_LONG_MS).toISOString()})
      OR EXISTS (SELECT 1 FROM core_health_check WHERE state = 'ok' AND reminded_at IS NULL
        AND person_id IS NOT NULL AND waiting_since IS NULL AND good_until > ${now}
        AND good_until <= ${new Date(Date.parse(now) + REMIND_BEFORE_MS).toISOString()}))
    AND EXISTS (SELECT 1 FROM core_settings WHERE key = ${HEALTH_SETTING}
      AND value -> 'on' = 'true'::jsonb) AS due`.execute(db);
  return Boolean(rows[0]?.due);
}

export const healthPaymentSweep = defineOperation({
  name: "health.paymentSweep",
  description:
    "The host's step for memberships whose first payment waited until their holder could train: " +
    "asks the payment provider to start those that can now, and closes those that ended. " +
    "Bounded; nothing when nothing waits. The host's own cron only.",
  input: z.object({}),
  output: z.object({ started: z.number() }),
  permission: "subscriptions:manage",
  risk: "write",
  ...CRON,
  async handler(_input, ctx) {
    hostOnly(ctx);
    return sweepHealthWaits(ctx);
  },
});

export const healthPurgeKept = defineOperation({
  name: "health.purgeKept",
  description:
    "Platform use only: delete the health answers, letters and decisions kept after an erase whose " +
    "date has come, at most a bounded number per call. The database refuses any before its date. " +
    "No input names one.",
  input: z.object({}),
  output: z.object({ purged: z.number(), more: z.boolean() }),
  permission: "records:erase",
  risk: "write",
  ...CRON,
  auditSummary: (output) => output,
  async handler(_input, ctx) {
    hostOnly(ctx);
    const due = await healthPurgeDue(ctx.db, ctx.now, PURGE_HEALTH_MAX + 1);
    const taken = due.slice(0, PURGE_HEALTH_MAX);
    if (taken.length) queuePurgeHealth(ctx, taken);
    return { purged: taken.length, more: due.length > PURGE_HEALTH_MAX };
  },
});

export const healthOperations = [
  healthSettingsGet,
  healthSettingsSet,
  healthQuestionsGet,
  healthQuestionsSet,
  healthWaiting,
  healthCheckList,
  healthCheckGet,
  healthDecide,
  healthHurtChoices,
  healthHurtStart,
  healthOpened,
  healthSweep,
  healthPaymentSweep,
  healthPurgeKept,
] as const;
