// intake.* operations (stage 29 step 2, ADRs 0720 to 0722 and 0725): the public-write door.
//
//   intake.open    a pack's tool: staff, customers, the public   a form taking answers, to draw
//   intake.submit  a pack's tool: staff, customers, the public   the answers, kept by the host
//   intake.answers staff                                         a submission's answers, in words
//
// Both are `toolOnly`: a pack's own tool calls them for its own forms (Forms' `x.forms.form` and
// `x.forms.submit`), never a person, MCP or the assistant directly. Both are `hostInternal`
// (ADR 0413): the host reads the form past the caller's scope and, for `intake.submit`, makes the
// submission, the Person and a destination as its own change (ADR 0428's `recordHostChange`).
// `intake.submit` is the only operation that lets the public create a record that is not a
// purchase: opening it is a reviewed change (ADR 0402), and `open-operations.json` lists it.
import {
  type Answers,
  type AskingKind,
  answerLines,
  INTAKE_VIAS,
  QUESTION_KINDS,
  type Questions,
} from "@composable-os/sdk";
import { z } from "zod";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import { formIdBySlug, openForm } from "../intake/forms.ts";
import { NO_INTAKE_RUNTIME } from "../intake/runtime.ts";
import {
  askerOf,
  assertCalledByOwner,
  linkOfCall,
  openLinkedForm,
  type RECEIVED,
  submitIntake,
} from "../intake/submit.ts";
import { defineOperation } from "../operation.ts";
import { loadRecord } from "./record.ts";

const objectName = z.string().min(1).max(81).describe("The form object, e.g. forms.form");
const recordId = z.string().min(1).max(64);
// A token's shape is checked by the host, with the same answer as a wrong one: only its length here.
const linkToken = z.string().min(1).max(200);
const linkId = z.string().min(1).max(64);

