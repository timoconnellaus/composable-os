// Proof that someone is one of the people a price is for, and who something fits (stage 170, ADRs
// 2300 and 2301).
//
//   proof.kinds            staff: the kinds of proof the business takes, and how long a yes lasts
//   proof.kind.save        settings:manage: add one or change it
//   proof.kind.setOpen     settings:manage: stop or start taking one
//   proof.toCheck          a person with proof:check: what people have sent, oldest first
//   proof.ofPerson         a person with proof:check: one Person's
//   proof.decide           a person with proof:check: yes with a last day, or no with why
//   proof.give             a person with proof:check: a card shown at the desk
//   proof.end              a person with proof:check: it does not count any more
//   me.proof.list/send     a signed-in customer's own, or their dependant's
//   person.postcode.get/set, me.postcode.get/set   where someone lives, for what is for locals
//   person.whoFits         staff and customers: which of some records are for a Person
//
// Whether someone is a student is theirs and the staff's who check it: never an AI's, an
// automation's or pack code's. A price is theirs only after a person's yes.
import { foldPostcode, WHO_NEEDS } from "@composable-os/sdk";
import { sql } from "kysely";
import { z } from "zod";
import { businessDayAt } from "../ages/store.ts";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import { PROOF_KIND_STATES, PROOF_LASTS } from "../fields/proof.ts";
import { newId } from "../ids.ts";
import { notifyStatements } from "../notifications/send.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { attachProofCard, dropProofCards, proofCards } from "../photos/store.ts";
import { queueProofMail } from "../proof/mail.ts";
import { goodUntil, type ProofKindRow, type ProofRow, queueProofYes } from "../proof/store.ts";
import { packPermissionHolders } from "../staffing/rosterers.ts";
import { lookAgain } from "../subscriptions/deals.ts";
import { rowUserId } from "../users.ts";
import { visibleSource } from "../visibility/index.ts";
import { proofsTaken, whoCanOfRecords, whoFits, whoNames, wordsOf } from "../who-can/enforce.ts";
import { PersonFacts } from "../who-can/facts.ts";
import { ownOrDependant, requireSeen } from "./ages.ts";

const personId = z.string().min(1).max(64).describe("The person (per_…)");
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .describe("A day (YYYY-MM-DD) in the business's calendar: the last one it counts");

const CHECK = "proof:check" as const;
const PERSON_ONLY = { actors: ["human"] as const, mcp: { expose: false } };

// --- What the business takes ---------------------------------------------------------------------

const kindOut = z.object({
  id: z.string(),
  name: z.string(),
  ask: z.string().nullable().describe("What to show, as the person reads it"),
  lasts: z.enum(PROOF_LASTS),
  months: z.number().nullable(),
  untilMonth: z.number().nullable(),
  untilDay: z.number().nullable(),
  state: z.enum(PROOF_KIND_STATES),
  nextUntil: z.string().describe("The last day of a yes given today"),
});

const toKind = (row: ProofKindRow, today: string): z.infer<typeof kindOut> => ({
  id: row.id,
  name: row.name,
  ask: row.ask,
  lasts: row.lasts,
  months: row.months === null ? null : Number(row.months),
  untilMonth: row.until_month === null ? null : Number(row.until_month),
  untilDay: row.until_day === null ? null : Number(row.until_day),
  state: row.state,
  nextUntil: goodUntil(row, today),
});

async function kindRow(ctx: HandlerContext, id: string): Promise<ProofKindRow> {
  const row = await ctx.db
    .selectFrom("core_proof_kind")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row) throw new NotFoundError("proof", id);
  return row;
}

export const proofKinds = defineOperation({
  name: "proof.kinds",
  description:
    "The kinds of proof this business takes for a price or an offer (seniors, people who " +
    "work at a company), what someone shows for each, and how long a yes lasts. Read-only.",
  input: z.object({ closed: z.boolean().default(false).describe("With the ones no longer taken") }),
  output: z.object({ items: z.array(kindOut) }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    let query = ctx.db.selectFrom("core_proof_kind").selectAll().orderBy("name").limit(200);
    if (!input.closed) query = query.where("state", "=", "open");
    const today = await businessDayAt(ctx.db, ctx.now);
    return { items: (await query.execute()).map((row) => toKind(row, today)) };
  },
});

