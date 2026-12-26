// Parents and children (stage 163, ADRs 2230 to 2234). Family links themselves are staff's
// (person-link.ts); what a parent, a child or a grown child does about their own family is here.
//
//   me.family.view            your children, yourself as a child, and what waits for an answer
//   me.family.add             a parent adds a child who is new here
//   me.family.remove          a parent takes a child off their account
//   me.family.signIn          a parent gives a child an address to sign in with
//   me.family.sign            a parent signs that a child may join
//   me.family.askToSign       a child has a parent emailed a link to sign
//   me.family.keepParent      someone turning 18 says whether a parent keeps their access
//   me.family.tooOldOptions   the plans to choose from when someone is too old for theirs
//   me.family.tooOldAnswer    whoever pays chooses
//   signing.view, .sign       the holder of an emailed link (public, reviewed: ADR 0402)
//   family.get                staff: one Person's requests, signature and birthdays to come
//   family.requestAnswer      staff (people:link): link, add, accept or refuse
//   family.askToSign          staff (people:link): email a parent the link
//   family.recordSignature    staff (people:link): one signed on paper
//   family.tooOldOptions/Answer  staff (subscriptions:manage): the same choice, for the family
//   family.sweep              the host's own cron
//
// Every one that changes something is a person's: never the assistant, an MCP client, an automation
// or code. A date of birth, an address and a parent's note stay out of the audit log.
import { flag } from "@composable-os/db";
import { dateIn } from "@composable-os/sdk/display";
import { z } from "zod";
import { ageOn, birthDateSchema } from "../ages/dates.ts";
import { loadAgeSettings } from "../ages/settings.ts";
import { birthDateOf, businessDayAt } from "../ages/store.ts";
import { planAcceptance } from "../agreements/accept.ts";
import { dueForChild } from "../agreements/ask.ts";
import { answersSchema, signatureSchema, typedNameSchema } from "../agreements/capture.ts";
import { businessName, firstNameOf, sendCopiesNow } from "../agreements/copy.ts";
import { isMinor, personFacts } from "../agreements/due.ts";
import { addDaysToDate as addDays } from "../automations/cron.ts";
import { customerCalendar } from "../customers/calendar.ts";
import { ForbiddenError, NotFoundError, OperationError, ValidationError } from "../errors.ts";
import { birthdayAt, sendFamilyMailNow, TURNED_18, tooOldWords } from "../family/mail.ts";
import {
  addChild,
  answerRequest,
  type FamilyRequestRow,
  giveSignIn,
  removeChild,
  sameChild,
} from "../family/requests.ts";
import { signingOf } from "../family/signed.ts";
import {
  askGuardian,
  childEmailed,
  recordPaper,
  signAsParent,
  signFromLink,
  signingForLink,
  signingStatement,
} from "../family/signing.ts";
import {
  type AgeStepRow,
  answerTooOld,
  type PlanTarget,
  resumeChosen,
  sweepTooOld,
  tooOldOptions,
} from "../family/too-old.ts";
import { ADULT, isGrown, keepParent, nearlyGrown, sweepTurning } from "../family/turning.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { type CustomerPrincipal, holdsPermission } from "../principals.ts";
import { loadGeneralSettings } from "../settings.ts";
import type { SubscriptionRow } from "../subscriptions/events.ts";
import { GUARDIAN_LINK, isLiveDependant } from "../visibility/guardians.ts";
import { visibleSource } from "../visibility/index.ts";
import { versionOut, versionsById } from "./agreement-acceptance.ts";

const id = (what: string) => z.string().min(1).max(64).describe(what);
const childId = id("The child (per_…), linked to you");
const name = z.string().trim().min(1).max(80);
const relationship = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .describe("What they are to the child, in their own words: mother, father, legal guardian");
const emailInput = z.string().trim().min(3).max(320);
const token = z.string().min(1).max(128).describe("The token from the link in the email");

/** A signed-in customer's own operation: a person only, never extension code. */
const mine = {
  audiences: ["customer"] as ["customer"],
  actors: ["human"] as ["human"],
  hostInternal: true,
  mcp: { expose: false },
};

function customerOf(ctx: HandlerContext): CustomerPrincipal {
  if (ctx.principal.kind !== "customer") {
    throw new OperationError("internal", `${ctx.operation} is for a customer's call`);
  }
  return ctx.principal;
}

/** The caller's live dependant, or not found: as if the Person were not there (ADR 0540). */
async function requireChild(ctx: HandlerContext, personId: string): Promise<string> {
  const me = customerOf(ctx).personId;
  if (!(await isLiveDependant(ctx.db, me, personId))) throw new NotFoundError("person", personId);
  return me;
}

// --- What a family reads --------------------------------------------------------------------------

const signingSchema = z
  .object({
    state: z
      .enum(["none", "needed", "waiting", "signed"])
      .describe(
        "none: nobody has to; needed: a parent has to; waiting: their link is not used yet",
      ),
    by: z.string().nullable().describe("Who is waited for, or who signed"),
  })
  .describe("Whether a parent or guardian has to sign before they join or book");

const planPriceSchema = z.object({
  planId: z.string(),
  planTitle: z.string(),
  priceId: z.string().nullable(),
  amount: z.number().describe("In minor units"),
  interval: z.enum(["week", "month", "year"]),
  intervalCount: z.number(),
});

