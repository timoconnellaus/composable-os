// The room calendar's operations (stage 57 step 1, ADR 0844): `rooms.week` and `rooms.check`,
// tool-only reads over core_thing_time (occupancy/index.ts). Called from a shipped pack's tool run
// (Venue hire's room calendar and availability, Bookings'), for the staff account the pipeline
// verified as the tool's caller, never from a person, MCP or an assistant directly. They write
// nothing and decide nothing: a free answer is a guide, and the database still refuses a clash.
//
// `rooms.free` and `rooms.passes` (stage 158, ADR 2181) are over the rooms customers book by time
// (`occupies.open`, occupies/open.ts): their free times, for whoever called the tool, and what a
// booking staff make would pass.
import type { Kysely } from "kysely";
import { z } from "zod";
import { NotFoundError, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { MAX_CLAIMS, roomClaims } from "../occupancy/index.ts";
import {
  freeThingTimes,
  lengthOfThing,
  openThings,
  THING_LIMITS,
  thingPasses,
  thingRules,
} from "../occupies/open.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { loadStaffRights } from "../pack-roles.ts";
import { loadGeneralSettings } from "../settings.ts";
import { FREE_MAX_DAYS } from "../staffing/free.ts";
import { toolCaller } from "../staffing/rosterers.ts";
import { addLocalDays, instantSeconds, parseLocalDate, wallClockToInstant } from "../time/local.ts";
import { isLiveDependant } from "../visibility/guardians.ts";
import { visibleSource } from "../visibility/index.ts";
import { assertShippedToolRun } from "./staffing.ts";

// biome-ignore lint/suspicious/noExplicitAny: x_* tables are not in CoreDatabase; names come from the registry.
type AnyDb = Kysely<any>;

/** The longest range one call reads. */
export const ROOMS_MAX_DAYS = 62;

const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "a date, YYYY-MM-DD");
const instant = z
  .string()
  .min(1)
  .max(40)
  .refine((v) => Number.isFinite(Date.parse(v)), "a date and time, ISO 8601");
const recordId = z.string().min(1).max(64);

const roomClaimSchema = z.object({
  thing: z.object({ object: z.string(), id: z.string(), name: z.string().nullable() }),
  object: z.string().nullable().describe("The occupying object (null to a fixed role)"),
  label: z
    .string()
    .nullable()
    .describe("Its kind: Class, Appointment, Hire (null to a fixed role)"),
  id: z.string().nullable().describe("The record, for a click-through (null to a fixed role)"),
  title: z
    .string()
    .nullable()
    .describe("What the calendar shows: the object's declared title, else its label. Never a name"),
  startsAt: z.string().nullable().describe("The record's own start (null to a fixed role)"),
  endsAt: z.string().nullable().describe("The record's own end (null to a fixed role)"),
  takenFrom: z.string().describe("When it takes the room from, set-up or a buffer included"),
  takenTo: z.string().describe("When it takes the room until, pack-down or a buffer included"),
  provisional: z
    .boolean()
    .nullable()
    .describe("Held, not yet firm (a hire before its deposit); it refuses a clash all the same"),
  people: z
    .number()
    .nullable()
    .describe("Places it takes of a room taken by the place; null when it takes the whole room"),
});

/** Whether the tool's caller reads only "taken": an account holding a pack's fixed role. */
async function takenOnly(ctx: HandlerContext): Promise<boolean> {
  const account = toolCaller(ctx);
  if (!account) return true;
  return (await loadStaffRights(ctx.db, account)).packRole !== null;
}

export const roomsWeek = defineOperation({
  name: "rooms.week",
  description:
    "Tool-only (a shipped pack's tool): the room calendar, every claim on a room (one booking at " +
    "a time) from `from` to `to` (local dates in the organisation's zone, both included; at most " +
    `${ROOMS_MAX_DAYS} days), whatever holds it (a class, an appointment, a hire, an event, a ` +
    "block), in order of start: the room, its kind, its title, its own times, the times it takes " +
    "with set-up and pack-down, and whether it is provisional (a hold). `roomIds` keeps those " +
    "rooms. Never a client's or a hirer's name, nor any money. Someone holding a pack's fixed " +
    "role reads only that a room is taken, and when. Read-only.",
  input: z.object({
    from: localDate,
    to: localDate,
    roomIds: z.array(recordId).min(1).max(100).optional().describe("Only these rooms"),
  }),
  output: z.object({
    claims: z.array(roomClaimSchema),
    zone: z.string(),
    truncated: z
      .boolean()
      .describe(`More claims than one answer holds (${MAX_CLAIMS}): ask for fewer days or rooms`),
  }),
  permission: "records:read",
  risk: "read",
  toolOnly: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    await assertShippedToolRun(ctx, "rooms.week");
    const from = parseLocalDate(input.from);
    const to = parseLocalDate(input.to);
    if (!from) throw new ValidationError(`${input.from} is not a date`, { field: "from" });
    if (!to) throw new ValidationError(`${input.to} is not a date`, { field: "to" });
    if (input.to < input.from) {
      throw new ValidationError("It must end on or after its first date", { field: "to" });
    }
    const days =
      (Date.UTC(to.year, to.month - 1, to.day) - Date.UTC(from.year, from.month - 1, from.day)) /
        86_400_000 +
      1;
    if (days > ROOMS_MAX_DAYS) {
      throw new ValidationError(`At most ${ROOMS_MAX_DAYS} days at a time`, { field: "to" });
    }
    const { timezone } = await loadGeneralSettings(ctx.db);
    const start = wallClockToInstant({ ...from, hour: 0, minute: 0 }, timezone) / 1000;
    const end = wallClockToInstant({ ...addLocalDays(to, 1), hour: 0, minute: 0 }, timezone) / 1000;
    const { claims, truncated } = await roomClaims(
      ctx,
      { from: start, to: end, things: input.roomIds },
      { full: !(await takenOnly(ctx)) },
    );
    return { claims, zone: timezone, truncated };
  },
});