export const proofKindSave = defineOperation({
  name: "proof.kind.save",
  description:
    "Add a kind of proof (Senior, the staff of a company) or change one: its name, what to " +
    "show, and how long a yes lasts, so many months or until a day of the year. A change holds " +
    "for the next yes; what someone was given stays as it is.",
  input: z
    .object({
      id: z.string().min(1).max(64).optional().describe("The kind to change; left out: a new one"),
      name: z.string().trim().min(1).max(60),
      ask: z.string().trim().max(200).optional().describe("Your card, with this year on it"),
      lasts: z.enum(PROOF_LASTS).default("months"),
      months: z.number().int().min(1).max(120).default(12),
      untilMonth: z.number().int().min(1).max(12).optional(),
      untilDay: z.number().int().min(1).max(31).optional(),
    })
    .strict(),
  output: kindOut,
  permission: "settings:manage",
  risk: "write",
  alwaysReview: ["assistant", "mcp"],
  async handler(input, ctx) {
    if (input.lasts === "until" && !(input.untilMonth && input.untilDay)) {
      throw new ValidationError("Say the day of the year it lasts until", { field: "untilDay" });
    }
    const named = await ctx.db
      .selectFrom("core_proof_kind")
      .select("id")
      .where(sql<boolean>`lower(name) = lower(${input.name})`)
      .where("state", "=", "open")
      .executeTakeFirst();
    if (named && named.id !== input.id) {
      throw new ConflictError(`There is already a kind of proof called ${input.name}`, {
        rule: "proof_name",
        field: "name",
      });
    }
    const values = {
      name: input.name,
      ask: input.ask || null,
      lasts: input.lasts,
      months: input.lasts === "months" ? input.months : null,
      until_month: input.lasts === "until" ? (input.untilMonth ?? null) : null,
      until_day: input.lasts === "until" ? (input.untilDay ?? null) : null,
      updated_at: ctx.now,
      updated_by: rowUserId(ctx.user),
    };
    const today = await businessDayAt(ctx.db, ctx.now);
    if (input.id) {
      const before = await kindRow(ctx, input.id);
      ctx.write(ctx.db.updateTable("core_proof_kind").set(values).where("id", "=", before.id));
      return toKind({ ...before, ...values }, today);
    }
    const row = {
      id: newId("proof"),
      state: "open" as const,
      created_at: ctx.now,
      created_by: rowUserId(ctx.user),
      ...values,
    };
    ctx.write(ctx.db.insertInto("core_proof_kind").values(row));
    return toKind(row, today);
  },
});

export const proofKindSetOpen = defineOperation({
  name: "proof.kind.setOpen",
  description:
    "Stop taking a kind of proof, or take it again. Stopped, nobody can send it or be given it; " +
    "whoever has a yes keeps it until its last day.",
  input: z.object({ id: z.string().min(1).max(64), open: z.boolean() }).strict(),
  output: kindOut,
  permission: "settings:manage",
  risk: "write",
  alwaysReview: ["assistant", "mcp"],
  async handler(input, ctx) {
    const row = await kindRow(ctx, input.id);
    const set = {
      state: input.open ? ("open" as const) : ("closed" as const),
      updated_at: ctx.now,
      updated_by: rowUserId(ctx.user),
    };
    ctx.write(ctx.db.updateTable("core_proof_kind").set(set).where("id", "=", row.id));
    return toKind({ ...row, ...set }, await businessDayAt(ctx.db, ctx.now));
  },
});

// --- Checking it ---------------------------------------------------------------------------------

const proofOut = z.object({
  id: z.string(),
  personId: z.string(),
  personName: z.string(),
  kindId: z.string(),
  kind: z.string(),
  state: z.enum(["waiting", "approved", "refused", "ended"]),
  sentBy: z.enum(["person", "guardian", "staff"]),
  sentAt: z.string(),
  goodUntil: z.string().nullable(),
  suggestedUntil: z.string().describe("The last day of a yes given today"),
  words: z.string().nullable().describe("Why not, as they read it"),
  decidedAt: z.string().nullable(),
  cardId: z
    .string()
    .nullable()
    .describe("The photo of the card (mfl_…, opened with photo.open), until it is answered"),
});

