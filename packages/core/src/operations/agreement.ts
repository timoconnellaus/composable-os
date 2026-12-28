// Agreement documents (stage 44 step 1, ADRs 0640 and 0641): a business's terms, waiver, health
// questions and a parent's consent, written as a working copy and published as versions nobody can
// change.
//
//   agreement.list / get / version.get / points / publishPreview   staff (records:read): read
//   agreement.create, agreement.draft.save   staff (agreements:manage): the working copy; the
//                                            assistant may write it, through the gate as any write
//   agreement.publish, attach, detach        staff (agreements:manage), a person only
//   agreement.retire                         staff (agreements:manage), a person only, destructive
//   agreement.takeEffect                     the minute cron (system origin only)
//
// Publishing, attaching, detaching and retiring are `actors: ["human"]`: the assistant, MCP clients
// (Code Mode included), automations and extension code are refused before the gate is asked, so
// nothing of them is ever queued (decision 12: an AI drafts, never publishes). Every one of them,
// and every version the cron makes current, bumps core_agreement_rev in its own batch. Staff
// audience only: nothing here is open to customers or the public.
import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import type { SaidNumber } from "@composable-os/sdk";
import { type Kysely, sql } from "kysely";
import { z } from "zod";
import { AGREEMENT_PDF_MAX_PAGES, fitsSignedPdf } from "../agreements/copy.ts";
import {
  AGREEMENT_CHANGES,
  AGREEMENT_FOR,
  AGREEMENT_HOW,
  AGREEMENT_KINDS,
  AGREEMENT_WHO,
  agreementPoints,
  bodyHasText,
  bodySchema,
  bumpRev,
  childTickLabelSchema,
  inEffect,
  jsonText,
  type Question,
  questionsSchema,
  tickLabelSchema,
  titleSchema,
  type VersionTiming,
  versionHash,
  versionIntact,
} from "../agreements/documents.ts";
import { queueNewWaiverRule } from "../agreements/new-waiver.ts";
import { numbersChanged, statedIn, withNumbers } from "../agreements/numbers.ts";
import { numbersSaid } from "../bring/numbers.ts";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { newId } from "../ids.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";

const documentId = z.string().min(1).max(64).describe("The document's id (agd_…)");

const versionRef = z
  .object({ id: z.string(), number: z.number(), effectiveFrom: z.string() })
  .nullable();

const documentSummary = z.object({
  id: z.string(),
  kind: z.enum(AGREEMENT_KINDS),
  state: z.enum(["draft", "live", "retired"]),
  title: z.string().describe("The current version's title, or the working copy's before one"),
  current: versionRef.describe("The version in effect now"),
  scheduled: versionRef.describe(
    "A published version that takes effect later (never for a retired document: it never will)",
  ),
  agreeFrom: z.number().describe("Acceptances of versions numbered below this stop counting"),
  points: z.array(z.string()).describe("The agreement points it is attached to"),
  draftUpdatedAt: z.string(),
  retiredAt: z.string().nullable(),
  numbersChanged: z
    .array(z.object({ name: z.string(), words: z.string() }))
    .describe(
      "The business's numbers it states ({free cancel time}) that its newest version says as they " +
        "were before: it needs a new version. Empty when it is up to date",
    ),
});

const draftSchema = z.object({
  title: z.string(),
  body: z.unknown().nullable(),
  tickLabel: z.string().nullable(),
  childTickLabel: z
    .string()
    .nullable()
    .describe("The tick label for a parent or guardian agreeing for a child, {name} for the child"),
  questions: z
    .array(
      z.object({
        key: z.string(),
        text: z.string(),
        childText: z.string().optional(),
        noteOnYes: z.boolean(),
      }),
    )
    .nullable(),
  how: z.enum(AGREEMENT_HOW),
  who: z.enum(AGREEMENT_WHO),
  forWhom: z.enum(AGREEMENT_FOR),
  askAgainMonths: z.number().nullable(),
  rev: z.number().describe("Bumped by every save; publish and a careful save name it"),
  updatedAt: z.string(),
  updatedBy: z.string(),
  updatedVia: z.string().describe("The actor of the last save: human, assistant, mcp, …"),
  updatedByName: z.string().nullable().describe("The name of the staff account it was saved for"),
  hash: z
    .string()
    .describe("Hash of everything a version made from it now would hold, its numbers put in"),
});

const versionSchema = z.object({
  id: z.string(),
  documentId: z.string(),
  number: z.number(),
  title: z.string(),
  body: z.unknown(),
  tickLabel: z.string(),
  childTickLabel: draftSchema.shape.childTickLabel,
  questions: draftSchema.shape.questions,
  how: z.enum(AGREEMENT_HOW),
  who: z.enum(AGREEMENT_WHO),
  forWhom: z.enum(AGREEMENT_FOR),
  askAgainMonths: z.number().nullable(),
  change: z.enum(AGREEMENT_CHANGES),
  effectiveFrom: z.string(),
  publishedAt: z.string(),
  publishedBy: z.string(),
  hash: z.string(),
  intact: z
    .boolean()
    .describe("The hash recomputed from the stored content matches: false means tampering"),
});

const VERSION_STATUSES = ["in_effect", "replaced", "scheduled", "never_in_force"] as const;

