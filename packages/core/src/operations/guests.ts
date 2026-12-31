// Bringing a guest (stage 181, ADRs 2410 to 2413): one rule for the business, a member who brings
// somebody, the guest's own page, and what staff see and do.
//
//   guest.settings         staff                         the rules, with what can differ
//   guest.updateSettings   a human admin                 changes them
//   guest.list             staff                         who is brought, by whom, and what is missing
//   guest.check            staff                         what it would cost, or why not
//   guest.bring            a person on the staff         book somebody for a member; anyway, with a reason
//   guest.cancel           staff                         take a guest's visit back
//   me.guests              a signed-in customer          who they bring, who they brought, free ones left
//   me.guests.check        a signed-in customer          what it would cost, or why not
//   me.guests.bring        a signed-in customer          both places, or neither
//   me.guests.cancel       a signed-in customer          take it back
//   me.guests.link         a signed-in customer          a new link for a guest
//   guest.visit            whoever has the link          the guest's own page
//   guest.visit.confirm    whoever has the link          "I'm coming", and what they sign
//   guest.visit.code       whoever has the link          the door code, when they may come in
//   guest.options          staff                    what a member could bring somebody to
//   guest.settle           the host's own minute cron    one visit that is over, or left behind
//   runGuestsDue           that cron's step
//
// Who a guest turned out to be is never told to who brings them, nor anything on that record.
import type { CoreDatabase, CrmDb } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { z } from "zod";
import { birthDateSchema } from "../ages/dates.ts";
import { loadAgeSettings } from "../ages/settings.ts";
import { businessName, sendCopiesNow } from "../agreements/copy.ts";
import { isMinor, peopleFacts } from "../agreements/due.ts";
import { dueToSign } from "../agreements/links.ts";
import { addDaysToDate } from "../automations/cron.ts";
import type { EventSink } from "../automations/types.ts";
import { contactSchema } from "../care/store.ts";
import { queueDoorEvent, readCode, SHOWN_SECONDS } from "../door/code.ts";
import { mayComeIn, placeNow } from "../door/may.ts";
import { loadDoor, planKey, planSources } from "../door/settings.ts";
import { queueVisit } from "../door/visits.ts";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { listObjects } from "../fields/index.ts";
import { MAIN_LOCATION_ID } from "../fields/location.ts";
import type { GateFloor } from "../gate.ts";
import {
  type Bring,
  type Brought,
  bring,
  broughtBefore,
  checkBring,
  linkAgain,
} from "../guests/bring.ts";
import { memberFirstName } from "../guests/door.ts";
import { cancelVisit } from "../guests/follow.ts";
import {
  asksOf,
  comingTo,
  confirm,
  guestUrl,
  type Link,
  passedOf,
  visitFor,
} from "../guests/link.ts";
import { sendGuestMailNow } from "../guests/mail.ts";
import { getsInUnbooked, heldAt } from "../guests/plans.ts";
import { type Cost, freeLeft, GUEST_PAST, type GuestVisit } from "../guests/rule.ts";
import {
  GUESTS_SETTING,
  type GuestSettings,
  guestSettingsSchema,
  loadGuestSettings,
  planRule,
} from "../guests/settings.ts";
import { guestsDue, settleVisit } from "../guests/settle.ts";
import { bookedToBringTo, guestObjects, thingObjects } from "../guests/target.ts";
import { invoke } from "../invoke.ts";
import { defineOperation, type HandlerContext, recordHostChange } from "../operation.ts";
import { loadOrderCurrency } from "../orders/settings.ts";
import { jsonList } from "../records/common.ts";
import { loadTimezone } from "../settings.ts";
import { localParts } from "../time/local.ts";
import { rowUserId, SYSTEM_USER } from "../users.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { versionOut } from "./agreement-acceptance.ts";
import { documentsOn, linkInput, onLink, signedOnLink, signOnLink } from "./link-signing.ts";
import { titleOf } from "./record-defaults.ts";

const HUMAN_ONLY = { actors: ["human"] as const, mcp: { expose: false } };
const MINE = {
  audiences: ["customer"] as ["customer"],
  hostInternal: true,
  mcp: { expose: false },
};
/** What was typed about a guest is on their visit, never in the audit. */
const TYPED = ["guest", "firstName", "lastName", "email", "mobile", "birthDate", "news"];

const visitId = z.string().min(1).max(64).describe("The guest's visit (gvi_…)");
const personId = z.string().min(1).max(64).describe("The person (per_…)");
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "A day, as YYYY-MM-DD");
const shortName = z.string().trim().min(1).max(60);

const toSchema = z
  .union([
    z
      .object({
        object: z.string().min(1).max(81).describe("A class, or the customer's own room booking"),
        id: z.string().min(1).max(64),
      })
      .strict(),
    z
      .object({
        day: day.describe("A visit with nothing booked, on this day"),
        location: z.string().min(1).max(64).optional().describe("Left out, the main one"),
      })
      .strict(),
  ])
  .describe("What to bring them to");

const guestSchema = z
  .union([
    z.object({ visitId: visitId.describe("Somebody brought before, by that visit") }).strict(),
    z
      .object({
        firstName: shortName,
        lastName: z.string().trim().max(60).nullish(),
        mobile: z
          .string()
          .trim()
          .max(40)
          .regex(/^\+?[\d\s().-]{6,}$/, "A phone number")
          .nullish(),
        email: z.string().trim().max(200).nullish().describe("Their link is emailed to it"),
      })
      .strict(),
  ])
  .describe("Who to bring");

