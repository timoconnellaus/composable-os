// Getting in (stage 169, ADRs 2290 to 2293): how people get in, may they come in now, the door code,
// and who came.
//
//   door.settings.get     staff                how people get in at a location, and each plan's times
//   door.settings.update  settings:manage      changes it
//   door.code.get         a person, settings:manage   the code
//   door.code.set         a person, settings:manage   a new code
//   door.may              staff                may this person come in now, and what stops them
//   door.log              staff                who the code was shown to, and who was stopped
//   visit.checkIn         a person on the staff   someone came in; anyway, with a reason
//   visit.undo            a person on the staff   takes back a check-in made by mistake
//   visit.list            staff                who came in the last hours, or one person's visits
//   me.getIn              a signed-in customer    may you come in, and if not why
//   me.getIn.code         a signed-in customer    the code, when you may
//   visit.arrive          the check-in tablet     someone holds up a code, or types a name and PIN
//
// The code is answered by `door.code.get` and `me.getIn.code` alone, and each hides it from its own
// audit row. None of the three code operations is open to an AI, MCP, an automation or pack code.
import { needsSchema } from "@composable-os/sdk";
import { z } from "zod";
import { attachedDocuments } from "../agreements/due.ts";
import { startAtDoor } from "../allowance/visits.ts";
import { type BookedNow, bookedBetween } from "../door/booked.ts";
import {
  DOOR_CODE_RE,
  doorKeys,
  queueDoorEvent,
  readCode,
  SHOWN_SECONDS,
  sealCode,
} from "../door/code.ts";
import {
  ALONE_POINT,
  DOOR_POINT,
  DOOR_REASONS,
  DOOR_STEPS,
  type DoorReason,
  type DoorReasonCode,
  mayComeIn,
  nobodyOn,
  type PlaceNow,
  placeNow,
} from "../door/may.ts";
import { writeDoorNeeds } from "../door/needs.ts";
import {
  DOOR_WAYS,
  GETS_IN,
  loadDoor,
  loadDoorPlans,
  planKey,
  planSources,
  usualPlan,
} from "../door/settings.ts";
import { queueVisit, tickedValues, VISIT_HOURS, VISIT_HOWS } from "../door/visits.ts";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import { MAIN_LOCATION_ID } from "../fields/location.ts";
import { memberFirstName } from "../guests/door.ts";
import { broughtBy, guestsWith, whoseIdToCheck } from "../guests/shown.ts";
import { homeOf } from "../locations/home.ts";
import { loadLocation } from "../locations/index.ts";
import { assertNeedsHere } from "../needs/write.ts";
import { type Weekly, weeklySchema } from "../opening/hours.ts";
import { storedHours } from "../opening/load.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { hostView } from "../orders/moves.ts";
import { loadOrderCurrency } from "../orders/settings.ts";
import { CHECKIN_ROLE } from "../pack-roles.ts";
import { identifyPerson } from "../people-codes/identify.ts";
import { bookedThing } from "../person-stops/enforce.ts";
import { hearsOf } from "../person-stops/hears.ts";
import { inProductWords } from "../product.ts";
import { viewColumnOf } from "../records/columns.ts";
import { jsonList } from "../records/common.ts";
import { loadGeneralSettings } from "../settings.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { myDoors, myStoppedCards, openFromTablet } from "./doors.ts";
import { assertWeekly } from "./opening-hours.ts";
import { updateRecordAsHost } from "./record.ts";
import { titleOf } from "./record-defaults.ts";

const locationId = z
  .string()
  .min(1)
  .max(64)
  .optional()
  .describe("The location (loc_…); left out, the main one");
const atHome = locationId.describe("The location (loc_…); left out, the person's home one");
const personId = z.string().min(1).max(64).describe("The person (per_…)");
const placeOut = z.object({ id: z.string(), name: z.string(), timezone: z.string() });
const placeOf = ({ place }: PlaceNow) => ({
  id: place.id,
  name: place.name,
  timezone: place.timezone,
});

const HUMAN_ONLY = { actors: ["human"] as const, mcp: { expose: false } };

/** A location that is open to people, or not found. */
async function requireLocation(ctx: HandlerContext, id = MAIN_LOCATION_ID): Promise<string> {
  const row = await ctx.db
    .selectFrom("core_location")
    .select("id")
    .where("id", "=", id)
    .where("state", "=", "open")
    .executeTakeFirst();
  if (!row) throw new NotFoundError("location", id);
  return row.id;
}

/** The location asked about, else the person's home (stage 168), or the main one if that closed. */
async function locationFor(
  ctx: HandlerContext,
  id: string | undefined,
  person: string,
): Promise<string> {
  if (id) return requireLocation(ctx, id);
  const home = await homeOf(ctx.db, person);
  const closed = home && (await loadLocation(ctx, home))?.state === "closed";
  return requireLocation(ctx, closed ? undefined : (home ?? undefined));
}

// --- Settings ------------------------------------------------------------------------------------

const count = (min: number, max: number) => z.number().int().min(min).max(max);
const line = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((s) => s || null);

const settingsFields = {
  way: z
    .enum(DOOR_WAYS)
    .describe(
      "staff: staff let people in; code: one door code, shown in the app to who may come in; door: " +
        "doors that open by themselves (door.linked.list), which only a person can choose",
    ),
  byApp: z.boolean().describe("Doors: people open them from the app"),
  byCard: z.boolean().describe("Doors: people open them with a card or a fob"),
  byCode: z.boolean().describe("Doors: people open them with a code of their own"),
  firstKeyPrice: count(0, 100_000).describe("Doors: a first card or fob, in minor units; 0: free"),
  nextKeyPrice: count(0, 100_000).describe("Doors: each card or fob after the first"),
  remindWeeks: count(1, 104)
    .nullable()
    .describe("Admins are reminded to change the code after this many weeks; null: never"),
  opensBefore: count(0, 120).describe("Minutes before a booking that the door opens for it"),
  aloneAge: count(1, 99)
    .nullable()
    .describe("When nobody is on, only people of this age or older get in; null: any age"),
  owingDays: count(0, 365)
    .nullable()
    .describe("Money owed for more than this many days keeps them out; null: never"),
  helpPhone: line(40).describe("Who to call after hours, shown when nobody is on"),
  defibrillator: line(200).describe("Where it is, shown when nobody is on"),
  firstAid: line(200).describe("Where the kit is, shown when nobody is on"),
  needs: needsSchema
    .nullable()
    .describe("Levels or skills people must have first (needs.choices lists them); null: nothing"),
};