const tooOldCard = z.object({
  id: z.string(),
  subscriptionId: z.string(),
  personId: z.string(),
  firstName: z.string(),
  planTitle: z.string(),
  age: z.number().describe("The age they turn that day"),
  birthday: z.string().describe("YYYY-MM-DD"),
  what: z.enum(["move", "end", "ask"]).describe("What happens then; ask: whoever pays chooses"),
  happensOn: z.string().describe("YYYY-MM-DD: the birthday, or when what is paid by then runs out"),
  toPlanTitle: z.string().nullable(),
  price: z
    .object({
      amount: z.number(),
      currency: z.string(),
      interval: z.enum(["week", "month", "year"]),
      intervalCount: z.number(),
    })
    .nullable()
    .describe("What it costs then; only for whoever pays, and staff"),
  yours: z.boolean().describe("You pay, so you choose"),
  answered: z.boolean(),
  says: z.string().describe('It in words: "Leo turns 13 on 4 May. Junior ends then."'),
});

/** Birthdays told of and still to come, of these People or of plans `payer` pays for. */
async function tooOldCards(
  ctx: HandlerContext,
  personIds: readonly string[],
  payer: string | null,
): Promise<z.infer<typeof tooOldCard>[]> {
  const rows = await ctx.db
    .selectFrom("core_age_step as a")
    .innerJoin("core_subscription as s", "s.id", "a.subscription_id")
    .selectAll("a")
    .select(["s.currency", "s.payer_person_id", "s.holder_person_id"])
    .where("a.state", "=", "told")
    .where((eb) =>
      eb.or([
        eb("a.person_id", "in", [...personIds, ""]),
        ...(payer ? [eb("s.payer_person_id", "=", payer)] : []),
      ]),
    )
    .orderBy("a.happens_at")
    .execute();
  const out: z.infer<typeof tooOldCard>[] = [];
  const zone = (await loadGeneralSettings(ctx.db)).timezone;
  const reader = ctx.principal.kind === "customer" ? ctx.principal.personId : null;
  for (const row of rows) {
    const yours = payer !== null && row.payer_person_id === payer;
    const priced = yours || payer === null;
    const name = await firstNameOf(ctx.db, row.person_id);
    out.push({
      id: row.id,
      subscriptionId: row.subscription_id,
      personId: row.person_id,
      firstName: name,
      planTitle: row.plan_title,
      age: Number(row.age),
      birthday: row.birthday,
      what: row.what,
      happensOn: dateIn(row.happens_at, zone),
      toPlanTitle: row.to_plan_title,
      price:
        priced && row.to_amount !== null && row.to_interval
          ? {
              amount: Number(row.to_amount),
              currency: row.currency,
              interval: row.to_interval,
              intervalCount: Number(row.to_interval_count ?? 1),
            }
          : null,
      yours,
      answered: row.answered_at !== null,
      says: tooOldWords(
        { ...row, to_amount: priced ? row.to_amount : null },
        { name, self: row.person_id === reader, currency: row.currency, zone },
      ),
    });
  }
  return out;
}

const childPlanSchema = z.object({
  title: z.string(),
  subscriptionId: z.string().nullable().describe("Null: paid once, upfront"),
  state: z.enum(["on", "trial", "paused", "owing"]),
  endsAt: z.string().nullable().describe("When it ends by itself or by being cancelled"),
  yours: z.boolean().describe("You pay for it"),
  price: z
    .object({
      amount: z.number(),
      currency: z.string(),
      interval: z.enum(["week", "month", "year"]),
      intervalCount: z.number(),
      nextAt: z.string().nullable().describe("The next payment"),
    })
    .nullable()
    .describe("Only for whoever pays"),
});

/**
 * What each child holds now: plans paid again and again, and ones paid once that have not run out.
 * What one costs is for whoever pays it.
 */
async function plansOfChildren(ctx: HandlerContext, ids: readonly string[], me: string) {
  const out = new Map<string, z.infer<typeof childPlanSchema>[]>();
  if (!ids.length) return out;
  const add = (id: string, plan: z.infer<typeof childPlanSchema>) =>
    out.set(id, [...(out.get(id) ?? []), plan]);
  const subscriptions = await ctx.db
    .selectFrom("core_subscription")
    .selectAll()
    .where("holder_person_id", "in", ids)
    .where("state", "in", ["trialing", "active", "past_due", "unpaid", "paused"])
    .orderBy("created_at")
    .execute();
  for (const row of subscriptions) {
    const yours = row.payer_person_id === me;
    const ending = flag(row.cancel_at_period_end) ? row.current_period_end : row.cancel_at;
    add(row.holder_person_id as string, {
      title: row.plan_title,
      subscriptionId: row.id,
      state: CHILD_PLAN_STATE[row.state] ?? "on",
      endsAt: ending ?? null,
      yours,
      price: yours
        ? {
            amount: Number(row.amount),
            currency: row.currency,
            interval: row.interval,
            intervalCount: Number(row.interval_count),
            nextAt: ending ? null : (row.current_period_end ?? null),
          }
        : null,
    });
  }
  const upfront = await ctx.db
    .selectFrom("core_order_grant as g")
    .innerJoin("core_order_line as l", "l.id", "g.line_id")
    .innerJoin("core_order as o", "o.id", "l.order_id")
    .select(["l.title", "g.ends_at", "o.person_id", "o.for_person_id"])
    .where("o.for_person_id", "in", ids)
    .where("g.ends_at", ">", ctx.now)
    .execute();
  for (const row of upfront) {
    add(row.for_person_id as string, {
      title: row.title,
      subscriptionId: null,
      state: "on",
      endsAt: row.ends_at,
      yours: row.person_id === me,
      price: null,
    });
  }
  return out;
}

const CHILD_PLAN_STATE: Partial<
  Record<SubscriptionRow["state"], z.infer<typeof childPlanSchema>["state"]>