const costOut = z.object({
  pay: z
    .enum(["free", "pass", "price", "none", "room"])
    .describe(
      "free: one of a plan's free guest visits; pass: a visit from one of their passes; price: an " +
        "amount; none: nothing; room: the room's own price is for everybody it is booked for",
    ),
  amount: z.number().nullable().describe("Minor units, for price"),
  currency: z.string().nullable(),
  free: z
    .object({ left: z.number(), of: z.number(), per: z.enum(["month", "year"]) })
    .nullable()
    .describe("With this one used"),
  pass: z.object({ title: z.string(), left: z.number().nullable() }).nullable(),
});
const costOf = (cost: Cost) => ({
  pay: cost.pay,
  amount: cost.amount,
  currency: cost.currency,
  free: cost.free && { left: cost.free.left, of: cost.free.of, per: cost.free.per },
  pass: cost.pass && { title: cost.pass.title, left: cost.pass.left },
});

const linkOut = z.object({
  sent: z
    .enum(["email", "member", "none"])
    .describe(
      "email: it was emailed to them; none: they give their details at the desk; else pass url on " +
        "to them yourself",
    ),
  url: z.string().nullable().describe("Their page, when it is yours to pass on. Shown once"),
});

const broughtOut = z.object({
  id: z.string(),
  name: z.string().describe("Their first name"),
  title: z.string(),
  startsAt: z.string(),
  bookedBoth: z.boolean().describe("The customer's own place was booked with it"),
  cost: costOut,
  link: linkOut,
});

/** Sends the guest's email, or gives the page to pass on, once it is saved. */
async function sendLink(ctx: HandlerContext, link: Link): Promise<z.infer<typeof linkOut>> {
  const { db, integrations } = ctx;
  if (link.sent === "email") {
    await sendGuestMailNow({ db, integrations, clock: () => new Date(ctx.now) }, link.mailId);
    return { sent: "email", url: null };
  }
  if (link.sent === "none") return { sent: "none", url: null };
  const origin = (await integrations?.appOrigin?.()) ?? "";
  return { sent: "member", url: guestUrl(origin, link.id, link.token) };
}

function broughtResult(ctx: HandlerContext, done: Brought) {
  return ctx.afterCommit(async () => ({
    id: done.id,
    name: done.name,
    title: done.title,
    startsAt: done.startsAt,
    bookedBoth: done.bookedBoth,
    cost: costOf(done.cost),
    link: await sendLink(ctx, done.link),
  }));
}

// --- Settings ------------------------------------------------------------------------------------

const choice = z.object({ name: z.string(), kind: z.string().describe("Its kind's word") });

