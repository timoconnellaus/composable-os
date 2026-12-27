// Dates of birth and ages (stage 144, ADRs 2040 and 2041).
//
//   person.birthDate.get   staff (records:read), a person only: one Person's date of birth
//   person.birthDate.set   staff (records:write), a person only: record, change or remove it
//   person.ages            staff (records:read), a person only: today's ages of a page of People
//   person.agesFit         staff and customers: which of some records' ages fit a Person
//   ages.adults            anyone: what some records ask of an adult with a child, and who can come
//   ages.settings          staff: the youngest who may join, and under what age a parent signs
//   ages.updateSettings    admins, a person only: change them
//   me.birthDate.get/set   a signed-in customer's own, or their dependant's: given once
//
// Whoever reads a date of birth here is the person, someone who acts for them, or a member of staff
// who may see them. An AI, an automation, extension code and an import are refused all of it: the
// platform tells them a refusal's words ("Zoe is 15"), never a date. `person.ages` answers for today
// only: an age on any day asked for would let the date be searched out a day at a time.
import type { AgeRange } from "@composable-os/sdk";
import { ageWords, withinAges } from "@composable-os/sdk";
import { z } from "zod";
import { adultRulesOf, adultsOf } from "../ages/adults.ts";
import { ageOn, birthDateSchema } from "../ages/dates.ts";
import { agesInForce, agesOfRecords, differsByLocation } from "../ages/enforce.ts";
import {
  adultMostSchema,
  adultPlaceSchema,
  adultUnderSchema,
  joinFromSchema,
  loadAgeSettings,
  queueAgeSettings,
  signInFromSchema,
  signingAgeSchema,
  tellWeeksSchema,
  tooOldSchema,
} from "../ages/settings.ts";
import { birthDateOf, birthDatesOf, businessDayAt, queueSetBirthDate } from "../ages/store.ts";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import { birthdayOf } from "../journeys/birthday.ts";
import { homeOf } from "../locations/home.ts";
import { defineOperation, type HandlerContext, recordHostChange } from "../operation.ts";
import { isStaffPersonsCall } from "../records/anyway.ts";
import { rowUserId } from "../users.ts";
import { isChild, isLiveDependant } from "../visibility/guardians.ts";
import { visibleSource } from "../visibility/index.ts";

const personId = z.string().min(1).max(64).describe("The Person (per_…)");

const heldSchema = z.object({
  personId: z.string(),
  birthDate: z.string().nullable().describe("YYYY-MM-DD; null when none is held"),
  age: z.number().int().nullable().describe("Their age today, in whole years"),
  givenBy: z.enum(["person", "guardian", "staff"]).nullable().describe("Who gave the date"),
});

/** People as the caller sees them, by id: name and birthday. */
async function peopleOf(ctx: HandlerContext, ids: readonly string[]) {
  const rows = await ctx.db
    .selectFrom(visibleSource(ctx, "person"))
    .select(["id", "display_name", "given_name"])
    .where("id", "in", [...new Set(ids)])
    .execute();
  return new Map(rows.map((row) => [row.id, row.given_name?.trim() || row.display_name || ""]));
}

export async function requireSeen(ctx: HandlerContext, id: string): Promise<void> {
  if (!(await peopleOf(ctx, [id])).has(id)) throw new NotFoundError("person", id);
}

/** A live Person's day and month, for the date that sets them. */
async function birthdayNow(ctx: HandlerContext, id: string) {
  const row = await ctx.db
    .selectFrom("core_person")
    .select(["birth_day", "birth_month"])
    .where("id", "=", id)
    .where("deleted_at", "is", null)
    .where("merged_into_id", "is", null)
    .executeTakeFirst();
  if (!row) throw new NotFoundError("person", id);
  return birthdayOf(row);
}

async function heldOf(ctx: HandlerContext, id: string): Promise<z.infer<typeof heldSchema>> {
  const held = await birthDateOf(ctx.db, id);
  return {
    personId: id,
    birthDate: held?.birthDate ?? null,
    age: held ? ageOn(held.birthDate, await businessDayAt(ctx.db, ctx.now)) : null,
    givenBy: held?.givenBy ?? null,
  };
}

export const personBirthDateGet = defineOperation({
  name: "person.birthDate.get",
  description:
    "A person's date of birth, their age today and who gave the date. Only for a person on the " +
    "staff in the app: never the assistant, an MCP client, an automation or code. Read-only.",
  input: z.object({ personId }),
  output: heldSchema,
  permission: "records:read",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    await requireSeen(ctx, input.personId);
    return heldOf(ctx, input.personId);
  },
});