const planOut = z.object({
  object: z.string(),
  id: z.string(),
  name: z.string(),
  kind: z.string().describe("Its kind's word: Plan, Pass type"),
  getsIn: z.enum(GETS_IN),
  hours: weeklySchema.nullable(),
  alone: z.boolean().describe("They may be there when nobody is on"),
});

export const doorSettingsGet = defineOperation({
  name: "door.settings.get",
  description:
    "Read how people get in at a location: staff let them in, or one door code shown in the app; " +
    "whether a code is set and since when (never the code); who may be there when nobody is on; " +
    "and when each plan and pass gets in: open (any time it is open), staffed, hours (set times), " +
    "bookings (only for what they have booked) or never. Read-only.",
  input: z.object({ location: locationId }),
  output: z.object({
    location: placeOut,
    ...settingsFields,
    code: z
      .object({ setAt: z.string(), setBy: z.string().nullable() })
      .nullable()
      .describe("When the code was last set, and by whom; null: none is set"),
    plans: z.array(planOut),
    currency: z.string().nullable().describe("What the prices of cards are in; null: none is set"),
    hoursSet: z.object({ open: z.boolean(), staffed: z.boolean() }),
    documents: z.object({
      door: z.array(z.string()).describe("What must be signed before getting in"),
      alone: z.array(z.string()).describe("And before getting in when nobody is on"),
    }),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const id = await requireLocation(ctx, input.location);
    const [place, door, set, hours, sign, signAlone, currency] = await Promise.all([
      ctx.db
        .selectFrom("core_location")
        .select(["id", "name", "timezone"])
        .where("id", "=", id)
        .executeTakeFirstOrThrow(),
      loadDoor(ctx.db, id),
      loadDoorPlans(ctx.db, id),
      storedHours(ctx, id),
      attachedDocuments(ctx.db, DOOR_POINT),
      attachedDocuments(ctx.db, ALONE_POINT),
      loadOrderCurrency(ctx.db),
    ]);
    const plans: z.infer<typeof planOut>[] = [];
    for (const source of planSources()) {
      const title = source.plan.titleField;
      if (!title) continue;
      const page = await ctx.records.list(source.plan.name, {
        sort: { field: title, direction: "asc" },
        limit: 200,
      });
      for (const record of page.items) {
        plans.push({
          object: source.plan.name,
          id: record.id,
          name: String(record.values[title] ?? ""),
          kind: source.plan.label,
          ...(set.get(planKey(source.plan.name, record.id)) ?? usualPlan(source.recurring)),
        });
      }
    }
    const by = door.codeSetBy
      ? await ctx.db
          .selectFrom("core_user")
          .select("name")
          .where("id", "=", door.codeSetBy)
          .executeTakeFirst()
      : undefined;
    const { codeSetAt, codeSetBy: _by, ...settings } = door;
    return {
      location: place,
      ...settings,
      code: codeSetAt ? { setAt: codeSetAt, setBy: by?.name ?? null } : null,
      plans,
      hoursSet: { open: hours.open !== null, staffed: hours.staffed !== null },
      currency,
      documents: { door: sign.map((d) => d.title), alone: signAlone.map((d) => d.title) },
    };
  },
});

export const doorSettingsUpdate = defineOperation({
  name: "door.settings.update",
  description:
    "Change how people get in at a location. Only what is given changes. way code needs a code set " +
    "first (door.code.set). plans says when one plan or pass gets in: open, staffed, hours with " +
    "its times (a list of days with a from and a to, several a day), bookings or never, and " +
    "whether they may be there when nobody is on. It applies to the next person who asks, on " +
    "their phone and at the check-in tablet. A request from an AI always waits for a person.",
  input: z.object({
    location: locationId,
    way: settingsFields.way.optional(),
    byApp: settingsFields.byApp.optional(),
    byCard: settingsFields.byCard.optional(),
    byCode: settingsFields.byCode.optional(),
    firstKeyPrice: settingsFields.firstKeyPrice.optional(),
    nextKeyPrice: settingsFields.nextKeyPrice.optional(),
    remindWeeks: settingsFields.remindWeeks.optional(),
    opensBefore: settingsFields.opensBefore.optional(),
    aloneAge: settingsFields.aloneAge.optional(),
    owingDays: settingsFields.owingDays.optional(),
    helpPhone: settingsFields.helpPhone.optional(),
    defibrillator: settingsFields.defibrillator.optional(),
    firstAid: settingsFields.firstAid.optional(),
    needs: settingsFields.needs.optional(),
    plans: z
      .array(
        z.object({
          object: z.string().min(1).max(81),
          id: z.string().min(1).max(64),
          getsIn: z.enum(GETS_IN),
          hours: weeklySchema.optional().describe("For hours: the times"),
          alone: z.boolean().default(true),
        }),
      )
      .max(100)
      .optional(),
  }),
  output: z.object({ ok: z.literal(true) }),
  permission: "settings:manage",
  risk: "write",
  actors: ["human", "assistant", "mcp"],
  // It decides who gets into the building: an AI drafts, a person applies.
  alwaysReview: ["assistant", "mcp"],
  async handler({ location, plans, ...given }, ctx) {
    const id = await requireLocation(ctx, location);
    const door = await loadDoor(ctx.db, id);
    const { codeSetAt, codeSetBy: _by, ...before } = door;
    // Which doors open by themselves, and what with, is never an AI's to say (ADR 2503).
    const linked = [
      given.byApp,
      given.byCard,
      given.byCode,
      given.firstKeyPrice,
      given.nextKeyPrice,
    ];
    if (
      ctx.actor !== "human" &&
      (linked.some((v) => v !== undefined) ||
        (given.way !== undefined && (given.way === "door") !== (before.way === "door")))
    ) {
      throw new ForbiddenError("Only a person can change how doors open by themselves.", {
        rule: "person_only",
      });
    }
    const after = {
      ...before,
      ...Object.fromEntries(Object.entries(given).filter(([, value]) => value !== undefined)),
    };
    if (after.way === "code" && !codeSetAt) {
      throw new ConflictError("Set the door code first.", { rule: "no_door_code", field: "way" });
    }
    if (after.way === "door" && before.way !== "door") {
      const on = await ctx.db
        .selectFrom("core_linked_door")
        .select("id")
        .where("location_id", "=", id)
        .where("live", "=", 1)
        .limit(1)
        .executeTakeFirst();
      if (!on) {
        throw new ConflictError("Turn on a door first.", { rule: "no_door_on", field: "way" });
      }
    }
    if (JSON.stringify(after) !== JSON.stringify(before)) {
      if (JSON.stringify(after.needs) !== JSON.stringify(before.needs)) {
        if (after.needs) await assertNeedsHere(ctx.db, after.needs, "needs");
        writeDoorNeeds(ctx, id, after.needs);
      }
      const values = {
        // An older release reads `way` and knows no doors: it goes on with the way before them.
        ...(after.way === "door" ? {} : { way: after.way }),
        linked: after.way === "door" ? 1 : 0,
        by_app: after.byApp ? 1 : 0,
        by_card: after.byCard ? 1 : 0,
        by_code: after.byCode ? 1 : 0,
        first_key_price: after.firstKeyPrice,
        next_key_price: after.nextKeyPrice,
        remind_weeks: after.remindWeeks,
        opens_before: after.opensBefore,
        alone_age: after.aloneAge,
        owing_days: after.owingDays,
        help_phone: after.helpPhone,
        defibrillator: after.defibrillator,
        first_aid: after.firstAid,
        updated_at: ctx.now,
        updated_by: ctx.user.id,
      };
      ctx.write(
        ctx.db
          .insertInto("core_door")
          .values({ location_id: id, ...values })
          .onConflict((oc) => oc.column("location_id").doUpdateSet(values)),
      );
      ctx.recordChange({ object: "location", id, action: "update", before, after });
    }
    const sources = planSources();
    for (const plan of plans ?? []) {
      const source = sources.find((s) => s.plan.name === plan.object);
      const name = source && (await titleOf(ctx, plan.object, plan.id));
      if (!name) throw new NotFoundError(plan.object, plan.id);
      if (plan.getsIn === "hours") {
        if (!plan.hours?.length) {
          throw new ValidationError("Add the times it gets in.", {
            rule: "hours_missing",
            field: "plans",
          });
        }
        assertWeekly(plan.hours as Weekly, "plans");
      }
      const values = {
        gets_in: plan.getsIn,
        hours: plan.getsIn === "hours" ? JSON.stringify(plan.hours) : null,
        alone: plan.alone ? 1 : 0,
        updated_at: ctx.now,
        updated_by: ctx.user.id,
      };
      ctx.write(
        ctx.db
          .insertInto("core_door_plan")
          .values({ location_id: id, object_type: plan.object, record_id: plan.id, ...values })
          .onConflict((oc) =>
            oc.columns(["location_id", "object_type", "record_id"]).doUpdateSet(values),
          ),
      );
      ctx.recordChange({
        object: plan.object,
        id: plan.id,
        action: "update",
        before: null,
        after: { getsIn: plan.getsIn, gettingInHours: plan.hours ?? null, alone: plan.alone },
      });
    }
    return { ok: true as const };
  },
});

// --- The code ------------------------------------------------------------------------------------

export const doorCodeGet = defineOperation({
  name: "door.code.get",
  description:
    "The door code at a location, for a person on the staff who sets how people get in. Never " +
    "answered to an AI, MCP, an automation or code. Each time it is read is audited, without it.",
  input: z.object({ location: locationId }),
  output: z.object({ code: z.string().nullable().describe("Null: none is set") }),
  permission: "settings:manage",
  risk: "read",
  redactResult: ["code"],
  ...HUMAN_ONLY,
  async handler(input, ctx) {
    const id = await requireLocation(ctx, input.location);
    const { codeSetAt } = await loadDoor(ctx.db, id);
    return { code: codeSetAt ? await readCode(ctx, id) : null };
  },
});

export const doorCodeSet = defineOperation({
  name: "door.code.set",
  description:
    "Set the door code at a location, after changing it on the door itself. People who may come in " +
    "see the new one the next time they look, and a phone showing the old one changes within half " +
    "a minute. The code is kept encrypted, and is in no audit row. Only a person can do this.",
  input: z.object({
    location: locationId,
    code: z
      .string()
      .trim()
      .regex(DOOR_CODE_RE, "3 to 12 characters: numbers, A to D, * or #")
      .describe("What people press on the door's keypad"),
  }),
  output: z.object({ setAt: z.string() }),
  permission: "settings:manage",
  risk: "write",
  redact: ["code"],
  // A change waiting for approval would keep its input whole, the code in it.
  neverQueued: true,
  ...HUMAN_ONLY,
  async handler(input, ctx) {
    const id = await requireLocation(ctx, input.location);
    const values = {
      code_enc: await sealCode(ctx, input.code.toUpperCase()),
      code_set_at: ctx.now,
      code_set_by: ctx.user.id,
      updated_at: ctx.now,
      updated_by: ctx.user.id,
    };
    ctx.write(
      ctx.db
        .insertInto("core_door")
        // The reminder's own usual weeks: a column with no default says never.
        .values({
          location_id: id,
          remind_weeks: (await loadDoor(ctx.db, id)).remindWeeks,
          ...values,
        })
        .onConflict((oc) => oc.column("location_id").doUpdateSet(values)),
    );
    ctx.recordChange({
      object: "location",
      id,
      action: "update",
      before: null,
      after: { doorCode: "changed" },
    });
    return { setAt: ctx.now };
  },
});

// --- May they come in ----------------------------------------------------------------------------

const REASON_LABELS: Record<DoorReasonCode, string> = {
  on_hold: "On hold",
  paused: "Plan paused",
  no_plan: "No plan or pass",
  not_here: "Plan is not for this location",
  closed: "Closed now",
  plan_hours: "Outside their plan's times",
  bookings_only: "Nothing booked now",
  checkin_closed: "Check-in had closed",
  staffed_only: "Only while staff are here",
  needs: "Something they need first",
  guest_limit: "A guest who has come too often",
  guest_age: "Too young for a guest",
  guest_member: "Who brings them isn't here",
  birth_date_needed: "No date of birth",
  too_young: "Too young when nobody is on",
  with_adult: "Needs their adult here first",
  sign_alone: "Extra document not signed",
  sign: "Document not signed",
  owing: "Money owed",
};

const reasonOut = z.object({
  code: z.enum(DOOR_REASONS),
  label: z.string().describe("What stops them, in a few words, for staff"),
  words: z.string().nullable().describe("The sentence the person reads; null for an AI"),
  step: z.enum(DOOR_STEPS).describe("What puts it right"),
  from: z.string().nullable().describe("When it ends by itself, if that is known"),
  final: z.boolean().describe("Nobody can let them past it; always false for an AI"),
});

/** Staff read what the person reads; why someone is on hold only as `hearsOf` says. */
const staffReason = (ctx: HandlerContext, reason: DoorReason | null) =>
  reason && {
    code: reason.code,
    label: REASON_LABELS[reason.code],
    words: ctx.actor === "human" ? reason.words : null,
    step: reason.step,
    from: reason.from,
    // Only a health check is final, which is not for an AI to know (ADR 2371).
    final: ctx.actor === "human" && reason.final === true,
  };

const bookedOut = z.object({
  object: z.string(),
  id: z.string(),
  title: z.string(),
  startsAt: z.string(),
  came: z.boolean().describe("Ticked as here already"),
});
const bookedLine = (b: BookedNow) => ({
  object: b.object.name,
  id: b.id,
  title: b.title,
  startsAt: b.startsAt,
  came: b.came,
});

async function requirePerson(ctx: HandlerContext, id: string): Promise<string> {
  const row = await ctx.db
    .selectFrom(visibleSource(ctx, "person"))
    .select("display_name")
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row) throw new NotFoundError("person", id);
  return row.display_name;
}