export const guestSettingsGet = defineOperation({
  name: "guest.settings",
  description:
    "The rules for bringing a guest: whether customers can, how many at a time, how often the same " +
    "person may come (a month, a year, ever), whether who brings them has to be there, the youngest, " +
    "what it costs, the free ones each plan gives, and class types and rooms that differ. choices " +
    "names the plans, passes, class types and rooms there are. Read-only.",
  input: z.object({}),
  output: guestSettingsSchema.extend({
    currency: z.string().nullable(),
    choices: z.object({
      plans: z.array(
        choice.extend({
          plan: z.string().describe("object:id"),
          pass: z.boolean().describe("A pass, which has visits a guest can take"),
        }),
      ),
      things: z.array(choice.extend({ object: z.string(), id: z.string() })),
    }),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    const [settings, currency] = await Promise.all([
      loadGuestSettings(ctx.db),
      loadOrderCurrency(ctx.db),
    ]);
    const plans = [];
    for (const { plan, recurring } of planSources()) {
      for (const row of await namesOf(ctx, plan.name)) {
        plans.push({
          plan: planKey(plan.name, row.id),
          name: row.name,
          kind: plan.label,
          pass: !recurring,
        });
      }
    }
    const things = [];
    for (const object of thingObjects()) {
      for (const row of await namesOf(ctx, object.name)) {
        things.push({ object: object.name, id: row.id, name: row.name, kind: object.label });
      }
    }
    return { ...settings, currency, choices: { plans, things } };
  },
});

async function namesOf(ctx: HandlerContext, name: string): Promise<{ id: string; name: string }[]> {
  const title = listObjects().find((o) => o.name === name)?.titleField;
  if (!title) return [];
  const page = await ctx.records.list(name, {
    sort: { field: title, direction: "asc" },
    limit: 200,
  });
  return page.items.map((r) => ({ id: r.id, name: String(r.values[title] ?? "") }));
}

export const guestSettingsUpdate = defineOperation({
  name: "guest.updateSettings",
  description:
    "Change the rules for bringing a guest (guest.settings), those named only; plans and things are " +
    "each given whole. It applies to the next guest: a visit booked already stands, but is judged by " +
    "the limits again at the door. Admins, and only a person: never the assistant, an MCP client or " +
    "code.",
  input: guestSettingsSchema.partial().strict(),
  output: guestSettingsSchema,
  permission: "settings:manage",
  risk: "write",
  ...HUMAN_ONLY,
  async handler(input, ctx) {
    const before = await loadGuestSettings(ctx.db);
    const given = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
    const after: GuestSettings = { ...before, ...given };
    if (after.price === "amount" && after.amount === null) {
      throw new ValidationError("Say what a guest costs.", {
        rule: "guest_amount",
        field: "amount",
      });
    }
    await assertChoices(ctx, input);
    if (JSON.stringify(before) === JSON.stringify(after)) return after;
    const row = {
      value: JSON.stringify(after),
      updated_at: ctx.now,
      updated_by: rowUserId(ctx.user),
    };
    ctx.write(
      ctx.db
        .insertInto("core_settings")
        .values({ key: GUESTS_SETTING, ...row })
        .onConflict((oc) => oc.column("key").doUpdateSet(row)),
    );
    ctx.recordChange({
      object: "settings",
      id: GUESTS_SETTING,
      action: "update",
      before: { value: before },
      after: { value: after },
    });
    return after;
  },
});

/** Every plan and thing named is one there is, once. */
async function assertChoices(ctx: HandlerContext, input: Partial<GuestSettings>): Promise<void> {
  const plans = [...(input.plans?.map((p) => p.plan) ?? []), ...(input.passes ?? [])];
  const refs = [
    ...plans.map((key) => {
      const at = key.lastIndexOf(":");
      return {
        object: key.slice(0, at),
        id: key.slice(at + 1),
        kinds: planSources().map((s) => s.plan),
      };
    }),
    ...(input.things ?? []).map((t) => ({ object: t.object, id: t.id, kinds: thingObjects() })),
  ];
  for (const { object, id, kinds } of refs) {
    const known = kinds.some((k) => k.name === object);
    if (!known || !(await titleOf(ctx, object, id))) throw new NotFoundError(object, id);
  }
  const twice = (keys: string[]) => new Set(keys).size !== keys.length;
  if (
    twice(input.plans?.map((p) => p.plan) ?? []) ||
    twice(input.things?.map((t) => `${t.object}:${t.id}`) ?? [])
  ) {
    throw new ValidationError("Each plan, class type and room is said once.", {
      rule: "guest_twice",
    });
  }
}

// --- Staff ---------------------------------------------------------------------------------------

const anywaySchema = z
  .object({
    rules: z
      .array(z.enum(GUEST_PAST))
      .min(1)
      .max(GUEST_PAST.length)
      .describe("What you were shown"),
    reason: z.string().trim().min(1).max(300).describe("Why, in your words"),
  })
  .strict()
  .describe("Book them although a rule stops it. Kept with the visit");

const visitOut = z.object({
  id: z.string(),
  personId: z.string(),
  name: z.string(),
  member: z.object({ id: z.string(), name: z.string() }).nullable().describe("Who brings them"),
  state: z.enum(["coming", "came", "missed", "cancelled"]),
  title: z.string().nullable().describe("The class type or the room; null: a visit"),
  startsAt: z.string(),
  endsAt: z.string(),
  allDay: z.boolean().describe("A visit, with a day and no time"),
  record: z
    .object({ object: z.string(), id: z.string() })
    .nullable()
    .describe("What they come to: the class, or the customer's room booking"),
  booking: z.string().nullable().describe("Their own booking"),
  ready: z.boolean().describe("They said on their link that they are coming"),
  signed: z.boolean().describe("Nothing is left for them to sign"),
  parentSigns: z.boolean().describe("A parent or guardian signs for them"),
  photo: z.boolean().describe("There is a photo of them; without one, check their ID"),
  pay: costOut.shape.pay,
  amount: z.number().nullable(),
  currency: z.string().nullable(),
  passed: z.array(z.string()).describe("The rules staff let past"),
  reason: z.string().nullable().describe("Why; null for an AI"),
});

export const guestList = defineOperation({
  name: "guest.list",
  description:
    "Guests customers bring, soonest first: each with who brings them, whether they have signed and " +
    "whether there is a photo of them. By day at a location (left out, today at the main one), by " +
    "what they come to (record), or everyone one person brought or who came as that person " +
    "(personId, the newest first). Read-only.",
  input: z.object({
    day: day.optional(),
    location: z.string().min(1).max(64).optional(),
    record: z.object({ object: z.string().max(81), id: z.string().max(64) }).optional(),
    personId: personId.optional(),
    limit: z.number().int().min(1).max(100).default(100),
  }),
  output: z.object({ items: z.array(visitOut) }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    let query = ctx.db
      .selectFrom("core_guest_visit as g")
      .innerJoin(visibleSource(ctx, "person", "p"), "p.id", "g.person_id")
      .leftJoin(visibleSource(ctx, "person", "m"), "m.id", "g.member_id")
      .selectAll("g")
      .select(["p.display_name as name", "m.display_name as member_name"])
      .limit(input.limit);
    if (input.personId) {
      const who = input.personId;
      query = query
        .where((eb) => eb.or([eb("g.person_id", "=", who), eb("g.member_id", "=", who)]))
        .orderBy("g.starts_at", "desc")
        .orderBy("g.id", "desc");
    } else {
      query = query.orderBy("g.starts_at").orderBy("g.id").where("g.state", "!=", "cancelled");
      if (input.record) {
        const { object, id } = input.record;
        query = query.where((eb) =>
          eb.or([
            eb.and([eb("g.object_type", "=", object), eb("g.record_id", "=", id)]),
            eb.and([eb("g.host_type", "=", object), eb("g.host_id", "=", id)]),
          ]),
        );
      } else {
        const place = await locationRow(ctx, input.location);
        query = query
          .where("g.location_id", "=", place.id)
          .where("g.day", "=", input.day ?? localParts(ctx.now, place.timezone).date);
      }
    }
    const rows = (await query.execute()) as (GuestVisit & {
      name: string;
      member_name: string | null;
    })[];
    return { items: await listed(ctx, rows) };
  },
});

async function locationRow(ctx: HandlerContext, id: string | undefined) {
  const query = ctx.db.selectFrom("core_location").select(["id", "timezone"]);
  const row = await (id
    ? query.where("id", "=", id)
    : query.where("main", "=", 1)
  ).executeTakeFirst();
  if (!row) throw new NotFoundError("location", id ?? "main");
  return row;
}

async function listed(
  ctx: HandlerContext,
  rows: readonly (GuestVisit & { name: string; member_name: string | null })[],
) {
  if (!rows.length) return [];
  const people = [...new Set(rows.map((r) => r.person_id))];
  const [facts, photos] = await Promise.all([
    peopleFacts(ctx.db, people, ctx.now),
    ctx.db
      .selectFrom("core_member_file")
      .select("person_id")
      .where("use", "=", "profile")
      .where("person_id", "in", jsonList(people))
      .execute(),
  ]);
  const pictured = new Set(photos.map((p) => p.person_id));
  const signed = new Map<string, boolean>();
  for (const id of people) {
    const known = facts.get(id);
    if (!known) continue;
    const as = known.as === "members" ? known.as : ("guests" as const);
    signed.set(id, !(await dueToSign(ctx.db, id, { ...known, as }, ctx.now)).length);
  }
  const titles = new Map<string, string | null>();
  for (const row of rows) {
    if (!row.thing_type || !row.thing_id || titles.has(row.thing_id)) continue;
    titles.set(row.thing_id, await titleOf(orgReader(ctx.db), row.thing_type, row.thing_id));
  }
  return rows.map((row) => {
    const known = facts.get(row.person_id);
    return {
      id: row.id,
      personId: row.person_id,
      name: row.name,
      member:
        row.member_id && row.member_name ? { id: row.member_id, name: row.member_name } : null,
      state: row.state,
      title: titles.get(row.thing_id ?? "") ?? null,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      allDay: !row.object_type && !row.host_id,
      record:
        row.object_type && row.record_id
          ? { object: row.object_type, id: row.record_id }
          : row.host_type && row.host_id
            ? { object: row.host_type, id: row.host_id }
            : null,
      booking: row.booking_id,
      ready: row.ready_at !== null,
      signed: signed.get(row.person_id) ?? false,
      parentSigns: known ? isMinor(known) : false,
      photo: pictured.has(row.person_id),
      pay: row.pay,
      amount: row.amount === null ? null : Number(row.amount),
      currency: row.currency,
      passed: listIn(row.passed),
      reason: ctx.actor === "human" ? row.reason : null,
    };
  });
}

const listIn = (value: unknown): string[] =>
  (typeof value === "string" ? JSON.parse(value) : value) as string[];

async function requireMember(ctx: HandlerContext, id: string): Promise<void> {
  const row = await ctx.db
    .selectFrom(visibleSource(ctx, "person"))
    .select("id")
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row) throw new NotFoundError("person", id);
}

