// On hold, and what one person can book (stage 146, ADRs 2060 to 2063).
//
//   person.may            staff: may these People book and come in now (never why without the right)
//   person.hold.preview   a person with people:hold: what a hold would do, before it starts
//   person.hold.start     a person with people:hold: start one, cancel what is booked, tell them
//   person.hold.end       a person with people:hold: end one now
//   person.hold.list      a person with people:hold: a Person's holds, with why and the note
//   person.limit.get      a person with people:hold: what they can book, and what there is to choose
//   person.limit.set      a person with people:hold: only these things, or only these hours
//   person.limit.clear    a person with people:hold: they can book anything again
//   person.hold.settings  staff read, a human admin changes: money owed as a reason
//   me.may                a signed-in customer: may they, or a child of theirs, book now
//
// Setting and ending a hold is a person's own act (`actors: ["human"]`), and the note is answered
// by person.hold.list alone: never to an AI, MCP, a tablet, pack code or a customer.
import type { CoreDatabase } from "@composable-os/db";
import type { Kysely } from "kysely";
import { z } from "zod";
import { ConflictError, NotFoundError, OperationError, ValidationError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import { newId } from "../ids.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { saveSetting } from "../orders/settings.ts";
import {
  loadOwingHold,
  OWING_CHILDREN_SETTING,
  OWING_DAYS_SETTING,
  OWING_ENTRY_SETTING,
  owingDaysSchema,
} from "../owing/hold-settings.ts";
// Money owed as a reason, wherever the question is asked.
import "../person-stops/computed.ts";
import { hearsOf } from "../person-stops/hears.ts";
import {
  queueStopMail,
  queueStopOver,
  startMessage,
  stopRecipients,
} from "../person-stops/mail.ts";
import {
  type Hears,
  heldThingWords,
  heldWords,
  heldWordsNow,
  LIMITED_WORDS,
  type PersonMay,
  peopleMay,
  personMay,
  STOP_COVERS,
  STOP_KINDS,
  STOP_STEPS,
  toldOf,
  untilDay,
} from "../person-stops/may.ts";
import { cancelBookings, upcomingBookings } from "../person-stops/upcoming.ts";
import { viewColumnOf } from "../records/columns.ts";
import { pathTarget } from "../records/windows.ts";
import { loadTimezone } from "../settings.ts";
import { localDateStart, parseLocalDate, parseLocalTime } from "../time/local.ts";
import { isLiveDependant } from "../visibility/guardians.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";

const personId = z.string().min(1).max(64).describe("The person (per_…)");
export const localDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .describe("A day (YYYY-MM-DD) in the business's time: it ends as that day begins");

const RIGHT = "people:hold" as const;
const ADMIN_ONLY = { actors: ["human"] as const, mcp: { expose: false } };

/** A live Person's name, or not found. */
export async function requirePerson(ctx: HandlerContext, id: string): Promise<string> {
  const row = await ctx.db
    .selectFrom(visibleSource(ctx, "person"))
    .select(["id", "display_name", "given_name"])
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row) throw new NotFoundError("person", id);
  return row.given_name || row.display_name;
}

/** The moment a day begins in the business's time; it must be later than today. */
export async function endOf(
  ctx: HandlerContext,
  until: string | undefined,
): Promise<string | null> {
  if (until === undefined) return null;
  const date = parseLocalDate(until);
  if (!date) throw new ValidationError("That is not a date", { field: "until" });
  const { timezone } = await loadTimezone(ctx.db);
  const at = new Date(localDateStart(date, timezone)).toISOString();
  if (at <= ctx.now) {
    throw new ValidationError("Pick a day after today", { field: "until", rule: "until_past" });
  }
  return at;
}

// --- The question ---------------------------------------------------------------------------------

const mayOut = z.object({
  personId: z.string(),
  book: z.boolean().describe("They may book now"),
  comeIn: z.boolean().describe("They may come in now"),
  bookFrom: z.string().nullable().describe("When they may book again, when a date is known"),
  comeInFrom: z.string().nullable(),
  limited: z.boolean().describe("They can book only some things, or only at some hours"),
  message: z
    .string()
    .nullable()
    .describe("What stops them from booking, in a sentence; null when nothing does"),
});

