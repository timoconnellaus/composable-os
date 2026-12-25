// A member who may not agree for themselves asks a parent or guardian to (stage 44, ADR 1900):
//
//   me.agreements.asked     whom they can ask, and what they asked already
//   me.agreements.ask       emails every parent or guardian linked to them
//   me.agreements.askBusiness    nobody is linked: tells the staff who may link one
//
// For a signed-in customer about themselves only. No input names a guardian or an address, nobody
// is given a guardian's address, and asking agrees to nothing: a guardian still agrees through
// me.agreements.accept, which checks the family link in its own commit.
import { jsonColumn } from "@composable-os/db";
import { sql } from "kysely";
import { z } from "zod";
import { grantedSql } from "../agreements/accept.ts";
import {
  ASK_DAILY_MS,
  askAgainFrom,
  canBeAskedAbout,
  dueForChild,
  guardiansToAsk,
  mailKey,
  sendAsksNow,
} from "../agreements/ask.ts";
import { later } from "../agreements/copy.ts";
import { isMinor, personFacts } from "../agreements/due.ts";
import { OperationError, ValidationError } from "../errors.ts";
import { newId } from "../ids.ts";
import { notifyStatements } from "../notifications/send.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import type { CustomerPrincipal } from "../principals.ts";
import { inProductWords } from "../product.ts";

function customerOf(ctx: HandlerContext): CustomerPrincipal {
  if (ctx.principal.kind !== "customer") {
    throw new OperationError("internal", `${ctx.operation} is for a customer's call`);
  }
  return ctx.principal;
}

const about = z.object({
  object: z.string().min(1).max(80).describe("The object, such as a class"),
  id: z.string().min(1).max(64).describe("The record's id"),
});

const askedOut = z.object({
  needsGuardian: z.boolean().describe("A parent or guardian agrees for you"),
  guardians: z
    .array(
      z.object({
        name: z.string(),
        reachable: z.boolean().describe("The business can email them"),
        asked: z.boolean().describe("The open ask was sent, or is on its way, to them"),
      }),
    )
    .describe("The parents and guardians linked to you now"),
  ask: z
    .object({
      documentIds: z.array(z.string()),
      about: about.nullable(),
      askedAt: z.string(),
      againAt: z.string().nullable(),
      askAgainFrom: z.string().describe("From when me.agreements.ask sends it again"),
    })
    .nullable()
    .describe("Your open ask, until someone has agreed to all of it"),
  businessAskedAt: z
    .string()
    .nullable()
    .describe("When you last asked the business to link a parent or guardian, while nobody is"),
  agreed: z
    .object({ about, at: z.string() })
    .nullable()
    .describe("What you were on when you last asked, once all of it has been agreed to"),
});
type Asked = z.infer<typeof askedOut>;

const openAsk = (ctx: HandlerContext, personId: string, kind: "guardian" | "business") =>
  ctx.db
    .selectFrom("core_agreement_ask")
    .selectAll()
    .where("person_id", "=", personId)
    .where("kind", "=", kind)
    .where("done_at", "is", null)
    .executeTakeFirst();

/** What the last finished ask was about, while nothing is due for them. */
async function lastAgreed(ctx: HandlerContext, personId: string): Promise<Asked["agreed"]> {
  const last = await ctx.db
    .selectFrom("core_agreement_ask")
    .select(["about_object", "about_id", "done_at"])
    .where("person_id", "=", personId)
    .where("kind", "=", "guardian")
    .where("done_at", "is not", null)
    .orderBy("done_at", "desc")
    .limit(1)
    .executeTakeFirst();
  if (!last?.done_at || !last.about_object || !last.about_id) return null;
  return (await dueForChild(ctx.db, personId, ctx.now)).length
    ? null
    : { about: { object: last.about_object, id: last.about_id }, at: last.done_at };
}

/**
 * A failed email that certainly never went. Any other failure may have arrived, so it counts; one
 * staff turned down in Approvals never went either, which its approval says.
 */
const NEVER_WENT = ["invalid", "floor_denied", "refused"];

/**
 * An ask's emails to each guardian: `asked` when one is sent, on its way or may have arrived;
 * `held` while one waits for staff to approve it; `count` is all of them; `queued` are the
 * emails not sent yet.
 */
async function askedPeople(ctx: HandlerContext, askId: string) {
  const rows = await ctx.db
    .selectFrom("core_agreement_ask_mail as m")
    .leftJoin("core_pending_action as p", "p.id", "m.pending_action_id")
    .select(["m.id", "m.person_id", "m.state", "m.error", "p.status as approval"])
    .where("m.ask_id", "=", askId)
    .where("m.what", "=", "ask")
    .execute();
  const asked = new Set<string>();
  const held = new Set<string>();
  const count = new Map<string, number>();
  const queued: string[] = [];
  for (const r of rows) {
    count.set(r.person_id, (count.get(r.person_id) ?? 0) + 1);
    if (r.state === "queued") queued.push(r.id);
    if (r.state !== "sent" && (r.approval === "rejected" || r.approval === "expired")) continue;
    if (r.state === "waiting") held.add(r.person_id);
    if (r.state === "cancelled") continue;
    if (r.state === "failed" && NEVER_WENT.includes(r.error ?? "")) continue;
    asked.add(r.person_id);
  }
  return { asked, held, count, queued };
}

