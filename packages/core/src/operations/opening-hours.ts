// Opening hours, staffed hours and special days (stage 145, ADRs 2050 to 2053): when a location is
// open, when someone is on, and the days that differ. Not a staff member's open hours, which are
// when they take appointments (staffing.hours, ADR 0762).
//
//   openingHours.get      staff                     the settings page: shapes, rooms, next 12 months
//   openingHours.set      settings:manage           the weekly shapes, the holidays listed, rooms
//   openingHours.day.get  staff                     one date, and what is on that a closure stops
//   openingHours.day.set  settings:manage           one date; stops its classes only when confirmed
//   openingHours.now      staff, customer, public   open now, staffed now, each room, what is coming
//
// Nothing here refuses anything for being outside hours: a location that has said nothing is
// told nothing. What reads the answer (a door, a room's booking) decides what to do with it.
import type { KeepsHours } from "@composable-os/sdk";
import { KEEPS_HOURS } from "@composable-os/sdk";
import { z } from "zod";
import { addDaysToDate } from "../automations/cron.ts";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import { locationObject, MAIN_LOCATION_ID } from "../fields/location.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { newId } from "../ids.ts";
import { HOLIDAY_REGIONS, holidayRegion } from "../opening/holidays.ts";
import {
  DAY_AS,
  type DayHours,
  type HoursState,
  openOn,
  overlapping,
  type Stretch,
  spanSchema,
  spansOf,
  staffedOn,
  stateAt,
  thingOn,
  type Weekly,
  weeklySchema,
} from "../opening/hours.ts";
import {
  type ClosureRow,
  closuresBetween,
  DAYS_AHEAD,
  type DayEntry,
  dayEntries,
  isUsual,
  modelOf,
  regionOf,
  type SpecialDayRow,
  specialDays,
  storedHours,
  type Thing,
  thingsAt,
} from "../opening/load.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { type ClosurePreview, closureObjects, closurePreview } from "../recurring/index.ts";
import { loadGeneralSettings } from "../settings.ts";
import { WEEKDAYS } from "../staffing/hours.ts";
import { localParts, parseLocalDate } from "../time/local.ts";
import { visibleSource } from "../visibility/index.ts";
import { createRecord, loadRecord, updateRecord } from "./record.ts";
import { trashRecord } from "./record-trash.ts";

const locationId = z
  .string()
  .min(1)
  .max(64)
  .optional()
  .describe("The location (loc_…); left out, the main one");
const localDate = z
  .string()
  .refine((d) => parseLocalDate(d) !== null, "A date is YYYY-MM-DD")
  .describe("A date on the location's calendar, YYYY-MM-DD");
const ref = z.object({ object: z.string().min(1).max(81), id: z.string().min(1).max(64) });

const dayHoursIn = z
  .object({
    as: z.enum(DAY_AS).describe("usual: the usual week's; hours: these; closed: none"),
    hours: z.array(spanSchema).max(10).default([]).describe("For `hours`: the day's times"),
  })
  .describe("How the day differs");
const dayThing = ref.extend({
  as: z.enum(["usual", "closed"]).describe("Whether it keeps its usual hours that day"),
});

const weeklyOut = weeklySchema.nullable().describe("Null: not set. An empty list: never");
const dayHoursOut = z.object({ as: z.enum(DAY_AS), hours: z.array(spanSchema) });
const dayOut = z.object({
  date: z.string(),
  until: z.string().describe("The last day: the same as date but for a closure of several days"),
  name: z.string(),
  publicName: z
    .string()
    .nullable()
    .describe("The name customers read; null: closed on the timetable, whose reason is for staff"),
  holiday: z.boolean().describe("A public holiday of the region"),
  usual: z.boolean().describe("Nothing differs: the usual hours, and what is on stays on"),
  open: dayHoursOut,
  staffed: dayHoursOut,
  things: z.array(dayThing),
  closures: z.array(ref).describe("The timetable's closures that stop what is on that day"),
});
const placeOut = z.object({ id: z.string(), name: z.string(), timezone: z.string() });
const thingOut = ref.extend({
  name: z.string(),
  label: z.string().describe("Its kind's word, e.g. Room"),
  plural: z.string(),
  as: z
    .enum(KEEPS_HOURS)
    .describe("business: the location's hours; staffed: only while someone is on; own: its own"),
  own: weeklyOut.describe("For `own`: its weekly hours, or null when none are set yet"),
});
const regionOut = z.object({ id: z.string(), country: z.string(), name: z.string() });

