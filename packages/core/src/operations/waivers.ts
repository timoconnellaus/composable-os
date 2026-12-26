// Waivers (stage 178, ADRs 2380 and 2381): how long a signature lasts, who signs, where, who
// witnesses it, and a guest's link to sign from.
//
//   agreement.rules             staff (records:read): each document's rules
//   agreement.rules.save        staff (agreements:manage), a person only
//   agreement.witness           staff (agreements:desk), a person only: sign as the witness
//   agreement.link.send         staff (agreements:desk), a person only: email a guest a link
//   agreement.link.view, .sign  the holder of an emailed link (public, reviewed: ADR 0402)
//
// How long, who and where are policy, and signing is identity: no AI, automation or code calls any
// of them but the first.
import { sql } from "kysely";
import { z } from "zod";
import { planAcceptance } from "../agreements/accept.ts";
import { answersSchema, signatureSchema, typedNameSchema } from "../agreements/capture.ts";
import { businessName, firstNameOf, sendCopiesNow } from "../agreements/copy.ts";
import { bumpRev } from "../agreements/documents.ts";
import { isMinor, personFacts, waitsForWitness } from "../agreements/due.ts";
import { dueToSign, linkFor, sendLink } from "../agreements/links.ts";
import { ASKED_OF, type DocumentRule, loadRules, placesOn } from "../agreements/rules.ts";
import { sendWaiverMailNow } from "../agreements/waiver-mail.ts";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";
import { rowUserId } from "../users.ts";
import { versionOut, versionsById } from "./agreement-acceptance.ts";

const id = (what: string) => z.string().min(1).max(64).describe(what);

const ruleSchema = z.object({
  documentId: z.string(),
  title: z.string(),
  kind: z.string(),
  state: z.enum(["draft", "live"]),
  points: z.array(z.string()).describe("Where it is asked (agreement.points)"),
  lastsMonths: z.number().nullable().describe("How long a signature lasts; null for ever"),
  asks: z.array(z.enum(ASKED_OF)).describe("Who signs. A parent signs for a child"),
  witness: z
    .boolean()
    .describe(
      "Staff sign as the witness of what is signed since it was turned on, before it lets anyone in",
    ),
  partOf: z.string().nullable().describe("The document it is signed with (agd_…)"),
  places: z.array(z.string()).describe("The locations it is asked at; empty: all of them"),
});

const out = (
  doc: { id: string; title: string; kind: string; state: "draft" | "live"; points: string[] },
  rule: DocumentRule,
): z.infer<typeof ruleSchema> => ({
  documentId: doc.id,
  title: doc.title,
  kind: doc.kind,
  state: doc.state,
  points: doc.points,
  lastsMonths: rule.lastsMonths,
  asks: [...(rule.asks ?? ASKED_OF)],
  witness: rule.witnessFrom !== null,
  partOf: rule.partOf,
  places: [...rule.places],
});

/** Every document still in use, with its rules. */
async function rulesNow(ctx: HandlerContext): Promise<z.infer<typeof ruleSchema>[]> {
  const docs = await ctx.db
    .selectFrom("core_agreement_document as d")
    .leftJoin("core_agreement_version as v", "v.id", "d.current_version_id")
    .select(["d.id", "d.kind", "d.state", "d.draft_title", "v.title"])
    .where("d.state", "in", ["draft", "live"])
    .orderBy("d.created_at")
    .orderBy("d.id")
    .execute();
  const ids = docs.map((d) => d.id);
  const [rules, points] = await Promise.all([
    loadRules(ctx.db, ids),
    ctx.db
      .selectFrom("core_agreement_point")
      .select(["document_id", "point"])
      .where("document_id", "in", jsonList(ids.length ? ids : [""]))
      .orderBy("point")
      .execute(),
  ]);
  return docs.map((doc) =>
    out(
      {
        id: doc.id,
        title: doc.title ?? doc.draft_title,
        kind: doc.kind,
        state: doc.state as "draft" | "live",
        points: points.filter((p) => p.document_id === doc.id).map((p) => p.point),
      },
      rules(doc.id),
    ),
  );
}