async function proofsWhere(
  ctx: HandlerContext,
  where: { state?: "waiting"; personId?: string },
): Promise<z.infer<typeof proofOut>[]> {
  let query = ctx.db
    .selectFrom("core_person_proof as p")
    .innerJoin("core_proof_kind as k", "k.id", "p.kind_id")
    .innerJoin("core_person as n", "n.id", "p.person_id")
    .select([
      "p.id",
      "p.person_id",
      "p.kind_id",
      "p.state",
      "p.sent_by",
      "p.sent_at",
      "p.good_until",
      "p.words",
      "p.decided_at",
      "k.name",
      "k.lasts",
      "k.months",
      "k.until_month",
      "k.until_day",
      "n.display_name",
    ])
    .where("n.deleted_at", "is", null)
    .limit(200);
  query = where.state
    ? query.where("p.state", "=", where.state).orderBy("p.sent_at")
    : query.orderBy("p.sent_at", "desc");
  if (where.personId) query = query.where("p.person_id", "=", where.personId);
  const today = await businessDayAt(ctx.db, ctx.now);
  const rows = await query.execute();
  const cards = await proofCards(
    ctx.db,
    rows.filter((row) => row.state === "waiting").map((row) => row.id),
  );
  return rows.map((row) => ({
    id: row.id,
    personId: row.person_id,
    personName: row.display_name,
    kindId: row.kind_id,
    kind: row.name,
    // Over the day after its last, whether or not the sweep has been.
    state:
      row.state === "approved" && String(row.good_until) < today ? ("ended" as const) : row.state,
    sentBy: row.sent_by,
    sentAt: row.sent_at,
    goodUntil: row.good_until === null ? null : String(row.good_until),
    suggestedUntil: goodUntil(row, today),
    words: row.words,
    decidedAt: row.decided_at,
    cardId: cards.get(row.id) ?? null,
  }));
}

export const proofToCheck = defineOperation({
  name: "proof.toCheck",
  description:
    "The proof people have sent that nobody has checked yet, oldest first, with the last day a " +
    "yes today would give. For a person on the staff with proof:check only. Read-only.",
  input: z.object({}),
  output: z.object({ items: z.array(proofOut) }),
  permission: CHECK,
  risk: "read",
  ...PERSON_ONLY,
  async handler(_input, ctx) {
    return { items: await proofsWhere(ctx, { state: "waiting" }) };
  },
});

export const proofOfPerson = defineOperation({
  name: "proof.ofPerson",
  description:
    "One person's proof, newest first: what counts now and until when, what waits to be checked, " +
    "and what is over. For a person on the staff with proof:check only. Read-only.",
  input: z.object({ personId }),
  output: z.object({ items: z.array(proofOut) }),
  permission: CHECK,
  risk: "read",
  ...PERSON_ONLY,
  async handler(input, ctx) {
    await requireSeen(ctx, input.personId);
    return { items: await proofsWhere(ctx, { personId: input.personId }) };
  },
});

async function proofRow(ctx: HandlerContext, id: string): Promise<ProofRow> {
  const row = await ctx.db
    .selectFrom("core_person_proof")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row) throw new NotFoundError("proof", id);
  await requireSeen(ctx, row.person_id);
  return row;
}

function lastDay(asked: string | undefined, kind: ProofKindRow, today: string): string {
  const until = asked ?? goodUntil(kind, today);
  if (Number.isNaN(Date.parse(`${until}T00:00:00Z`)) || until < today) {
    throw new ValidationError("Pick today or a later day", { field: "goodUntil", rule: "past" });
  }
  return until;
}

const decided = z.object({ id: z.string(), goodUntil: z.string().nullable() });