async function askedState(ctx: HandlerContext, personId: string): Promise<Asked> {
  const needsGuardian = isMinor(await personFacts(ctx.db, personId, ctx.now));
  if (!needsGuardian) {
    return { needsGuardian, guardians: [], ask: null, businessAskedAt: null, agreed: null };
  }
  const [guardians, ask, business, agreed] = await Promise.all([
    guardiansToAsk(ctx.db, personId),
    openAsk(ctx, personId, "guardian"),
    openAsk(ctx, personId, "business"),
    lastAgreed(ctx, personId),
  ]);
  const people = ask ? (await askedPeople(ctx, ask.id)).asked : new Set<string>();
  return {
    needsGuardian,
    guardians: guardians.map((g) => ({
      name: g.name,
      reachable: g.to !== null,
      asked: people.has(g.personId),
    })),
    ask: ask
      ? {
          documentIds: jsonColumn<string[]>(ask.documents),
          about:
            ask.about_object && ask.about_id
              ? { object: ask.about_object, id: ask.about_id }
              : null,
          askedAt: ask.asked_at,
          againAt: ask.again_at,
          askAgainFrom: askAgainFrom(ask),
        }
      : null,
    businessAskedAt:
      business && !guardians.length ? (business.again_at ?? business.asked_at) : null,
    agreed: ask ? null : agreed,
  };
}

const mine = {
  audiences: ["customer"] as ["customer"],
  hostInternal: true,
  mcp: { expose: false },
};

export const meAgreementsAsked = defineOperation({
  ...mine,
  name: "me.agreements.asked",
  description:
    "For a signed-in customer a parent or guardian agrees for: the parents and guardians linked " +
    "to you, whether each can be asked by email, and what you asked already with " +
    "me.agreements.ask. Names only, never an address. Read-only.",
  input: z.object({}).strict(),
  output: askedOut,
  permission: "records:read",
  risk: "read",
  async handler(_input, ctx) {
    return askedState(ctx, customerOf(ctx).personId);
  },
});

export const meAgreementsAsk = defineOperation({
  ...mine,
  name: "me.agreements.ask",
  description:
    "As a signed-in customer a parent or guardian agrees for: ask every parent or guardian " +
    "linked to you, by email, to agree to what is due for you. You are emailed once nothing you " +
    "asked for is due. Asking again sends nothing until askAgainFrom, unless something new is " +
    "due or someone new is linked. It agrees to nothing and holds no place.",
  input: z
    .object({
      documentIds: z
        .array(z.string().min(1).max(64))
        .min(1)
        .max(50)
        .optional()
        .describe(
          "The documents that stopped you (an agreements_due refusal's); left out: all due",
        ),
      about: about.optional().describe("What you were on when it stopped you, such as a class"),
    })
    .strict(),
  output: askedOut,
  permission: "records:write",
  risk: "write",
  async handler(input, ctx) {
    const me = customerOf(ctx).personId;
    if (!isMinor(await personFacts(ctx.db, me, ctx.now))) {
      throw new ValidationError("You agree for yourself.", { rule: "agreement_not_minor" });
    }
    const due = (await dueForChild(ctx.db, me, ctx.now)).map((d) => d.documentId);
    const wanted = input.documentIds ? due.filter((d) => input.documentIds?.includes(d)) : due;
    if (!wanted.length) {
      throw new ValidationError("Nothing is due for you.", { rule: "agreement_nothing_due" });
    }
    if (input.about) {
      if (!canBeAskedAbout(input.about.object)) {
        throw new ValidationError("This is not something with a time.", { field: "about" });
      }
      // Theirs to read, or not found.
      await ctx.records.get(input.about.object, input.about.id);
    }
    const guardians = (await guardiansToAsk(ctx.db, me)).flatMap((g) =>
      g.to ? [{ personId: g.personId, to: g.to }] : [],
    );
    if (!guardians.length) {
      throw new ValidationError("No parent or guardian linked to you can be emailed.", {
        rule: "agreement_nobody_to_ask",
      });
    }

    const open = await openAsk(ctx, me, "guardian");
    const askId = open?.id ?? newId("agreementAsk");
    let to = guardians;
    let before = new Map<string, number>();
    if (open) {
      const had = jsonColumn<string[]>(open.documents);
      const documents = [...new Set([...had, ...wanted])];
      const again = documents.length > had.length || ctx.now >= askAgainFrom(open);
      const people = await askedPeople(ctx, open.id);
      before = people.count;
      // Again: everyone but those whose email staff still hold. Else only someone linked since, or
      // whom the email never went to.
      const skip = again ? people.held : people.asked;
      to = guardians.filter((g) => !skip.has(g.personId));
      ctx.write(
        ctx.db
          .updateTable("core_agreement_ask")
          .set({
            documents: JSON.stringify(documents),
            ...(input.about ? { about_object: input.about.object, about_id: input.about.id } : {}),
            ...(again ? { again_at: ctx.now } : {}),
          })
          .where("id", "=", open.id)
          .where("done_at", "is", null),
      );
      // One not sent yet is replaced by the one queued below. Only those read above: another press
      // at the same moment has queued its own, which stands in for this one's.
      if (again && people.queued.length) {
        ctx.write(
          ctx.db
            .updateTable("core_agreement_ask_mail")
            .set({ state: "cancelled", next_at: null })
            .where("id", "in", people.queued)
            .where("state", "=", "queued"),
        );
      }
    } else {
      // Two presses at once are one ask: the second insert does nothing, and queues no email.
      ctx.write(
        sql`INSERT INTO core_agreement_ask
            (id, person_id, kind, documents, about_object, about_id, asked_at, checked_at)
          VALUES (${askId}, ${me}, 'guardian', ${JSON.stringify(wanted)},
            ${input.about?.object ?? null}, ${input.about?.id ?? null}, ${ctx.now}, ${ctx.now})
          ON CONFLICT DO NOTHING`.compile(ctx.db),
      );
    }
    // Two presses at once: the update above holds the ask's row, so the second sees the first's
    // email and queues none.
    for (const g of to) {
      const mail = newId("agreementAskMail");
      ctx.write(
        sql`INSERT INTO core_agreement_ask_mail
            (id, ask_id, what, person_id, to_address, state, send_key, next_at, created_at)
          SELECT ${mail}, k.id, 'ask', ${g.personId}, ${g.to}, 'queued', ${mailKey(mail)},
            ${ctx.now}, ${ctx.now}
          FROM core_agreement_ask k WHERE k.id = ${askId} AND k.done_at IS NULL
            AND (SELECT count(*) FROM core_agreement_ask_mail m WHERE m.ask_id = k.id
              AND m.what = 'ask' AND m.person_id = ${g.personId}) = ${before.get(g.personId) ?? 0}`.compile(
          ctx.db,
        ),
      );
    }
    const integrations = ctx.integrations;
    return ctx.afterCommit(async () => {
      await sendAsksNow({ db: ctx.db, integrations }, askId);
      return askedState(ctx, me);
    });
  },
});