export const intakeOpen = defineOperation({
  name: "intake.open",
  description:
    "From a pack's tool: one of its forms as the caller may answer it now (published, open, " +
    "within its dates and open to them; otherwise not found, whatever the reason). Returns the " +
    "published version's number and content (its questions, title and thank-you words) and, for " +
    "a caller who is not signed in, `shown`: the host's token of when the form was shown, which " +
    "intake.submit needs to tell a person from a script. Give the form's id, or its address " +
    "(`slug`) when the form object has one: a link or a QR code names a form by its address. " +
    "Or give a personal link (`link`, its token, or `linkId` for a signed-in customer's own): " +
    "the form it is for, if it is live; one answer whatever is wrong with it, and opening it " +
    "uses nothing. Read-only.",
  input: z
    .object({
      object: objectName,
      id: recordId.optional(),
      slug: z.string().min(1).max(200).optional().describe("The form's address, instead of id"),
      link: linkToken.optional().describe("A personal link's token, instead of id (ADR 0723)"),
      linkId: linkId
        .optional()
        .describe("A signed-in customer's own personal link, by its id, instead of id"),
    })
    .refine(
      (input) =>
        [input.id, input.slug, input.link, input.linkId].filter((v) => v !== undefined).length ===
        1,
      { message: "Give the form's id, its slug, a link or a link's id: one of them" },
    ),
  output: z.object({
    id: z.string(),
    version: z.number(),
    content: z.record(z.string(), z.unknown()),
    anonymous: z.boolean(),
    turnstile: z
      .boolean()
      .describe("Whether the caller must pass a Turnstile token to intake.submit"),
    shown: z.string().nullable(),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  toolOnly: true,
  hostInternal: true,
  mcp: { expose: false },
  // A personal link's token is never written to the audit log.
  redact: ["link"],
  async handler(input, ctx) {
    assertCalledByOwner(ctx, "intake.open", input.object);
    const asker = askerOf(ctx);
    // Opening a personal link reads it and uses nothing: a mail scanner that follows every link
    // in an email spends none (ADR 0723). Nothing of the link's Person is in the answer.
    const link = await linkOfCall(ctx, input, input.object);
    const form = link
      ? await openLinkedForm(ctx, link)
      : input.id !== undefined
        ? await openForm(ctx, input.object, input.id, asker)
        : await openForm(
            ctx,
            input.object,
            await formIdBySlug(ctx, input.object, input.slug as string),
            asker,
          ).catch((error: unknown) => {
            // Named by its address, a form that is not open is not found by that address: its id
            // never comes back, so an address tells a caller nothing a wrong one would not.
            if (error instanceof NotFoundError) {
              throw new NotFoundError(input.object, input.slug as string);
            }
            throw error;
          });
    const runtime = ctx.intake ?? NO_INTAKE_RUNTIME;
    const visitor = asker === "public" && !link;
    return {
      id: form.id,
      version: form.version,
      content: form.content,
      anonymous: form.anonymous,
      turnstile: visitor,
      shown: visitor ? await runtime.signShown(form.id, ctx.now) : null,
    };
  },
});

export const intakeSubmit = defineOperation({
  name: "intake.submit",
  description:
    "From a pack's tool: send answers to one of its forms (the public-write door, ADR 0720). " +
    "The host checks the form takes answers from the caller now, a visitor's Turnstile token " +
    "and shown time, the caps and the answers against the published version; then keeps one " +
    "submission, matching or making the submitter's Person by the address answered (only " +
    "empty fields of a Person are filled), and any destination record the form names, in one " +
    "batch, and tells staff. Answers that break the version are refused naming the question's " +
    "key, never the value. A submission kept as spam, or dropped by the honeypot or the fill " +
    "time, is answered exactly as a kept one: { received: true }. With a personal link (`link` or " +
    "`linkId`, ADR 0723) the answers are the link's Person's (certainty link), to the link's own " +
    "form, once: a used, expired, unknown or wrong link is one refusal, and of two answers at " +
    "once by one link the database keeps one.",
  input: z.object({
    object: objectName,
    id: recordId,
    answers: z
      .record(z.string().max(40), z.unknown())
      .describe("The answers by question key, as the client sends them"),
    via: z.enum(INTAKE_VIAS).optional().describe("Which way in: site, app or page"),
    version: z
      .number()
      .int()
      .positive()
      .optional()
      .describe("The version intake.open showed: refused when another has been published since"),
    turnstileToken: z.string().max(4096).optional().describe("A visitor's Turnstile token"),
    shown: z.string().max(200).optional().describe("intake.open's shown token"),
    honeypot: z.string().max(1000).optional().describe("The hidden field a person leaves empty"),
    link: linkToken
      .optional()
      .describe(
        "A personal link's token (ADR 0723): the answers are the link's Person's, once; no " +
          "Turnstile token or shown time is needed",
      ),
    linkId: linkId
      .optional()
      .describe("A signed-in customer's own personal link (or a child's), by its id"),
  }),
  output: z.object({ received: z.literal(true) }),
  permission: "records:write",
  risk: "write",
  audiences: ["staff", "customer", "public"],
  // Per caller (ADR 0940): a signed-in account, a guest's personal link; beside the caps per
  // deployment and per form (ADR 0722), which bound guests naming no link.
  publicLimit: { tier: "write", perCaller: { by: "link" }, group: "intake.submit" },
  toolOnly: true,
  hostInternal: true,
  mcp: { expose: false },
  // What a person answered never reaches the audit row's input; the tokens are redacted by name.
  redact: ["answers", "honeypot", "shown", "link"],
  // Only which questions were answered, never a value.
  auditSummary: (_output, input) => ({
    object: input.object,
    id: input.id,
    keys: Object.keys(input.answers),
  }),
  // Two first answers from one new address at once each make a Person; the database keeps one
  // address to one Person and refuses the second batch. Nothing was kept: the caller sends again,
  // and is then matched to the Person the first made.
  async explainFailure(error) {
    if (error.code !== "conflict") return null;
    return new ConflictError("Your answers were not kept: please send them again", {
      rule: "intake_retry",
    });
  },
  async handler(input, ctx) {
    return submitIntake(ctx, input) as Promise<typeof RECEIVED>;
  },
});

const answerLineSchema = z.union([
  z.object({ kind: z.literal("heading"), key: z.string(), text: z.string() }),
  z.object({
    kind: z.enum(
      QUESTION_KINDS.filter((k) => k !== "heading" && k !== "paragraph") as [
        AskingKind,
        ...AskingKind[],
      ],
    ),
    key: z.string(),
    question: z.string(),
    answer: z.string().nullable(),
  }),
]);

export const intakeAnswers = defineOperation({
  name: "intake.answers",
  description:
    "One submission's answers as a person reads them (an answer's record page, stage 29): each " +
    "question the person was shown, in the order and the words of the version of the form they " +
    "answered, with what they answered in words (choices by their words, a date as a day, yes or " +
    "no; null when left blank), and the form's headings between them. For any object that keeps " +
    "a form's answers (an intake `submission`, e.g. forms.submission). Read-only.",
  input: z.object({
    object: objectName.describe("The submission object, e.g. forms.submission"),
    id: recordId,
  }),
  output: z.object({
    /** The version of the form answered, or null when it is no longer kept. */
    version: z.number().int().nullable(),
    lines: z.array(answerLineSchema),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  // What a person answered never reaches the audit row.
  redactResult: ["lines"],
  async handler(input, ctx) {
    const object = getObject(input.object);
    const spec = object?.intake?.role === "submission" ? object.intake : null;
    if (!object || !spec) {
      throw new ValidationError(`${input.object} keeps no answers to a form`, {
        object: input.object,
      });
    }
    // Read as the caller: a submission they may not open is not found.
    const record = await loadRecord(ctx, object, input.id);
    if (!record) throw new NotFoundError(input.object, input.id);
    const formId = record.values[spec.form];
    const version = record.values[spec.version];
    const form = getObject(spec.formObject);
    const questionsField = form?.intake?.role === "form" ? form.intake.questions : null;
    if (typeof formId !== "string" || typeof version !== "number" || !form || !questionsField) {
      return { version: null, lines: [] };
    }
    // The questions of the version answered, not the form's latest: a later version may have
    // changed, reordered or removed them.
    const row = await ctx.db
      .selectFrom("core_publish_version")
      .select(["content"])
      .where("object_type", "=", form.name)
      .where("record_id", "=", formId)
      .where("version", "=", version)
      .executeTakeFirst();
    const content = row ? (JSON.parse(row.content) as Record<string, unknown>) : null;
    const questions = content?.[questionsField] as Questions | undefined;
    if (!questions || !Array.isArray(questions.items)) return { version, lines: [] };
    const answers = record.values[spec.answers] as Answers | null | undefined;
    return { version, lines: answerLines(questions, answers) };
  },
});

export const intakeOperations = [intakeOpen, intakeSubmit, intakeAnswers] as const;