export const agreementRules = defineOperation({
  name: "agreement.rules",
  description:
    "The rules beside each agreement document in use: how many months a signature lasts (null for " +
    "ever), who signs it (customers, visitors, guests, watchers), whether staff witness it, the " +
    "document it is signed with, and the locations it is asked at (empty: all). Read-only.",
  input: z.object({}),
  output: z.object({
    items: z.array(ruleSchema),
    placesOn: z.boolean().describe("Extra words by location are turned on (care.updateSettings)"),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    const [items, places] = await Promise.all([rulesNow(ctx), placesOn(ctx.db)]);
    return { items, placesOn: places };
  },
});

export const agreementRulesSave = defineOperation({
  name: "agreement.rules.save",
  description:
    "Change the rules beside an agreement document, those named only. How long it lasts and the " +
    "witness hold for signatures from now on; what was signed keeps its day and waits for nobody. A document signed with another " +
    "(partOf) follows that one's rules and adds only its locations. Only a person on the staff " +
    "with agreements:manage.",
  input: z
    .object({
      documentId: id("The document (agd_…)"),
      lastsMonths: z.number().int().min(1).max(120).nullable().optional(),
      asks: z.array(z.enum(ASKED_OF)).min(1, "Choose who signs").max(4).optional(),
      witness: z.boolean().optional(),
      partOf: id("The document it is signed with (agd_…)").nullable().optional(),
      places: z.array(id("A location (loc_…)")).max(200).optional(),
    })
    .strict(),
  output: ruleSchema,
  permission: "agreements:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const all = await rulesNow(ctx);
    const before = all.find((d) => d.documentId === input.documentId);
    if (!before) throw new NotFoundError("agreement document", input.documentId);
    const after = {
      ...before,
      ...(input.lastsMonths !== undefined ? { lastsMonths: input.lastsMonths } : {}),
      ...(input.asks ? { asks: ASKED_OF.filter((as) => input.asks?.includes(as)) } : {}),
      ...(input.witness !== undefined ? { witness: input.witness } : {}),
      ...(input.partOf !== undefined ? { partOf: input.partOf } : {}),
      ...(input.places ? { places: [...new Set(input.places)] } : {}),
    };
    if (before.kind === "health" && input.lastsMonths) {
      throw new ValidationError("A health form asks again by its own setting, in the form.", {
        rule: "agreement_lasts",
        field: "lastsMonths",
      });
    }
    // Taking either away is always allowed; adding one waits for the switch.
    if ((input.partOf || input.places?.length) && !(await placesOn(ctx.db))) {
      throw new ForbiddenError("Turn on extra words by location first.", {
        rule: "agreement_places_off",
      });
    }
    if (input.partOf) {
      const base = all.find((d) => d.documentId === input.partOf);
      if (!base) throw new NotFoundError("agreement document", input.partOf);
      const problem =
        base.documentId === before.documentId
          ? "A document is not part of itself."
          : base.partOf
            ? `${base.title} is part of another document already. Choose that one.`
            : all.some((d) => d.partOf === before.documentId)
              ? `Other words are signed with ${before.title}, so it can't be part of another.`
              : before.kind === "health" || base.kind === "health"
                ? "A health form is signed on its own."
                : null;
      if (problem) throw new ValidationError(problem, { rule: "agreement_part", field: "partOf" });
    }
    if (input.places?.length) {
      const known = await ctx.db
        .selectFrom("core_location")
        .select("id")
        .where("id", "in", jsonList(input.places))
        .execute();
      const missing = input.places.find((place) => !known.some((l) => l.id === place));
      if (missing) throw new NotFoundError("location", missing);
    }
    const values = {
      lasts_months: after.lastsMonths,
      asks: JSON.stringify(after.asks),
      // From now on: what was signed before never waits for one.
      ...(after.witness === before.witness ? {} : { witness_from: after.witness ? ctx.now : null }),
      part_of: after.partOf,
      updated_at: ctx.now,
      updated_by: rowUserId(ctx.user) ?? ctx.user.id,
    };
    ctx.write(
      ctx.db
        .insertInto("core_agreement_rule")
        .values({ document_id: before.documentId, ...values })
        .onConflict((oc) => oc.column("document_id").doUpdateSet(values)),
    );
    if (input.places) {
      ctx.write(
        ctx.db.deleteFrom("core_agreement_place").where("document_id", "=", before.documentId),
        ...after.places.map((place) =>
          ctx.db
            .insertInto("core_agreement_place")
            .values({ document_id: before.documentId, location_id: place }),
        ),
      );
    }
    ctx.write(bumpRev(ctx.db));
    const named = ({ lastsMonths, asks, witness, partOf, places }: typeof after) => ({
      lastsMonths,
      asks,
      witness,
      partOf,
      places,
    });
    ctx.recordChange({
      object: "agreementDocument",
      id: before.documentId,
      action: "update",
      before: named(before),
      after: named(after),
    });
    return after;
  },
});