type DocumentRow = {
  id: string;
  kind: (typeof AGREEMENT_KINDS)[number];
  state: "draft" | "live" | "retired";
  draft_title: string;
  draft_body: string | null;
  draft_tick_label: string | null;
  draft_child_tick_label: string | null;
  draft_questions: string | null;
  draft_how: (typeof AGREEMENT_HOW)[number];
  draft_who: (typeof AGREEMENT_WHO)[number];
  draft_for: (typeof AGREEMENT_FOR)[number];
  draft_ask_again_months: number | null;
  draft_rev: number;
  draft_updated_at: string;
  draft_updated_by: string;
  draft_updated_via: string;
  current_version_id: string | null;
  agree_from: number;
  created_at: string;
  created_by: string;
  retired_at: string | null;
  retired_by: string | null;
};

type VersionRow = {
  id: string;
  document_id: string;
  number: number;
  title: string;
  body: string;
  tick_label: string;
  child_tick_label: string | null;
  questions: string | null;
  how: (typeof AGREEMENT_HOW)[number];
  who: (typeof AGREEMENT_WHO)[number];
  for_whom: (typeof AGREEMENT_FOR)[number];
  ask_again_months: number | null;
  change: (typeof AGREEMENT_CHANGES)[number];
  effective_from: string;
  published_at: string;
  published_by: string;
  draft_rev: number;
  hash: string;
};

const parse = <T>(json: string | null): T | null => (json === null ? null : jsonColumn<T>(json));

async function loadDocument(ctx: HandlerContext, id: string): Promise<DocumentRow> {
  const row = await ctx.db
    .selectFrom("core_agreement_document")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row) throw new NotFoundError("agreement document", id);
  return row as DocumentRow;
}

async function versionsOf(ctx: HandlerContext, id: string): Promise<VersionRow[]> {
  return (await ctx.db
    .selectFrom("core_agreement_version")
    .selectAll()
    .where("document_id", "=", id)
    .orderBy("number")
    .execute()) as VersionRow[];
}

async function pointsOf(ctx: HandlerContext, ids: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (!ids.length) return out;
  const rows = await ctx.db
    .selectFrom("core_agreement_point")
    .select(["document_id", "point"])
    .where("document_id", "in", jsonList(ids))
    .orderBy("point")
    .execute();
  for (const row of rows)
    out.set(row.document_id, [...(out.get(row.document_id) ?? []), row.point]);
  return out;
}

const ref = (v: VersionRow | undefined) =>
  v ? { id: v.id, number: v.number, effectiveFrom: v.effective_from } : null;

function summarise(
  doc: DocumentRow,
  versions: VersionRow[],
  points: string[],
  now: string,
  numbers: readonly SaidNumber[],
): z.infer<typeof documentSummary> {
  const current = versions.find((v) => v.id === doc.current_version_id);
  // A retired document's scheduled version never takes effect (the cron reads live ones only).
  const scheduled =
    doc.state === "retired" ? undefined : versions.filter((v) => v.effective_from > now).at(-1);
  const newest = versions.at(-1);
  const behind =
    newest && doc.state !== "retired"
      ? numbersChanged(contentOf(doc), toVersion(newest, true), numbers)
      : [];
  return {
    id: doc.id,
    kind: doc.kind,
    state: doc.state,
    title: current?.title ?? doc.draft_title,
    current: ref(current),
    scheduled: ref(scheduled),
    agreeFrom: doc.agree_from,
    points,
    draftUpdatedAt: doc.draft_updated_at,
    retiredAt: doc.retired_at,
    numbersChanged: behind.map(({ name, words }) => ({ name, words })),
  };
}

/** The name of the staff account a working copy was last saved for (null when not a user's). */
async function nameOf(ctx: HandlerContext, userId: string): Promise<string | null> {
  const row = await ctx.db
    .selectFrom("core_user")
    .select("name")
    .where("id", "=", userId)
    .executeTakeFirst();
  return row?.name ?? null;
}

/** What the working copy holds, the names of its numbers as they were typed. */
function contentOf(doc: DocumentRow) {
  return {
    title: doc.draft_title,
    body: parse<unknown>(doc.draft_body),
    tickLabel: doc.draft_tick_label,
    childTickLabel: doc.draft_child_tick_label,
    questions: parse<Question[]>(doc.draft_questions),
    how: doc.draft_how,
    who: doc.draft_who,
    forWhom: doc.draft_for,
    askAgainMonths: doc.draft_ask_again_months,
  };
}

async function draftOf(
  doc: DocumentRow,
  numbers: readonly SaidNumber[],
  updatedByName: string | null = null,
): Promise<z.infer<typeof draftSchema>> {
  const content = contentOf(doc);
  return {
    ...content,
    rev: doc.draft_rev,
    updatedAt: doc.draft_updated_at,
    updatedBy: doc.draft_updated_by,
    updatedVia: doc.draft_updated_via,
    updatedByName,
    hash: await versionHash({ kind: doc.kind, ...withNumbers(content, numbers) }),
  };
}

function statusOf(
  v: VersionRow,
  doc: DocumentRow,
  versions: VersionRow[],
  now: string,
): (typeof VERSION_STATUSES)[number] {
  if (v.id === doc.current_version_id) return "in_effect";
  if (v.effective_from > now) return doc.state === "retired" ? "never_in_force" : "scheduled";
  const current = versions.find((c) => c.id === doc.current_version_id);
  // Replaced before it took effect by a newer one at the same moment, or retired first.
  if (current && current.number > v.number && v.effective_from >= current.effective_from) {
    return "never_in_force";
  }
  return current && current.number > v.number ? "replaced" : "never_in_force";
}