export const doorMay = defineOperation({
  name: "door.may",
  description:
    "Whether a person may come in at a location right now, and the first thing that stops them: a " +
    "hold, no plan, closed, outside their plan's times, something they need first, too young when nobody is on, something to " +
    "sign, money owed. Also what they are booked into about now. asked code judges it as the " +
    "door code on their own phone is; desk as staff and the check-in tablet do. Read-only.",
  input: z.object({
    personId,
    location: atHome,
    asked: z.enum(["code", "desk"]).default("desk"),
  }),
  output: z.object({
    location: placeOut,
    comeIn: z.boolean(),
    reason: reasonOut.nullable(),
    nobodyOn: z.boolean().describe("Nobody is on now"),
    booked: z.array(bookedOut),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    await requirePerson(ctx, input.personId);
    const here = await placeNow(ctx, await locationFor(ctx, input.location, input.personId));
    const { reason, booked } = await mayComeIn(ctx, input.personId, here, {
      asked: input.asked,
      why: await hearsOf(ctx, input.personId),
    });
    return {
      location: placeOf(here),
      comeIn: !reason,
      reason: staffReason(ctx, reason),
      nobodyOn: nobodyOn(here, input.asked),
      booked: booked.map(bookedLine),
    };
  },
});

export const doorLog = defineOperation({
  name: "door.log",
  description:
    "What happened at a location's door, newest first, for up to 90 days: each time the door code " +
    "was shown on someone's phone, and each person who was stopped there or at the check-in " +
    "tablet, with what stopped them. Never the code, and never why someone is on hold. Read-only.",
  input: z.object({
    location: locationId,
    personId: personId.optional(),
    what: z.enum(["shown", "stopped"]).optional(),
    limit: z.number().int().min(1).max(200).default(50),
  }),
  output: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        what: z.enum(["shown", "stopped"]),
        personId: z.string(),
        name: z.string(),
        reason: z.string().nullable().describe("What stopped them, in a few words"),
        tablet: z.boolean().describe("At the check-in tablet, not on their phone"),
        at: z.string(),
        until: z.string().describe("The last time, for a screen left open"),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    let query = ctx.db
      .selectFrom("core_door_event as e")
      .innerJoin(visibleSource(ctx, "person", "p"), "p.id", "e.person_id")
      .select([
        "e.id",
        "e.what",
        "e.reason",
        "e.device_id",
        "e.at",
        "e.last_at",
        "p.id as person",
        "p.display_name",
      ]);
    // One person's are at every location, unless one is named.
    if (input.location || !input.personId) {
      query = query.where("e.location_id", "=", await requireLocation(ctx, input.location));
    }
    if (input.what) query = query.where("e.what", "=", input.what);
    if (input.personId) query = query.where("e.person_id", "=", input.personId);
    const rows = await query
      .orderBy("e.at", "desc")
      .orderBy("e.id", "desc")
      .limit(input.limit)
      .execute();
    return {
      items: rows.map((row) => ({
        id: row.id,
        what: row.what,
        personId: row.person,
        name: row.display_name,
        reason: row.reason ? (REASON_LABELS[row.reason as DoorReasonCode] ?? row.reason) : null,
        tablet: row.device_id !== null,
        at: row.at,
        until: row.last_at,
      })),
    };
  },
});