export const personBirthDateSet = defineOperation({
  name: "person.birthDate.set",
  description:
    "Record or change a person's date of birth (null removes it). It decides their age for " +
    "anything with ages, and whether a parent or guardian agrees for them. Their birthday's day " +
    "and month follow it. The audit log says it changed, never the date. Only a person on the " +
    "staff: never the assistant, an MCP client, an automation or code.",
  input: z.object({ personId, birthDate: birthDateSchema.nullable() }),
  output: heldSchema,
  permission: "records:write",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  redact: ["birthDate"],
  async handler(input, ctx) {
    await requireSeen(ctx, input.personId);
    const birthday = await birthdayNow(ctx, input.personId);
    await queueSetBirthDate(ctx, (c) => ctx.recordChange(c), {
      personId: input.personId,
      before: await birthDateOf(ctx.db, input.personId),
      after: input.birthDate,
      birthday,
      givenBy: "staff",
      setBy: rowUserId(ctx.user),
    });
    return ctx.afterCommit(() => heldOf(ctx, input.personId));
  },
});

export const personAges = defineOperation({
  name: "person.ages",
  description:
    "Today's ages of up to 200 people, in whole years, for a list staff read; null for someone " +
    "with no date of birth. Never a date. Only for a person on the staff in the app. Read-only.",
  input: z.object({ personIds: z.array(z.string().min(1).max(64)).max(200) }),
  output: z.object({
    ages: z.array(z.object({ personId: z.string(), age: z.number().int().nullable() })),
  }),
  permission: "records:read",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const ids = [...new Set(input.personIds)];
    if (!ids.length) return { ages: [] };
    const seen = await peopleOf(ctx, ids);
    const held = await birthDatesOf(ctx.db, [...seen.keys()]);
    const today = await businessDayAt(ctx.db, ctx.now);
    return {
      ages: ids
        .filter((id) => seen.has(id))
        .map((id) => {
          const date = held.get(id)?.birthDate;
          return { personId: id, age: date ? ageOn(date, today) : null };
        }),
    };
  },
});

/**
 * Whom a customer's call is about: themselves, or a live dependant of theirs. Anyone else is not
 * found, as if they were not there (ADR 0540).
 */
export async function ownOrDependant(
  ctx: HandlerContext,
  id: string | undefined,
): Promise<{ personId: string; self: boolean }> {
  const { principal } = ctx;
  if (principal.kind !== "customer") throw new ForbiddenError("This is for a signed-in customer");
  if (!id || id === principal.personId) return { personId: principal.personId, self: true };
  if (!(await isLiveDependant(ctx.db, principal.personId, id)))
    throw new NotFoundError("person", id);
  return { personId: id, self: false };
}