function toVersion(v: VersionRow, isIntact: boolean): z.infer<typeof versionSchema> {
  return {
    intact: isIntact,
    id: v.id,
    documentId: v.document_id,
    number: v.number,
    title: v.title,
    body: jsonColumn(v.body),
    tickLabel: v.tick_label,
    childTickLabel: v.child_tick_label,
    questions: parse<Question[]>(v.questions),
    how: v.how,
    who: v.who,
    forWhom: v.for_whom,
    askAgainMonths: v.ask_again_months,
    change: v.change,
    effectiveFrom: v.effective_from,
    publishedAt: v.published_at,
    publishedBy: v.published_by,
    hash: v.hash,
  };
}

/** Why the working copy cannot be published as it stands (empty when it can). */
function publishProblems(doc: DocumentRow, numbers: readonly SaidNumber[]): string[] {
  const problems: string[] = [];
  const known = new Set(numbers.map((n) => n.name));
  const unknown = statedIn(contentOf(doc)).filter((name) => !known.has(name));
  if (unknown.length) {
    problems.push(`${unknown.map((n) => `{${n}}`).join(", ")} is not one of your numbers`);
  }
  if (doc.state === "retired") problems.push("The document is retired");
  if (!bodyHasText(parse(doc.draft_body))) problems.push("The body has no text");
  if (!doc.draft_tick_label) problems.push("The tick label (the words beside the box) is empty");
  if (doc.kind === "health" && !doc.draft_questions) problems.push("A health form needs questions");
  // The signed PDF must be able to hold it, with the longest record and answers it may carry
  // (stage 44 step 4, ADR 0645): measured by the PDF writer itself.
  if (
    !problems.length &&
    !fitsSignedPdf({
      ...withNumbers(contentOf(doc), numbers),
      tickLabel: withNumbers(contentOf(doc), numbers).tickLabel ?? "",
    })
  ) {
    problems.push(`The signed PDF would be longer than ${AGREEMENT_PDF_MAX_PAGES} pages`);
  }
  return problems;
}

/**
 * How many People have an acceptance of the document that counts by its number now (stage 44 step
 * 2): those "agree again" would ask. Out of the Trash; a count, never who.
 */
async function currentAcceptors(ctx: HandlerContext, documentId: string): Promise<number> {
  const { rows } = await sql<{ n: number }>`SELECT count(DISTINCT a.person_id) AS n
    FROM core_agreement_acceptance a
    JOIN core_agreement_version v ON v.id = a.version_id
    JOIN core_agreement_document d ON d.id = a.document_id
    JOIN core_person p ON p.id = a.person_id AND p.deleted_at IS NULL
    WHERE a.document_id = ${documentId} AND v.number >= d.agree_from
      AND v.effective_from <= ${ctx.now}`.execute(ctx.db);
  return Number(rows[0]?.n ?? 0);
}

const draftChanged = () =>
  new ConflictError(
    "The working copy changed since you reviewed it (someone else saved it). Look at it again before publishing or saving.",
    { rule: "agreement_draft_changed" },
  );

function refuseRetired(doc: DocumentRow): void {
  if (doc.state === "retired") {
    throw new ConflictError("This document is retired: it cannot change.", {
      rule: "agreement_retired",
    });
  }
}

export const agreementList = defineOperation({
  name: "agreement.list",
  description:
    "List the business's agreement documents (terms, waivers, health forms, a parent's consent): " +
    "each with its kind, state (draft, live or retired), the version in effect now and any " +
    "scheduled one, and the agreement points it is attached to. Titles and the business's own " +
    "text only: nothing here names a customer. Read-only.",
  input: z.object({ retired: z.boolean().default(false).describe("Include retired documents") }),
  output: z.object({ items: z.array(documentSummary) }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    let query = ctx.db.selectFrom("core_agreement_document").selectAll();
    if (!input.retired) query = query.where("state", "!=", "retired");
    const docs = (await query
      .orderBy("created_at")
      .orderBy("id")
      .limit(500)
      .execute()) as DocumentRow[];
    const ids = docs.map((d) => d.id);
    const versions = ids.length
      ? ((await ctx.db
          .selectFrom("core_agreement_version")
          .selectAll()
          // Up to 500 documents: one bound parameter, at most 100 bound a statement.
          .where("document_id", "in", jsonList(ids))
          .orderBy("number")
          .execute()) as VersionRow[])
      : [];
    const points = await pointsOf(ctx, ids);
    const numbers = await numbersSaid(ctx.db);
    return {
      items: docs.map((doc) =>
        summarise(
          doc,
          versions.filter((v) => v.document_id === doc.id),
          points.get(doc.id) ?? [],
          ctx.now,
          numbers,
        ),
      ),
    };
  },
});