export const proofDecide = defineOperation({
  name: "proof.decide",
  description:
    "Say yes or no to the proof someone sent. A yes has a last day (left out: what this kind " +
    "usually lasts) and makes its prices theirs from now; a no says why, in words they read. " +
    "They are emailed either way (a child's parents or guardians are). Only a person on the " +
    "staff with proof:check can do this. Audited.",
  input: z
    .object({
      id: z.string().min(1).max(64).describe("The proof (ppf_…)"),
      yes: z.boolean(),
      goodUntil: day.optional(),
      words: z.string().trim().max(300).optional().describe("Why not, as they read it"),
    })
    .strict(),
  output: decided,
  permission: CHECK,
  risk: "write",
  redact: ["words"],
  ...PERSON_ONLY,
  async handler(input, ctx) {
    const row = await proofRow(ctx, input.id);
    if (row.state !== "waiting") {
      throw new ConflictError("Somebody has already answered this one.", { rule: "proof_decided" });
    }
    if (!input.yes) {
      ctx.write(
        ctx.db
          .updateTable("core_person_proof")
          .set((eb) => ({
            state: "refused",
            words: input.words || null,
            decided_by: rowUserId(ctx.user),
            decided_at: ctx.now,
            rev: eb("rev", "+", 1),
          }))
          .where("id", "=", row.id)
          .where("state", "=", "waiting"),
      );
      dropProofCards(ctx, [row.person_id]);
      await queueProofMail(ctx, "proof_refused", { id: row.id, personId: row.person_id });
      return { id: row.id, goodUntil: null };
    }
    const kind = await kindRow(ctx, row.kind_id);
    const today = await businessDayAt(ctx.db, ctx.now);
    const until = lastDay(input.goodUntil, kind, today);
    await queueProofYes(ctx, { personId: row.person_id, kind, until, by: ctx.user.id, today }, row);
    return { id: row.id, goodUntil: until };
  },
});

export const proofGive = defineOperation({
  name: "proof.give",
  description:
    "Record that someone showed their proof at the desk: its prices are theirs from now, until " +
    "the last day given (left out: what this kind usually lasts). Replaces the one they had. " +
    "Only a person on the staff with proof:check can do this. Audited.",
  input: z
    .object({ personId, kindId: z.string().min(1).max(64), goodUntil: day.optional() })
    .strict(),
  output: decided,
  permission: CHECK,
  risk: "write",
  ...PERSON_ONLY,
  async handler(input, ctx) {
    await requireSeen(ctx, input.personId);
    const kind = await kindRow(ctx, input.kindId);
    if (kind.state !== "open") throw notTaken(kind);
    const today = await businessDayAt(ctx.db, ctx.now);
    const until = lastDay(input.goodUntil, kind, today);
    const id = await queueProofYes(
      ctx,
      { personId: input.personId, kind, until, by: ctx.user.id, today },
      null,
    );
    return { id, goodUntil: until };
  },
});

const notTaken = (kind: ProofKindRow) =>
  new ConflictError(`${kind.name} proof is not taken at the moment.`, { rule: "proof_closed" });

export const proofEnd = defineOperation({
  name: "proof.end",
  description:
    "Say that someone's proof does not count any more (they left the company). What they have " +
    "bought stays; a membership at its price moves to the usual one from its next payment, once " +
    "they have been told. Only a person on the staff with proof:check can do this. Audited.",
  input: z.object({ id: z.string().min(1).max(64).describe("The proof (ppf_…)") }).strict(),
  output: z.object({ id: z.string() }),
  permission: CHECK,
  risk: "write",
  ...PERSON_ONLY,
  async handler(input, ctx) {
    const row = await proofRow(ctx, input.id);
    if (row.state !== "approved") {
      throw new ConflictError("This proof does not count now.", { rule: "proof_over" });
    }
    ctx.write(
      ctx.db
        .updateTable("core_person_proof")
        .set((eb) => ({
          state: "ended",
          decided_by: rowUserId(ctx.user),
          decided_at: ctx.now,
          rev: eb("rev", "+", 1),
        }))
        .where("id", "=", row.id)
        .where("state", "=", "approved"),
    );
    lookAgain(ctx, [row.person_id]);
    return { id: row.id };
  },
});

// --- A customer's own ----------------------------------------------------------------------------

const forPerson = z
  .string()
  .min(1)
  .max(64)
  .optional()
  .describe("Someone you act for (per_…); leave out for yourself");