> = { trialing: "trial", past_due: "owing", unpaid: "owing", paused: "paused" };

/** How far ahead a child's next booking is looked for. */
const NEXT_DAYS = 30;

const childSchema = z.object({
  personId: z.string(),
  firstName: z.string(),
  name: z.string(),
  age: z.number().int().nullable().describe("Today, in whole years; null with no date of birth"),
  plans: z.array(childPlanSchema).describe("What they hold now"),
  next: z
    .object({ title: z.string(), startsAt: z.string(), timeZone: z.string() })
    .nullable()
    .describe(`Their next booking, in the ${NEXT_DAYS} days ahead`),
  signing: signingSchema,
  turns18On: z
    .string()
    .nullable()
    .describe("Set in the weeks before their 18th birthday, when your access ends: YYYY-MM-DD"),
  kept: z.boolean().describe("They are grown and said you may keep your access"),
  signIn: z.object({
    may: z.boolean().describe("Old enough for a sign-in of their own, and they have none"),
    has: z.boolean(),
    email: z.string().nullable().describe("The address you gave them, until they sign in with it"),
    from: z.number().describe("The age it starts at"),
  }),
  waiting: z.array(z.enum(["remove", "sign_in"])).describe("What you asked and staff are checking"),
});

const familyView = z.object({
  mayAdd: z.boolean().describe("You may add a child here; false: ask the business"),
  children: z.array(childSchema),
  checking: z
    .array(z.object({ id: z.string(), firstName: z.string() }))
    .describe("Children you added that staff are checking against the people on file"),
  tooOld: z.array(tooOldCard).describe("A birthday near, too old for a plan"),
  self: z.object({
    signing: signingSchema,
    turns18On: z.string().nullable(),
    parents: z
      .array(
        z.object({
          personId: z.string(),
          name: z.string(),
          access: z.enum(["now", "ended"]).describe("ended: it ended when you turned 18"),
          kept: z.boolean(),
        }),
      )
      .describe("Your parents or guardians here, and whether they see and book for you"),
    mayChoose: z.boolean().describe("You are 18 or nearly: you say who keeps their access"),
  }),
});

const NOT_ASKED = { state: "none" as const, by: null };

async function turns18(ctx: HandlerContext, personId: string): Promise<string | null> {
  const held = await birthDateOf(ctx.db, personId);
  if (!held || !(await nearlyGrown(ctx, personId)) || (await isGrown(ctx, personId))) return null;
  return birthdayAt(held.birthDate, ADULT);
}

async function viewFamily(ctx: HandlerContext): Promise<z.infer<typeof familyView>> {
  const me = customerOf(ctx).personId;
  const [settings, family, today] = await Promise.all([
    loadAgeSettings(ctx.db),
    ctx.records.family(),
    businessDayAt(ctx.db, ctx.now),
  ]);
  const ids = family.dependants.map((d) => d.personId);
  const signings = await signingOf(ctx.db, [me, ...ids], ctx.now);
  const requests = await ctx.db
    .selectFrom("core_family_request")
    .selectAll()
    .where("guardian_id", "=", me)
    .where((eb) => eb.or([eb("state", "=", "waiting"), eb("kind", "=", "sign_in")]))
    .orderBy("created_at", "desc")
    .execute();
  const links = await ctx.db
    .selectFrom("core_person_link as l")
    .innerJoin("core_person as g", "g.id", "l.guardian_id")
    .select(["l.guardian_id", "l.dependant_id", "l.kept_at", "l.ended_at", "g.display_name"])
    .where("l.kind", "=", GUARDIAN_LINK)
    .where("g.deleted_at", "is", null)
    .where((eb) =>
      eb.or([
        eb.and([eb("l.guardian_id", "=", me), eb("l.ended_at", "is", null)]),
        eb.and([
          eb("l.dependant_id", "=", me),
          eb.or([eb("l.ended_at", "is", null), eb("l.end_reason", "=", TURNED_18)]),
        ]),
      ]),
    )
    .orderBy("l.created_at", "desc")
    .execute();
  const accounts = new Set(
    ids.length
      ? (
          await ctx.db
            .selectFrom("core_customer")
            .select("person_id")
            .where("person_id", "in", ids)
            .execute()
        ).map((a) => a.person_id)
      : [],
  );
  const [plans, calendar] = await Promise.all([
    plansOfChildren(ctx, ids, me),
    ids.length
      ? customerCalendar(ctx, { from: today, until: addDays(today, NEXT_DAYS) })
      : { entries: [] },
  ]);
  const children: z.infer<typeof childSchema>[] = [];
  for (const child of family.dependants) {
    const held = await birthDateOf(ctx.db, child.personId);
    const age = held ? ageOn(held.birthDate, today) : null;
    const own = requests.filter((r) => r.person_id === child.personId);
    const has = accounts.has(child.personId);
    children.push({
      personId: child.personId,
      firstName: await firstNameOf(ctx.db, child.personId),
      name: child.name,
      age,
      plans: plans.get(child.personId) ?? [],
      next:
        calendar.entries
          .filter((e) => e.person.id === child.personId)
          .filter((e) => e.state === "booked" && e.startsAt > ctx.now)
          .map(({ title, startsAt, timeZone }) => ({ title, startsAt, timeZone }))[0] ?? null,
      signing: signings.get(child.personId) ?? NOT_ASKED,
      turns18On: await turns18(ctx, child.personId),
      kept: links.some((l) => l.dependant_id === child.personId && l.kept_at !== null),
      signIn: {
        has,
        may: !has && age !== null && age >= settings.signInFrom,
        email: has
          ? null
          : (own.find((r) => r.kind === "sign_in" && r.state === "done")?.email ?? null),
        from: settings.signInFrom,
      },
      waiting: own.flatMap((r) =>
        r.state === "waiting" && (r.kind === "remove" || r.kind === "sign_in") ? [r.kind] : [],
      ),
    });
  }
  const grown = await isGrown(ctx, me);
  const live = new Set(family.guardians.map((g) => g.personId));
  const parents = new Map<string, z.infer<typeof familyView>["self"]["parents"][number]>();
  for (const link of links) {
    if (link.dependant_id !== me || parents.has(link.guardian_id)) continue;
    parents.set(link.guardian_id, {
      personId: link.guardian_id,
      name: link.display_name,
      access: live.has(link.guardian_id) ? "now" : "ended",
      kept: link.kept_at !== null && link.ended_at === null,
    });
  }
  return {
    mayAdd: settings.parentsAdd && !isMinor(await personFacts(ctx.db, me, ctx.now)),
    children,
    checking: requests.flatMap((r) =>
      r.kind === "add" && r.state === "waiting"
        ? [{ id: r.id, firstName: r.given_name ?? "" }]
        : [],
    ),
    tooOld: await tooOldCards(ctx, [me, ...ids], me),
    self: {
      signing: signings.get(me) ?? NOT_ASKED,
      turns18On: await turns18(ctx, me),
      parents: [...parents.values()],
      mayChoose: grown || (await nearlyGrown(ctx, me)),
    },
  };
}