// --- Visits --------------------------------------------------------------------------------------

/** How long before something booked starts that checking in is for it. */
const CAME_BEFORE_MS = 60 * 60_000;

/** What someone checking in now came for: the next thing they are booked into, or are in now. */
async function cameFor(
  ctx: HandlerContext,
  person: string,
  location: string,
): Promise<BookedNow[]> {
  const ahead = (ms: number) => new Date(Date.parse(ctx.now) + ms).toISOString();
  // Further ahead only where the business opens its check-in earlier still.
  const near = ahead(CAME_BEFORE_MS);
  const until = ahead(VISIT_HOURS * 3_600_000);
  return (await bookedBetween(ctx, person, ctx.now, until, location)).filter(
    (b) => b.startsAt < near || b.opens,
  );
}

/** Ticks a booking as here, as the host does: the move's own hook writes the visit. */
async function tick(ctx: HandlerContext, booking: BookedNow): Promise<void> {
  await updateRecordAsHost(
    hostView(ctx),
    booking.object.name,
    booking.id,
    tickedValues(booking.object, ctx.now),
  );
}

/** Whether there is a visit of theirs already that a check-in now would be part of. */
async function visitNow(ctx: HandlerContext, person: string, location: string) {
  return ctx.db
    .selectFrom("core_visit")
    .select(["id", "at", "record_id"])
    .where("person_id", "=", person)
    .where("location_id", "=", location)
    .where("at", ">", new Date(Date.parse(ctx.now) - VISIT_HOURS * 3_600_000).toISOString())
    .orderBy("at", "desc")
    .limit(1)
    .executeTakeFirst();
}