/** Whether a Person is the signed-in member of staff, who is a customer too: by their address. */
async function isTheirs(ctx: HandlerContext, personId: string): Promise<boolean> {
  const { rows } = await sql<{ one: number }>`SELECT 1 AS one
    WHERE EXISTS (SELECT 1 FROM core_person_emails e
        WHERE e.person_id = ${personId} AND lower(e.email) = lower(${ctx.user.email}))
      OR EXISTS (SELECT 1 FROM core_customer c
        WHERE c.person_id = ${personId} AND lower(c.email) = lower(${ctx.user.email}))`.execute(
    ctx.db,
  );
  return rows.length > 0;
}

export const agreementWitness = defineOperation({
  name: "agreement.witness",
  description:
    "Sign as the witness of somebody's signature: type your name. It is kept with the signature, " +
    "with the time and your account, and never changed. Only a person on the staff with " +
    "agreements:desk, on their own signed-in screen.",
  input: z
    .object({ acceptanceId: id("The acceptance (aga_…)"), typedName: typedNameSchema })
    .strict(),
  output: z.object({ acceptanceId: z.string(), typedName: z.string(), at: z.string() }),
  permission: "agreements:desk",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const row = await ctx.db
      .selectFrom("core_agreement_acceptance as a")
      .leftJoin("core_agreement_witness as w", "w.acceptance_id", "a.id")
      .select([
        "a.id",
        "a.document_id",
        "a.person_id",
        "a.agent_person_id",
        "a.accepted_at",
        "a.erased_at",
        "w.typed_name",
      ])
      .where("a.id", "=", input.acceptanceId)
      .executeTakeFirst();
    if (!row?.person_id || row.erased_at) throw new NotFoundError("acceptance", input.acceptanceId);
    await ctx.records.get("person", row.person_id);
    if (row.typed_name) {
      throw new ConflictError(`${row.typed_name} witnessed this already.`, {
        rule: "agreement_witnessed",
      });
    }
    const rule = (await loadRules(ctx.db, [row.document_id]))(row.document_id);
    if (!waitsForWitness(rule, { acceptedAt: row.accepted_at, witnessed: false })) {
      throw new ValidationError("This one needs no witness.", { rule: "agreement_no_witness" });
    }
    if (await isTheirs(ctx, row.agent_person_id ?? row.person_id)) {
      throw new ForbiddenError(
        "This is your own signature. Someone else on the staff witnesses it.",
        {
          rule: "agreement_own_witness",
        },
      );
    }
    ctx.write(
      ctx.db.insertInto("core_agreement_witness").values({
        acceptance_id: row.id,
        user_id: ctx.user.id,
        typed_name: input.typedName,
        witnessed_at: ctx.now,
      }),
    );
    return { acceptanceId: row.id, typedName: input.typedName, at: ctx.now };
  },
});

export const agreementLinkSend = defineOperation({
  name: "agreement.link.send",
  description:
    "Email somebody who comes as a guest or to watch a link to read and sign what is due for " +
    "them, to the address on their record. They need no account. It works for two weeks and once; " +
    "a new one replaces it. Refused for a child, whose parent signs. Only a person on the staff " +
    "with agreements:desk.",
  input: z
    .object({
      personId: id("The person (per_…)"),
      as: z.enum(["guest", "watching"]).default("guest").describe("What they come as"),
    })
    .strict(),
  output: z.object({ id: z.string(), sentTo: z.string(), expiresAt: z.string() }),
  permission: "agreements:desk",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  auditSummary: (output) => ({ id: output.id }),
  redactResult: ["sentTo"],
  async handler(input, ctx) {
    await ctx.records.get("person", input.personId);
    const link = await sendLink(ctx, input.personId, input.as);
    const { db, integrations } = ctx;
    return ctx.afterCommit(async () => {
      await sendWaiverMailNow({ db, integrations, clock: () => new Date(ctx.now) }, link.mailId);
      return { id: link.id, sentTo: link.to, expiresAt: link.expiresAt };
    });
  },
});

// --- The holder of a link -------------------------------------------------------------------------

const linkInput = {
  id: id("The link's id (agl_…)"),
  token: z.string().max(128).describe("The token in the emailed link"),
};
const onLink = {
  audiences: ["staff", "customer", "public"] as ["staff", "customer", "public"],
  actors: ["human"] as ["human"],
  hostInternal: true,
  mcp: { expose: false },
  redact: ["token", "typedName", "agreements"],
};

async function openLink(ctx: HandlerContext, input: { id: string; token: string }) {
  const row = await linkFor(ctx, input.id, input.token);
  if (!row) throw new NotFoundError("signing", input.id);
  return row;
}