export const meFamilyView = defineOperation({
  ...mine,
  name: "me.family.view",
  description:
    "Your family, as a signed-in customer: each child linked to you with their age, what they hold, " +
    "their next booking, whether you still have to sign for them and whether they may have a sign-in of their own; children you " +
    "added that staff are checking; birthdays near that make someone too old for a plan, with " +
    "what happens and at what price; and, for yourself, whether a parent has to sign for you and " +
    "who keeps their access when you turn 18. Read-only.",
  input: z.object({}).strict(),
  output: familyView,
  permission: "records:read",
  risk: "read",
  async handler(_input, ctx) {
    return viewFamily(ctx);
  },
});

// --- A parent -------------------------------------------------------------------------------------

export const meFamilyAdd = defineOperation({
  ...mine,
  name: "me.family.add",
  description:
    "Add your child to your account, as a signed-in customer: their first and last name, their " +
    "date of birth and anything the business should know, which only staff read. You can then " +
    "join them to a plan, book for them and pay. When someone with that name and birthday is " +
    "here already, staff check first and link them (state: checking). Only where the business " +
    "lets parents add children, and only for a child under 18.",
  input: z
    .object({
      givenName: name.describe("Their first name"),
      familyName: name.describe("Their last name"),
      birthDate: birthDateSchema,
      note: z.string().trim().max(1000).optional().describe("Anything we should know. Staff only"),
    })
    .strict(),
  output: z.object({
    state: z.enum(["added", "checking"]),
    personId: z.string().nullable(),
    says: z.string().describe("What to tell the parent"),
  }),
  permission: "records:write",
  risk: "write",
  redact: ["birthDate", "note", "givenName", "familyName"],
  auditSummary: (output) => ({ state: output.state, personId: output.personId }),
  redactResult: ["says"],
  async handler(input, ctx) {
    const { personId } = await addChild(ctx, customerOf(ctx).personId, input);
    return personId
      ? { state: "added" as const, personId, says: `${input.givenName} is on your account.` }
      : {
          state: "checking" as const,
          personId: null,
          says: `${(await businessName(ctx.db)).name} will check and link ${input.givenName}.`,
        };
  },
});

export const meFamilyRemove = defineOperation({
  ...mine,
  name: "me.family.remove",
  description:
    "Take a child off your account, as a signed-in customer. You stop seeing and booking for " +
    "them at once, unless they have a plan: then staff are asked, and nothing changes until they " +
    "answer (state: asked). Bookings already made stay.",
  input: z.object({ personId: childId }).strict(),
  output: z.object({ state: z.enum(["removed", "asked"]) }),
  permission: "records:write",
  risk: "write",
  async handler(input, ctx) {
    const me = await requireChild(ctx, input.personId);
    return { state: await removeChild(ctx, me, input.personId) };
  },
});

export const meFamilySignIn = defineOperation({
  ...mine,
  name: "me.family.signIn",
  description:
    "Give your child an email address to sign in with, as a signed-in customer, from the age the " +
    "business sets. They see their own bookings and plans only, never yours or a brother's or " +
    "sister's. When the address is on another record, staff check first (state: asked).",
  input: z.object({ personId: childId, email: emailInput }).strict(),
  output: z.object({ state: z.enum(["added", "asked"]) }),
  permission: "records:write",
  risk: "write",
  redact: ["email"],
  async handler(input, ctx) {
    const me = await requireChild(ctx, input.personId);
    return { state: await giveSignIn(ctx, me, input.personId, input.email) };
  },
});

export const meFamilySign = defineOperation({
  ...mine,
  name: "me.family.sign",
  description:
    "Sign, as a parent or guardian signed in to your own account, that your child may join: type " +
    "your name and say what you are to them. Kept with the sentence you were shown. The " +
    "business's own documents are agreed to apart, with me.agreements.accept.",
  input: z.object({ personId: childId, typedName: typedNameSchema, relationship }).strict(),
  output: signingSchema,
  permission: "records:write",
  risk: "write",
  redact: ["typedName", "relationship"],
  redactResult: ["by"],
  async handler(input, ctx) {
    const me = await requireChild(ctx, input.personId);
    await signAsParent(ctx, input.personId, me, input);
    return { state: "signed" as const, by: input.typedName };
  },
});