const visitAnyway = z
  .object({
    rules: z
      .array(z.enum(DOOR_REASONS))
      .min(1)
      .max(DOOR_REASONS.length)
      .describe("The reasons you were shown. Any other still stops them"),
    reason: z.string().trim().min(1).max(300).describe("Why, in your words"),
  })
  .strict()
  .describe("Let them in although something stops them. Kept with the visit.");

export const visitCheckIn = defineOperation({
  name: "visit.checkIn",
  description:
    "Check a person in: they came, with or without something booked. What they are booked into in " +
    "the next hour, or are in now, is ticked once its own list is open, even after checking in by " +
    "themselves has closed. Someone the door would stop is refused with what " +
    "stops them; a person on the staff may let them in anyway, with a reason that is kept. Two " +
    "check-ins within three hours are one visit. Only a person on the staff can do this.",
  input: z.object({ personId, location: locationId, anyway: visitAnyway.optional() }),
  output: z.object({
    result: z.enum(["checked_in", "already", "refused"]),
    reason: reasonOut.nullable(),
    ticked: bookedOut.nullable().describe("What was ticked"),
    at: z.string().nullable().describe("When they came in"),
    checkId: z
      .boolean()
      .describe("Look at a photo ID: no picture is held of a guest, or of who said no to one"),
    guestOf: z.string().nullable().describe("Who brings them, for somebody's guest"),
    guests: z.array(z.string()).describe("Who this person brings now, by first name"),
  }),
  permission: "records:write",
  risk: "write",
  ...HUMAN_ONLY,
  async handler(input, ctx) {
    await requirePerson(ctx, input.personId);
    const here = await placeNow(ctx, await requireLocation(ctx, input.location));
    // Staff are at the desk, so somebody is on, whatever the hours say.
    const { reason, passed, guest } = await mayComeIn(
      ctx,
      input.personId,
      { ...here, staffed: { ...here.staffed, now: true } },
      {
        asked: "desk",
        why: await hearsOf(ctx, input.personId),
        ...(input.anyway ? { past: input.anyway.rules } : {}),
      },
    );
    if (reason) {
      return {
        result: "refused" as const,
        reason: staffReason(ctx, reason),
        ticked: null,
        at: null,
        checkId: false,
        guestOf: null,
        guests: [],
      };
    }
    const seen = {
      checkId: (
        await whoseIdToCheck(
          ctx.db,
          [input.personId],
          new Set(guest ? [input.personId] : []),
          ctx.now,
        )
      ).has(input.personId),
      guestOf: guest ? await memberFirstName(ctx.db, guest.member_id) : null,
      guests: await guestsWith(ctx.db, input.personId, here.place.id, ctx.now),
    };
    const [visit, bookings] = await Promise.all([
      visitNow(ctx, input.personId, here.place.id),
      cameFor(ctx, input.personId, here.place.id),
    ]);
    const next = bookings.find((b) => !b.came);
    const ticks = next?.opens ? next : null;
    const adds = ticks || (next && !visit?.record_id) || passed.length;
    if (visit && !adds) {
      return { result: "already" as const, reason: null, ticked: null, at: visit.at, ...seen };
    }
    queueVisit(ctx, {
      personId: input.personId,
      location: here.place.id,
      at: ctx.now,
      how: "staff",
      byUser: ctx.user.id,
      record: next ? { object: next.object.name, id: next.id } : null,
      ...(passed.length ? { passed, reason: input.anyway?.reason ?? null } : {}),
    });
    if (ticks) await tick(ctx, ticks);
    if (!bookings.length && !guest) await startAtDoor(ctx, input.personId);
    return {
      result: "checked_in" as const,
      reason: null,
      ticked: ticks ? { ...bookedLine(ticks), came: true } : null,
      at: visit?.at ?? ctx.now,
      ...seen,
    };
  },
});