const forStaff = (input: {
  memberId: string;
  to: Bring["to"];
  guest: Bring["guest"];
  anyway?: z.infer<typeof anywaySchema> | undefined;
}): Bring => ({
  memberId: input.memberId,
  to: input.to,
  guest: input.guest,
  staff: { past: input.anyway?.rules ?? [], reason: input.anyway?.reason ?? null },
});

export const guestCheck = defineOperation({
  name: "guest.check",
  description:
    "What it would cost a customer to bring somebody to a class, a room they have booked, or for a " +
    "visit on a day; refused with the rule that stops it. guest by an earlier visit also checks " +
    "that person. Read-only: nothing is booked.",
  input: z.object({ memberId: personId, to: toSchema, guest: guestSchema.optional() }),
  output: z.object({ title: z.string(), startsAt: z.string(), cost: costOut }),
  permission: "records:read",
  risk: "read",
  redact: TYPED,
  async handler(input, ctx) {
    await requireMember(ctx, input.memberId);
    const { target, cost } = await checkBring(ctx, {
      memberId: input.memberId,
      to: input.to,
      guest: input.guest,
      staff: { past: [], reason: null },
    });
    return { title: target.title, startsAt: target.startsAt, cost: costOf(cost) };
  },
});

export const guestBring = defineOperation({
  name: "guest.bring",
  description:
    "Book somebody as a customer's guest: to a class or a room the customer has booked, or for a visit " +
    "on a day. Their link is emailed, or given back to pass on. Refused with the rule that stops it; " +
    "a person on the staff may book them anyway, with a reason that is kept. Only a person can do " +
    "this.",
  input: z.object({
    memberId: personId,
    to: toSchema,
    guest: guestSchema,
    anyway: anywaySchema.optional(),
  }),
  output: broughtOut,
  permission: "records:write",
  risk: "write",
  ...HUMAN_ONLY,
  redact: TYPED,
  redactResult: ["url", "name"],
  auditSummary: (output) => ({ id: output.id }),
  async handler(input, ctx) {
    await requireMember(ctx, input.memberId);
    return broughtResult(ctx, await bring(ctx, forStaff(input)));
  },
});