export const meFamilyStatement = defineOperation({
  ...mine,
  name: "me.family.statement",
  description: "The sentence you sign for your child with me.family.sign. Read-only.",
  input: z.object({ personId: childId }).strict(),
  output: z.object({ statement: z.string() }),
  permission: "records:read",
  risk: "read",
  async handler(input, ctx) {
    await requireChild(ctx, input.personId);
    return { statement: await signingStatement(ctx, input.personId) };
  },
});

/** Sends what the batch queued once it is in; the minute cron sends what did not go. */
const sendAfter = (ctx: HandlerContext, mails: readonly (string | null)[]) => {
  const { db, integrations, now } = ctx;
  const clock = () => new Date(now);
  return async () => {
    for (const mail of mails) if (mail) await sendFamilyMailNow({ db, integrations, clock }, mail);
  };
};

const guardianInput = {
  name: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .describe("The parent's or guardian's name; never with a web address in it"),
  email: emailInput.describe("Their own address: the link to sign goes to it"),
};

export const meFamilyAskToSign = defineOperation({
  ...mine,
  name: "me.family.askToSign",
  description:
    "When a parent or guardian has to sign before you join: give their name and email, and they " +
    "are sent a link to read and sign. It works for two weeks, and a new one replaces it. You " +
    "are emailed once they have signed. At most three a day.",
  input: z.object(guardianInput).strict(),
  output: signingSchema,
  permission: "records:write",
  risk: "write",
  redact: ["name", "email"],
  redactResult: ["by"],
  async handler(input, ctx) {
    const mail = await askGuardian(ctx, customerOf(ctx).personId, input);
    const send = sendAfter(ctx, [mail]);
    return ctx.afterCommit(async () => {
      await send();
      return { state: "waiting" as const, by: input.name };
    });
  },
});

export const meFamilyKeepParent = defineOperation({
  ...mine,
  name: "me.family.keepParent",
  description:
    "When you turn 18, or in the weeks before: say whether a parent or guardian may go on seeing " +
    "and booking for you. Without a yes their access ends on your birthday. You can change it " +
    "at any time. It changes nothing about who pays.",
  input: z.object({ guardianId: id("The parent or guardian (per_…)"), keep: z.boolean() }).strict(),
  output: z.object({ kept: z.boolean() }),
  permission: "records:write",
  risk: "write",
  async handler(input, ctx) {
    await keepParent(ctx, customerOf(ctx).personId, input.guardianId, input.keep);
    return { kept: input.keep };
  },
});

// --- Too old for a plan ---------------------------------------------------------------------------

const stepId = id("The birthday's id (ags_…)");
const choiceInput = {
  id: stepId,
  what: z.enum(["move", "end", "keep"]).describe("move: to planId; end; keep: the plan carries on"),
  planId: id("For move: one of the plans offered").optional(),
  priceId: id("For move: its price, when it has several").optional(),
};
const optionsOutput = z.object({ options: z.array(planPriceSchema), currency: z.string() });

async function loadStep(
  ctx: HandlerContext,
  stepKey: string,
  payer: string | null,
): Promise<{ step: AgeStepRow; row: SubscriptionRow }> {
  const step = await ctx.db
    .selectFrom("core_age_step")
    .selectAll()
    .where("id", "=", stepKey)
    .executeTakeFirst();
  const row = step
    ? await ctx.db
        .selectFrom("core_subscription")
        .selectAll()
        .where("id", "=", step.subscription_id)
        .executeTakeFirst()
    : undefined;
  // Only whoever pays reads or chooses a price: to anyone else it is not there.
  if (!step || !row || (payer !== null && row.payer_person_id !== payer)) {
    throw new NotFoundError("birthday", stepKey);
  }
  return { step, row };
}

async function choose(
  ctx: HandlerContext,
  input: { id: string; what: "move" | "end" | "keep"; planId?: string; priceId?: string },
  payer: string | null,
) {
  const { step, row } = await loadStep(ctx, input.id, payer);
  if (input.what === "move" && !input.planId) {
    throw new ValidationError("Choose a plan.", { field: "planId" });
  }
  const { resume } = await answerTooOld(
    ctx,
    step,
    row,
    input.what === "move"
      ? { what: "move", planId: input.planId as string, priceId: input.priceId ?? null }
      : { what: input.what },
    payer ?? ctx.user.id,
  );
  return ctx.afterCommit(async () => {
    // It was set to end already for this birthday: kept or moved instead, it carries on.
    if (resume) await resumeChosen(ctx, step, row);
    return { what: input.what };
  });
}

const chosen = z.object({ what: z.enum(["move", "end", "keep"]) });

export const meFamilyTooOldOptions = defineOperation({
  ...mine,
  name: "me.family.tooOldOptions",
  description:
    "The plans and prices someone may move to on a birthday that makes them too old for theirs: " +
    "those on sale to you that fit the age they turn. Only for whoever pays. Read-only.",
  input: z.object({ id: stepId }).strict(),
  output: optionsOutput,
  permission: "records:read",
  risk: "read",
  async handler(input, ctx) {
    const { step, row } = await loadStep(ctx, input.id, customerOf(ctx).personId);
    const options: PlanTarget[] = await tooOldOptions(ctx, step, row);
    return { options, currency: row.currency };
  },
});

