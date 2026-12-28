// intake.* operations (stage 29 step 2, ADRs 0720 to 0722 and 0725): the public-write door.
//
//   intake.open    a pack's tool: staff, customers, the public   a form taking answers, to draw
//   intake.account a pack's tool: signed-in customers            the forms listed in Account
//   intake.submit  a pack's tool: staff, customers, the public   the answers, kept by the host
//
// Both are `toolOnly`: a pack's own tool calls them for its own forms (Forms' `x.forms.form` and
// `x.forms.submit`), never a person, MCP or the assistant directly. Both are `hostInternal`
// (ADR 0413): the host reads the form past the caller's scope and, for `intake.submit`, makes the
// submission, the Person and a destination as its own change (ADR 0428's `recordHostChange`).
// `intake.submit` is the only operation that lets the public create a record that is not a
// purchase: opening it is a reviewed change (ADR 0402), and `open-operations.json` lists it.
import { INTAKE_VIAS } from "@composable-os/sdk";
import { z } from "zod";
import { birthDateOf } from "../ages/store.ts";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import {
  FREE_FIRST_IDS,
  freeFirstOf,
  freeOnes,
  mayHaveFree,
  offersWords,
  takeFree,
} from "../free-first/index.ts";
import { accountForms, formIdBySlug, openForm } from "../intake/forms.ts";
import { NO_INTAKE_RUNTIME } from "../intake/runtime.ts";
import {
  askerOf,
  assertCalledByOwner,
  linkOfCall,
  openLinkedForm,
  passDoor,
  type RECEIVED,
  submitIntake,
} from "../intake/submit.ts";
import { defineOperation } from "../operation.ts";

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

export const intakeAccount = defineOperation({
  name: "intake.account",
  description:
    "From a pack's tool: its forms listed in Account that the signed-in customer may answer now, " +
    "each by its address and title. A form that is a draft, closed, not published, out of its " +
    "dates or not open to customers is left out. Read-only.",
  input: z.object({ object: objectName }),
  output: z.object({ items: z.array(z.object({ slug: z.string(), title: z.string() })) }),
  permission: "records:read",
  risk: "read",
  audiences: ["customer"],
  toolOnly: true,
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    assertCalledByOwner(ctx, "intake.account", input.object);
    const forms = await accountForms(ctx, input.object);
    return {
      items: forms.flatMap((form) => {
        const slug = form.values[form.object.publishable?.slug ?? ""];
        const title = form.content[form.object.titleField ?? ""];
        return typeof slug === "string" && slug && typeof title === "string"
          ? [{ slug, title }]
          : [];
      }),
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

const firstId = z.string().min(1).max(64);

export const intakeFirstOpen = defineOperation({
  name: "intake.firstOpen",
  description:
    "From a pack's tool: whether somebody new may book one of its records free (stage 187, ADR " +
    "2470), and which of `ids` still have a free one to give. `on` is whether the business offers " +
    "it, `mine` whether a signed-in customer can still have theirs, `postcode` whether the form " +
    "asks for one (it is for people nearby), `offers` the words of the question about offers. For " +
    "a caller who is not signed in, `shown` is what intake.firstBook needs. Read-only.",
  input: z.object({ object: objectName, ids: z.array(firstId).max(FREE_FIRST_IDS) }),
  output: z.object({
    on: z.boolean(),
    mine: z.boolean(),
    ids: z.array(z.string()),
    postcode: z.boolean(),
    birthDate: z.boolean().describe("Whether the form asks for a date of birth"),
    offers: z.string(),
    turnstile: z.boolean(),
    shown: z.string().nullable(),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["customer", "public"],
  toolOnly: true,
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    assertCalledByOwner(ctx, "intake.firstOpen", input.object);
    const free = await freeFirstOf(ctx.db, input.object);
    const visitor = ctx.principal.kind === "public";
    const runtime = ctx.intake ?? NO_INTAKE_RUNTIME;
    const mine = free.on && (await mayHaveFree(ctx, free));
    const held =
      ctx.principal.kind === "customer" ? await birthDateOf(ctx.db, ctx.principal.personId) : null;
    return {
      on: free.on,
      mine,
      ids: [...(await freeOnes(ctx.db, free, input.ids))],
      postcode: free.postcodes !== null,
      birthDate: held === null,
      offers: await offersWords(ctx.db),
      turnstile: visitor,
      shown: visitor && free.on ? await runtime.signShown(input.object, ctx.now) : null,
    };
  },
});

export const intakeFirstBook = defineOperation({
  name: "intake.firstBook",
  description:
    "From a pack's tool: books somebody who has never been one of its records free, once (the " +
    "public-write door, ADR 2470). A visitor gives their name, email, mobile and date of birth " +
    "and passes the same checks as a form (Turnstile, the shown time, the hidden field); a " +
    "signed-in customer books as themselves. Refused (rule free_first) when anyone with the same " +
    "address, the same mobile, or the same name and date of birth has been before or had one; a " +
    "visitor is told only that it is for a first visit. No card is asked for and nothing is owed.",
  input: z.object({
    object: objectName,
    id: firstId.describe("What is booked, e.g. the class"),
    name: z.string().max(200).optional(),
    email: z.string().max(320).optional(),
    mobile: z.string().max(50).optional(),
    birthDate: z.string().date().optional(),
    postcode: z.string().max(20).optional(),
    offers: z
      .boolean()
      .optional()
      .describe("Their yes or no to offers by text; left out, not asked"),
    turnstileToken: z.string().max(4096).optional().describe("A visitor's Turnstile token"),
    shown: z.string().max(200).optional().describe("intake.firstOpen's shown token"),
    honeypot: z.string().max(1000).optional().describe("The hidden field a person leaves empty"),
  }),
  output: z.object({ booked: z.literal(true) }),
  permission: "records:write",
  risk: "write",
  audiences: ["customer", "public"],
  publicLimit: { tier: "write", perCaller: {}, group: "intake.firstBook" },
  toolOnly: true,
  hostInternal: true,
  mcp: { expose: false },
  // Who they are is on their Person, never in the audit row's input.
  redact: ["name", "email", "mobile", "birthDate", "postcode", "honeypot", "shown"],
  // Two at once: the lock let the other in first, and the count refused this one whole.
  async explainFailure(error) {
    if (error.code !== "conflict") return null;
    // A class filled by another booking says so in its own words.
    if ((error.details as { rule?: string } | undefined)?.rule !== "limit_at_once") return null;
    return new ConflictError("Somebody took that place first. Choose a class again.", {
      rule: "free_first",
      reason: "again",
    });
  },
  async handler(input, ctx) {
    assertCalledByOwner(ctx, "intake.firstBook", input.object);
    const verdict = await passDoor(ctx, input.object, input);
    // The hidden field is a script's: it is told it worked. A person who was only quick is asked
    // to press again, since a place they think they have would be worse.
    if (verdict === "honeypot") return { booked: true as const };
    if (verdict === "too_fast") {
      throw new ValidationError("That was quick. Check your details and press Book again.", {
        rule: "intake_again",
      });
    }
    await takeFree(ctx, input);
    return { booked: true as const };
  },
});

export const intakeOperations = [
  intakeOpen,
  intakeAccount,
  intakeSubmit,
  intakeFirstOpen,
  intakeFirstBook,
] as const;