export const guestCancel = defineOperation({
  name: "guest.cancel",
  description:
    "Take back a guest's visit that is still to come. Their place is free again, a free guest visit " +
    "or a pass's visit comes back, and both are told by email. The customer keeps their own place.",
  input: z.object({ id: visitId }),
  output: z.object({ id: z.string() }),
  permission: "records:write",
  risk: "write",
  async handler(input, ctx) {
    const row = await ctx.db
      .selectFrom("core_guest_visit as g")
      .innerJoin(visibleSource(ctx, "person", "p"), "p.id", "g.person_id")
      .selectAll("g")
      .where("g.id", "=", input.id)
      .executeTakeFirst();
    if (!row) throw new NotFoundError("guest", input.id);
    return takeBack(ctx, row as GuestVisit, "staff");
  },
});

async function takeBack(ctx: HandlerContext, visit: GuestVisit, why: "member" | "staff") {
  if (visit.state !== "coming" || visit.ends_at <= ctx.now) {
    throw new ConflictError("This visit is cancelled or over.", { rule: "guest_over" });
  }
  await cancelVisit(ctx, visit, why, { booking: true });
  recordHostChange(ctx, {
    object: "person",
    id: visit.person_id,
    action: "update",
    before: { guestVisit: visit.id },
    after: { guestVisit: null },
  });
  return { id: visit.id };
}

// --- A signed-in customer --------------------------------------------------------------------------

function me(ctx: HandlerContext): string {
  if (ctx.principal.kind !== "customer") {
    throw new ForbiddenError("This is for a signed-in customer");
  }
  return ctx.principal.personId;
}

const choicesOut = z
  .array(
    z.object({
      to: z.object({ object: z.string(), id: z.string() }),
      title: z.string(),
      startsAt: z.string(),
      timezone: z.string(),
    }),
  )
  .describe("Classes and rooms booked that somebody could be brought to, soonest first");

const beforeOut = z
  .array(z.object({ visitId: z.string(), name: z.string() }))
  .describe("Each person brought before, once, the newest first");

export const guestOptions = defineOperation({
  name: "guest.options",
  description:
    "What a customer could bring somebody to: the classes and rooms they have booked, whether a visit " +
    "with nothing booked is allowed, and who they brought before. Read-only.",
  input: z.object({ memberId: personId }),
  output: z.object({ on: z.boolean(), visits: z.boolean(), to: choicesOut, before: beforeOut }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    await requireMember(ctx, input.memberId);
    const { on, visits } = await loadGuestSettings(ctx.db);
    if (!on) return { on, visits, to: [], before: [] };
    const [to, before] = await Promise.all([
      bookedToBringTo(ctx, input.memberId),
      brought(ctx, input.memberId),
    ]);
    return { on, visits, to, before };
  },
});

const mineOut = z.object({
  id: z.string(),
  name: z.string(),
  title: z.string().nullable().describe("The class type or the room; null: a visit"),
  startsAt: z.string(),
  allDay: z.boolean(),
  timezone: z.string(),
  location: z.string(),
  record: z.object({ object: z.string(), id: z.string() }).nullable(),
  ready: z.boolean().describe("They have said they are coming"),
  emailed: z.boolean().describe("Their link was emailed; if not, you can pass it on"),
});

export const meGuests = defineOperation({
  name: "me.guests",
  description:
    "Bringing a guest, as a signed-in customer: whether you can, who is coming with you, the free " +
    "guest visits you have left and when they start again, and who you brought before, to pick " +
    "again. Read-only.",
  input: z.object({}),
  output: z.object({
    on: z.boolean(),
    visits: z.boolean().describe("You may bring one on a day you have nothing booked"),
    memberThere: z.boolean().describe("You have to be there too"),
    youngest: z.number().nullable(),
    free: z.array(
      z.object({
        plan: z.string(),
        left: z.number(),
        of: z.number(),
        per: z.enum(["month", "year"]),
        again: z.string().describe("The day they start again"),
      }),
    ),
    to: choicesOut,
    coming: z.array(mineOut),
    before: beforeOut,
  }),
  permission: "records:read",
  risk: "read",
  ...MINE,
  async handler(_input, ctx) {
    const mine = me(ctx);
    const settings = await loadGuestSettings(ctx.db);
    const none = { free: [], to: [], coming: [], before: [] };
    const rules = {
      visits: settings.visits,
      memberThere: settings.memberThere,
      youngest: settings.youngest,
    };
    if (!settings.on) return { on: false, ...rules, ...none };
    const { timezone } = await loadTimezone(ctx.db);
    const today = localParts(ctx.now, timezone).date;
    const held = await heldAt(ctx, mine, ctx.now);
    const free = [];
    const seen = new Set<string>();
    let may = false;
    for (const one of held) {
      if (seen.has(one.plan)) continue;
      seen.add(one.plan);
      const rule = planRule(settings, one.plan);
      if (!rule.may) continue;
      may = true;
      if (!rule.free) continue;
      free.push({
        plan: one.title,
        left: await freeLeft(ctx.db, mine, rule, today),
        of: rule.free,
        per: rule.per,
        again: nextPeriod(today, rule.per),
      });
    }
    const [to, coming, before] = await Promise.all([
      may ? bookedToBringTo(ctx, mine) : [],
      comingWith(ctx, mine),
      brought(ctx, mine),
    ]);
    const visits = may && rules.visits && (await getsInUnbooked(ctx, held, MAIN_LOCATION_ID));
    return { on: may, ...rules, visits, free, to, coming, before };
  },
});

/** The first day of the next calendar month or year. */
export function nextPeriod(today: string, per: "month" | "year"): string {
  const [year = 0, month = 1] = today.split("-").map(Number);
  if (per === "year") return `${year + 1}-01-01`;
  const first = `${year}-${String(month).padStart(2, "0")}-01`;
  return `${addDaysToDate(first, 32).slice(0, 7)}-01`;
}