export const visitUndo = defineOperation({
  name: "visit.undo",
  description:
    "Take back a check-in made by mistake, within a day of it: the visit goes, and counts for " +
    "nothing. What it ticked stays ticked: untick it on its own list. Only a person can do this.",
  input: z.object({ id: z.string().min(1).max(64).describe("The visit (vis_…)") }),
  output: z.object({ id: z.string() }),
  permission: "records:write",
  risk: "write",
  ...HUMAN_ONLY,
  async handler(input, ctx) {
    const row = await ctx.db
      .selectFrom("core_visit")
      .select(["id", "person_id", "created_at", "how", "record_id"])
      .where("id", "=", input.id)
      .executeTakeFirst();
    if (!row) throw new NotFoundError("visit", input.id);
    if (Date.parse(ctx.now) - Date.parse(row.created_at) > 86_400_000) {
      throw new ConflictError("This visit is more than a day old.", { rule: "visit_kept" });
    }
    if (row.how === "class") {
      throw new ConflictError("Untick them on the class's list instead.", { rule: "visit_class" });
    }
    ctx.write(
      ctx.db.deleteFrom("core_visit").where("id", "=", row.id),
      // Brought by a member, they are still to come (stage 181).
      ctx.db
        .updateTable("core_guest_visit")
        .set({ state: "coming", updated_at: ctx.now })
        .where("person_id", "=", row.person_id)
        .where("state", "=", "came")
        .where("booking_id", "is", null)
        .where("settled_at", "is", null)
        .where("ends_at", ">", ctx.now),
    );
    ctx.recordChange({
      object: "person",
      id: row.person_id,
      action: "update",
      before: { visit: row.id },
      after: { visit: null },
    });
    return { id: row.id };
  },
});

const visitOut = z.object({
  id: z.string(),
  personId: z.string(),
  name: z.string(),
  at: z.string(),
  how: z.enum(VISIT_HOWS),
  title: z.string().nullable().describe("What they came for, when it was booked"),
  guestOf: z.string().nullable().describe("Who brought them, for somebody's guest"),
  by: z.string().nullable().describe("Who on the staff let them in"),
  passed: z.string().nullable().describe("What staff let them past, in a few words"),
  reason: z.string().nullable().describe("Why, as staff said it; null for an AI"),
});

export const visitList = defineOperation({
  name: "visit.list",
  description:
    "Visits, newest first: with personId one person's, else everyone who came to a location in the " +
    "last hours (Who's in now). Each says when, how they got in, what they came for, and what staff " +
    "let them past. total counts every one that matches. Customers are never told how busy it is. " +
    "Read-only.",
  input: z.object({
    location: locationId,
    personId: personId.optional(),
    hours: count(1, 24 * 400)
      .default(VISIT_HOURS)
      .describe("How far back"),
    limit: z.number().int().min(1).max(200).default(100),
  }),
  output: z.object({ items: z.array(visitOut), total: z.number() }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const since = new Date(Date.parse(ctx.now) - input.hours * 3_600_000).toISOString();
    let query = ctx.db
      .selectFrom("core_visit as v")
      .innerJoin(visibleSource(ctx, "person", "p"), "p.id", "v.person_id")
      .leftJoin("core_user as u", "u.id", "v.by_user")
      .where("v.at", ">", since)
      .where("v.at", "<=", ctx.now);
    query = input.personId
      ? query.where("v.person_id", "=", input.personId)
      : query.where("v.location_id", "=", await requireLocation(ctx, input.location));
    const [rows, all] = await Promise.all([
      query
        .select([
          "v.id",
          "v.person_id",
          "v.at",
          "v.how",
          "v.object_type",
          "v.record_id",
          "v.passed",
          "v.reason",
          "p.display_name",
          "u.name as by",
        ])
        .orderBy("v.at", "desc")
        .orderBy("v.id", "desc")
        .limit(input.limit)
        .execute(),
      query.select((eb) => eb.fn.countAll<number>().as("n")).executeTakeFirst(),
    ]);
    const [titles, brought] = await Promise.all([titlesOf(ctx, rows), broughtBy(ctx.db, rows)]);
    return {
      items: rows.map((row) => {
        const passed = jsonOf(row.passed);
        return {
          id: row.id,
          personId: row.person_id,
          name: row.display_name,
          at: row.at,
          how: row.how,
          title: titles.get(row.record_id ?? "") ?? null,
          guestOf: brought.get(row.id) ?? null,
          by: row.by ?? null,
          passed: passed.length
            ? passed.map((code) => REASON_LABELS[code as DoorReasonCode] ?? code).join(", ")
            : null,
          reason: ctx.actor === "human" ? row.reason : null,
        };
      }),
      total: Number(all?.n ?? 0),
    };
  },
});

const jsonOf = (value: unknown): string[] => {
  const list = typeof value === "string" ? JSON.parse(value) : value;
  return Array.isArray(list) ? list.map(String) : [];
};

/**
 * What each visit was for, by its booking's id: the class or the room that was booked, and the
 * booking's own name where it is of nothing else. One read for each kind, and one for each thing.
 */
async function titlesOf(
  ctx: HandlerContext,
  rows: readonly { object_type: string | null; record_id: string | null }[],
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const things = new Map<string, string | null>();
  for (const name of new Set(rows.flatMap((r) => r.object_type ?? []))) {
    const object = getObject(name);
    const column = object?.fields.find((f) => f.name === object.titleField)?.column;
    if (!object || !column) continue;
    const ids = rows.filter((r) => r.object_type === name).flatMap((r) => r.record_id ?? []);
    const found = (await ctx.db
      .selectFrom(visibleSource(ctx, object))
      .selectAll()
      .where("id", "in", jsonList(ids))
      .execute()) as Record<string, unknown>[];
    for (const row of found) {
      const values: Record<string, unknown> = {};
      for (const field of object.fields) {
        const from = viewColumnOf(field);
        if (from && Object.hasOwn(row, from)) values[field.name] = row[from];
      }
      const thing = (await bookedThing(ctx, object, values)).what[0];
      if (thing && !things.has(thing.id)) {
        things.set(thing.id, await titleOf(ctx, thing.object, thing.id));
      }
      const title = thing ? things.get(thing.id) : row[column];
      if (typeof title === "string" && title) out.set(String(row.id), title);
    }
  }
  return out;
}

// --- The member's own phone ----------------------------------------------------------------------