export const personAgesFit = defineOperation({
  name: "person.agesFit",
  description:
    "Which of some records with ages (plans, passes, class types) fit a person today. fits is " +
    "true, false, or null when it has ages and the person has no date of birth. words says the " +
    "ages in force, null when anyone may. Staff ask about anyone they see; a customer about " +
    "themselves or someone they act for. Read-only.",
  input: z.object({
    object: z.string().min(1).max(81).describe("The object, e.g. x.memberships.plan"),
    ids: z.array(z.string().min(1).max(64)).min(1).max(200),
    personId: personId.optional().describe("Who; a customer may leave it out for themselves"),
  }),
  output: z.object({
    person: z.object({
      id: z.string(),
      name: z.string(),
      self: z.boolean(),
      age: z.number().int().nullable().describe("Today, in whole years; null unless a person asks"),
    }),
    items: z.array(
      z.object({ id: z.string(), words: z.string().nullable(), fits: z.boolean().nullable() }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  hostInternal: true,
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const object = getObject(input.object);
    if (!object?.ages) {
      throw new ValidationError(`${input.object} has no ages`, { object: input.object });
    }
    const customer = ctx.principal.kind === "customer";
    let who: { personId: string; self: boolean };
    if (customer) {
      who = await ownOrDependant(ctx, input.personId);
    } else {
      if (!input.personId) throw new ValidationError("personId is required", { field: "personId" });
      await requireSeen(ctx, input.personId);
      who = { personId: input.personId, self: false };
    }
    const names = await ctx.db
      .selectFrom("core_person")
      .select(["given_name", "display_name"])
      .where("id", "=", who.personId)
      .executeTakeFirst();
    const held = await birthDateOf(ctx.db, who.personId);
    const today = await businessDayAt(ctx.db, ctx.now);
    const ageIn = (unit: AgeRange["in"]) => (held ? ageOn(held.birthDate, today, unit) : null);
    const { joinFrom } = await loadAgeSettings(ctx.db);
    const at = differsByLocation(object) ? await homeOf(ctx.db, who.personId) : null;
    const found = await agesOfRecords(ctx.db, object, input.ids, at);
    return {
      person: {
        id: who.personId,
        name: names?.given_name?.trim() || names?.display_name || "",
        self: who.self,
        // An age and a birthday's day and month are a date of birth: an AI is given no age here.
        age: customer || isStaffPersonsCall(ctx) ? ageIn("years") : null,
      },
      items: [...new Set(input.ids)].flatMap((id) => {
        const item = found.get(id);
        if (!item) return [];
        const range = agesInForce(item.own, joinFrom)?.range ?? null;
        if (!range) return [{ id, words: null, fits: true }];
        const age = ageIn(range.in);
        return [{ id, words: ageWords(range), fits: age === null ? null : withinAges(range, age) }];
      }),
    };
  },
});

const dayGiven = z.iso.date().describe("The day it is on, YYYY-MM-DD, as its own clock has it");

export const agesAdults = defineOperation({
  name: "ages.adults",
  description:
    "What some records with ages (class types, rooms) ask of an adult with a child: under what age " +
    "one must be with them (null for no age), how many children one adult can bring, whether the " +
    "adult needs a place of their own, and the business's own words ticked before booking. With " +
    "personId and day, for a customer about themselves or someone they act for, or a person on " +
    "the staff: whether that person needs one that day (null with no date of birth), and the " +
    "adults linked to them who can be named. Read-only.",
  input: z.object({
    object: z.string().min(1).max(81).describe("The object, e.g. x.bookings.classtype"),
    ids: z.array(z.string().min(1).max(64)).min(1).max(200),
    personId: personId.optional().describe("Who it is for"),
    day: dayGiven.optional(),
  }),
  output: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        under: z.number().int().nullable(),
        most: z.number().int(),
        place: z.boolean(),
        tick: z.string().nullable(),
        needed: z.boolean().nullable().describe("They need one that day; null when not known"),
      }),
    ),
    adults: z.array(z.object({ personId: z.string(), name: z.string(), self: z.boolean() })),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  hostInternal: true,
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const object = getObject(input.object);
    if (!object?.ages) {
      throw new ValidationError(`${input.object} has no ages`, { object: input.object });
    }
    let who: string | null = null;
    if (input.personId !== undefined || input.day !== undefined) {
      if (ctx.principal.kind === "customer") {
        who = (await ownOrDependant(ctx, input.personId)).personId;
      } else if (input.personId && isStaffPersonsCall(ctx)) {
        // An age on any day is a date of birth, asked for a day at a time: a person only.
        await requireSeen(ctx, input.personId);
        who = input.personId;
      } else {
        throw new ForbiddenError("Only the person, someone who acts for them or staff may ask");
      }
    }
    const held = who ? await birthDateOf(ctx.db, who) : null;
    const age = held && input.day ? ageOn(held.birthDate, input.day) : null;
    const rules = await adultRulesOf(ctx.db, object, input.ids);
    const caller = ctx.principal.kind === "customer" ? ctx.principal.personId : null;
    return {
      items: [...rules].map(([id, rule]) => ({
        id,
        ...rule,
        needed: rule.under === null ? false : age === null ? null : age < rule.under,
      })),
      adults: who ? await adultsOf(ctx.db, who, caller) : [],
    };
  },
});

// --- Settings ----------------------------------------------------------------------------------

const ageSettingsSchema = z.object({
  joinFrom: joinFromSchema,
  signingAge: signingAgeSchema,
  parentsAdd: z.boolean().describe("A parent may add a child from their own account"),
  parentSigns: z
    .boolean()
    .describe("A parent or guardian signs that a child may join before they buy or book"),
  tooOld: tooOldSchema,
  tellWeeks: tellWeeksSchema,
  signInFrom: signInFromSchema,
  adultUnder: adultUnderSchema,
  adultMost: adultMostSchema,
  adultPlace: adultPlaceSchema,
});

/** What the caller named: a setting left out keeps its value. */
const defined = <T extends object>(input: T) =>
  Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)) as {
    [K in keyof T]?: Exclude<T[K], undefined>;
  };