async function comingWith(ctx: HandlerContext, memberId: string) {
  const rows = await ctx.db
    .selectFrom("core_guest_visit as g")
    .innerJoin("core_location as l", "l.id", "g.location_id")
    .selectAll("g")
    .select(["l.name as location", "l.timezone"])
    .where("g.member_id", "=", memberId)
    .where("g.state", "=", "coming")
    .where("g.ends_at", ">", ctx.now)
    .orderBy("g.starts_at")
    .orderBy("g.id")
    .limit(50)
    .execute();
  const out = [];
  for (const row of rows) {
    out.push({
      id: row.id,
      name: [row.first_name, row.last_name].filter(Boolean).join(" "),
      title:
        row.thing_type && row.thing_id
          ? await titleOf(orgReader(ctx.db), row.thing_type, row.thing_id)
          : null,
      startsAt: row.starts_at,
      allDay: !row.object_type && !row.host_id,
      timezone: row.timezone,
      location: row.location,
      record:
        row.object_type && row.record_id
          ? { object: row.object_type, id: row.record_id }
          : row.host_type && row.host_id
            ? { object: row.host_type, id: row.host_id }
            : null,
      ready: row.ready_at !== null,
      emailed: row.email !== null || row.link_ended,
    });
  }
  return out;
}

/** Each person they brought, once, by the newest visit; the name is what was typed for it. */
async function brought(ctx: HandlerContext, memberId: string) {
  const { rows } = await sql<{ id: string; first_name: string; last_name: string | null }>`
    SELECT id, first_name, last_name FROM (
      SELECT DISTINCT ON (g.person_id) g.id, g.first_name, g.last_name, g.created_at
      FROM core_guest_visit g JOIN core_person p ON p.id = g.person_id AND p.deleted_at IS NULL
      WHERE g.member_id = ${memberId} ORDER BY g.person_id, g.created_at DESC, g.id DESC) x
    ORDER BY created_at DESC, id DESC LIMIT 20`.execute(ctx.db);
  return rows.map((row) => ({
    visitId: row.id,
    name: [row.first_name, row.last_name].filter(Boolean).join(" "),
  }));
}

export const meGuestsCheck = defineOperation({
  name: "me.guests.check",
  description:
    "What it would cost to bring somebody to a class, a room you have booked, or for a visit on a " +
    "day, as a signed-in customer; refused with why you can't. guest, somebody you brought before, " +
    "is checked too. bookBoth says that your own place is booked with it. Read-only.",
  input: z.object({ to: toSchema, guest: z.object({ visitId }).strict().optional() }),
  output: z.object({
    title: z.string(),
    startsAt: z.string(),
    allDay: z.boolean(),
    timezone: z.string(),
    bookBoth: z.boolean(),
    cost: costOut,
  }),
  permission: "records:read",
  risk: "read",
  ...MINE,
  async handler(input, ctx) {
    const { target, cost } = await checkBring(ctx, {
      memberId: me(ctx),
      to: input.to,
      guest: input.guest,
    });
    return {
      title: target.title,
      startsAt: target.startsAt,
      allDay: target.booked === null,
      timezone: target.zone,
      bookBoth: target.booked?.guests?.place === "own" && target.host === null,
      cost: costOf(cost),
    };
  },
});

export const meGuestsBring = defineOperation({
  name: "me.guests.bring",
  description:
    "Bring somebody, as a signed-in customer: to a class, which books your own place too when you " +
    "have none; to a room you have booked; or for a visit on a day. Both places are booked or " +
    "neither is. expect is what me.guests.check said it costs: it is refused when that has changed. " +
    "Their link is emailed when you give an address, else url is their page, to pass on.",
  input: z.object({
    to: toSchema,
    guest: guestSchema,
    expect: z
      .object({ pay: costOut.shape.pay, amount: z.number().int().nullable() })
      .strict()
      .describe("What you were told it costs"),
  }),
  output: broughtOut,
  permission: "records:write",
  risk: "write",
  ...MINE,
  redact: TYPED,
  redactResult: ["url", "name"],
  auditSummary: (output) => ({ id: output.id }),
  async handler(input, ctx) {
    return broughtResult(
      ctx,
      await bring(ctx, {
        memberId: me(ctx),
        to: input.to,
        guest: input.guest,
        expect: input.expect,
      }),
    );
  },
});

export const meGuestsCancel = defineOperation({
  name: "me.guests.cancel",
  description:
    "Take back a guest you are bringing, as a signed-in customer. You keep your own place. They are " +
    "told by email when we have their address.",
  input: z.object({ id: visitId }),
  output: z.object({ id: z.string() }),
  permission: "records:write",
  risk: "write",
  ...MINE,
  async handler(input, ctx) {
    return takeBack(ctx, await broughtBefore(ctx.db, me(ctx), input.id), "member");
  },
});

export const meGuestsLink = defineOperation({
  name: "me.guests.link",
  description:
    "A new link for a guest you are bringing, as a signed-in customer: emailed again, or given to " +
    "you to pass on. The one before it stops working. At most 5 for one visit.",
  input: z.object({ id: visitId }),
  output: linkOut,
  permission: "records:write",
  risk: "write",
  ...MINE,
  redactResult: ["url"],
  auditSummary: (output) => ({ sent: output.sent }),
  async handler(input, ctx) {
    const visit = await broughtBefore(ctx.db, me(ctx), input.id);
    if (visit.state !== "coming" || visit.ends_at <= ctx.now) {
      throw new ConflictError("This visit is cancelled or over.", { rule: "guest_over" });
    }
    const link = await linkAgain(ctx, visit);
    return ctx.afterCommit(() => sendLink(ctx, link));
  },
});