const CUSTOMER = {
  actors: ["human"] as const,
  audiences: ["customer"] as const,
  hostInternal: true,
  mcp: { expose: false },
};

const mineOut = z.object({
  items: z
    .array(
      z.object({
        kindId: z.string(),
        name: z.string(),
        ask: z.string().nullable().describe("What to show"),
        state: z
          .enum(["none", "waiting", "approved", "refused", "ended"])
          .describe("Where theirs is: none sent yet, being checked, good, not accepted, or over"),
        goodUntil: z.string().nullable(),
        words: z.string().nullable().describe("Why it was not accepted"),
        checking: z.boolean().describe("A newer one is being checked while this one still counts"),
      }),
    )
    .describe("Each kind of proof the business takes, with yours"),
});

export const meProofList = defineOperation({
  name: "me.proof.list",
  description:
    "The kinds of proof this business takes for its prices, and where yours is with each, or that " +
    "of someone you act for, as a signed-in customer. Read-only.",
  input: z.object({ personId: forPerson }).strict(),
  output: mineOut,
  permission: "records:read",
  risk: "read",
  ...CUSTOMER,
  async handler(input, ctx) {
    const { personId: id } = await ownOrDependant(ctx, input.personId);
    const [kinds, rows, today] = await Promise.all([
      ctx.db.selectFrom("core_proof_kind").selectAll().orderBy("name").limit(200).execute(),
      ctx.db
        .selectFrom("core_person_proof")
        .selectAll()
        .where("person_id", "=", id)
        .orderBy("sent_at", "desc")
        .limit(200)
        .execute(),
      businessDayAt(ctx.db, ctx.now),
    ]);
    return {
      items: kinds.flatMap((kind) => {
        const own = rows.filter((row) => row.kind_id === kind.id);
        const good = own.find((r) => r.state === "approved" && String(r.good_until) >= today);
        const waiting = own.find((r) => r.state === "waiting");
        const shown = good ?? waiting ?? own[0];
        if (kind.state !== "open" && !good && !waiting) return [];
        return [
          {
            kindId: kind.id,
            name: kind.name,
            ask: kind.ask,
            state: !shown
              ? ("none" as const)
              : shown.state === "approved" && !good
                ? ("ended" as const)
                : shown.state,
            goodUntil: shown?.good_until ? String(shown.good_until) : null,
            words: shown?.state === "refused" ? shown.words : null,
            checking: Boolean(good && waiting),
          },
        ];
      }),
    };
  },
});

export const meProofSend = defineOperation({
  name: "me.proof.send",
  description:
    "Ask for a price that needs proof, for yourself or someone you act for, as a signed-in " +
    "customer: with a private photo of your card, or none when you will show it at the desk. The " +
    "business is told to check it, and the photo is deleted once they have. The price is yours " +
    "once they say yes. One at a time for each kind.",
  input: z
    .object({
      kindId: z.string().min(1).max(64),
      personId: forPerson,
      photoId: z
        .string()
        .startsWith("mfl_")
        .max(64)
        .optional()
        .describe("A photo of the card, sent first as a private file of whoever it is for"),
    })
    .strict(),
  output: z.object({ id: z.string() }),
  permission: "records:write",
  risk: "write",
  ...CUSTOMER,
  async handler(input, ctx) {
    const { personId: id, self } = await ownOrDependant(ctx, input.personId);
    const kind = await kindRow(ctx, input.kindId);
    if (kind.state !== "open") throw notTaken(kind);
    const waiting = await ctx.db
      .selectFrom("core_person_proof")
      .select("id")
      .where("person_id", "=", id)
      .where("kind_id", "=", kind.id)
      .where("state", "=", "waiting")
      .executeTakeFirst();
    if (waiting) {
      throw new ConflictError("We already have this one and will check it.", {
        rule: "proof_waiting",
      });
    }
    const proof = newId("personProof");
    ctx.write(
      ctx.db.insertInto("core_person_proof").values({
        id: proof,
        person_id: id,
        kind_id: kind.id,
        state: "waiting",
        sent_by: self ? "person" : "guardian",
        sent_at: ctx.now,
      }),
    );
    if (input.photoId && ctx.principal.kind === "customer") {
      const { customerId } = ctx.principal;
      await attachProofCard(ctx, input.photoId, { id: proof, personId: id, customerId });
    }
    // Whoever checks them is told once a day at most for each kind: the queue holds the rest.
    const checkers = await packPermissionHolders(ctx.db, [CHECK], null);
    const notice = await notifyStatements(
      ctx.db,
      {
        to: checkers.map((userId) => ({ userId })),
        type: "system.message",
        title: `${kind.name}: a card to check`,
        body: "Someone has asked for this price. It's theirs once you say yes.",
        link: { kind: "record", object: "person", id },
        humanOnly: true,
        dedupeKey: `proof:${kind.id}:${await businessDayAt(ctx.db, ctx.now)}`,
        source: { actor: ctx.principal.kind },
      },
      ctx.now,
    );
    ctx.write(...notice.statements);
    return { id: proof };
  },
});