/** The number that brings an ambulance, by the business's country (Settings, General). */
const EMERGENCY: Readonly<Record<string, string>> = {
  AU: "000",
  NZ: "111",
  GB: "999",
  IE: "999",
  US: "911",
  CA: "911",
};

const helpOut = z.object({
  emergency: z.string().nullable().describe("Who to call when someone is hurt: 000 in Australia"),
  phone: z.string().nullable(),
  defibrillator: z.string().nullable(),
  firstAid: z.string().nullable(),
  address: z.string().nullable(),
});

const myReason = z.object({
  code: z.enum(DOOR_REASONS),
  words: z.string(),
  step: z.enum(DOOR_STEPS),
  from: z.string().nullable(),
  documentIds: z.array(z.string()).describe("For sign: what to sign, by document"),
});

const mine = (reason: DoorReason | null) =>
  reason && {
    code: reason.code,
    words: reason.words,
    step: reason.step,
    from: reason.from,
    documentIds: reason.documentIds ?? [],
  };

/** Reasons that mean the door is not for them now, so no button is shown rather than a no. */
const NO_BUTTON: ReadonlySet<DoorReasonCode> = new Set(["no_plan", "not_here", "bookings_only"]);

function customerId(ctx: HandlerContext): string {
  if (ctx.principal.kind !== "customer") {
    throw new ForbiddenError("This is for a signed-in customer");
  }
  return ctx.principal.personId;
}