export const meFamilyTooOldAnswer = defineOperation({
  ...mine,
  name: "me.family.tooOldAnswer",
  description:
    "Choose what happens to a plan on a birthday that makes its holder too old for it, as whoever " +
    "pays: move to another plan at its price, or end. Nothing is charged now; it happens on " +
    "happensOn. You can change it until then.",
  input: z.object({ ...choiceInput, what: z.enum(["move", "end"]) }).strict(),
  output: chosen,
  permission: "records:write",
  risk: "write",
  async handler(input, ctx) {
    return choose(ctx, input, customerOf(ctx).personId);
  },
});

// --- The emailed link -----------------------------------------------------------------------------

const linkInput = { id: id("The signing's id (gsg_…), from the link"), token };
const onLink = {
  audiences: ["staff", "customer", "public"] as ["staff", "customer", "public"],
  actors: ["human"] as ["human"],
  hostInternal: true,
  mcp: { expose: false },
  redact: ["token", "typedName", "relationship", "agreements"],
};

const signingPage = z.object({
  state: z.enum(["waiting", "signed"]),
  childName: z.string().describe("The child's first name"),
  business: z.string(),
  signerName: z.string().describe("The name the child gave"),
  statement: z.string(),
  documents: z
    .array(versionOut)
    .describe("The business's own documents due for the child, to agree to in the same step"),
  childEmailed: z
    .boolean()
    .describe("Signed, and an email goes to the child to say so; false: they have no address"),
});

async function openSigning(ctx: HandlerContext, input: { id: string; token: string }) {
  const row = await signingForLink(ctx, input.id, input.token);
  if (!row) throw new NotFoundError("signing", input.id);
  return row;
}

async function documentsFor(ctx: HandlerContext, personId: string) {
  const due = await dueForChild(ctx.db, personId, ctx.now);
  const versions = await versionsById(
    ctx,
    due.map((d) => d.version.id),
  );
  return [...versions.values()];
}

export const signingView = defineOperation({
  ...onLink,
  name: "signing.view",
  description:
    "See what a parent or guardian is asked to sign, from the link a child had emailed to them: " +
    "the child's first name, the business, the sentence to sign and the documents due for the " +
    "child. The link opens this one page, for two weeks. A wrong id, a wrong token and an old " +
    "link are all not found. Read-only.",
  input: z.object(linkInput).strict(),
  output: signingPage,
  permission: "records:read",
  risk: "read",
  publicLimit: { tier: "read", addressCounts: "invalid" },
  auditSummary: (output) => ({ state: output.state }),
  async handler(input, ctx) {
    const row = await openSigning(ctx, input);
    return {
      state: row.state === "signed" ? ("signed" as const) : ("waiting" as const),
      childName: await firstNameOf(ctx.db, row.person_id),
      business: (await businessName(ctx.db)).name,
      signerName: row.signer_name,
      statement: row.statement ?? (await signingStatement(ctx, row.person_id)),
      documents: row.state === "signed" ? [] : await documentsFor(ctx, row.person_id),
      childEmailed: row.state === "signed" && (await childEmailed(ctx.db, row.id)),
    };
  },
});

export const signingSign = defineOperation({
  ...onLink,
  name: "signing.sign",
  description:
    "Sign for a child from the emailed link, as their parent or guardian: type your name, say " +
    "what you are to them, and agree to each document the page showed (agreements, one for each). " +
    "It is done once. The child is emailed that they can join, when they have an address, and nothing is booked or paid by it.",
  input: z
    .object({
      ...linkInput,
      typedName: typedNameSchema,
      relationship,
      agreements: z
        .array(
          z
            .object({
              versionId: id("The version read (agv_…)"),
              typedName: typedNameSchema.optional().describe("The name typed under it"),
              signature: signatureSchema.optional(),
              answers: answersSchema.optional(),
            })
            .strict(),
        )
        .max(20)
        .default([]),
    })
    .strict(),
  output: z.object({ state: z.literal("signed"), childName: z.string() }),
  permission: "records:write",
  risk: "write",
  publicLimit: { tier: "write", addressCounts: "invalid" },
  auditSummary: (output) => ({ state: output.state }),
  async handler(input, ctx) {
    const row = await openSigning(ctx, input);
    const mail = await signFromLink(ctx, row, input);
    const due = await documentsFor(ctx, row.person_id);
    const missing = due.find((d) => !input.agreements.some((a) => a.versionId === d.id));
    if (missing) {
      throw new ValidationError(`Read and agree to ${missing.title} too.`, {
        rule: "agreements_due",
        versionId: missing.id,
      });
    }
    const copies: string[] = [];
    for (const agreed of input.agreements) {
      if (!due.some((d) => d.id === agreed.versionId)) continue;
      const planned = await planAcceptance(
        ctx.db,
        {
          versionId: agreed.versionId,
          personId: row.person_id,
          by: "guardian",
          signingId: row.id,
          accountId: null,
          email: row.signer_email,
          channel: "link",
          typedName: agreed.typedName ?? input.typedName,
          signature: agreed.signature,
          answers: agreed.answers,
        },
        ctx.now,
      );
      ctx.write(...planned.statements);
      copies.push(planned.id);
    }
    const childName = await firstNameOf(ctx.db, row.person_id);
    const send = sendAfter(ctx, [mail]);
    const { db, integrations } = ctx;
    return ctx.afterCommit(async () => {
      await send();
      if (copies.length) await sendCopiesNow({ db, integrations }, copies);
      return { state: "signed" as const, childName };
    });
  },
});

// --- Staff ----------------------------------------------------------------------------------------

const person = id("The person (per_…)");