// --- Where someone lives -------------------------------------------------------------------------

const postcodeSchema = z
  .string()
  .trim()
  .min(2)
  .max(12)
  .regex(/^[A-Za-z0-9][A-Za-z0-9 -]*$/, "A postcode has letters, digits and spaces");
const postcodeOut = z.object({ postcode: z.string().nullable() });

async function postcodeOf(ctx: HandlerContext, id: string): Promise<string | null> {
  const row = await ctx.db
    .selectFrom("core_person_postcode")
    .select("postcode")
    .where("person_id", "=", id)
    .executeTakeFirst();
  return row?.postcode ?? null;
}

function setPostcode(
  ctx: HandlerContext,
  id: string,
  postcode: string | null,
  by: "person" | "guardian" | "staff",
): void {
  if (postcode === null) {
    ctx.write(ctx.db.deleteFrom("core_person_postcode").where("person_id", "=", id));
    return;
  }
  const values = {
    postcode: foldPostcode(postcode),
    given_by: by,
    set_by: by === "staff" ? rowUserId(ctx.user) : null,
    set_at: ctx.now,
  };
  const insert = ctx.db.insertInto("core_person_postcode").values({ person_id: id, ...values });
  ctx.write(
    // Given by a member: one given meanwhile fails the batch, never replaced unseen.
    by === "staff" ? insert.onConflict((oc) => oc.column("person_id").doUpdateSet(values)) : insert,
  );
}

export const personPostcodeGet = defineOperation({
  name: "person.postcode.get",
  description:
    "The postcode someone lives in, which decides what is theirs of the things for locals. Null " +
    "when nobody has given it. Read-only.",
  input: z.object({ personId }),
  output: postcodeOut,
  permission: "records:read",
  risk: "read",
  ...PERSON_ONLY,
  async handler(input, ctx) {
    await requireSeen(ctx, input.personId);
    return { postcode: await postcodeOf(ctx, input.personId) };
  },
});

export const personPostcodeSet = defineOperation({
  name: "person.postcode.set",
  description:
    "Record or change the postcode someone lives in (null removes it). It decides what is theirs " +
    "of the things for locals, from the next purchase. Only a person on the staff.",
  input: z.object({ personId, postcode: postcodeSchema.nullable() }).strict(),
  output: postcodeOut,
  permission: "records:write",
  risk: "write",
  redact: ["postcode"],
  ...PERSON_ONLY,
  async handler(input, ctx) {
    await requireSeen(ctx, input.personId);
    setPostcode(ctx, input.personId, input.postcode, "staff");
    return { postcode: input.postcode === null ? null : foldPostcode(input.postcode) };
  },
});

export const mePostcodeGet = defineOperation({
  name: "me.postcode.get",
  description:
    "The postcode the business has for you, or for someone you act for, as a signed-in customer. " +
    "Null when none is held. Read-only.",
  input: z.object({ personId: forPerson }).strict(),
  output: postcodeOut,
  permission: "records:read",
  risk: "read",
  ...CUSTOMER,
  async handler(input, ctx) {
    const { personId: id } = await ownOrDependant(ctx, input.personId);
    return { postcode: await postcodeOf(ctx, id) };
  },
});