function toMay(id: string, may: PersonMay, now: string, zone: string, hears: Hears) {
  return {
    personId: id,
    book: may.book,
    comeIn: may.comeIn,
    bookFrom: may.bookFrom,
    comeInFrom: may.comeInFrom,
    limited: may.limit !== null,
    message: may.book ? null : heldWords(may, { ...hears, now, zone }),
  };
}

export const personMayOperation = defineOperation({
  name: "person.may",
  description:
    "Whether these people may book, and come in, right now: a hold staff set, or a reason the " +
    "host works out (money owed), stops them until it ends. Says that someone is on hold and " +
    "until when. Why is said only to a person on the staff with people:hold, never to an AI, " +
    "and nobody is given the private note here. Read-only.",
  input: z.object({ personIds: z.array(personId).min(1).max(200) }),
  output: z.object({ items: z.array(mayOut) }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const rows = await ctx.db
      .selectFrom(visibleSource(ctx, "person"))
      .select("id")
      .where("id", "in", [...new Set(input.personIds)])
      .execute();
    const [{ timezone }, answers] = await Promise.all([
      loadTimezone(ctx.db),
      peopleMay(
        ctx.db,
        rows.map((r) => r.id),
        ctx.now,
      ),
    ]);
    const items = [];
    for (const [id, may] of answers) {
      // Pack code hears that someone is on hold, whoever called it.
      const hears = ctx.extension ? { why: false } : await hearsOf(ctx, id);
      items.push(toMay(id, may, ctx.now, timezone, hears));
    }
    return { items };
  },
});