/** A Person the caller sees, or not found. */
async function requireSeen(ctx: HandlerContext, personId: string): Promise<void> {
  const row = await ctx.db
    .selectFrom(visibleSource(ctx, "person"))
    .select("id")
    .where("id", "=", personId)
    .executeTakeFirst();
  if (!row) throw new NotFoundError("person", personId);
}

const requestSchema = z.object({
  id: z.string(),
  kind: z.enum(["add", "remove", "sign_in"]),
  state: z.enum(["waiting", "done", "refused"]),
  guardian: z.object({ id: z.string(), name: z.string() }),
  child: z.object({ id: z.string().nullable(), name: z.string() }),
  age: z.number().int().nullable().describe("The child's age today, from the birthday given"),
  email: z.string().nullable(),
  note: z.string().nullable().describe("What the parent wrote for staff"),
  createdAt: z.string(),
  matches: z
    .array(z.object({ id: z.string(), name: z.string() }))
    .describe("People on file with this name and birthday, for a waiting add"),
});

async function requestsOf(ctx: HandlerContext, rows: FamilyRequestRow[]) {
  const today = await businessDayAt(ctx.db, ctx.now);
  const out: z.infer<typeof requestSchema>[] = [];
  const nameOf = async (personId: string) =>
    (
      await ctx.db
        .selectFrom("core_person")
        .select("display_name")
        .where("id", "=", personId)
        .executeTakeFirst()
    )?.display_name ?? "";
  for (const row of rows) {
    const waitingAdd = row.kind === "add" && row.state === "waiting" && row.birth_date;
    const matches = waitingAdd
      ? await sameChild(ctx, {
          givenName: row.given_name ?? "",
          familyName: row.family_name ?? "",
          birthDate: row.birth_date as string,
        })
      : [];
    out.push({
      id: row.id,
      kind: row.kind,
      state: row.state,
      guardian: { id: row.guardian_id, name: await nameOf(row.guardian_id) },
      child: {
        id: row.person_id,
        name: row.person_id
          ? await nameOf(row.person_id)
          : [row.given_name, row.family_name].filter(Boolean).join(" "),
      },
      age: row.birth_date ? ageOn(row.birth_date, today) : null,
      email: row.email,
      note: row.note,
      createdAt: row.created_at,
      matches: await Promise.all(matches.map(async (m) => ({ id: m, name: await nameOf(m) }))),
    });
  }
  return out;
}

const staffPerson = {
  actors: ["human"] as ["human"],
  mcp: { expose: false },
};

export const familyGet = defineOperation({
  ...staffPerson,
  name: "family.get",
  description:
    "What a person's family needs from staff: requests their parent made (a child to check and " +
    "link, one to take off, a sign-in address), whether a parent has signed for them and who, " +
    "and birthdays near that make them too old for a plan. Only for a person on the staff; " +
    "requests, notes and who signed only with people:link. Read-only.",
  input: z.object({ personId: person }),
  output: z.object({
    requests: z.array(requestSchema),
    signing: signingSchema.extend({
      relationship: z.string().nullable(),
      how: z.enum(["guardian", "link", "paper"]).nullable(),
      at: z.string().nullable().describe("When it was signed or sent"),
    }),
    tooOld: z.array(tooOldCard),
    may: z
      .object({ link: z.boolean(), plans: z.boolean() })
      .describe("What the reader may do here: family links and signing, and changing plans"),
  }),
  permission: "records:read",
  risk: "read",
  async handler(input, ctx) {
    await requireSeen(ctx, input.personId);
    // What a parent wrote, and who signed: for the staff who look after families. Anyone else on the
    // staff is told only whether they may join yet.
    const linker = holdsPermission(ctx.user, ctx.permissionGrants, "people:link");
    const signing = (await signingOf(ctx.db, [input.personId], ctx.now)).get(input.personId);
    if (!linker) {
      return {
        requests: [],
        signing: {
          state: signing?.state ?? "none",
          by: null,
          relationship: null,
          how: null,
          at: null,
        },
        tooOld: [],
        may: { link: false, plans: false },
      };
    }
    const rows = await ctx.db
      .selectFrom("core_family_request")
      .selectAll()
      .where((eb) =>
        eb.or([eb("guardian_id", "=", input.personId), eb("person_id", "=", input.personId)]),
      )
      .where((eb) =>
        eb.or([
          eb("state", "=", "waiting"),
          // What a parent wrote about a child stays with the child for staff to read.
          eb.and([eb("person_id", "=", input.personId), eb("note", "is not", null)]),
        ]),
      )
      .orderBy("created_at", "desc")
      .limit(50)
      .execute();
    const kept = await ctx.db
      .selectFrom("core_guardian_signing")
      .select(["relationship", "by", "signed_at", "created_at"])
      .where("person_id", "=", input.personId)
      .where("state", "=", signing?.state === "signed" ? "signed" : "waiting")
      .executeTakeFirst();
    const shown = signing?.state === "signed" || signing?.state === "waiting" ? kept : undefined;
    return {
      requests: await requestsOf(ctx, rows),
      signing: {
        ...(signing ?? NOT_ASKED),
        relationship: shown?.relationship ?? null,
        how: shown?.by ?? null,
        at: shown ? (shown.signed_at ?? shown.created_at) : null,
      },
      tooOld: await tooOldCards(ctx, [input.personId], null),
      may: {
        link: true,
        plans: holdsPermission(ctx.user, ctx.permissionGrants, "subscriptions:manage"),
      },
    };
  },
});

