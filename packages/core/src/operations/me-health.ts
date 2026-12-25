// Your health (stage 177, ADR 2372): what a signed-in customer, or a parent for their child, is
// asked for before they can train, and what came of it.
//
//   me.health             what each of your people's health answers wait for, and what staff said
//   me.health.send        a doctor's letter, or how they are in your own words
//   me.health.letterForm  a page to take to the doctor, filled in with their name
//
// A child's own account is told that a parent answers for them and nothing more. Nothing here names
// an answer: those are in me.agreements.get, for whoever gave them.
import { sql } from "kysely";
import { z } from "zod";
import { healthReaders } from "../agreements/accept.ts";
import { businessName } from "../agreements/copy.ts";
import { isMinor, personFacts } from "../agreements/due.ts";
import { ConflictError, NotFoundError, OperationError, ValidationError } from "../errors.ts";
import { type HealthCheckRow, isHolding, onlyOf, wantsOf } from "../health/checks.ts";
import { HEALTH_LETTER } from "../health/people.ts";
import { loadHealthSettings } from "../health/settings.ts";
import { newId } from "../ids.ts";
import { notifyStatements } from "../notifications/send.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { actsFor, memberFile, memberFileGuard } from "../photos/store.ts";
import { jsonList } from "../records/common.ts";
import { dependantFirstNames } from "../visibility/index.ts";
import { limitChoices } from "./person-hold.ts";

const CUSTOMER = {
  audiences: ["customer"] as const,
  actors: ["human"] as const,
  hostInternal: true,
  mcp: { expose: false },
};
/** The most that may be sent for one check between two things staff say about it. */
const SENT_AT_MOST = 10;

const customerOf = (ctx: HandlerContext) => {
  if (ctx.principal.kind !== "customer") {
    throw new OperationError("internal", `${ctx.operation} is for a customer's call`);
  }
  return ctx.principal;
};

const checkOut = z.object({
  id: z.string(),
  source: z.enum(["form", "hurt"]).describe("Their health form, or something that happened here"),
  wants: z
    .enum(["letter", "words", "staff", "days"])
    .nullable()
    .describe(
      "letter: a doctor's letter; words: how they are now; staff: wait, we are reading it; days: " +
        "time off; null: nothing, they are OK to train",
    ),
  held: z.boolean().describe("They can't book what it holds now"),
  things: z.array(z.string()).describe("What it holds, by name; empty: everything"),
  asked: z.string().nullable().describe("What staff asked for, in their words"),
  sentAt: z.string().nullable().describe("When the last thing was sent that staff have not read"),
  until: z.string().nullable().describe("Time off: when it is over"),
  goodUntil: z.string().nullable().describe("OK to train until then; we remind you before"),
  coachLine: z.string().nullable().describe("What other staff are told, and only that"),
  canSend: z.boolean(),
  sent: z
    .array(
      z.object({
        id: z.string(),
        fileId: z.string().nullable(),
        type: z.enum(["image/jpeg", "application/pdf"]).nullable(),
        words: z.string().nullable(),
        sentAt: z.string(),
      }),
    )
    .describe("What you sent, the newest first"),
});