export const meGetIn = defineOperation({
  name: "me.getIn",
  description:
    "Whether you, a signed-in customer, may come in right now, and if not the first reason and what " +
    "to do about it. way says how you get in: door (doors that open by themselves, from " +
    "me.door.open, or with a code of your own, me.door.code), code (one door code, from me.getIn.code), tablet " +
    "(hold your own check-in code up to the tablet) or null (staff let you in: show no button). " +
    "button says whether to show Get in at all. help is what to know when nobody is on. Never the " +
    "code. Read-only.",
  input: z.object({ location: atHome }),
  output: z.object({
    location: placeOut,
    way: z.enum(["door", "code", "tablet"]).nullable(),
    doors: z
      .array(z.object({ id: z.string(), name: z.string() }))
      .describe("The doors you can open from the app now, when you are at them"),
    ownCode: z.boolean().describe("You can have a code of your own (me.door.code)"),
    stopped: z
      .array(z.object({ label: z.string(), at: z.string() }))
      .describe("Your cards that were stopped lately, by the end of their number"),
    button: z.boolean(),
    comeIn: z.boolean(),
    reason: myReason.nullable(),
    at: z.string(),
    open: z.boolean().nullable().describe("Null: the business has not said"),
    nobodyOn: z.boolean(),
    staffFrom: z.string().nullable().describe("When staff are next here, when nobody is on"),
    help: helpOut.nullable().describe("Null while staff are here"),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["customer"],
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const me = customerId(ctx);
    const here = await placeNow(ctx, await locationFor(ctx, input.location, me));
    const linked = here.door.way === "door";
    const doors = linked && here.door.byApp ? await myDoors(ctx, me, here.place.id) : [];
    const way: "door" | "code" | "tablet" | null = linked
      ? doors.length || here.door.byCode || here.door.byCard
        ? "door"
        : null
      : here.door.way === "code"
        ? "code"
        : (await hasTablet(ctx, here))
          ? "tablet"
          : null;
    const asked = way === "code" || way === "door" ? "code" : "desk";
    const alone = nobodyOn(here, asked);
    const open = doors.filter((d) => !d.reason);
    const may = way
      ? (await mayComeIn(ctx, me, here, { asked, self: true, why: await hearsOf(ctx, me) })).reason
      : null;
    // A door for fewer people, or for people staff added, opens for its own reasons.
    const reason = open.length ? null : (may ?? doors[0]?.reason ?? null);
    return {
      location: placeOf(here),
      way,
      doors: open.map(({ id, name }) => ({ id, name })),
      ownCode: linked && here.door.byCode && !may,
      stopped: linked ? await myStoppedCards(ctx, me) : [],
      button: way !== null && !(reason && NO_BUTTON.has(reason.code)),
      comeIn: !reason,
      reason: mine(reason),
      at: ctx.now,
      open: here.open.now,
      nobodyOn: alone,
      staffFrom: alone ? here.staffed.changesAt : null,
      help: alone
        ? {
            emergency: EMERGENCY[(await loadGeneralSettings(ctx.db)).country ?? ""] ?? null,
            phone: here.door.helpPhone,
            defibrillator: here.door.defibrillator,
            firstAid: here.door.firstAid,
            address: here.place.address,
          }
        : null,
    };
  },
});

/**
 * Whether a check-in tablet is on: enrolled, claimed and not revoked. A tablet stands at the main
 * location (ADR 2293), so no other has one.
 */
async function hasTablet(ctx: HandlerContext, here: PlaceNow): Promise<boolean> {
  if (here.place.id !== MAIN_LOCATION_ID) return false;
  const row = await ctx.db
    .selectFrom("core_device")
    .select("id")
    .where("role", "=", CHECKIN_ROLE)
    .where("claimed_at", "is not", null)
    .where("revoked_at", "is", null)
    .limit(1)
    .executeTakeFirst();
  return Boolean(row);
}

export const meGetInCode = defineOperation({
  name: "me.getIn.code",
  description:
    "The door code, as a signed-in customer who may come in right now; otherwise the first reason " +
    "why not. Judged afresh on every call: show the code only for showFor seconds, ask again, and " +
    "hide it if the answer changes. Each showing is recorded, and counts as coming in. warning is " +
    "said the first time: what bringing someone in leads to.",
  input: z.object({ location: atHome }),
  output: z.object({
    code: z.string().nullable(),
    showFor: z.number().nullable().describe("Seconds"),
    warning: z.string().nullable(),
    reason: myReason.nullable(),
  }),
  permission: "records:read",
  // It writes down that the code was shown.
  risk: "write",
  audiences: ["customer"],
  hostInternal: true,
  mcp: { expose: false },
  redactResult: ["code"],
  auditSummary: (output) => ({ shown: output.code !== null, reason: output.reason?.code ?? null }),
  async handler(input, ctx) {
    const me = customerId(ctx);
    const location = await locationFor(ctx, input.location, me);
    const here = await placeNow(ctx, location);
    if (here.door.way !== "code") {
      throw new ConflictError("There is no door code here. Staff let you in.", {
        rule: "no_door_code",
      });
    }
    const { reason, guest } = await mayComeIn(ctx, me, here, {
      asked: "code",
      self: true,
      why: await hearsOf(ctx, me),
    });
    if (reason) {
      await queueDoorEvent(ctx, { location, personId: me, what: "stopped", reason: reason.code });
      return { code: null, showFor: null, warning: null, reason: mine(reason) };
    }
    const code = await readCode(ctx, location);
    const seen = await ctx.db
      .selectFrom("core_door_event")
      .select("id")
      .where("person_id", "=", me)
      .where("what", "=", "shown")
      .limit(1)
      .executeTakeFirst();
    await queueDoorEvent(ctx, { location, personId: me, what: "shown" });
    queueVisit(ctx, { personId: me, location, at: ctx.now, how: "code" });
    if (!guest && !(await cameFor(ctx, me, location)).length) await startAtDoor(ctx, me);
    return {
      code,
      showFor: SHOWN_SECONDS,
      warning: seen
        ? null
        : inProductWords("Coming in with someone who isn't a customer counts as a warning."),
      reason: null,
    };
  },
});

// --- The check-in tablet -------------------------------------------------------------------------

export const visitArrive = defineOperation({
  name: "visit.arrive",
  description:
    "Called by the business's check-in tablet: someone holds up their code or card, or types their " +
    "name and PIN. Someone who may come in is checked in and what they are booked into is ticked. " +
    "Anyone else is told to see the desk and nothing more: why is on their own phone and in the " +
    "staff's list. Only an enrolled device with the check-in role can call it.",
  input: z.union([
    z.object({ code: z.string().min(1).max(200) }).strict(),
    z.object({ name: z.string().trim().min(1).max(200), pin: z.string().max(16) }).strict(),
  ]),
  output: z.object({
    result: z.enum(["welcome", "desk", "not_found", "locked"]),
    firstName: z.string().nullable(),
    booked: z.object({ title: z.string(), startsAt: z.string() }).nullable(),
    timezone: z.string(),
    locked: z.enum(["name", "code"]).nullable().describe("Which way in is off for a few minutes"),
    door: z
      .enum(["open", "closed"])
      .nullable()
      .describe("The door beside the tablet; null: it opens none"),
  }),
  permission: "records:read",
  risk: "write",
  audiences: ["device"],
  hostInternal: true,
  mcp: { expose: false },
  redact: ["code", "name", "pin"],
  redactResult: ["firstName", "booked"],
  auditSummary: (output) => ({ result: output.result }),
  async handler(input, ctx) {
    const device = ctx.principal;
    if (device.kind !== "device") throw new ForbiddenError("Only an enrolled device calls this");
    const location = await requireLocation(ctx);
    const here = await placeNow(ctx, location);
    const answer = (
      result: "welcome" | "desk" | "not_found" | "locked",
      more: {
        firstName?: string | null;
        booked?: { title: string; startsAt: string } | null;
        locked?: "name" | "code";
        door?: "open" | "closed" | null;
      } = {},
    ) => ({
      result,
      firstName: more.firstName ?? null,
      booked: more.booked ?? null,
      timezone: here.place.timezone,
      locked: more.locked ?? null,
      door: more.door ?? null,
    });
    const found = await identifyPerson(
      ctx.db,
      doorKeys(ctx),
      { deviceId: device.deviceId, now: new Date(ctx.now) },
      input,
    );
    if (found.outcome === "locked") return answer("locked", { locked: found.entry });
    if (found.outcome === "not_found") return answer("not_found");
    const { personId } = found;
    const { reason, guest } = await mayComeIn(ctx, personId, here, {
      asked: "desk",
      self: true,
      why: { why: false },
    });
    if (reason) {
      await queueDoorEvent(ctx, {
        location,
        personId,
        deviceId: device.deviceId,
        what: "stopped",
        reason: reason.code,
      });
      return answer("desk");
    }
    const bookings = await cameFor(ctx, personId, location);
    const next = bookings.find((b) => !b.came && !(b.closes && b.closes <= ctx.now));
    queueVisit(ctx, {
      personId,
      location,
      at: ctx.now,
      how: "tablet",
      deviceId: device.deviceId,
      record: next ? { object: next.object.name, id: next.id } : null,
    });
    if (next?.opens) await tick(ctx, next);
    if (!bookings.length && !guest) await startAtDoor(ctx, personId);
    const person = await ctx.db
      .selectFrom(visibleSource(orgReader(ctx.db), "person"))
      .select(["given_name", "display_name"])
      .where("id", "=", personId)
      .executeTakeFirst();
    const shown = next ?? bookings[0];
    // A name and a PIN can be said to somebody else: only what is held up opens a door (ADR 2503).
    const door = "code" in input ? await openFromTablet(ctx, personId, location) : null;
    return answer("welcome", {
      // A first name only: the screen is read by whoever is behind them.
      firstName: person?.given_name?.trim() || person?.display_name.trim().split(/\s+/)[0] || null,
      booked: shown ? { title: shown.title, startsAt: shown.startsAt } : null,
      door,
    });
  },
});

export const doorOperations = [
  doorSettingsGet,
  doorSettingsUpdate,
  doorCodeGet,
  doorCodeSet,
  doorMay,
  doorLog,
  visitCheckIn,
  visitUndo,
  visitList,
  meGetIn,
  meGetInCode,
  visitArrive,
] as const;