export const familyRequestAnswer = defineOperation({
  ...staffPerson,
  name: "family.requestAnswer",
  description:
    "Answer what a parent asked of their family. For a child who may be on file: link (with the " +
    "person who has that name and birthday) or add someone new; the parent is emailed. For one " +
    "to take off, or a sign-in address: accept. Or refuse any of them. Only a person on the " +
    "staff with people:link.",
  input: z
    .object({
      id: id("The request's id (fmr_…)"),
      do: z.enum(["link", "add", "accept", "refuse"]),
      personId: person.optional().describe("For link: who to link"),
    })
    .strict(),
  output: z.object({ state: z.enum(["done", "refused"]) }),
  permission: "people:link",
  risk: "write",
  async handler(input, ctx) {
    if (input.do === "link" && !input.personId) {
      throw new ValidationError("Say who to link.", { field: "personId" });
    }
    const mail = await answerRequest(
      ctx,
      input.id,
      input.do === "link" ? { do: "link", personId: input.personId as string } : { do: input.do },
    );
    const send = sendAfter(ctx, [mail]);
    return ctx.afterCommit(async () => {
      await send();
      return { state: input.do === "refuse" ? ("refused" as const) : ("done" as const) };
    });
  },
});

export const familyAskToSign = defineOperation({
  ...staffPerson,
  name: "family.askToSign",
  description:
    "Email a parent or guardian a link to read and sign so a child may join, on the child's " +
    "behalf: their name and address. It replaces a link still waiting. Only a person on the " +
    "staff with people:link.",
  input: z.object({ personId: person, ...guardianInput }).strict(),
  output: signingSchema,
  permission: "people:link",
  risk: "write",
  redact: ["name", "email"],
  redactResult: ["by"],
  async handler(input, ctx) {
    await requireSeen(ctx, input.personId);
    const send = sendAfter(ctx, [await askGuardian(ctx, input.personId, input)]);
    return ctx.afterCommit(async () => {
      await send();
      return { state: "waiting" as const, by: input.name };
    });
  },
});

export const familyRecordSignature = defineOperation({
  ...staffPerson,
  name: "family.recordSignature",
  description:
    "Record that a parent or guardian signed on paper so a child may join: their name, what they " +
    "are to the child and the day they signed. Only a person on the staff with people:link.",
  input: z
    .object({
      personId: person,
      signerName: typedNameSchema,
      relationship,
      signedOn: z.iso.date().describe("The date on the form, YYYY-MM-DD"),
    })
    .strict(),
  output: signingSchema,
  permission: "people:link",
  risk: "write",
  redact: ["signerName", "relationship"],
  redactResult: ["by"],
  async handler(input, ctx) {
    await requireSeen(ctx, input.personId);
    await recordPaper(ctx, input.personId, input);
    return { state: "signed" as const, by: input.signerName };
  },
});

export const familyTooOldOptions = defineOperation({
  ...staffPerson,
  name: "family.tooOldOptions",
  description:
    "The plans and prices someone may move to on a birthday that makes them too old for theirs. " +
    "Only for a person on the staff with subscriptions:manage. Read-only.",
  input: z.object({ id: stepId }),
  output: optionsOutput,
  permission: "records:read",
  risk: "read",
  async handler(input, ctx) {
    if (!holdsPermission(ctx.user, ctx.permissionGrants, "subscriptions:manage")) {
      throw new ForbiddenError("This needs subscriptions:manage", {
        permission: "subscriptions:manage",
      });
    }
    const { step, row } = await loadStep(ctx, input.id, null);
    return { options: await tooOldOptions(ctx, step, row), currency: row.currency };
  },
});

export const familyTooOldAnswer = defineOperation({
  ...staffPerson,
  name: "family.tooOldAnswer",
  description:
    "Choose for a family what happens to a plan on a birthday that makes its holder too old for " +
    "it: move to another plan, end, or keep it as it is. Only a person on the staff with " +
    "subscriptions:manage.",
  input: z.object(choiceInput).strict(),
  output: chosen,
  permission: "subscriptions:manage",
  risk: "write",
  async handler(input, ctx) {
    return choose(ctx, input, null);
  },
});

// --- The host -------------------------------------------------------------------------------------

export const familySweep = defineOperation({
  name: "family.sweep",
  description:
    "The host's own step for families: tells whoever pays about a birthday that makes someone too " +
    "old for a plan, follows what was agreed, and ends a parent's access on an 18th birthday. " +
    "Bounded; nothing when nothing is due. The host's own cron only.",
  input: z.object({}),
  output: z.object({ told: z.number(), ended: z.number() }),
  permission: "subscriptions:manage",
  risk: "write",
  actors: ["automation"],
  hostStep: true,
  mcp: { expose: false },
  async handler(_input, ctx) {
    if (ctx.origin.surface !== "system") {
      throw new ForbiddenError("Only the host's own cron runs this");
    }
    const plans = await sweepTooOld(ctx);
    const links = await sweepTurning(ctx);
    const send = sendAfter(ctx, [...plans.mails, ...links.mails]);
    return ctx.afterCommit(async () => {
      await plans.end();
      await send();
      return { told: plans.told + links.told, ended: links.ended };
    });
  },
});

export const familyOperations = [
  meFamilyView,
  meFamilyAdd,
  meFamilyRemove,
  meFamilySignIn,
  meFamilyStatement,
  meFamilySign,
  meFamilyAskToSign,
  meFamilyKeepParent,
  meFamilyTooOldOptions,
  meFamilyTooOldAnswer,
  signingView,
  signingSign,
  familyGet,
  familyRequestAnswer,
  familyAskToSign,
  familyRecordSignature,
  familyTooOldOptions,
  familyTooOldAnswer,
  familySweep,
] as const;