export const meMay = defineOperation({
  name: "me.may",
  description:
    "Whether you may book and come in right now, as a signed-in customer, or a child linked to " +
    "you may (forPersonId): when your bookings are on hold, until when, why and what to do. " +
    "Your account, what you owe and your messages stay open either way. Read-only.",
  input: z.object({
    forPersonId: personId.optional().describe("A child linked to you; left out: yourself"),
  }),
  output: mayOut.omit({ personId: true }).extend({
    doorMessage: z.string().nullable().describe("What stops them from coming in, in a sentence"),
    steps: z.array(z.enum(STOP_STEPS)).describe("What to do about it"),
    limitMessage: z.string().nullable().describe("Said of what a limit keeps from them"),
    someMessage: z
      .string()
      .nullable()
      .describe("Said of what a health answer keeps from them, when it is only some things"),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["customer"],
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const me = ctx.principal;
    if (me.kind !== "customer") {
      throw new OperationError("internal", "me.may is for a customer's call");
    }
    const id = input.forPersonId ?? me.personId;
    if (id !== me.personId && !(await isLiveDependant(ctx.db, me.personId, id))) {
      throw new NotFoundError("person", id);
    }
    const may = await personMay(ctx.db, id, ctx.now);
    const { timezone } = await loadTimezone(ctx.db);
    const hears = await hearsOf(ctx, id);
    const { personId: _id, ...answer } = toMay(id, may, ctx.now, timezone, hears);
    return {
      ...answer,
      doorMessage: may.comeIn ? null : await heldWordsNow(ctx.db, may, ctx.now, hears, "door"),
      steps: [...new Set(toldOf([...may.reasons, ...may.some], hears).map((r) => r.step))],
      limitMessage: may.limit ? LIMITED_WORDS : null,
      someMessage: may.some.length ? heldThingWords(may.some, hears) : null,
    };
  },
});

// --- A hold ---------------------------------------------------------------------------------------

export const bookingOut = z.object({
  object: z.string(),
  id: z.string(),
  title: z.string(),
  startsAt: z.string(),
  zone: z.string(),
});

const holdInput = {
  personId,
  covers: z.enum(STOP_COVERS).default("both").describe("What it stops"),
  until: localDate.optional().describe("Left out: until staff end it"),
  words: z
    .string()
    .trim()
    .max(300)
    .optional()
    .describe("Why, as the person reads it wherever they try to book"),
};

export const personHoldPreview = defineOperation({
  name: "person.hold.preview",
  description:
    "What putting this person on hold would do, before it does: the bookings they have in that " +
    "time, who would be told, and the message, which may be changed. Changes nothing.",
  input: z.object({
    ...holdInput,
    cancel: z.boolean().default(false).describe("The bookings listed are cancelled"),
  }),
  output: z.object({
    name: z.string(),
    until: z.string().nullable(),
    bookings: z.array(bookingOut),
    child: z.boolean().describe("The person is a child: their parents or guardians are told"),
    tells: z.array(z.string()).describe("Who gets the message; empty when no address is held"),
    message: z.string(),
  }),
  permission: RIGHT,
  risk: "read",
  redact: ["words"],
  ...ADMIN_ONLY,
  async handler(input, ctx) {
    const name = await requirePerson(ctx, input.personId);
    const until = await endOf(ctx, input.until);
    const bookings =
      input.covers === "door" ? [] : await upcomingBookings(ctx, input.personId, until);
    const told = await stopRecipients(ctx.db, input.personId);
    const { timezone } = await loadTimezone(ctx.db);
    return {
      name,
      until,
      bookings,
      child: told.child,
      tells: told.to.map((r) => r.name),
      message: startMessage({
        child: told.child ? name : null,
        covers: input.covers,
        until,
        words: input.words ?? null,
        cancelled: input.cancel ? bookings.length : 0,
        now: ctx.now,
        zone: timezone,
      }),
    };
  },
});

const holdOut = z.object({
  id: z.string(),
  personId: z.string(),
  kind: z.enum(STOP_KINDS),
  covers: z.enum(STOP_COVERS),
  words: z.string().nullable(),
  note: z.string().nullable().describe("Private: for staff with people:hold only"),
  startsAt: z.string(),
  until: z.string().nullable(),
  setBy: z.object({ id: z.string(), name: z.string().nullable() }).nullable(),
  setAt: z.string(),
  endedAt: z.string().nullable(),
  live: z.boolean(),
});

export const personHoldStart = defineOperation({
  name: "person.hold.start",
  description:
    "Put a person on hold from now: they cannot book, or come in, or both, until a day or until " +
    "staff end it. They can still open their account, pay and read messages. With cancelBookings, " +
    "the bookings the preview listed are cancelled as the business's, what they used given back. " +
    "With message, they (a child's parents or guardians) are emailed it, and told when it is over. " +
    "Only a person on the staff with people:hold can do this. Audited, without the words or note.",
  input: z.object({
    ...holdInput,
    kind: z.enum(STOP_KINDS).default("staff"),
    note: z.string().trim().max(2000).optional().describe("Private: staff with people:hold only"),
    cancelBookings: z
      .array(z.string().min(1).max(64))
      .max(200)
      .optional()
      .describe("The ids of every booking the preview listed; left out: they keep them"),
    message: z
      .string()
      .trim()
      .min(1)
      .max(2000)
      .optional()
      .describe("What to email them now; left out: nobody is told, now or when it is over"),
  }),
  output: z.object({ id: z.string(), until: z.string().nullable(), cancelled: z.number() }),
  permission: RIGHT,
  risk: "write",
  redact: ["words", "note", "message"],
  ...ADMIN_ONLY,
  async handler(input, ctx) {
    await requirePerson(ctx, input.personId);
    if (input.kind === "suspended") {
      throw new ValidationError("Give a warning to suspend someone", {
        field: "kind",
        rule: "hold_by_warning",
      });
    }
    const until = await endOf(ctx, input.until);
    let cancelled = 0;
    if (input.cancelBookings?.length) {
      if (input.covers === "door") {
        throw new ValidationError("A hold on the door cancels no bookings", {
          field: "cancelBookings",
        });
      }
      const now = await upcomingBookings(ctx, input.personId, until);
      const said = new Set(input.cancelBookings);
      if (now.length !== said.size || now.some((b) => !said.has(b.id))) {
        throw new ConflictError("What they have booked has changed. Look again.", {
          rule: "bookings_changed",
        });
      }
      await cancelBookings(ctx, now);
      cancelled = now.length;
    }
    const id = newId("personStop");
    ctx.write(
      ctx.db.insertInto("core_person_stop").values({
        id,
        person_id: input.personId,
        kind: input.kind,
        covers: input.covers,
        words: input.words || null,
        note: input.note || null,
        starts_at: ctx.now,
        ends_at: until,
        set_by: ctx.user.id,
        set_at: ctx.now,
      }),
    );
    if (input.message) {
      const { to } = await stopRecipients(ctx.db, input.personId);
      queueStopMail(ctx, { id, personId: input.personId, endsAt: until }, to, input.message);
    }
    const { timezone } = await loadTimezone(ctx.db);
    ctx.postActivity({
      // Never why: everyone who opens the person reads the timeline.
      subject: `Put on hold${until ? ` until ${untilDay(until, ctx.now, timezone)}` : ""}`,
      payload: { kind: "person_hold", action: "started", holdId: id, cancelled },
      links: [{ object: "person", id: input.personId }],
    });
    return { id, until, cancelled };
  },
});

export const personHoldEnd = defineOperation({
  name: "person.hold.end",
  description:
    "End a hold on a person now: they can book and come in again, unless something else stops " +
    "them. If they were told of it, they are told it is over. Bookings it cancelled stay " +
    "cancelled. Only a person on the staff with people:hold can do this. Audited.",
  input: z.object({ id: z.string().min(1).max(64).describe("The hold's id (pst_…)") }),
  output: z.object({ id: z.string(), endedAt: z.string() }),
  permission: RIGHT,
  risk: "write",
  ...ADMIN_ONLY,
  async handler(input, ctx) {
    const row = await ctx.db
      .selectFrom("core_person_stop")
      .select(["person_id", "ends_at", "ended_at"])
      .where("id", "=", input.id)
      .executeTakeFirst();
    if (!row) throw new NotFoundError("hold", input.id);
    if (row.ended_at || (row.ends_at && row.ends_at <= ctx.now)) {
      throw new ConflictError("This has already ended.", { rule: "person_hold_ended" });
    }
    const warning = await ctx.db
      .selectFrom("core_warning")
      .select("id")
      .where("stop_id", "=", input.id)
      .executeTakeFirst();
    if (warning) {
      throw new ConflictError("This came from a warning. End it from their warnings.", {
        rule: "hold_by_warning",
        warning: warning.id,
      });
    }
    ctx.write(
      ctx.db
        .updateTable("core_person_stop")
        .set((eb) => ({ ended_at: ctx.now, ended_by: ctx.user.id, rev: eb("rev", "+", 1) }))
        .where("id", "=", input.id)
        .where("ended_at", "is", null),
    );
    queueStopOver(ctx, input.id);
    ctx.postActivity({
      subject: "Hold ended",
      payload: { kind: "person_hold", action: "ended", holdId: input.id },
      links: [{ object: "person", id: row.person_id }],
    });
    return { id: input.id, endedAt: ctx.now };
  },
});

export const personHoldList = defineOperation({
  name: "person.hold.list",
  description:
    "A person's holds, the live ones first, with what they read, the private note, who set each " +
    "and until when, and (with ended) those that are over. For a person on the staff with " +
    "people:hold only. Read-only.",
  input: z.object({
    personId,
    ended: z.boolean().default(false).describe("Include holds that are over"),
  }),
  output: z.object({ items: z.array(holdOut), may: mayOut }),
  permission: RIGHT,
  risk: "read",
  redactResult: ["words", "note", "message"],
  ...ADMIN_ONLY,
  async handler(input, ctx) {
    await requirePerson(ctx, input.personId);
    const rows = await ctx.db
      .selectFrom("core_person_stop as s")
      .leftJoin("core_user as u", "u.id", "s.set_by")
      .selectAll("s")
      .select("u.name as set_by_name")
      .where("s.person_id", "=", input.personId)
      .orderBy("s.set_at", "desc")
      .limit(200)
      .execute();
    const items = rows
      .map((r) => ({
        id: r.id,
        personId: r.person_id,
        kind: r.kind,
        covers: r.covers,
        words: r.words,
        note: r.note,
        startsAt: r.starts_at,
        until: r.ends_at,
        setBy: r.set_by ? { id: r.set_by, name: r.set_by_name } : null,
        setAt: r.set_at,
        endedAt: r.ended_at ?? (r.ends_at && r.ends_at <= ctx.now ? r.ends_at : null),
        live: !r.ended_at && r.starts_at <= ctx.now && (!r.ends_at || r.ends_at > ctx.now),
      }))
      .filter((r) => input.ended || !r.endedAt)
      .sort((a, b) => Number(b.live) - Number(a.live));
    const may = await personMay(ctx.db, input.personId, ctx.now);
    const { timezone } = await loadTimezone(ctx.db);
    return {
      items,
      may: toMay(input.personId, may, ctx.now, timezone, await hearsOf(ctx, input.personId)),
    };
  },
});

// --- What one person can book ---------------------------------------------------------------------

const thing = z.object({
  object: z.string().min(1).max(81).describe("The kind of thing (bookings.classtype)"),
  id: z.string().min(1).max(64),
});
const clock = z.string().regex(/^(\d{2}:\d{2})$/);
const hoursSchema = z.object({
  days: z.array(z.number().int().min(1).max(7)).min(1).max(7).describe("1 Monday to 7 Sunday"),
  from: clock.describe("HH:MM"),
  to: clock.describe("HH:MM, 24:00 for the end of the day; what starts before it is allowed"),
});

/** What a limit may list: the kinds of thing the installed packs say their bookings are of. */
function limitObjects() {
  const names = new Set<string>();
  for (const object of listObjects()) {
    for (const path of object.personRules?.what ?? []) {
      const to = pathTarget(object, path);
      if (to) names.add(to);
    }
  }
  return [...names].flatMap((name) => getObject(name) ?? []);
}

export async function limitChoices(ctx: HandlerContext) {
  const out: { object: string; label: string; items: { id: string; title: string }[] }[] = [];
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const db = ctx.db as Kysely<any>;
  for (const object of limitObjects()) {
    const field = object.fields.find((f) => f.name === object.titleField);
    const title = field ? viewColumnOf(field) : null;
    if (!title) continue;
    const rows = (await db
      .selectFrom(visibleSource(orgReader(ctx.db), object))
      .select(["id", `${title} as title`])
      .orderBy(title)
      .limit(200)
      .execute()) as { id: string; title: string | null }[];
    out.push({
      object: object.name,
      label: object.plural ?? object.label,
      items: rows.map((r) => ({ id: r.id, title: r.title ?? object.label })),
    });
  }
  return out;
}

export const personLimitGet = defineOperation({
  name: "person.limit.get",
  description:
    "What this one person can book, when it is limited: only some things, only some hours, until " +
    "when, and what there is to choose from. For a person on the staff with people:hold. Read-only.",
  input: z.object({ personId }),
  output: z.object({
    limit: z
      .object({
        only: z.array(thing),
        hours: z.array(hoursSchema),
        until: z.string().nullable(),
      })
      .nullable(),
    choices: z.array(
      z.object({
        object: z.string(),
        label: z.string(),
        items: z.array(z.object({ id: z.string(), title: z.string() })),
      }),
    ),
    message: z.string().describe("What they read when they try to book anything else"),
  }),
  permission: RIGHT,
  risk: "read",
  ...ADMIN_ONLY,
  async handler(input, ctx) {
    await requirePerson(ctx, input.personId);
    const [may, choices] = await Promise.all([
      personMay(ctx.db, input.personId, ctx.now),
      limitChoices(ctx),
    ]);
    return { limit: may.limit, choices, message: LIMITED_WORDS };
  },
});

export const personLimitSet = defineOperation({
  name: "person.limit.set",
  description:
    "Limit what one person can book, without changing their membership or what they pay: only the " +
    "things listed, or only at some hours, until a day or until staff clear it. Bookings they " +
    "already have stay. Replaces the limit they had. Staff may still book them anyway, with a " +
    "reason. Only a person on the staff with people:hold can do this. Audited.",
  input: z.object({
    personId,
    only: z.array(thing).max(50).default([]).describe("Only these; empty: anything"),
    hours: z.array(hoursSchema).max(14).default([]).describe("Only then; empty: any time"),
    until: localDate.optional().describe("Left out: until staff clear it"),
  }),
  output: z.object({ personId: z.string(), until: z.string().nullable() }),
  permission: RIGHT,
  risk: "write",
  ...ADMIN_ONLY,
  async handler(input, ctx) {
    await requirePerson(ctx, input.personId);
    if (!input.only.length && !input.hours.length) {
      throw new ValidationError("Choose what they can book, or the hours they can book in", {
        field: "only",
        rule: "limit_empty",
      });
    }
    for (const h of input.hours) {
      const from = parseLocalTime(h.from);
      const to = h.to === "24:00" ? 1440 : parseLocalTime(h.to);
      if (from === null || to === null || to <= from) {
        throw new ValidationError("The hours must end after they start", { field: "hours" });
      }
    }
    const choices = input.only.length ? await limitChoices(ctx) : [];
    for (const each of input.only) {
      const known = choices.find((c) => c.object === each.object);
      if (!known?.items.some((i) => i.id === each.id)) {
        throw new NotFoundError(each.object, each.id);
      }
    }
    const until = await endOf(ctx, input.until);
    const row = {
      only_records: JSON.stringify(input.only),
      hours: JSON.stringify(input.hours),
      ends_at: until,
      set_by: ctx.user.id,
      set_at: ctx.now,
      ended_at: null,
      ended_by: null,
    };
    ctx.write(
      ctx.db
        .insertInto("core_person_limit")
        .values({ person_id: input.personId, ...row })
        .onConflict((oc) =>
          oc
            .column("person_id")
            .doUpdateSet((eb) => ({ ...row, rev: eb("core_person_limit.rev", "+", 1) })),
        ),
    );
    const { timezone } = await loadTimezone(ctx.db);
    ctx.postActivity({
      subject: `What they can book was limited${until ? ` until ${untilDay(until, ctx.now, timezone)}` : ""}`,
      payload: { kind: "person_limit", action: "set" },
      links: [{ object: "person", id: input.personId }],
    });
    return { personId: input.personId, until };
  },
});

export const personLimitClear = defineOperation({
  name: "person.limit.clear",
  description:
    "Clear the limit on what one person can book: they can book anything again. Only a person on " +
    "the staff with people:hold can do this. Audited.",
  input: z.object({ personId }),
  output: z.object({ personId: z.string() }),
  permission: RIGHT,
  risk: "write",
  ...ADMIN_ONLY,
  async handler(input, ctx) {
    await requirePerson(ctx, input.personId);
    const { limit } = await personMay(ctx.db, input.personId, ctx.now);
    if (!limit) return { personId: input.personId };
    ctx.write(
      ctx.db
        .updateTable("core_person_limit")
        .set((eb) => ({ ended_at: ctx.now, ended_by: ctx.user.id, rev: eb("rev", "+", 1) }))
        .where("person_id", "=", input.personId),
    );
    ctx.postActivity({
      subject: "What they can book is no longer limited",
      payload: { kind: "person_limit", action: "cleared" },
      links: [{ object: "person", id: input.personId }],
    });
    return { personId: input.personId };
  },
});

// --- Money owed -----------------------------------------------------------------------------------

const settingsOut = z.object({
  owingDays: z
    .number()
    .nullable()
    .describe(
      "Bookings go on hold once money has been owed this many days: 0 is at once, null never",
    ),
  owingChildren: z.boolean().describe("Whether the children of whoever owes it are held too"),
  owingEntry: z.boolean().describe("Whether it also stops them getting in at the door"),
});

export const personHoldSettingsGet = defineOperation({
  name: "person.hold.settings.get",
  description:
    "Whether money owed stops bookings, after how many days, and whether it also holds the " +
    "children of whoever owes it and stops them getting in. Read-only.",
  input: z.object({}),
  output: settingsOut,
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  handler: (_input, ctx) => loadOwingHold(ctx.db as Kysely<CoreDatabase>),
});

export const personHoldSettingsUpdate = defineOperation({
  name: "person.hold.settings.update",
  description:
    "Set how many days money may be owed before it stops bookings (0 for at once, null for " +
    "never), whether the children of whoever owes it are held too, and whether it also stops " +
    "them getting in. It counts from the moment it is asked, and is over as soon as it is paid. " +
    "Bookings already made stay. Admins only, and only a human can call it.",
  input: z
    .object({
      owingDays: owingDaysSchema.nullable().optional(),
      owingChildren: z.boolean().optional(),
      owingEntry: z.boolean().optional(),
    })
    .refine((v) => Object.values(v).some((x) => x !== undefined), "Give a setting to change"),
  output: settingsOut,
  permission: "settings:manage",
  risk: "write",
  ...ADMIN_ONLY,
  async handler(input, ctx) {
    const now = await loadOwingHold(ctx.db as Kysely<CoreDatabase>);
    for (const [key, value] of [
      [OWING_DAYS_SETTING, input.owingDays],
      [OWING_CHILDREN_SETTING, input.owingChildren],
      [OWING_ENTRY_SETTING, input.owingEntry],
    ] as const) {
      if (value !== undefined) ctx.write(saveSetting(ctx, key, value));
    }
    return {
      owingDays: input.owingDays === undefined ? now.owingDays : input.owingDays,
      owingChildren: input.owingChildren ?? now.owingChildren,
      owingEntry: input.owingEntry ?? now.owingEntry,
    };
  },
});

export const personHoldOperations = [
  personMayOperation,
  personHoldPreview,
  personHoldStart,
  personHoldEnd,
  personHoldList,
  personLimitGet,
  personLimitSet,
  personLimitClear,
  personHoldSettingsGet,
  personHoldSettingsUpdate,
  meMay,
] as const;