async function documentsOn(ctx: HandlerContext, personId: string) {
  const facts = await personFacts(ctx.db, personId, ctx.now);
  if (isMinor(facts)) {
    throw new ForbiddenError("A parent or guardian signs for you. Ask them to sign.", {
      rule: "agreement_minor",
    });
  }
  const due = await dueToSign(ctx.db, personId, facts, ctx.now);
  const versions = await versionsById(ctx, due);
  return due.flatMap((versionId) => versions.get(versionId) ?? []);
}

export const agreementLinkView = defineOperation({
  ...onLink,
  name: "agreement.link.view",
  description:
    "See what a guest is asked to sign before they come, from the link emailed to them: their " +
    "first name, the business and the documents. The link opens this one page, for two weeks. A " +
    "wrong id, a wrong token and an old link are all not found. Read-only.",
  input: z.object(linkInput).strict(),
  output: z.object({
    state: z.enum(["waiting", "signed"]),
    firstName: z.string(),
    business: z.string(),
    watching: z.boolean().describe("They come to watch, not to take part"),
    documents: z.array(versionOut).describe("What to read and agree to, in order"),
  }),
  permission: "records:read",
  risk: "read",
  publicLimit: { tier: "read", addressCounts: "invalid" },
  auditSummary: (output) => ({ state: output.state }),
  async handler(input, ctx) {
    const row = await openLink(ctx, input);
    const documents = row.state === "signed" ? [] : await documentsOn(ctx, row.person_id);
    return {
      // Nothing left to sign (they signed at the desk since) is signed, whoever asked.
      state: documents.length ? ("waiting" as const) : ("signed" as const),
      firstName: await firstNameOf(ctx.db, row.person_id),
      business: (await businessName(ctx.db)).name,
      watching: row.as === "watching",
      documents,
    };
  },
});

export const agreementLinkSign = defineOperation({
  ...onLink,
  name: "agreement.link.sign",
  description:
    "Sign from the emailed link, for yourself: type your name and agree to each document the page " +
    "showed (agreements, one for each). It is done once, and a copy is emailed to you.",
  input: z
    .object({
      ...linkInput,
      typedName: typedNameSchema,
      agreements: z
        .array(
          z
            .object({
              versionId: id("The version read (agv_…)"),
              signature: signatureSchema.optional(),
              answers: answersSchema.optional(),
            })
            .strict(),
        )
        .min(1)
        .max(20),
    })
    .strict(),
  output: z.object({ state: z.literal("signed"), firstName: z.string() }),
  permission: "records:write",
  risk: "write",
  publicLimit: { tier: "write", addressCounts: "invalid" },
  auditSummary: (output) => ({ state: output.state }),
  async handler(input, ctx) {
    const row = await openLink(ctx, input);
    if (row.state === "signed") {
      throw new ConflictError("This is signed already.", { rule: "signing_signed" });
    }
    const due = await documentsOn(ctx, row.person_id);
    if (!due.length) {
      throw new ConflictError("There is nothing left to sign.", { rule: "signing_not_needed" });
    }
    const missing = due.find((d) => !input.agreements.some((a) => a.versionId === d.id));
    if (missing) {
      throw new ValidationError(`Read and agree to ${missing.title} too.`, {
        rule: "agreements_due",
        versionId: missing.id,
      });
    }
    // The link first: the database takes an acceptance from it only once it is signed.
    ctx.write(
      ctx.db
        .updateTable("core_agreement_link")
        .set({ state: "signed", signed_at: ctx.now })
        .where("id", "=", row.id)
        .where("state", "=", "waiting"),
    );
    const copies: string[] = [];
    for (const document of due) {
      const agreed = input.agreements.find((a) => a.versionId === document.id);
      const planned = await planAcceptance(
        ctx.db,
        {
          versionId: document.id,
          personId: row.person_id,
          by: "self",
          linkId: row.id,
          accountId: null,
          email: row.email,
          channel: "link",
          typedName: input.typedName,
          signature: agreed?.signature,
          answers: agreed?.answers,
        },
        ctx.now,
      );
      ctx.write(...planned.statements);
      copies.push(planned.id);
    }
    const firstName = await firstNameOf(ctx.db, row.person_id);
    const { db, integrations } = ctx;
    return ctx.afterCommit(async () => {
      await sendCopiesNow({ db, integrations }, copies);
      return { state: "signed" as const, firstName };
    });
  },
});

export const waiverOperations = [
  agreementRules,
  agreementRulesSave,
  agreementWitness,
  agreementLinkSend,
  agreementLinkView,
  agreementLinkSign,
] as const;