export const meAgreementsAskBusiness = defineOperation({
  ...mine,
  name: "me.agreements.askBusiness",
  description:
    "As a signed-in customer a parent or guardian agrees for, with nobody linked to you: tell " +
    "the staff who can link one. Again at most once a day; a repeat sooner tells nobody.",
  input: z.object({}).strict(),
  output: askedOut,
  permission: "records:write",
  risk: "write",
  async handler(_input, ctx) {
    const me = customerOf(ctx).personId;
    const state = await askedState(ctx, me);
    if (!state.needsGuardian) {
      throw new ValidationError("You agree for yourself.", { rule: "agreement_not_minor" });
    }
    if (state.guardians.length) {
      throw new ValidationError("A parent or guardian is linked to you already.", {
        rule: "agreement_guardian_linked",
      });
    }
    const open = await openAsk(ctx, me, "business");
    if (open && ctx.now < later(new Date(open.again_at ?? open.asked_at), ASK_DAILY_MS)) {
      return state;
    }
    const askId = open?.id ?? newId("agreementAsk");
    ctx.write(
      open
        ? ctx.db
            .updateTable("core_agreement_ask")
            .set({ again_at: ctx.now })
            .where("id", "=", open.id)
        : sql`INSERT INTO core_agreement_ask (id, person_id, kind, asked_at, checked_at)
            VALUES (${askId}, ${me}, 'business', ${ctx.now}, ${ctx.now})
            ON CONFLICT DO NOTHING`.compile(ctx.db),
    );
    const { rows: staff } = await sql<{ id: string }>`SELECT id FROM core_user
      WHERE kind = 'human' AND deactivated_at IS NULL AND pack_role IS NULL
        AND (role = 'admin' OR ${grantedSql("people:link")})
      ORDER BY id`.execute(ctx.db);
    const person = await ctx.db
      .selectFrom("core_person")
      .select("display_name")
      .where("id", "=", me)
      .executeTakeFirst();
    if (staff.length) {
      const plan = await notifyStatements(
        ctx.db,
        {
          to: staff.map((s) => ({ userId: s.id })),
          type: "system.message",
          title:
            `${person?.display_name ?? inProductWords("A {term:customer}")} needs a parent or guardian linked`.slice(
              0,
              200,
            ),
          body: "A parent or guardian has to agree for them before they can book. Link one on their page, or record a signed paper form.",
          link: { kind: "record", object: "person", id: me },
          dedupeKey: `agreement-link:${me}:${ctx.now.slice(0, 10)}`,
          source: { actor: "system" },
        },
        ctx.now,
      );
      ctx.write(...plan.statements);
    }
    return { ...state, businessAskedAt: ctx.now };
  },
});

export const agreementAskOperations = [
  meAgreementsAsked,
  meAgreementsAsk,
  meAgreementsAskBusiness,
] as const;