// --- The guest's own page --------------------------------------------------------------------------

async function openVisit(
  ctx: HandlerContext,
  input: { id: string; token: string },
): Promise<GuestVisit> {
  const visit = await visitFor(ctx, input.id, input.token);
  if (!visit) {
    await ctx.refused?.();
    throw new NotFoundError("guest", input.id);
  }
  return visit;
}

export const guestVisitView = defineOperation({
  ...onLink,
  name: "guest.visit",
  description:
    "A guest's own page, from the link they were sent: who is bringing them, to what, when and " +
    "where, what to bring, and what is still asked of them before they come. The link is for that " +
    "one visit and ends with it. A wrong id, a wrong token and an old link are all not found. " +
    "Read-only.",
  input: z.object(linkInput("The visit's id (gvi_…)")).strict(),
  output: z.object({
    ready: z.boolean().describe("They have said they are coming"),
    firstName: z.string(),
    lastName: z.string().nullable(),
    member: z.string().nullable().describe("The first name of who brings them"),
    business: z.string(),
    title: z.string().nullable(),
    startsAt: z.string(),
    endsAt: z.string(),
    allDay: z.boolean(),
    timezone: z.string(),
    location: z.object({ name: z.string(), address: z.string().nullable() }),
    bring: z.array(z.string()),
    youngest: z.number().nullable(),
    memberThere: z.boolean().describe("They get in once who brings them has checked in"),
    asks: z.object({
      email: z.boolean(),
      birthDate: z.boolean(),
      news: z.boolean(),
      contact: z
        .enum(["asked", "needed"])
        .nullable()
        .describe("Whom to call in an emergency; null when it is not asked for, or is known"),
    }),
    parentSigns: z.boolean(),
    signingAge: z.number().describe("Younger than this, a parent or guardian signs at the desk"),
    documents: z.array(versionOut).describe("What to read and agree to, in order"),
    code: z.boolean().describe("There is a door code here, which guest.visit.code gives"),
  }),
  permission: "records:read",
  risk: "read",
  publicLimit: { tier: "read", addressCounts: "invalid" },
  auditSummary: (output) => ({ ready: output.ready }),
  async handler(input, ctx) {
    const visit = await openVisit(ctx, input);
    const [to, asks, settings, facts, door, business, member, ages] = await Promise.all([
      comingTo(ctx, visit),
      asksOf(ctx.db, visit),
      loadGuestSettings(ctx.db),
      peopleFacts(ctx.db, [visit.person_id], ctx.now),
      loadDoor(ctx.db, visit.location_id),
      businessName(ctx.db),
      memberFirstName(ctx.db, visit.member_id),
      loadAgeSettings(ctx.db),
    ]);
    const known = facts.get(visit.person_id);
    const parentSigns = known ? isMinor(known) : false;
    return {
      ready: visit.ready_at !== null,
      firstName: visit.first_name,
      lastName: visit.last_name,
      member,
      business: business.name,
      ...to,
      // Staff may have let somebody younger past it.
      youngest: passedOf(visit).includes("guest_age") ? null : settings.youngest,
      memberThere: settings.memberThere,
      asks,
      parentSigns,
      signingAge: ages.signingAge,
      documents: parentSigns ? [] : await documentsOn(ctx, visit.person_id, "guests"),
      code: door.way === "code" && door.codeSetAt !== null,
    };
  },
});

export const guestVisitConfirm = defineOperation({
  ...onLink,
  name: "guest.visit.confirm",
  description:
    "Say you are coming, from a guest's own link: your name, your email, date of birth and whom to " +
    "call in an emergency when they are asked for, whether you want news and offers by text, and each document the page showed " +
    "(typedName and agreements). Refused when you are too young, or have come as a guest as often " +
    "as the business lets you. A parent or guardian signs for a child, at the desk.",
  input: z
    .object({
      ...linkInput("The visit's id (gvi_…)"),
      firstName: shortName,
      lastName: z.string().trim().max(60).nullish(),
      email: z.string().trim().max(200).nullish(),
      birthDate: birthDateSchema.nullish(),
      contact: contactSchema.nullish().describe("Whom to call for you in an emergency"),
      news: z
        .object({ yes: z.boolean(), wording: z.string().trim().min(1).max(300) })
        .strict()
        .optional()
        .describe("News and offers by text, with the words you were asked in"),
      typedName: signedOnLink.typedName.optional(),
      agreements: signedOnLink.agreements.optional(),
    })
    .strict(),
  output: z.object({ ready: z.literal(true), firstName: z.string(), parentSigns: z.boolean() }),
  permission: "records:write",
  risk: "write",
  publicLimit: { tier: "write", addressCounts: "invalid" },
  redact: [...onLink.redact, ...TYPED, "contact"],
  redactResult: ["firstName"],
  async handler(input, ctx) {
    const visit = await openVisit(ctx, input);
    let copies: string[] = [];
    const { parentSigns } = await confirm(ctx, visit, input, async (email) => {
      const due = await documentsOn(ctx, visit.person_id, "guests");
      if (!due.length) return;
      if (!input.typedName || !input.agreements) {
        throw new ValidationError("Read and sign what we need first.", {
          rule: "agreements_due",
          versionId: due[0]?.id,
        });
      }
      copies = await signOnLink(ctx, { personId: visit.person_id, email }, due, {
        typedName: input.typedName,
        agreements: input.agreements,
      });
    });
    const { db, integrations } = ctx;
    return ctx.afterCommit(async () => {
      if (copies.length) await sendCopiesNow({ db, integrations }, copies);
      return { ready: true as const, firstName: input.firstName, parentSigns };
    });
  },
});