export const roomsCheck = defineOperation({
  name: "rooms.check",
  description:
    "Tool-only (a shipped pack's tool): whether a room is free from `starts` to `ends` (ISO " +
    "instants, half-open: a claim ending at `starts` does not count), and what takes it then, as " +
    "rooms.week shows it. Add set-up and pack-down to the times yourself. A guide only: the " +
    "database still refuses a clash when the record is written. Someone holding a pack's fixed " +
    "role reads only that the room is taken, and when. Read-only.",
  input: z.object({ roomId: recordId, starts: instant, ends: instant }),
  output: z.object({
    free: z.boolean(),
    claims: z.array(roomClaimSchema),
  }),
  permission: "records:read",
  risk: "read",
  toolOnly: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    await assertShippedToolRun(ctx, "rooms.check");
    const from = Math.floor(Date.parse(input.starts) / 1000);
    const to = Math.ceil(Date.parse(input.ends) / 1000);
    if (!(to > from)) {
      throw new ValidationError("It must end after it starts", { field: "ends" });
    }
    if (to - from > ROOMS_MAX_DAYS * 86_400) {
      throw new ValidationError(`At most ${ROOMS_MAX_DAYS} days at a time`, { field: "ends" });
    }
    const { claims } = await roomClaims(
      ctx,
      { from, to, things: [input.roomId] },
      { full: !(await takenOnly(ctx)) },
    );
    return { free: claims.length === 0, claims };
  },
});

const LIMIT = z
  .enum(THING_LIMITS)
  .nullable()
  .describe(
    "The first of the room's limits the person would pass by taking it: another of theirs at the " +
      "same time (overlap), one straight before or after (in_row), the most in a day or a week",
  );

/** The object and thing a call names, as the caller may read them, with whose bookings count. */
async function openThing(
  ctx: HandlerContext,
  input: { object: string; roomId: string; client?: string | undefined },
) {
  const object = getObject(input.object);
  const declared = openThings(object);
  const target = getObject(object?.occupies?.thingObject ?? "");
  if (!object || !declared || !target) throw new NotFoundError("object", input.object);
  // The public and a customer see only a room open to them; staff every one not in the Trash.
  const row = await (ctx.db as AnyDb)
    .selectFrom(visibleSource(ctx, target))
    .select("id")
    .where("id", "=", input.roomId)
    .executeTakeFirst();
  const rules = row ? await thingRules(ctx, object, input.roomId) : null;
  const outside = ctx.principal.kind !== "staff";
  if (!rules || (outside && !rules.open)) throw new NotFoundError(target.name, input.roomId);
  let client: string | null = input.client ?? null;
  const { principal } = ctx;
  if (principal.kind === "customer") {
    client ??= principal.personId;
    if (
      client !== principal.personId &&
      !(await isLiveDependant(ctx.db, principal.personId, client))
    ) {
      throw new NotFoundError("person", client);
    }
  } else if (outside && client !== null) {
    throw new NotFoundError("person", client);
  }
  return { object, rules, client, outside };
}

/** How long: one of the room's lengths, or as long as the record being moved. */
async function lastsFor(
  ctx: HandlerContext,
  object: ObjectDefinition,
  input: { roomId: string; length?: string | undefined; moving?: string | undefined },
): Promise<number> {
  const def = object.occupies as NonNullable<ObjectDefinition["occupies"]>;
  if (input.moving) {
    const { values } = await ctx.records.get(object.name, input.moving);
    const starts = instantSeconds(values[def.starts]);
    const ends = instantSeconds(values[def.ends]);
    if (values[def.thing] !== input.roomId || starts === null || ends === null) {
      throw new NotFoundError(object.name, input.moving);
    }
    return ends - starts;
  }
  const lasts = input.length ? await lengthOfThing(ctx, object, input.roomId, input.length) : null;
  if (lasts === null) {
    throw new NotFoundError(def.open?.length.object ?? object.name, input.length ?? "");
  }
  return lasts;
}