export const agesSettings = defineOperation({
  name: "ages.settings",
  description:
    "The business's choices about ages and families: the youngest who may join (null for any age), " +
    "the age under which a parent or guardian signs first (16 or 18), whether parents may add " +
    "children, whether a parent signs before a child joins, what happens when someone is too old " +
    "for their plan and how many weeks before they are told, the youngest with a sign-in of " +
    "their own, and under what age an adult must be with a child (null for no age), how many " +
    "children one adult can bring and whether the adult needs a place. With what can have ages of its own. Read-only.",
  input: z.object({}),
  output: ageSettingsSchema.extend({
    things: z
      .array(z.object({ object: z.string(), label: z.string() }))
      .describe("What can have ages of its own here: class types, plans. Empty: nothing can"),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(_input, ctx) {
    return {
      ...(await loadAgeSettings(ctx.db)),
      things: listObjects()
        .filter((object) => object.ages)
        .map((object) => ({ object: object.name, label: object.label })),
    };
  },
});

export const agesUpdateSettings = defineOperation({
  name: "ages.updateSettings",
  description:
    "Change the business's choices about ages and families (ages.settings), those named only. They " +
    "hold from the next booking, purchase, signature or sign-in. Admins, and only a person: never " +
    "the assistant, an MCP client or code.",
  input: ageSettingsSchema.partial().strict(),
  output: ageSettingsSchema,
  permission: "settings:manage",
  risk: "write",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const before = await loadAgeSettings(ctx.db);
    const after = { ...before, ...defined(input) };
    queueAgeSettings(ctx, before, after);
    return after;
  },
});

// --- A customer's own --------------------------------------------------------------------------

const forPerson = z
  .string()
  .min(1)
  .max(64)
  .optional()
  .describe("Someone you act for (per_…); leave out for yourself");

const mineSchema = z.object({
  birthDate: z.string().nullable().describe("YYYY-MM-DD; null when none is held"),
  age: z.number().int().nullable().describe("Age today, in whole years"),
});

export const meBirthDateGet = defineOperation({
  name: "me.birthDate.get",
  description:
    "Your own date of birth as the business has it, or that of someone you act for, as a " +
    "signed-in customer. Null when none is held. Read-only.",
  input: z.object({ personId: forPerson }).strict(),
  output: mineSchema,
  permission: "records:read",
  risk: "read",
  actors: ["human"],
  audiences: ["customer"],
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const { birthDate, age } = await heldOf(
      ctx,
      (await ownOrDependant(ctx, input.personId)).personId,
    );
    return { birthDate, age };
  },
});

export const meBirthDateSet = defineOperation({
  name: "me.birthDate.set",
  description:
    "Give your date of birth, or that of someone you act for, as a signed-in customer. Given " +
    "once: the business changes it after that. Your birthday's day and month follow it.",
  input: z.object({ birthDate: birthDateSchema, personId: forPerson }).strict(),
  output: mineSchema,
  permission: "records:write",
  risk: "write",
  actors: ["human"],
  audiences: ["customer"],
  hostInternal: true,
  mcp: { expose: false },
  redact: ["birthDate"],
  async handler(input, ctx) {
    const { personId: id, self } = await ownOrDependant(ctx, input.personId);
    const before = await birthDateOf(ctx.db, id);
    if (before && before.birthDate !== input.birthDate) {
      throw new ConflictError("We already have a date of birth. Ask us to change it.", {
        rule: "birth_date_held",
      });
    }
    // Someone a parent acts for cannot make themselves an adult: the parent, or staff, gives it.
    if (!before && self && (await isChild(ctx.db, id))) {
      throw new ForbiddenError("Your parent or guardian gives your date of birth.", {
        rule: "birth_date_guardian",
      });
    }
    await queueSetBirthDate(ctx, (c) => recordHostChange(ctx, c), {
      personId: id,
      before,
      after: input.birthDate,
      birthday: await birthdayNow(ctx, id),
      givenBy: self ? "person" : "guardian",
      setBy: null,
    });
    return ctx.afterCommit(async () => {
      const { birthDate, age } = await heldOf(ctx, id);
      return { birthDate, age };
    });
  },
});

export const agesOperations = [
  personBirthDateGet,
  personBirthDateSet,
  personAges,
  personAgesFit,
  agesAdults,
  agesSettings,
  agesUpdateSettings,
  meBirthDateGet,
  meBirthDateSet,
] as const;