export const agreementGet = defineOperation({
  name: "agreement.get",
  description:
    "One agreement document: its summary, the working copy (the draft the editor changes, with " +
    "its hash) and its versions, newest first, without their bodies (agreement.version.get reads " +
    "one). Read-only.",
  input: z.object({ id: documentId }),
  output: documentSummary.extend({
    draft: draftSchema,
    versions: z.array(
      versionSchema.omit({ body: true, questions: true }).extend({
        status: z.enum(VERSION_STATUSES),
        acceptances: z.number().describe("How many acceptances of this version there are"),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const doc = await loadDocument(ctx, input.id);
    const versions = await versionsOf(ctx, doc.id);
    const points = (await pointsOf(ctx, [doc.id])).get(doc.id) ?? [];
    const counts = new Map(
      (
        await ctx.db
          .selectFrom("core_agreement_acceptance")
          .select(["version_id", (eb) => eb.fn.countAll<number>().as("n")])
          .where("document_id", "=", doc.id)
          .groupBy("version_id")
          .execute()
      ).map((r) => [r.version_id, Number(r.n)]),
    );
    const numbers = await numbersSaid(ctx.db);
    return {
      ...summarise(doc, versions, points, ctx.now, numbers),
      draft: await draftOf(doc, numbers, await nameOf(ctx, doc.draft_updated_by)),
      versions: (
        await Promise.all(
          versions.map(async (v) => {
            const {
              body: _body,
              questions: _questions,
              ...rest
            } = toVersion(v, await versionIntact(v, doc.kind));
            return {
              ...rest,
              status: statusOf(v, doc, versions, ctx.now),
              acceptances: counts.get(v.id) ?? 0,
            };
          }),
        )
      ).reverse(),
    };
  },
});

export const agreementVersionGet = defineOperation({
  name: "agreement.version.get",
  description:
    "One published version of an agreement document, exactly as people are shown it: title, " +
    "body, tick label, questions, how a person agrees, and when it took or takes effect. A " +
    "version never changes. Read-only.",
  input: z.object({ id: z.string().min(1).max(64).describe("The version's id (agv_…)") }),
  output: versionSchema,
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const row = await ctx.db
      .selectFrom("core_agreement_version")
      .selectAll()
      .where("id", "=", input.id)
      .executeTakeFirst();
    if (!row) throw new NotFoundError("agreement version", input.id);
    const doc = await loadDocument(ctx, row.document_id);
    return toVersion(row as VersionRow, await versionIntact(row as VersionRow, doc.kind));
  },
});

export const agreementPointsList = defineOperation({
  name: "agreement.points",
  description:
    "The agreement points installed packs declare (buying a membership, making a booking): the " +
    "places a business may attach its documents, each with its label, the kinds of document it " +
    "suggests and the objects that declare it. Read-only.",
  input: z.object({}),
  output: z.object({
    items: z.array(
      z.object({
        point: z.string(),
        label: z.string(),
        suggests: z.array(z.string()),
        objects: z.array(z.string()),
        inlineStep: z
          .boolean()
          .describe(
            "Whether the pack's screens let a person agree on the way: false means a document " +
              "attached here refuses purchases or bookings there until they agree elsewhere",
          ),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler() {
    return { items: agreementPoints() };
  },
});

export const agreementCreate = defineOperation({
  name: "agreement.create",
  description:
    "Start a new agreement document as a draft: its title and kind (terms, waiver, health for a " +
    "health questions form, guardian for a parent's consent, other). The kind never changes. Its " +
    "working copy is then written with agreement.draft.save; nothing is asked of anyone until a " +
    "person publishes it and attaches it to an agreement point. The platform ships no wording: " +
    "the business writes its own.",
  input: z.object({ title: titleSchema, kind: z.enum(AGREEMENT_KINDS) }),
  output: z.object({ id: z.string() }),
  permission: "agreements:manage",
  risk: "write",
  async handler(input, ctx) {
    const id = newId("agreementDocument");
    ctx.write(
      ctx.db.insertInto("core_agreement_document").values({
        id,
        kind: input.kind,
        draft_title: input.title,
        draft_updated_at: ctx.now,
        draft_updated_by: ctx.user.id,
        draft_updated_via: ctx.actor,
        created_at: ctx.now,
        created_by: ctx.user.id,
      }),
    );
    if (input.kind === "waiver") queueNewWaiverRule(ctx, id);
    return { id };
  },
});

export const agreementDraftSave = defineOperation({
  name: "agreement.draft.save",
  description:
    "Write an agreement document's working copy: any of its title, body (rich text), tick label " +
    "(the words beside the box), how a person agrees (typed name, or a drawn signature), who " +
    "agrees (the participant or the payer), for whom (everyone, or only a dependant), and for a " +
    "health form its questions and after how many months it is asked again. Only what is given " +
    "changes. It changes no published version and nothing anyone is asked: a person publishes. " +
    "draftRev, when given, is the copy's rev the change was made against: a copy saved by " +
    "someone else since is refused. Two saves of the same rev never both apply. The assistant " +
    "may write it for someone who holds agreements:manage.",
  input: z.object({
    id: documentId,
    draftRev: z.number().int().min(0).optional(),
    title: titleSchema.optional(),
    body: bodySchema.optional(),
    tickLabel: tickLabelSchema.nullable().optional(),
    childTickLabel: childTickLabelSchema
      .nullable()
      .optional()
      .describe(
        "The tick label as a parent or guardian agreeing for a child reads it, with {name} where " +
          "the child's first name goes: 'I have read the waiver and agree to it for {name}.'. " +
          "Null: 'For Mia: ' before the tick label.",
      ),
    how: z.enum(AGREEMENT_HOW).optional(),
    who: z.enum(AGREEMENT_WHO).optional(),
    forWhom: z.enum(AGREEMENT_FOR).optional(),
    questions: questionsSchema.nullable().optional().describe("A health form's questions only"),
    askAgainMonths: z.number().int().min(1).max(120).nullable().optional(),
  }),
  output: draftSchema,
  permission: "agreements:manage",
  risk: "write",
  async handler(input, ctx) {
    const doc = await loadDocument(ctx, input.id);
    refuseRetired(doc);
    if (input.draftRev !== undefined && input.draftRev !== doc.draft_rev) {
      throw draftChanged();
    }
    if (doc.kind !== "health" && (input.questions || input.askAgainMonths)) {
      throw new ValidationError("Only a health form has questions and asks again", {
        rule: "agreement_questions",
      });
    }
    const next: DocumentRow = {
      ...doc,
      // As text, whichever database read it: a Postgres jsonb comes back parsed.
      draft_body: jsonText(doc.draft_body),
      draft_questions: jsonText(doc.draft_questions),
      ...(input.title !== undefined ? { draft_title: input.title } : {}),
      ...(input.body !== undefined ? { draft_body: JSON.stringify(input.body) } : {}),
      ...(input.tickLabel !== undefined ? { draft_tick_label: input.tickLabel } : {}),
      ...(input.childTickLabel !== undefined
        ? { draft_child_tick_label: input.childTickLabel }
        : {}),
      ...(input.how ? { draft_how: input.how } : {}),
      ...(input.who ? { draft_who: input.who } : {}),
      ...(input.forWhom ? { draft_for: input.forWhom } : {}),
      ...(input.questions !== undefined
        ? { draft_questions: input.questions ? JSON.stringify(input.questions) : null }
        : {}),
      ...(input.askAgainMonths !== undefined
        ? { draft_ask_again_months: input.askAgainMonths }
        : {}),
      draft_rev: doc.draft_rev + 1,
      draft_updated_at: ctx.now,
      draft_updated_by: ctx.user.id,
      draft_updated_via: ctx.actor,
    };
    ctx.write(
      ctx.db
        .updateTable("core_agreement_document")
        .set({
          draft_title: next.draft_title,
          draft_body: next.draft_body,
          draft_tick_label: next.draft_tick_label,
          draft_child_tick_label: next.draft_child_tick_label,
          draft_how: next.draft_how,
          draft_who: next.draft_who,
          draft_for: next.draft_for,
          draft_questions: next.draft_questions,
          draft_ask_again_months: next.draft_ask_again_months,
          // Compare-and-set: the trigger refuses anything but the stored rev plus one, so of two
          // saves of the same rev only the first applies (migration 0850).
          draft_rev: next.draft_rev,
          draft_updated_at: ctx.now,
          draft_updated_by: ctx.user.id,
          draft_updated_via: ctx.actor,
        })
        .where("id", "=", doc.id),
    );
    return draftOf(next, await numbersSaid(ctx.db), ctx.user.name);
  },
});

/** The fields of a version, as the preview compares them with the newest one. */
const COMPARED = [
  "title",
  "body",
  "tickLabel",
  "childTickLabel",
  "questions",
  "how",
  "who",
  "forWhom",
  "askAgainMonths",
] as const;

export const agreementPublishPreview = defineOperation({
  name: "agreement.publishPreview",
  description:
    "What publishing an agreement document's working copy would make: the exact snapshot (every " +
    "field a version holds), its number, whether it is the first, which fields changed against " +
    "the newest version, the hash and rev to pass to agreement.publish, and why it cannot be " +
    "published yet if it cannot. Read-only.",
  input: z.object({ id: documentId }),
  output: z.object({
    number: z.number(),
    first: z.boolean(),
    changed: z.array(z.enum(COMPARED)),
    snapshot: draftSchema.extend({ kind: z.enum(AGREEMENT_KINDS) }),
    draftHash: z.string(),
    draftRev: z.number(),
    latest: versionSchema.nullable(),
    problems: z.array(z.string()),
    asksAgain: z
      .number()
      .describe('How many people "agree again" would ask: those whose acceptance counts now'),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const doc = await loadDocument(ctx, input.id);
    const numbers = await numbersSaid(ctx.db);
    // What a version would hold: the numbers put in, as people will read and sign them.
    const draft = withNumbers(
      await draftOf(doc, numbers, await nameOf(ctx, doc.draft_updated_by)),
      numbers,
    );
    const latestRow = (await versionsOf(ctx, doc.id)).at(-1);
    const latest = latestRow
      ? toVersion(latestRow, await versionIntact(latestRow, doc.kind))
      : null;
    const changed = latest
      ? COMPARED.filter(
          (field) => JSON.stringify(draft[field] ?? null) !== JSON.stringify(latest[field] ?? null),
        )
      : [];
    return {
      number: (latest?.number ?? 0) + 1,
      first: !latest,
      changed,
      snapshot: { ...draft, kind: doc.kind },
      draftHash: draft.hash,
      draftRev: doc.draft_rev,
      latest,
      problems: publishProblems(doc, numbers),
      asksAgain: await currentAcceptors(ctx, doc.id),
    };
  },
});

export const agreementPublish = defineOperation({
  name: "agreement.publish",
  description:
    "Publish an agreement document's working copy as its next version, which nobody can change " +
    "afterwards. change: small (earlier acceptances still count) or agree_again (everyone must " +
    "agree to this version before their next booking or purchase); a first version is first. " +
    "effectiveFrom (left out: now) schedules it; never in the past or before the newest " +
    "version's, and never withdrawn. draftHash and draftRev are the preview's: a copy changed " +
    "since in any field is refused. A person on the staff with agreements:manage only. Audited.",
  input: z.object({
    documentId,
    change: z.enum(["small", "agree_again"]),
    effectiveFrom: z.string().datetime({ offset: true }).optional(),
    draftHash: z.string().regex(/^[0-9a-f]{64}$/),
    draftRev: z.number().int().min(0),
    number: z.number().int().min(1).describe("The version number the preview showed"),
  }),
  output: z.object({
    document: documentSummary,
    version: versionSchema,
    draftRev: z.number().describe("The working copy's rev afterwards"),
  }),
  permission: "agreements:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  auditSummary: (output) => ({
    documentId: output.document.id,
    versionId: output.version.id,
    number: output.version.number,
    change: output.version.change,
    hash: output.version.hash,
  }),
  async handler(input, ctx) {
    // Belt and braces: the pipeline refused every other actor before the gate (`actors`).
    if (ctx.actor !== "human") throw new ForbiddenError("Only a person publishes a document");
    const doc = await loadDocument(ctx, input.documentId);
    refuseRetired(doc);
    const numbers = await numbersSaid(ctx.db);
    const typed = contentOf(doc);
    const draft = withNumbers(await draftOf(doc, numbers), numbers);
    // A number changed since the preview changes the hash too: what was read is what is published.
    if (draft.hash !== input.draftHash || doc.draft_rev !== input.draftRev) throw draftChanged();
    const problems = publishProblems(doc, numbers);
    if (problems.length) {
      throw new ValidationError(`This document cannot be published yet: ${problems.join("; ")}`, {
        rule: "agreement_incomplete",
        problems,
      });
    }
    const versions = await versionsOf(ctx, doc.id);
    const latest = versions.at(-1);
    // The number the person was shown ("version 1, the first"): another publish landing between
    // the preview and the click makes this one something else, so it is refused.
    if (input.number !== (latest?.number ?? 0) + 1) throw draftChanged();
    const effectiveFrom = input.effectiveFrom
      ? new Date(input.effectiveFrom).toISOString()
      : ctx.now;
    if (effectiveFrom < ctx.now) {
      throw new ValidationError("A version cannot take effect in the past", {
        rule: "agreement_effective_past",
      });
    }
    if (latest && effectiveFrom < latest.effective_from) {
      throw new ValidationError(
        `Version ${latest.number} takes effect at ${latest.effective_from}: a newer one cannot take effect before it`,
        { rule: "agreement_effective_order" },
      );
    }
    if (latest) {
      const newest = toVersion(latest, true);
      if (
        COMPARED.every(
          (f) => JSON.stringify(draft[f] ?? null) === JSON.stringify(newest[f] ?? null),
        )
      ) {
        throw new ConflictError(
          `Nothing changed since version ${latest.number}: there is nothing to publish.`,
          { rule: "agreement_unchanged" },
        );
      }
    }
    // Whether it states a number: then the version holds the words, and the copy keeps the names.
    const states = statedIn(typed).length > 0;
    const filled = states
      ? {
          draft_title: draft.title,
          draft_body: JSON.stringify(draft.body),
          draft_tick_label: draft.tickLabel,
          draft_child_tick_label: draft.childTickLabel,
          draft_questions: draft.questions ? JSON.stringify(draft.questions) : null,
        }
      : {
          draft_title: doc.draft_title,
          draft_body: jsonText(doc.draft_body),
          draft_tick_label: doc.draft_tick_label,
          draft_child_tick_label: doc.draft_child_tick_label,
          draft_questions: jsonText(doc.draft_questions),
        };
    // The stored working copy's own columns, unchanged: the insert trigger compares each of them
    // with the document's at commit, so the version holds exactly the copy at input.draftRev.
    const row: VersionRow = {
      id: newId("agreementVersion"),
      document_id: doc.id,
      number: (latest?.number ?? 0) + 1,
      title: filled.draft_title,
      body: filled.draft_body ?? "null",
      tick_label: filled.draft_tick_label ?? "",
      child_tick_label: filled.draft_child_tick_label,
      questions: filled.draft_questions,
      how: doc.draft_how,
      who: doc.draft_who,
      for_whom: doc.draft_for,
      ask_again_months: doc.draft_ask_again_months,
      change: latest ? input.change : "first",
      effective_from: effectiveFrom,
      published_at: ctx.now,
      published_by: ctx.user.id,
      draft_rev: states ? input.draftRev + 1 : input.draftRev,
      hash: draft.hash,
    };
    const document = (values: Partial<typeof filled> & { draft_rev: number }) =>
      ctx.db.updateTable("core_agreement_document").set(values).where("id", "=", doc.id);
    if (states) {
      // A version is the working copy at one rev, and the database holds it to that. So the copy
      // says the numbers for the moment the version is made from it, and their names again after:
      // three writes of one batch, which nobody sees between.
      ctx.write(
        document({ ...filled, draft_rev: input.draftRev + 1 }),
        ctx.db.insertInto("core_agreement_version").values(row),
        document({
          draft_title: doc.draft_title,
          draft_body: jsonText(doc.draft_body),
          draft_tick_label: doc.draft_tick_label,
          draft_child_tick_label: doc.draft_child_tick_label,
          draft_questions: jsonText(doc.draft_questions),
          draft_rev: input.draftRev + 2,
        }),
      );
    } else {
      ctx.write(
        ctx.db.insertInto("core_agreement_version").values(row),
        // The reviewed rev is spent: the same hash and rev can never publish a second version.
        document({ draft_rev: input.draftRev + 1 }),
      );
    }
    const timing: VersionTiming[] = [...versions, row];
    const effect = inEffect(timing, ctx.now);
    const next: DocumentRow = {
      ...doc,
      state: "live",
      current_version_id: effect.currentId,
      agree_from: effect.agreeFrom,
    };
    ctx.write(
      ctx.db
        .updateTable("core_agreement_document")
        .set({
          state: "live",
          current_version_id: effect.currentId,
          agree_from: effect.agreeFrom,
        })
        .where("id", "=", doc.id),
      bumpRev(ctx.db),
    );
    const points = (await pointsOf(ctx, [doc.id])).get(doc.id) ?? [];
    return {
      document: summarise(next, [...versions, row], points, ctx.now, numbers),
      version: toVersion(row, true),
      draftRev: input.draftRev + (states ? 2 : 1),
    };
  },
});

const pointsInput = z.object({
  documentId,
  points: z.array(z.string().min(1).max(40)).min(1).max(20),
});

export const agreementAttach = defineOperation({
  name: "agreement.attach",
  description:
    "Attach a published agreement document to agreement points (agreement.points lists them), " +
    "so it is needed there: from step 3 of stage 44, nobody buys or books there without a current " +
    "acceptance of it. Nothing already bought or booked is touched. Only a person on the staff " +
    "with agreements:manage can do this. Audited.",
  input: pointsInput,
  output: documentSummary,
  permission: "agreements:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const doc = await loadDocument(ctx, input.documentId);
    refuseRetired(doc);
    if (doc.state !== "live") {
      throw new ConflictError("Publish the document before attaching it.", {
        rule: "agreement_not_live",
      });
    }
    // Attached means in force there: a document whose only version is still scheduled is refused
    // until that version takes effect.
    if (!doc.current_version_id) {
      throw new ConflictError(
        "No version of this document is in force yet: attach it once its first version takes effect.",
        { rule: "agreement_not_in_force" },
      );
    }
    const declared = new Set(agreementPoints().map((p) => p.point));
    const unknown = input.points.filter((p) => !declared.has(p));
    if (unknown.length) {
      throw new ValidationError(`No installed pack declares the point ${unknown.join(", ")}`, {
        rule: "agreement_point",
        points: unknown,
      });
    }
    const had = (await pointsOf(ctx, [doc.id])).get(doc.id) ?? [];
    const adding = [...new Set(input.points)].filter((p) => !had.includes(p));
    if (!adding.length) {
      throw new ConflictError("It is already attached there.", { rule: "agreement_attached" });
    }
    for (const point of adding) {
      ctx.write(
        ctx.db.insertInto("core_agreement_point").values({
          document_id: doc.id,
          point,
          attached_at: ctx.now,
          attached_by: ctx.user.id,
        }),
      );
    }
    ctx.write(bumpRev(ctx.db));
    return summarise(
      doc,
      await versionsOf(ctx, doc.id),
      [...had, ...adding].sort(),
      ctx.now,
      await numbersSaid(ctx.db),
    );
  },
});

export const agreementDetach = defineOperation({
  name: "agreement.detach",
  description:
    "Detach an agreement document from agreement points: it is no longer needed there. " +
    "Acceptances people made are kept. Only a person on the staff with agreements:manage can do " +
    "this. Audited.",
  input: pointsInput,
  output: documentSummary,
  permission: "agreements:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const doc = await loadDocument(ctx, input.documentId);
    refuseRetired(doc);
    const had = (await pointsOf(ctx, [doc.id])).get(doc.id) ?? [];
    const missing = input.points.filter((p) => !had.includes(p));
    if (missing.length) {
      throw new ValidationError(`It is not attached to ${missing.join(", ")}`, {
        rule: "agreement_point",
        points: missing,
      });
    }
    ctx.write(
      ctx.db
        .deleteFrom("core_agreement_point")
        .where("document_id", "=", doc.id)
        .where("point", "in", input.points),
      bumpRev(ctx.db),
    );
    const left = had.filter((p) => !input.points.includes(p));
    return summarise(doc, await versionsOf(ctx, doc.id), left, ctx.now, await numbersSaid(ctx.db));
  },
});

export const agreementRetire = defineOperation({
  name: "agreement.retire",
  description:
    "Retire an agreement document: it is detached everywhere and needed nowhere, its working " +
    "copy is frozen, and it cannot be published again (write a new document instead). Its " +
    "versions and the acceptances people made are kept for good. Only a person on the staff " +
    "with agreements:manage can do this. Audited.",
  input: z.object({ documentId }),
  output: documentSummary,
  permission: "agreements:manage",
  risk: "destructive",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const doc = await loadDocument(ctx, input.documentId);
    refuseRetired(doc);
    ctx.write(
      ctx.db.deleteFrom("core_agreement_point").where("document_id", "=", doc.id),
      ctx.db
        .updateTable("core_agreement_document")
        .set({ state: "retired", retired_at: ctx.now, retired_by: ctx.user.id })
        .where("id", "=", doc.id),
      bumpRev(ctx.db),
    );
    return summarise(
      { ...doc, state: "retired", retired_at: ctx.now, retired_by: ctx.user.id },
      await versionsOf(ctx, doc.id),
      [],
      ctx.now,
      [],
    );
  },
});

/** How long a visitor's acceptances wait for the provider to confirm their subscription checkout. */
const STALE_CHECKOUT_MS = 3 * 86_400_000;

/** Live documents with a version that has taken effect and is newer than the current one. */
function dueDocuments(now: string) {
  // No alias: a query plan names the table itself (apps/runner/test/idle-minute-cost.test.ts).
  return sql`SELECT core_agreement_document.* FROM core_agreement_document
    WHERE core_agreement_document.state = 'live' AND EXISTS (
      SELECT 1 FROM core_agreement_version v
      WHERE v.document_id = core_agreement_document.id AND v.effective_from <= ${now}
        AND v.number > COALESCE(
          (SELECT c.number FROM core_agreement_version c
           WHERE c.id = core_agreement_document.current_version_id), 0)
    )`;
}

/** A visitor's acceptances whose subscription checkout the provider has not confirmed in time. */
function unconfirmedAcceptances(now: string) {
  const stale = new Date(Date.parse(now) - STALE_CHECKOUT_MS).toISOString();
  return sql`SELECT a.id FROM core_agreement_acceptance a
    JOIN core_subscription_checkout c ON c.id = a.subscription_checkout
    WHERE a.by = 'guest' AND a.person_id IS NULL AND a.erased_at IS NULL
      AND c.subscription_ref IS NULL AND c.created_at < ${stale}`;
}

/**
 * Whether `agreement.takeEffect` has anything to do now, read outside any operation so the minute
 * cron's quiet minute writes nothing, not even an audit row. Versions taking effect: one indexed
 * read. A visitor's unconfirmed acceptances (`stale`): no index holds that read (it walks every
 * acceptance with no person, guests' and erased ones alike), so the cron asks it once an hour.
 */
export async function agreementWorkDue(
  db: Kysely<CoreDatabase>,
  now: string,
  { stale = true }: { stale?: boolean } = {},
): Promise<boolean> {
  const due = await sql`SELECT 1 FROM (${dueDocuments(now)} LIMIT 1)`.execute(db);
  if (due.rows.length) return true;
  if (!stale) return false;
  const unconfirmed = await sql`${unconfirmedAcceptances(now)} LIMIT 1`.execute(db);
  return unconfirmed.rows.length > 0;
}

export const agreementTakeEffect = defineOperation({
  name: "agreement.takeEffect",
  description:
    "Platform use only: make current the scheduled agreement versions whose time has come (the " +
    "minute cron), as a person published them. No input names a document or a version.",
  input: z.object({}),
  output: z.object({ documents: z.array(z.string()) }),
  permission: "agreements:manage",
  risk: "write",
  actors: ["automation"],
  hostStep: true,
  mcp: { expose: false },
  auditSummary: (output) => ({ count: output.documents.length }),
  async handler(_input, ctx) {
    if (ctx.origin.surface !== "system") {
      throw new ForbiddenError("Only the host's own cron makes scheduled versions current");
    }
    const due = (await sql<DocumentRow>`${dueDocuments(ctx.now)} LIMIT 50`.execute(ctx.db)).rows;
    for (const doc of due) {
      const effect = inEffect(await versionsOf(ctx, doc.id), ctx.now);
      let update = ctx.db
        .updateTable("core_agreement_document")
        .set({ current_version_id: effect.currentId, agree_from: effect.agreeFrom })
        .where("id", "=", doc.id);
      update =
        doc.current_version_id === null
          ? update.where("current_version_id", "is", null)
          : update.where("current_version_id", "=", doc.current_version_id);
      ctx.write(update);
    }
    if (due.length) ctx.write(bumpRev(ctx.db));
    // A visitor's acceptances taken with a subscription checkout the provider never confirmed
    // (stage 44 step 3, ADR 0644): the page has long expired, no contract was made, and they are
    // nobody's to keep. An order's go when it closes unpaid (migration 0853); a checkout has no
    // such moment, so they go three days on (a provider's page lasts a day at most).
    const unconfirmed = unconfirmedAcceptances(ctx.now);
    ctx.write(
      sql`DELETE FROM core_agreement_answer WHERE acceptance_id IN (${unconfirmed})`.compile(
        ctx.db,
      ),
      sql`DELETE FROM core_agreement_signature WHERE acceptance_id IN (${unconfirmed})`.compile(
        ctx.db,
      ),
      sql`DELETE FROM core_agreement_acceptance WHERE id IN (${unconfirmed})`.compile(ctx.db),
    );
    return { documents: due.map((d) => d.id) };
  },
});

export const agreementOperations = [
  agreementList,
  agreementGet,
  agreementVersionGet,
  agreementPointsList,
  agreementCreate,
  agreementDraftSave,
  agreementPublishPreview,
  agreementPublish,
  agreementAttach,
  agreementDetach,
  agreementRetire,
  agreementTakeEffect,
] as const;