interface Place {
  id: string;
  name: string;
  timezone: string;
  address: string | null;
}

/** A location as the caller may read it: an outsider only one that is public and open. */
async function requirePlace(ctx: HandlerContext, id = MAIN_LOCATION_ID): Promise<Place> {
  const row = (await ctx.db
    .selectFrom(visibleSource(ctx, locationObject))
    .select(["id", "name", "timezone", "address"])
    .where("id", "=", id)
    .executeTakeFirst()) as Place | undefined;
  if (!row) throw new NotFoundError("location", id);
  return row;
}

/** Everything one location's answers are read from, from the day before `at`. */
async function loadPlace(ctx: HandlerContext, id: string | undefined, at: number) {
  const place = await requirePlace(ctx, id);
  const today = localParts(at, place.timezone).date;
  // The day before too: a stretch that began then may still run.
  const from = addDaysToDate(today, -1);
  const until = addDaysToDate(today, DAYS_AHEAD);
  const stored = await storedHours(ctx, place.id);
  const { country } = await loadGeneralSettings(ctx.db);
  const region = regionOf(stored, country, place.address);
  const rows = await specialDays(ctx, place.id, from, until);
  const closures = await closuresBetween(ctx, from, until, place.id);
  const entries = dayEntries(rows, closures, region, from, until);
  const model = modelOf(place.timezone, stored, entries, from, until);
  return { place, today, stored, region, rows, closures, entries, model };
}

const placeOf = ({ id, name, timezone }: Place) => ({ id, name, timezone });

const entryOut = (entry: DayEntry) => ({
  date: entry.date,
  until: entry.until,
  name: entry.name,
  publicName: entry.publicName,
  holiday: entry.holiday,
  usual: isUsual(entry),
  open: entry.open,
  staffed: entry.staffed,
  things: entry.things,
  closures: entry.closures,
});

const thingLine = (thing: Thing) => ({
  object: thing.object,
  id: thing.id,
  name: thing.name,
  label: thing.label,
  plural: thing.plural,
  as: thing.hours.as as KeepsHours,
  own: thing.hours.as === "own" ? thing.hours.own : null,
});

const WEEKDAY_WORDS: Record<(typeof WEEKDAYS)[number], string> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};

/** Refuses two stretches that overlap on one day. */
function assertWeekly(weekly: Weekly, field: string): void {
  for (const day of WEEKDAYS) {
    if (overlapping(weekly.filter((s: Stretch) => s.days.includes(day)))) {
      throw new ValidationError(
        `${WEEKDAY_WORDS[day]} has two times that overlap. Change one of them.`,
        { rule: "hours_overlap", field, day },
      );
    }
  }
}

function assertDayHours(hours: DayHours, field: "open" | "staffed"): void {
  if (hours.as !== "hours") return;
  if (!hours.hours.length) {
    throw new ValidationError("Add the times for that day, or choose closed.", {
      rule: "hours_missing",
      field,
    });
  }
  if (overlapping(hours.hours)) {
    throw new ValidationError("Two of that day's times overlap. Change one of them.", {
      rule: "hours_overlap",
      field,
    });
  }
}