export const meHealth = defineOperation({
  name: "me.health",
  description:
    "Your health, as a signed-in customer, and each child's linked to you: what staff need before " +
    "they can train (a doctor's letter, how they are now, or only time), what was sent, who reads " +
    "it, and once it is read, until when they are OK to train and the one line other staff see. Also " +
    "whether a first payment waits until they can train. Read-only.",
  input: z.object({}),
  output: z.object({
    on: z.boolean(),
    readers: z.array(z.string()).describe("First names of the staff who read answers and letters"),
    letterWords: z.string().describe("What a doctor's letter should say"),
    people: z.array(
      z.object({
        personId: z.string(),
        firstName: z.string().nullable().describe("A child's; null for yourself"),
        parentAnswers: z.boolean().describe("Yours, and a parent or guardian answers for you"),
        paymentWaits: z.boolean().describe("The first payment starts when they can train"),
        checks: z.array(checkOut),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  ...CUSTOMER,
  redactResult: ["people"],
  async handler(_input, ctx) {
    const me = customerOf(ctx);
    const settings = await loadHealthSettings(ctx.db);
    const empty = { on: settings.on, readers: [], letterWords: settings.letterWords, people: [] };
    if (!settings.on) return empty;
    const [family, first] = await Promise.all([ctx.records.family(), dependantFirstNames(ctx)]);
    const ids = [me.personId, ...family.dependants.map((d) => d.personId)];
    const [rows, waits, choices, self, readers] = await Promise.all([
      ctx.db
        .selectFrom("core_health_check")
        .selectAll()
        .where("person_id", "in", jsonList(ids))
        .orderBy("opened_at", "desc")
        .orderBy("id")
        .execute(),
      ctx.db
        .selectFrom("core_health_wait as w")
        .innerJoin("core_subscription as s", "s.id", "w.subscription_id")
        .select("s.holder_person_id")
        .where("w.state", "=", "waiting")
        .where("s.holder_person_id", "in", jsonList(ids))
        .execute(),
      limitChoices(ctx),
      personFacts(ctx.db, me.personId, ctx.now),
      readerNames(ctx),
    ]);
    const sent = rows.length
      ? await ctx.db
          .selectFrom("core_health_sent as s")
          .leftJoin("core_member_file as f", "f.id", "s.file_id")
          .select([
            "s.id",
            "s.check_id",
            "s.file_id",
            "s.words",
            "s.sent_at",
            "s.sent_by",
            "f.type",
          ])
          .where("s.check_id", "in", jsonList(rows.map((r) => r.id)))
          .orderBy("s.sent_at", "desc")
          .orderBy("s.id", "desc")
          .execute()
      : [];
    const titles = new Map(
      choices.flatMap((c) => c.items.map((i) => [`${c.object}|${i.id}`, i.title] as const)),
    );
    const minor = isMinor(self);
    return {
      ...empty,
      readers,
      people: ids.map((personId) => {
        const mine = personId === me.personId;
        const own = mine && minor ? [] : rows.filter((r) => r.person_id === personId);
        return {
          personId,
          firstName: mine ? null : (first.get(personId) ?? null),
          parentAnswers: mine && minor && rows.some((r) => r.person_id === personId),
          paymentWaits: waits.some((w) => w.holder_person_id === personId),
          checks: own
            // Time off that is over, and an answer read with nothing to say about it, are done.
            .filter((r) => r.waiting_since || isHolding(r, ctx.now) || r.good_until || r.coach_line)
            .map((r) => {
              const held = isHolding(r, ctx.now);
              // Another parent's letter and words are theirs: this one hears only that it was sent.
              const theirs = sent.filter(
                (s) => s.check_id === r.id && (mine || s.sent_by === me.customerId),
              );
              return {
                id: r.id,
                source: r.source,
                wants: held || r.waiting_since ? wantsOf(r) : null,
                held,
                things: onlyOf(r).flatMap((t) => titles.get(`${t.object}|${t.id}`) ?? []),
                asked: r.asked,
                sentAt:
                  r.waiting_since && sent.some((s) => s.check_id === r.id) ? r.waiting_since : null,
                until: held && !r.waiting_since ? r.ends_at : null,
                goodUntil: held ? null : r.good_until,
                coachLine: held ? null : r.coach_line,
                canSend: maySend(r, ctx.now),
                sent: theirs.map((s) => ({
                  id: s.id,
                  fileId: s.type ? s.file_id : null,
                  type: s.type ?? null,
                  words: s.words,
                  sentAt: s.sent_at,
                })),
              };
            }),
        };
      }),
    };
  },
});

/** Something may be sent for it: it asks for a letter or words, or its date is coming. */
const maySend = (row: HealthCheckRow, now: string) =>
  row.need !== "days" && (isHolding(row, now) || row.good_until !== null);

async function readerNames(ctx: HandlerContext): Promise<string[]> {
  const ids = await healthReaders(ctx.db);
  if (!ids.length) return [];
  const rows = await ctx.db
    .selectFrom("core_user")
    .select("name")
    .where("id", "in", ids)
    .orderBy("name")
    .limit(20)
    .execute();
  return [...new Set(rows.flatMap((r) => r.name.trim().split(/\s+/)[0] || []))];
}

/** A check the caller answers for: their own once grown up, or a child's. Anything else: not found. */
async function mineToAnswer(ctx: HandlerContext, id: string): Promise<HealthCheckRow> {
  const me = customerOf(ctx);
  const row = await ctx.db
    .selectFrom("core_health_check")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst();
  if (
    !row?.person_id ||
    !(await loadHealthSettings(ctx.db)).on ||
    !(await actsFor(ctx, row.person_id))
  ) {
    throw new NotFoundError("health check", id);
  }
  if (row.person_id === me.personId && isMinor(await personFacts(ctx.db, row.person_id, ctx.now))) {
    throw new ConflictError("Ask your parent or guardian to send this for you.", {
      rule: "guardian",
    });
  }
  return row;
}

export const meHealthSend = defineOperation({
  name: "me.health.send",
  description:
    "Send what staff need before you, or a child linked to you, can train: a doctor's letter (the " +
    "id of a private file just added with photo.upload, a photo or a PDF), or how you are now in " +
    "your own words. Only the staff who read health answers see it. Once sent, a letter stays. " +
    "Bookings open when they have read it.",
  input: z
    .object({
      checkId: z.string().min(1).max(64).describe("Which one, from me.health (hck_…)"),
      file: z.string().startsWith("mfl_").max(64).optional().describe("The letter (mfl_…)"),
      words: z.string().trim().min(1).max(1000).optional(),
    })
    .strict(),
  output: z.object({ id: z.string(), sentAt: z.string() }),
  permission: "records:write",
  risk: "write",
  ...CUSTOMER,
  redact: ["words"],
  auditSummary: (output, input) => ({ checkId: input.checkId, sentId: output.id }),
  async handler(input, ctx) {
    const me = customerOf(ctx);
    const row = await mineToAnswer(ctx, input.checkId);
    if (!maySend(row, ctx.now)) {
      throw new ConflictError("Nothing is needed for this one.", { rule: "health_nothing_needed" });
    }
    const letter = row.need === "letter";
    if (letter && !input.file) {
      throw new ValidationError("Add your doctor's letter", { field: "file" });
    }
    if (!input.file && !input.words) {
      throw new ValidationError("Tell us how you are", { field: "words" });
    }
    const since = row.decided_at ?? row.opened_at;
    const sent = await ctx.db
      .selectFrom("core_health_sent")
      .select((eb) => eb.fn.countAll<number>().as("n"))
      .where("check_id", "=", row.id)
      .where("sent_at", ">=", since)
      .executeTakeFirst();
    if (Number(sent?.n ?? 0) >= SENT_AT_MOST) {
      throw new ValidationError("You've sent a lot for this one. We'll read what we have.", {
        rule: "health_sent_enough",
      });
    }
    const id = newId("healthSent");
    if (input.file) {
      const file = await memberFile(ctx.db, input.file);
      const waiting = sql<boolean>`id = ${input.file} AND use = 'private' AND attached_at IS NULL
        AND customer_id = ${me.customerId} AND person_id = ${row.person_id}`;
      if (
        !file ||
        file.use !== "private" ||
        file.attached_at ||
        file.customer_id !== me.customerId ||
        file.person_id !== row.person_id
      ) {
        throw new ValidationError("Your letter wasn't added. Send it again.", {
          field: "file",
          rule: "file_not_found",
        });
      }
      ctx.write(
        memberFileGuard(
          ctx.db,
          "attach",
          sql`(SELECT count(*) = 1 FROM core_member_file WHERE ${waiting})`,
        ),
        ctx.db
          .updateTable("core_member_file")
          .set({
            object_type: HEALTH_LETTER,
            record_id: id,
            field: "letter",
            attached_at: ctx.now,
          })
          .where(waiting),
      );
    }
    ctx.write(
      ctx.db.insertInto("core_health_sent").values({
        id,
        check_id: row.id,
        file_id: input.file ?? null,
        words: input.words ?? null,
        sent_at: ctx.now,
        sent_by: me.customerId,
      }),
      // The first thing not yet read keeps its place in the line.
      ctx.db
        .updateTable("core_health_check")
        .set((eb) => ({
          waiting_since: eb.fn.coalesce("waiting_since", eb.val(ctx.now)),
          rev: eb("rev", "+", 1),
        }))
        .where("id", "=", row.id),
    );
    if (!row.waiting_since) {
      const plan = await notifyStatements(
        ctx.db,
        {
          to: (await healthReaders(ctx.db)).map((userId) => ({ userId })),
          type: "system.message",
          // Names nobody and says nothing of it, as a health form's own notice (ADR 0643).
          title: "A health form needs reading",
          body: "Someone can't train until it's read. Open Today to read it.",
          dedupeKey: `health:${row.id}:${row.rev}`,
          humanOnly: true,
          source: { actor: "system" },
        },
        ctx.now,
      );
      ctx.write(...plan.statements);
    }
    return { id, sentAt: ctx.now };
  },
});

export const meHealthLetterForm = defineOperation({
  name: "me.health.letterForm",
  description:
    "What to take to the doctor: a page with your name (or your child's), the business's, what the " +
    "letter should say, and boxes for the doctor to fill in. It says nothing of what was " +
    "answered. The host draws it as a PDF " +
    "(`/api/v1/health/letter-form/<check>.pdf`). Read-only.",
  input: z.object({ checkId: z.string().min(1).max(64) }).strict(),
  output: z.object({
    filename: z.string(),
    form: z.object({ business: z.string(), name: z.string(), says: z.string() }),
  }),
  permission: "records:read",
  risk: "read",
  ...CUSTOMER,
  redactResult: ["form"],
  async handler(input, ctx) {
    const row = await mineToAnswer(ctx, input.checkId);
    const [business, settings, person] = await Promise.all([
      businessName(ctx.db),
      loadHealthSettings(ctx.db),
      ctx.db
        .selectFrom("core_person")
        .select("display_name")
        .where("id", "=", row.person_id as string)
        .executeTakeFirst(),
    ]);
    return {
      filename: "for-your-doctor.pdf",
      form: {
        business: business.name,
        name: person?.display_name ?? "",
        says: settings.letterWords,
      },
    };
  },
});

export const meHealthOperations = [meHealth, meHealthSend, meHealthLetterForm] as const;