const bookedInto = z.string().min(1).max(81).describe("The object that books rooms by time");

export const roomsFree = defineOperation({
  name: "rooms.free",
  description:
    "Tool-only (a shipped pack's tool): the start times at which one room is free for a length " +
    "between from and to (ISO instants; default the next 7 days, at most " +
    `${FREE_MAX_DAYS}), soonest first, for so many people, each with the places left when it is ` +
    "booked by the place. Free means inside the room's hours, no closed day, nothing else in it " +
    "then (the minutes kept free after a booking included) and room for them all throughout; " +
    "for a customer or a visitor also no further ahead than they may book. passes says which " +
    "limit of the room the person would pass by taking a time, so say so rather than offer it. " +
    "Never says what is in the room. Read-only.",
  input: z.object({
    object: bookedInto,
    roomId: recordId,
    length: recordId.optional().describe("One of the room's lengths, by its record"),
    moving: recordId
      .optional()
      .describe(
        "One the caller may read that is being moved: as long as it is, and not in its own way",
      ),
    from: instant.optional(),
    to: instant.optional(),
    people: z.number().int().min(1).max(1000).default(1),
    client: recordId
      .optional()
      .describe("A Person id; a customer: themselves, or a child of theirs"),
    most: z.number().int().min(1).max(2000).optional().describe("Stop at this many times"),
  }),
  output: z.object({
    times: z.array(
      z.object({
        startsAt: z.string(),
        endsAt: z.string(),
        left: z.number().nullable().describe("Places left then, when booked by the place"),
        passes: LIMIT,
      }),
    ),
    zone: z.string().describe("The time zone of the room, which days and times are shown in"),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer", "public"],
  toolOnly: true,
  hostInternal: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    const { object, client, outside } = await openThing(ctx, input);
    if (!outside) await assertShippedToolRun(ctx, "rooms.free");
    const from = Math.floor((input.from ? Date.parse(input.from) : Date.parse(ctx.now)) / 1000);
    const to = input.to ? Math.floor(Date.parse(input.to) / 1000) : from + 7 * 86_400;
    if (!(to > from)) throw new ValidationError("to must be after from", { field: "to" });
    if (to - from > FREE_MAX_DAYS * 86_400) {
      throw new ValidationError(`Free times cover at most ${FREE_MAX_DAYS} days a call`, {
        field: "to",
        rule: "free_range",
      });
    }
    const { zone, times } = await freeThingTimes(ctx, {
      object,
      thing: input.roomId,
      seconds: await lastsFor(ctx, object, input),
      from,
      to,
      people: input.people,
      person: client,
      exclude: input.moving ?? null,
      customerRules: outside,
      most: input.most,
    });
    return {
      zone,
      times: times.map((t) => ({
        startsAt: new Date(t.starts * 1000).toISOString(),
        endsAt: new Date(t.ends * 1000).toISOString(),
        left: t.left,
        passes: t.passes,
      })),
    };
  },
});

export const roomsPasses = defineOperation({
  name: "rooms.passes",
  description:
    "Tool-only (a shipped pack's tool): what booking a room for someone would pass, for telling " +
    "staff before they go on: outside the room's hours, further ahead than customers may book, " +
    "or past one of the room's limits. None of them stops staff. Something else in the room " +
    "does: rooms.check. Read-only.",
  input: z.object({
    object: bookedInto,
    roomId: recordId,
    startsAt: instant,
    endsAt: instant,
    client: recordId.optional(),
    moving: recordId.optional().describe("The record being moved, which does not count"),
  }),
  output: z.object({ hours: z.boolean(), far: z.boolean(), limit: LIMIT }),
  permission: "records:read",
  risk: "read",
  toolOnly: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    await assertShippedToolRun(ctx, "rooms.passes");
    const { object, client } = await openThing(ctx, input);
    const from = Math.floor(Date.parse(input.startsAt) / 1000);
    const seconds = Math.floor(Date.parse(input.endsAt) / 1000) - from;
    if (!(seconds > 0)) {
      throw new ValidationError("It must end after it starts", { field: "endsAt" });
    }
    return thingPasses(ctx, {
      object,
      thing: input.roomId,
      seconds,
      from,
      person: client,
      exclude: input.moving ?? null,
    });
  },
});

export const roomsOperations = [roomsWeek, roomsCheck, roomsFree, roomsPasses] as const;