export const mePostcodeSet = defineOperation({
  name: "me.postcode.set",
  description:
    "Give the postcode you live in, or that of someone you act for, as a signed-in customer, for " +
    "prices that are for locals. Given once: the business changes it after that.",
  input: z.object({ postcode: postcodeSchema, personId: forPerson }).strict(),
  output: postcodeOut,
  permission: "records:write",
  risk: "write",
  redact: ["postcode"],
  ...CUSTOMER,
  async handler(input, ctx) {
    const { personId: id, self } = await ownOrDependant(ctx, input.personId);
    const held = await postcodeOf(ctx, id);
    const postcode = foldPostcode(input.postcode);
    if (held === postcode) return { postcode };
    if (held) {
      throw new ConflictError("We already have your postcode. Ask us to change it.", {
        rule: "postcode_held",
      });
    }
    setPostcode(ctx, id, postcode, self ? "person" : "guardian");
    return { postcode };
  },
});

// --- What fits -----------------------------------------------------------------------------------

const fitOut = z.object({
  id: z.string(),
  words: z.string().nullable(),
  fits: z.boolean(),
  needs: z.enum(WHO_NEEDS).nullable(),
  proofs: z
    .array(z.object({ id: z.string(), name: z.string() }))
    .describe("The kinds of proof that would open it"),
});

export const personWhoFits = defineOperation({
  name: "person.whoFits",
  description:
    "Which of some records that say who can have them (plans, prices, passes, tickets, offers) are " +
    "for a person today. fits says so; words says who each is for, null when anyone; needs says " +
    "what would open one that is not: a proof to send, one being checked, or a postcode. Staff ask " +
    "about anyone they see; a customer about themselves or someone they act for; a visitor is told " +
    "who each is for. Read-only.",
  input: z.object({
    object: z.string().min(1).max(81).describe("The object, e.g. x.memberships.plan"),
    ids: z.array(z.string().min(1).max(64)).min(1).max(200),
    personId: personId.optional().describe("Who; a customer may leave it out for themselves"),
  }),
  output: z.object({
    personId: z.string().nullable().describe("Who it is about; null for a visitor"),
    items: z.array(fitOut),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  publicLimit: { tier: "read" },
  hostInternal: true,
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const object = getObject(input.object);
    if (!object?.whoCan) {
      throw new ValidationError(`${input.object} does not say who can have it`, {
        object: input.object,
      });
    }
    let id: string | null;
    if (ctx.principal.kind === "customer") {
      id = (await ownOrDependant(ctx, input.personId)).personId;
    } else if (ctx.principal.kind === "public") id = null;
    else {
      if (!input.personId) throw new ValidationError("personId is required", { field: "personId" });
      await requireSeen(ctx, input.personId);
      id = input.personId;
    }
    // Only what the caller may see: who a hidden price is for is the business's.
    // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
    const seen = (await (ctx.db as any)
      .selectFrom(visibleSource(ctx, object))
      .select("id")
      .where("id", "in", [...new Set(input.ids)])
      .execute()) as { id: string }[];
    const found = await whoCanOfRecords(
      ctx.db,
      object,
      seen.map((row) => row.id),
    );
    const names = await whoNames(ctx.db, [...found.values()]);
    const facts = id ? new PersonFacts(ctx.db, id, ctx.now) : null;
    const items: z.infer<typeof fitOut>[] = [];
    for (const record of [...new Set(input.ids)]) {
      const values = found.get(record);
      if (!values) continue;
      const answer = await whoFits(values, facts);
      items.push({
        id: record,
        words: wordsOf(values, names),
        fits: answer.fits,
        needs: answer.fits ? null : answer.needs,
        proofs: answer.fits ? [] : proofsTaken(values, names),
      });
    }
    return { personId: id, items };
  },
});

export const proofOperations = [
  proofKinds,
  proofKindSave,
  proofKindSetOpen,
  proofToCheck,
  proofOfPerson,
  proofDecide,
  proofGive,
  proofEnd,
  meProofList,
  meProofSend,
  personPostcodeGet,
  personPostcodeSet,
  mePostcodeGet,
  mePostcodeSet,
  personWhoFits,
] as const;