export const guestVisitCode = defineOperation({
  ...onLink,
  name: "guest.visit.code",
  description:
    "The door code, for a guest who may come in right now, from their own link; otherwise why not. " +
    "Judged afresh on every call: show the code only for showFor seconds, and ask again. Each " +
    "showing is recorded, and counts as coming in.",
  input: z.object(linkInput("The visit's id (gvi_…)")).strict(),
  output: z.object({
    code: z.string().nullable(),
    showFor: z.number().nullable().describe("Seconds"),
    reason: z.string().nullable().describe("Why not, in words"),
  }),
  permission: "records:read",
  risk: "write",
  publicLimit: { tier: "write", addressCounts: "invalid" },
  redactResult: ["code"],
  auditSummary: (output) => ({ shown: output.code !== null }),
  async handler(input, ctx) {
    const visit = await openVisit(ctx, input);
    if (!visit.ready_at) {
      throw new ConflictError("Say you're coming first.", { rule: "guest_not_ready" });
    }
    const { person_id: person, location_id: location } = visit;
    const here = await placeNow(ctx, location);
    if (here.door.way !== "code") {
      throw new ConflictError("There is no door code here. Staff let you in.", {
        rule: "no_door_code",
      });
    }
    // The link proves nothing of who they are on file, so a hold is never explained to it.
    const { reason, booked, guest } = await mayComeIn(ctx, person, here, {
      asked: "code",
      self: true,
      why: { why: false },
    });
    if (reason || (!guest && !booked.length)) {
      const code = reason?.code ?? "no_plan";
      await queueDoorEvent(ctx, { location, personId: person, what: "stopped", reason: code });
      return {
        code: null,
        showFor: null,
        reason: reason?.words ?? "The door opens for you a little before your visit.",
      };
    }
    const code = await readCode(ctx, location);
    await queueDoorEvent(ctx, { location, personId: person, what: "shown" });
    queueVisit(ctx, { personId: person, location, at: ctx.now, how: "code" });
    return { code, showFor: SHOWN_SECONDS, reason: null };
  },
});

// --- The host's own step ---------------------------------------------------------------------------

export const guestSettle = defineOperation({
  name: "guest.settle",
  description:
    "Platform use only (the minute cron, as the host): settle one guest's visit that is over, or " +
    "cancel one whose class or booking is gone. Each is settled once.",
  input: z.object({ id: visitId }),
  output: z.object({ id: z.string() }),
  permission: "records:write",
  risk: "write",
  actors: ["automation"],
  hostStep: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    if (ctx.origin.surface !== "system") {
      throw new ForbiddenError("guest.settle is the host's own step: only the platform calls it", {
        rule: "guests",
        reason: "host_only",
      });
    }
    const visit = await ctx.db
      .selectFrom("core_guest_visit")
      .selectAll()
      .where("id", "=", input.id)
      .executeTakeFirst();
    if (!visit || !(await settleVisit(ctx, visit))) {
      throw new ConflictError("This visit is not due to be settled", {
        rule: "guests",
        reason: "not_due",
      });
    }
    return { id: visit.id };
  },
});

export interface GuestsDueOptions {
  floor?: GateFloor;
  clock?: () => Date;
  events?: EventSink;
  /** What the cron's one read said; false: nothing is waiting. */
  waiting?: boolean | undefined;
  maxPerTick?: number;
}

/** The minute cron's step: one batch for each visit. One that fails is logged and passed by. */
export async function runGuestsDue(
  db: CrmDb,
  { floor, clock, events, waiting, maxPerTick = 100 }: GuestsDueOptions = {},
): Promise<{ settled: number; failed: number }> {
  const result = { settled: 0, failed: 0 };
  if (waiting === false || !guestObjects().length) return result;
  const now = (clock?.() ?? new Date()).toISOString();
  const ctx = {
    actor: "automation" as const,
    user: SYSTEM_USER,
    origin: { surface: "system" as const, automationId: "system.guests" },
    db,
    ...(floor ? { floor } : {}),
    ...(clock ? { clock } : {}),
    ...(events ? { events } : {}),
  };
  for (const id of await guestsDue(db.query as Kysely<CoreDatabase>, now, maxPerTick)) {
    try {
      await invoke("guest.settle", { id }, ctx);
      result.settled += 1;
    } catch (error) {
      if (error instanceof ConflictError) continue;
      result.failed += 1;
      console.error("guests: one could not be settled", {
        id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return result;
}

export const guestOperations = [
  guestSettingsGet,
  guestSettingsUpdate,
  guestList,
  guestCheck,
  guestBring,
  guestCancel,
  meGuests,
  meGuestsCheck,
  meGuestsBring,
  meGuestsCancel,
  meGuestsLink,
  guestOptions,
  guestVisitView,
  guestVisitConfirm,
  guestVisitCode,
  guestSettle,
] as const;