export const openingHoursGet = defineOperation({
  name: "openingHours.get",
  description:
    "Read when a location is open and when someone is on, week by week (null: not set yet), the " +
    "rooms and other records that keep hours and what each goes by, and the special days of the " +
    "next 12 months: public holidays (each on the usual hours until changed), days with hours of " +
    "their own, and days closed on the timetable. Times are on the location's own clock. For a " +
    "staff member's hours for appointments see staffing.hours. Read-only.",
  input: z.object({ location: locationId }),
  output: z.object({
    location: placeOut,
    today: z.string(),
    open: weeklyOut,
    staffed: weeklyOut,
    region: regionOut.nullable().describe("Whose public holidays are listed"),
    regions: z.array(regionOut).describe("Every region the platform has holidays for"),
    holidaysUntil: z.string().nullable().describe("The last date the region's list is known to"),
    things: z.array(thingOut),
    days: z.array(dayOut),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const loaded = await loadPlace(ctx, input.location, Date.parse(ctx.now));
    const region = holidayRegion(loaded.region);
    const plain = ({ id, country, name }: { id: string; country: string; name: string }) => ({
      id,
      country,
      name,
    });
    return {
      location: placeOf(loaded.place),
      today: loaded.today,
      open: loaded.stored.open,
      staffed: loaded.stored.staffed,
      region: region ? plain(region) : null,
      regions: HOLIDAY_REGIONS.map(plain),
      holidaysUntil: region?.until ?? null,
      things: (await thingsAt(ctx, loaded.place.id)).map(thingLine),
      days: loaded.entries.filter((e) => e.until >= loaded.today).map(entryOut),
    };
  },
});

export const openingHoursSet = defineOperation({
  name: "openingHours.set",
  description:
    "Set when a location is open, when someone is on, whose public holidays are listed, and " +
    "which hours a room goes by. Only what is given changes. open and staffed each replace the " +
    "whole week: a list of days with a from and a to (24 hours every day is every day from 00:00 " +
    "to 00:00), an empty list for never, null for not set. things names records that keep hours: " +
    "business (the location's), staffed (only while someone is on) or own with its hours. Customers " +
    "see these in the app and on the website. Refuses times that overlap on one day. A request " +
    "from an AI always waits for a person to apply it.",
  input: z.object({
    location: locationId,
    open: weeklySchema.nullable().optional(),
    staffed: weeklySchema.nullable().optional(),
    region: z
      .string()
      .max(16)
      .refine((id) => holidayRegion(id) !== undefined, "Not a region with holidays")
      .nullable()
      .optional()
      .describe("A region's id from openingHours.get; null: the business's own country's"),
    things: z
      .array(
        ref.extend({
          as: z.enum(KEEPS_HOURS),
          own: weeklySchema.optional().describe("For `own`: its weekly hours"),
        }),
      )
      .max(100)
      .optional(),
  }),
  output: z.object({ ok: z.literal(true) }),
  permission: "settings:manage",
  risk: "write",
  actors: ["human", "assistant", "mcp"],
  // What members see and, later, what a door does: an AI drafts, a person applies.
  alwaysReview: ["assistant", "mcp"],
  async handler(input, ctx) {
    const place = await requirePlace(ctx, input.location);
    const before = await storedHours(ctx, place.id);
    if (input.open) assertWeekly(input.open, "open");
    if (input.staffed) assertWeekly(input.staffed, "staffed");
    const after = {
      open: input.open === undefined ? before.open : input.open,
      staffed: input.staffed === undefined ? before.staffed : input.staffed,
      region: input.region === undefined ? before.region : input.region,
    };
    if (JSON.stringify(after) !== JSON.stringify(before)) {
      const values = {
        open: after.open && JSON.stringify(after.open),
        staffed: after.staffed && JSON.stringify(after.staffed),
        region: after.region,
        updated_at: ctx.now,
        updated_by: ctx.user.id,
      };
      ctx.write(
        ctx.db
          .insertInto("core_location_hours")
          .values({ location_id: place.id, ...values })
          .onConflict((oc) => oc.column("location_id").doUpdateSet(values)),
      );
      ctx.recordChange({
        object: "location",
        id: place.id,
        action: "update",
        before: {
          openingHours: before.open,
          staffedHours: before.staffed,
          holidays: before.region,
        },
        after: { openingHours: after.open, staffedHours: after.staffed, holidays: after.region },
      });
    }
    for (const thing of input.things ?? []) await setThing(ctx, thing);
    return { ok: true as const };
  },
});

function requireHoursObject(name: string): ObjectDefinition & { keepsHours: { field: string } } {
  const object = getObject(name);
  if (!object?.keepsHours) {
    throw new ValidationError(`${name} does not keep hours`, { field: "things" });
  }
  return object as ObjectDefinition & { keepsHours: { field: string } };
}

async function setThing(
  ctx: HandlerContext,
  thing: { object: string; id: string; as: KeepsHours; own?: Weekly | undefined },
): Promise<void> {
  const object = requireHoursObject(thing.object);
  const record = await loadRecord(ctx, object, thing.id);
  if (!record) throw new NotFoundError(object.name, thing.id);
  const field = object.keepsHours.field;
  if ((record.values[field] ?? "business") !== thing.as) {
    await updateRecord(ctx, object, thing.id, { [field]: thing.as });
  }
  if (thing.as !== "own" || !thing.own) return;
  assertWeekly(thing.own, "things");
  const values = {
    hours: JSON.stringify(thing.own),
    updated_at: ctx.now,
    updated_by: ctx.user.id,
  };
  ctx.write(
    ctx.db
      .insertInto("core_own_hours")
      .values({ object_type: object.name, record_id: thing.id, ...values })
      .onConflict((oc) => oc.columns(["object_type", "record_id"]).doUpdateSet(values)),
  );
}

const classesOut = z
  .object({
    count: z.number().int().describe("How many are on that day, made already or still to be made"),
    people: z.number().int().describe("How many bookings are on them"),
    one: z.string().describe("The word for one, e.g. Class"),
    many: z.string().describe("The word for many, e.g. Classes"),
  })
  .nullable()
  .describe("What the timetable holds that day; null when there is no timetable");

interface DayClasses {
  count: number;
  people: number;
  one: string;
  many: string;
}

/** What is on `date` that a closure would stop, over every schedule. */
async function classesOn(
  ctx: HandlerContext,
  date: string,
  location: string,
): Promise<{ classes: DayClasses | null; confirms: Map<string, number> }> {
  const confirms = new Map<string, number>();
  const previews: ClosurePreview[] = [];
  for (const closure of closureObjects()) {
    const preview = await closurePreview(ctx, closure, date, location);
    if (!preview) continue;
    confirms.set(closure.object.name, preview.confirm);
    previews.push(preview);
  }
  const main = [...previews].sort((a, b) => b.count - a.count)[0];
  return {
    confirms,
    classes: main
      ? {
          count: previews.reduce((sum, p) => sum + p.count, 0),
          people: previews.reduce((sum, p) => sum + p.followers, 0),
          one: main.label,
          many: main.plural,
        }
      : null,
  };
}

export const openingHoursDayGet = defineOperation({
  name: "openingHours.day.get",
  description:
    "Read one date at a location: its name, whether it is a public holiday, how its open and " +
    "staffed hours differ from the usual ones, and how many classes and bookings the timetable " +
    "holds that day, which closing it could cancel. Read-only.",
  input: z.object({
    location: locationId,
    date: localDate,
    count: z
      .boolean()
      .default(true)
      .describe("Whether to count what is on that day; without it classes is null"),
  }),
  output: z.object({
    location: placeOut,
    day: dayOut.nullable().describe("Null: an ordinary day nobody has changed"),
    usual: z
      .object({ open: z.array(spanSchema).nullable(), staffed: z.array(spanSchema).nullable() })
      .describe("The usual week's times for that weekday; null where not set"),
    classes: classesOut,
    canCloseTimetable: z
      .boolean()
      .describe(
        "Whether openingHours.day.set may take this location's day off the timetable or put it back: " +
          "false when several locations are open and the timetable's closures cannot name one",
      ),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const loaded = await loadPlace(ctx, input.location, Date.parse(ctx.now));
    const entry = entryFor(loaded.entries, input.date);
    const usual = { ...loaded.model, days: new Map() };
    const classes = input.count
      ? (await classesOn(ctx, input.date, loaded.place.id)).classes
      : null;
    return {
      location: placeOf(loaded.place),
      day: entry ? entryOut(entry) : null,
      usual: {
        open: spansOf(openOn(usual, input.date), loaded.place.timezone),
        staffed: spansOf(staffedOn(usual, input.date), loaded.place.timezone),
      },
      classes,
      canCloseTimetable: await oneLocation(ctx),
    };
  },
});

/** The entry that says a date: its own, else the closure of several days it is in. */
const entryFor = (entries: readonly DayEntry[], date: string) =>
  entries.find((e) => e.date === date && e.until === date) ??
  entries.find((e) => e.date <= date && date <= e.until);

export const openingHoursDaySet = defineOperation({
  name: "openingHours.day.set",
  description:
    "Say how one date differs at a location: its name (customers see it), whether the place is " +
    "open and someone is on (usual, other hours or closed), and rooms with hours of their own " +
    "that are shut. classes: keep leaves the timetable alone; cancel closes the timetable that " +
    "day, as closing it on the timetable does: every class is cancelled, none is made, and the " +
    "people booked are told and refunded as they are today. When classes are on, cancel is " +
    "refused with how many classes and bookings (rule special_day_confirm): call again with " +
    "confirm set to those. keep also undoes a one-day closure, but a class already cancelled " +
    "stays cancelled. Left out, the timetable stays as it is. Everything usual and the timetable " +
    "open puts the day back. Only this location's classes stop, or run again. Refused for a day that has passed. A request from an AI always waits for a person to apply it.",
  input: z.object({
    location: locationId,
    date: localDate,
    name: z.string().trim().min(1).max(120).describe("What customers read, e.g. Good Friday"),
    open: dayHoursIn,
    staffed: dayHoursIn,
    things: z.array(dayThing).max(100).default([]),
    classes: z
      .enum(["keep", "cancel"])
      .optional()
      .describe("Left out: the timetable stays as it is, closed or not"),
    confirm: z
      .object({ classes: z.number().int().min(0), people: z.number().int().min(0) })
      .optional()
      .describe("The counts a refusal gave (count and people of openingHours.day.get)"),
  }),
  output: z.object({
    day: dayOut.nullable().describe("The day as it is now; null: back to usual"),
    cancelled: z.object({ classes: z.number().int(), people: z.number().int() }),
  }),
  permission: "settings:manage",
  risk: "destructive",
  actors: ["human", "assistant", "mcp"],
  alwaysReview: ["assistant", "mcp"],
  async handler(input, ctx) {
    const place = await requirePlace(ctx, input.location);
    const today = localParts(ctx.now, place.timezone).date;
    if (input.date < today) {
      throw new ValidationError("That day has passed. Choose today or a later day.", {
        rule: "special_day_past",
        field: "date",
      });
    }
    if (input.date > addDaysToDate(today, DAYS_AHEAD)) {
      throw new ValidationError("Choose a day within the next 12 months.", {
        rule: "special_day_far",
        field: "date",
      });
    }
    const open: DayHours = { as: input.open.as, hours: keptHours(input.open) };
    const staffed: DayHours = { as: input.staffed.as, hours: keptHours(input.staffed) };
    assertDayHours(open, "open");
    assertDayHours(staffed, "staffed");
    for (const thing of input.things) requireHoursObject(thing.object);

    const [row] = await specialDays(ctx, place.id, input.date, input.date);
    const covering = await closuresBetween(ctx, input.date, input.date, place.id);
    const done =
      input.classes === "cancel"
        ? await stopClasses(ctx, place, input, covering, row?.name)
        : input.classes === "keep"
          ? await letClassesRun(ctx, place, input.date, covering)
          : { closures: covering.map(refOf), cancelled: { classes: 0, people: 0 } };
    const next: SpecialDayRow = {
      id: row?.id ?? newId("specialDay"),
      date: input.date,
      name: input.name,
      open,
      staffed,
      things: input.things.map(({ object, id, as }) => ({ object, id, as })),
      closures: done.closures,
    };
    const usual =
      open.as === "usual" && staffed.as === "usual" && !next.things.length && !next.closures.length;
    writeDay(ctx, place.id, row, usual ? null : next);
    const stored = await storedHours(ctx, place.id);
    const { country } = await loadGeneralSettings(ctx.db);
    const region = regionOf(stored, country, place.address);
    const kept = next.closures.map(
      (c): ClosureRow => ({ ...c, name: input.name, from: input.date, until: input.date }),
    );
    const [entry] = dayEntries(usual ? [] : [next], kept, region, input.date, input.date);
    return { day: entry ? entryOut(entry) : null, cancelled: done.cancelled };
  },
});

const keptHours = (hours: DayHours) => (hours.as === "hours" ? hours.hours : []);

const refOf = ({ object, id }: ClosureRow) => ({ object, id });

interface ClassesDone {
  closures: { object: string; id: string }[];
  cancelled: { classes: number; people: number };
}

/** The closures that stop a date's classes: the ones covering it, or new ones once confirmed. */
async function stopClasses(
  ctx: HandlerContext,
  place: Place,
  input: { date: string; name: string; confirm?: { classes: number; people: number } | undefined },
  covering: readonly ClosureRow[],
  nameBefore: string | undefined,
): Promise<ClassesDone> {
  const closures = covering.map(refOf);
  const missing = closureObjects().filter(
    (c) => !covering.some((row) => row.object === c.object.name),
  );
  // A closure this day named follows its name; a reason staff typed on the timetable stays theirs.
  for (const row of covering) {
    const object = getObject(row.object);
    if (!object?.titleField || row.from !== row.until) continue;
    if (row.name !== nameBefore || row.name === input.name) continue;
    await updateRecord(ctx, object, row.id, { [object.titleField]: input.name });
  }
  if (!missing.length) return { closures, cancelled: { classes: 0, people: 0 } };
  const only = await oneLocation(ctx);
  if (!only && missing.some((c) => !c.at)) {
    throw closedEverywhere(
      "Closing the timetable closes it at every location. Close the day on the timetable instead.",
    );
  }
  const { classes, confirms } = await classesOn(ctx, input.date, place.id);
  const count = classes?.count ?? 0;
  const people = classes?.people ?? 0;
  if (count > 0 && (input.confirm?.classes !== count || input.confirm.people !== people)) {
    throw new ConflictError(
      input.confirm
        ? "Bookings changed while this was open. Check the number and try again."
        : `${count} ${(count === 1 ? classes?.one : classes?.many)?.toLowerCase()} would be cancelled. Confirm to go ahead.`,
      { rule: "special_day_confirm", count, people },
    );
  }
  for (const closure of missing) {
    const { object } = closure;
    const id = await createRecord(
      ctx,
      object,
      {
        ...(object.titleField ? { [object.titleField]: input.name } : {}),
        [closure.from]: input.date,
        [closure.until]: input.date,
        // Only here, while there is anywhere else (ADR 2285).
        ...(closure.at && !only ? { [closure.at]: [place.id] } : {}),
      },
      { recurringConfirm: confirms.get(object.name) },
    );
    closures.push({ object: object.name, id });
  }
  return { closures, cancelled: { classes: count, people } };
}

/** Undoes a date's own closures; one of several days is changed where it was made. */
async function letClassesRun(
  ctx: HandlerContext,
  place: Place,
  date: string,
  covering: readonly ClosureRow[],
): Promise<ClassesDone> {
  const longer = covering.find((c) => c.from !== date || c.until !== date);
  if (longer) {
    const label = getObject(longer.object)?.label.toLowerCase() ?? "closure";
    throw new ConflictError(
      `This day is inside a longer ${label}, ${longer.name}. Change that on the timetable first.`,
      { rule: "special_day_in_closure", from: longer.from, until: longer.until },
    );
  }
  const open = await openLocations(ctx);
  for (const row of covering) {
    const object = getObject(row.object);
    if (!object) continue;
    // Still shut everywhere else it was: only this location's day comes back (ADR 2285).
    const others = (row.at?.length ? row.at : open).filter((id) => id !== place.id);
    if (!others.length) {
      await trashRecord(ctx, object, row.id);
      continue;
    }
    const at = closureObjects().find((c) => c.object.name === row.object)?.at;
    if (!at) {
      throw closedEverywhere(
        "This day is closed on the timetable for every location. Reopen it on the timetable instead.",
      );
    }
    await updateRecord(ctx, object, row.id, { [at]: others });
  }
  return { closures: [], cancelled: { classes: 0, people: 0 } };
}

async function openLocations(ctx: HandlerContext): Promise<string[]> {
  const rows = await ctx.db
    .selectFrom("core_location")
    .select("id")
    .where("state", "=", "open")
    .orderBy("id")
    .execute();
  return rows.map((r) => r.id);
}

/** Whether one location at most is open. */
const oneLocation = async (ctx: HandlerContext) => (await openLocations(ctx)).length < 2;

/** A closure that cannot name its locations shuts them all: a day changes it only while there is one. */
const closedEverywhere = (message: string) =>
  new ConflictError(message, { rule: "special_day_locations" });

const audited = (row: SpecialDayRow | undefined | null) =>
  row
    ? {
        specialDay: {
          date: row.date,
          name: row.name,
          open: row.open,
          staffed: row.staffed,
          things: row.things,
          closures: row.closures,
        },
      }
    : { specialDay: null };

function writeDay(
  ctx: HandlerContext,
  location: string,
  before: SpecialDayRow | undefined,
  after: SpecialDayRow | null,
): void {
  if (!before && !after) return;
  if (!after) {
    ctx.write(ctx.db.deleteFrom("core_special_day").where("id", "=", before?.id ?? ""));
  } else {
    const values = {
      name: after.name,
      open_as: after.open.as,
      open_hours: after.open.as === "hours" ? JSON.stringify(after.open.hours) : null,
      staffed_as: after.staffed.as,
      staffed_hours: after.staffed.as === "hours" ? JSON.stringify(after.staffed.hours) : null,
      things: JSON.stringify(after.things),
      closures: JSON.stringify(after.closures),
      updated_at: ctx.now,
      updated_by: ctx.user.id,
    };
    ctx.write(
      ctx.db
        .insertInto("core_special_day")
        .values({ id: after.id, location_id: location, day: after.date, ...values })
        .onConflict((oc) => oc.columns(["location_id", "day"]).doUpdateSet(values)),
    );
  }
  ctx.recordChange({
    object: "location",
    id: location,
    action: "update",
    before: audited(before),
    after: audited(after),
  });
}

const stateOut = z.object({
  now: z.boolean().nullable().describe("Null: the business has not said"),
  changesAt: z.string().nullable().describe("When that next changes; null: it does not"),
  always: z.boolean().describe("Every hour of the usual week"),
});

/** The most days "coming up" names. */
const COMING_UP = 5;

export const openingHoursNow = defineOperation({
  name: "openingHours.now",
  description:
    "Whether a location is open at this moment, whether someone is on, whether each room is " +
    "open, and when each next changes; the usual week; and the special days coming up. null " +
    "means the business has not said. A room that is shut says why: staffed (it is open only " +
    "while someone is on) or closed. Open to customers and the public. Read-only.",
  input: z.object({ location: locationId }),
  output: z.object({
    location: placeOut,
    at: z.string(),
    today: z.object({
      date: z.string(),
      name: z.string().nullable().describe("The special day's name, when it is one"),
      open: z.array(spanSchema).nullable(),
      staffed: z.array(spanSchema).nullable(),
    }),
    open: stateOut,
    staffed: stateOut,
    week: z.object({ open: weeklyOut, staffed: weeklyOut }),
    things: z.array(
      thingOut.extend({
        now: z.boolean().nullable(),
        changesAt: z.string().nullable(),
        why: z.enum(["staffed", "closed"]).nullable().describe("Why it is shut now, when it is"),
      }),
    ),
    comingUp: z.array(
      z.object({
        date: z.string(),
        until: z.string(),
        name: z.string().nullable().describe("Null: closed, with no name given"),
        open: dayHoursOut,
        staffed: dayHoursOut,
        classes: z.boolean().describe("Whether the day's classes run"),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  // The hours, the special days and the closures' dates are read for the whole organisation; the
  // rooms and the location come through the caller's own scope.
  hostInternal: true,
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const at = Date.parse(ctx.now);
    const { place, today, stored, entries, model } = await loadPlace(ctx, input.location, at);
    const open = stateAt(model, at, openOn);
    const staffed = stateAt(model, at, staffedOn);
    const named = new Set([...model.days.values()].flatMap((rule) => [...rule.things.keys()]));
    const stateOf = (thing: Thing): HoursState => {
      // A room on the location's hours is the location's own answer, unless a day names it.
      if (!named.has(thing.hours.key)) {
        if (thing.hours.as === "business") return open;
        if (thing.hours.as === "staffed") return staffed;
      }
      return stateAt(model, at, (m, date) => thingOn(m, thing.hours, date));
    };
    const things = (await thingsAt(ctx, place.id)).map((thing) => {
      const { now, changesAt } = stateOf(thing);
      const why =
        now === false
          ? thing.hours.as === "staffed" && open.now !== false
            ? "staffed"
            : "closed"
          : null;
      return { ...thingLine(thing), now, changesAt, why: why as "staffed" | "closed" | null };
    });
    const entry = entryFor(entries, today);
    const zone = place.timezone;
    return {
      location: placeOf(place),
      at: ctx.now,
      today: {
        date: today,
        name: entry && !isUsual(entry) ? entry.publicName : null,
        open: spansOf(openOn(model, today), zone),
        staffed: spansOf(staffedOn(model, today), zone),
      },
      open,
      staffed,
      week: { open: stored.open, staffed: stored.staffed },
      things,
      comingUp: entries
        .filter((e) => e.date > today && !isUsual(e))
        .slice(0, COMING_UP)
        .map((e) => ({
          date: e.date,
          until: e.until,
          name: e.publicName,
          open: e.open,
          staffed: e.staffed,
          classes: !e.closures.length,
        })),
    };
  },
});

export const openingHoursOperations = [
  openingHoursGet,
  openingHoursSet,
  openingHoursDayGet,
  openingHoursDaySet,
  openingHoursNow,
] as const;
