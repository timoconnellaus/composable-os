// Linked doors (stage 190, ADRs 2500 to 2504): doors that open by themselves for whoever may come in.
//
//   door.linked.list      staff                     the doors, where each is and who it opens for
//   door.linked.find      a person, settings:manage asks the lock company which doors there are
//   door.linked.update    a person, settings:manage where, for whom, and on or off
//   door.linked.events    staff                     what happened at them
//   door.linked.looked    a person on the staff     more than one came in for one entry: looked at
//   door.open             a person on the staff     opens one now
//   door.key.list         staff                     one person's cards, fobs and code
//   door.key.give         a person, people:cards    a card or a fob, at its price
//   door.key.stop         a person, people:cards    lost or handed back: it stops at once
//   me.door.open          a signed-in customer      opens a door they are at, when they may come in
//   me.door.code          a signed-in customer      their own code
//   door.list.changes, door.list.work, door.events.take   the host's own minute step (door/step.ts)
//
// Nothing here is open to an AI, MCP, an automation or pack code, and nothing waits for approval: a
// door opened after somebody approved it opens for nobody. No number of a card and no code is in an
// answer but its own person's, nor in an audit row, and nothing says where a phone was.
import { sql } from "kysely";
import { z } from "zod";
import { startAtDoor } from "../allowance/visits.ts";
import { type BookedNow, bookedBetween } from "../door/booked.ts";
import { changedSince, settingMark } from "../door/changed.ts";
import { doorKeys, queueDoorEvent, SAME_EVENT_MS, SHOWN_SECONDS } from "../door/code.ts";
import {
  cardLabel,
  cardNumber,
  holderOf,
  KEYS_MAX,
  keyHmac,
  newCode,
  queueHeld,
  queueStopKeys,
  queueTell,
  STOP_WHYS,
} from "../door/keys.ts";
import {
  type CompanyEvent,
  doorsLink,
  doorsTarget,
  type HostDoor,
  hostDoors,
  notReached,
  requireLink,
} from "../door/link.ts";
import { keysOf, listFacts, timesOf } from "../door/list.ts";
import { DOOR_REASONS, DOOR_STEPS, type DoorReason, mayComeIn, placeNow } from "../door/may.ts";
import { readingOnce } from "../door/read-once.ts";
import { loadDoor, planSources } from "../door/settings.ts";
import { queueVisit } from "../door/visits.ts";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import { guestVisitsNow } from "../guests/door.ts";
import { newId } from "../ids.ts";
import { homeOf } from "../locations/home.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { loadOrderCurrency } from "../orders/settings.ts";
import { addPendingCharge } from "../owing/charges.ts";
import { hearsOf } from "../person-stops/hears.ts";
import type { Hears } from "../person-stops/may.ts";
import { holdsPermission } from "../principals.ts";
import { jsonList } from "../records/common.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { titleOf } from "./record-defaults.ts";

/** A person's own press, done now or not at all: waiting for approval, it would open for nobody. */
const HUMAN_ONLY = { actors: ["human"] as const, mcp: { expose: false }, bookkeeping: true };
const doorId = z.string().min(1).max(64).describe("The door (drl_…)");
const personId = z.string().min(1).max(64).describe("The person (per_…)");
const DOOR_WHO = ["anyone", "plans", "booked", "people"] as const;

async function requireDoor(ctx: HandlerContext, id: string): Promise<HostDoor> {
  const [door] = await hostDoors(ctx.db, { ids: [id] });
  if (!door) throw new NotFoundError("door", id);
  return door;
}

/** A door that is on, at a location where doors are how people get in. */
async function requireOn(ctx: HandlerContext, id: string): Promise<HostDoor> {
  const door = await requireDoor(ctx, id);
  if (!door.live || (await loadDoor(ctx.db, door.row.location_id)).way !== "door") {
    throw new ConflictError("This door is not turned on.", { rule: "door_off" });
  }
  return door;
}

const customerId = (ctx: HandlerContext): string => {
  if (ctx.principal.kind !== "customer") {
    throw new ForbiddenError("This is for a signed-in customer");
  }
  return ctx.principal.personId;
};

/** For a door or a tablet: only whether it opens, never why somebody is on hold. */
const HEARS_NOTHING: Hears = { why: false };

/** What something at the door came to, for the time around it. */
const BEFORE_MS = 60 * 60_000;

async function cameFor(
  ctx: HandlerContext,
  person: string,
  door: HostDoor,
): Promise<{ record: { object: string; id: string } | null; booked: boolean }> {
  const until = new Date(Date.parse(ctx.now) + BEFORE_MS).toISOString();
  const booked = await bookedBetween(ctx, person, ctx.now, until, door.row.location_id);
  const here = (b: BookedNow) => b.thing !== null && b.thing.id === door.row.room_id;
  const found = booked.find(here) ?? (door.row.room_id ? undefined : booked[0]);
  return {
    record: found ? { object: found.object.name, id: found.id } : null,
    booked: booked.length > 0,
  };
}

/**
 * Someone came in through a door: a visit, and as at the tablet, the start of a pass whose days begin
 * at the first one, when they had nothing booked.
 */
async function queueCameIn(
  ctx: HandlerContext,
  person: string,
  door: HostDoor,
  starts = true,
): Promise<void> {
  const { record, booked } = await cameFor(ctx, person, door);
  queueVisit(ctx, {
    personId: person,
    location: door.row.location_id,
    at: ctx.now,
    how: "door",
    record,
  });
  if (!starts || booked) return;
  // Somebody a member brings uses nothing of their own.
  const { location_id: location } = door.row;
  if ((await guestVisitsNow(ctx, person, location, ctx.now)).length) return;
  await startAtDoor(ctx, person);
}

const judge = async (ctx: HandlerContext, person: string, door: HostDoor, why: Hears) =>
  (
    await mayComeIn(ctx, person, await placeNow(ctx, door.row.location_id), {
      asked: "code",
      self: true,
      why,
      ...(door.for ? { door: door.for } : {}),
    })
  ).reason;

// --- Setting them up -----------------------------------------------------------------------------

/** What a door can lead to: what someone books and has to themselves, or a place in. */
const roomObjects = () => {
  const names = new Set(
    listObjects().flatMap((o) => (o.personRules && o.occupies ? [o.occupies.thingObject] : [])),
  );
  return [...names].flatMap((name) => getObject(name) ?? []);
};

const namedOut = z.object({ object: z.string(), id: z.string(), name: z.string() });

export const doorLinkedList = defineOperation({
  name: "door.linked.list",
  description:
    "The doors that open by themselves: where each is, the room it leads to, who it opens for, " +
    "whether it is on, and since when it can't be reached. company null: no lock company is " +
    "connected. rooms is what a door can lead to. Read-only.",
  input: z.object({ location: z.string().min(1).max(64).optional() }),
  output: z.object({
    company: z.string().nullable().describe("The connection to the lock company"),
    doors: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        location: z.object({ id: z.string(), name: z.string(), timezone: z.string() }),
        room: namedOut.nullable(),
        who: z.enum(DOOR_WHO),
        named: z.array(namedOut).describe("The plans or the people it is for"),
        live: z.boolean(),
        opens: z.boolean().describe("On, and doors are how people get in at its location"),
        tablet: z.boolean().describe("A code held up to the check-in tablet opens it"),
        position: z.object({ lat: z.number(), lng: z.number() }).nullable(),
        nearMetres: z.number(),
        exitChecked: z.object({ at: z.string(), by: z.string().nullable() }).nullable(),
        unreachedSince: z.string().nullable(),
      }),
    ),
    rooms: z.array(namedOut),
  }),
  permission: "records:read",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    const target = await doorsTarget(ctx.db);
    const all = target ? await hostDoors(ctx.db, { connection: target.connectionId }) : [];
    const doors = all.filter((d) => !input.location || d.row.location_id === input.location);
    const places = new Map(
      (await ctx.db.selectFrom("core_location").select(["id", "name", "timezone"]).execute()).map(
        (l) => [l.id, l],
      ),
    );
    const users = new Map(
      (
        await ctx.db
          .selectFrom("core_user")
          .select(["id", "name"])
          .where("id", "in", jsonList(doors.flatMap((d) => d.row.exit_by ?? [])))
          .execute()
      ).map((u) => [u.id, u.name]),
    );
    const out = [];
    for (const { row, live, tablet, named } of doors) {
      const location = places.get(row.location_id);
      if (!location) continue;
      const way = (await loadDoor(ctx.db, row.location_id)).way;
      const names = await Promise.all(
        named.map(async (key) => {
          const split = key.indexOf(":");
          const [object, id] = [key.slice(0, split), key.slice(split + 1)];
          const name = await titleOf(ctx, object, id);
          return name === null ? [] : [{ object, id, name }];
        }),
      );
      const room =
        row.room_object && row.room_id
          ? {
              object: row.room_object,
              id: row.room_id,
              name: (await titleOf(ctx, row.room_object, row.room_id)) ?? "",
            }
          : null;
      out.push({
        id: row.id,
        name: row.name,
        location,
        room,
        who: row.who,
        named: names.flat(),
        live,
        opens: live && way === "door",
        tablet,
        position:
          row.lat !== null && row.lng !== null
            ? { lat: Number(row.lat), lng: Number(row.lng) }
            : null,
        nearMetres: Number(row.near_metres),
        exitChecked: row.exit_at
          ? { at: row.exit_at, by: users.get(row.exit_by ?? "") ?? null }
          : null,
        unreachedSince: live ? row.unreached_since : null,
      });
    }
    const rooms: z.infer<typeof namedOut>[] = [];
    for (const object of roomObjects()) {
      if (!object.titleField) continue;
      const page = await ctx.records.list(object.name, {
        sort: { field: object.titleField, direction: "asc" },
        limit: 200,
      });
      for (const record of page.items) {
        const name = String(record.values[object.titleField] ?? "");
        rooms.push({ object: object.name, id: record.id, name });
      }
    }
    return { company: target?.connectionId ?? null, doors: out, rooms };
  },
});

export const doorLinkedFind = defineOperation({
  name: "door.linked.find",
  description:
    "Ask the connected lock company which doors there are, and add the ones not listed yet, turned " +
    "off. A door that is only a way out is named and never added: nobody is given entry to it. " +
    "Only a person can do this.",
  input: z.object({}),
  output: z.object({
    company: z.string(),
    added: z.array(z.string()),
    waysOut: z.array(z.string()),
  }),
  permission: "settings:manage",
  risk: "write",
  ...HUMAN_ONLY,
  async handler(_input, ctx) {
    const { target, link } = await requireLink(ctx);
    const state = await link.doors().catch(() => {
      throw notReached();
    });
    const known = await hostDoors(ctx.db, { connection: target.connectionId });
    const main = await ctx.db
      .selectFrom("core_location")
      .select("id")
      .orderBy("main", "desc")
      .orderBy("id")
      .limit(1)
      .executeTakeFirstOrThrow();
    const added: string[] = [];
    for (const door of state.doors) {
      if (door.out || known.some((k) => k.row.provider_door === door.id)) continue;
      const id = newId("linkedDoor");
      const name = door.name.trim().slice(0, 100) || "Door";
      ctx.write(
        ctx.db.insertInto("core_linked_door").values({
          id,
          connection_id: target.connectionId,
          provider_door: door.id,
          name,
          location_id: main.id,
          room_object: null,
          room_id: null,
          exit_by: null,
          exit_at: null,
          lat: null,
          lng: null,
          unreached_since: null,
          told_at: null,
          created_at: ctx.now,
          updated_at: ctx.now,
          updated_by: ctx.user.id,
        }),
      );
      added.push(name);
    }
    return {
      company: state.company,
      added,
      waysOut: state.doors.filter((d) => d.out).map((d) => d.name),
    };
  },
});

export const doorLinkedUpdate = defineOperation({
  name: "door.linked.update",
  description:
    "Change one door: its name, where it is, the room it leads to, who it opens for (anyone who may " +
    "come in; some plans; people booked in its room; people staff add), how near a phone must be, and " +
    "whether it is on. Turning it on needs exitChecked: a person has checked that people can always " +
    "get out of it. Only a person can do this.",
  input: z.object({
    id: doorId,
    name: z.string().trim().min(1).max(100).optional(),
    location: z.string().min(1).max(64).optional(),
    who: z.enum(DOOR_WHO).optional(),
    room: z
      .object({ object: z.string().max(81), id: z.string().max(64) })
      .nullable()
      .optional(),
    named: z
      .array(z.object({ object: z.string().max(81), id: z.string().max(64) }))
      .max(200)
      .optional()
      .describe("The plans or the people it is for, every one of them"),
    position: z
      .object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
      .nullable()
      .optional()
      .describe("Where the door is. With none, the app doesn't offer to open it"),
    nearMetres: z.number().int().min(20).max(1000).optional(),
    tablet: z.boolean().optional(),
    live: z.boolean().optional(),
    exitChecked: z.literal(true).optional().describe("People can always get out, checked now"),
  }),
  output: z.object({ ok: z.literal(true) }),
  permission: "settings:manage",
  risk: "write",
  ...HUMAN_ONLY,
  async handler(input, ctx) {
    const { row, live, tablet, named } = await requireDoor(ctx, input.id);
    const refuse = (message: string, field: string, rule: string) =>
      new ValidationError(message, { field, rule });
    const location = input.location ?? row.location_id;
    if (location !== row.location_id) {
      const place = await ctx.db
        .selectFrom("core_location")
        .select("id")
        .where("id", "=", location)
        .where("state", "=", "open")
        .executeTakeFirst();
      if (!place) throw new NotFoundError("location", location);
    }
    const had = row.room_object ? { object: row.room_object, id: row.room_id ?? "" } : null;
    const room = input.room === undefined ? had : input.room;
    if (input.room) {
      const known = roomObjects().some((o) => o.name === input.room?.object);
      if (!known || (await titleOf(ctx, input.room.object, input.room.id)) === null) {
        throw new NotFoundError(input.room.object, input.room.id);
      }
    }
    const who = input.who ?? row.who;
    if (who === "booked" && !room) {
      throw refuse("Choose the room this door leads to.", "room", "door_room");
    }
    const list = input.named
      ? [...new Map(input.named.map((n) => [`${n.object}:${n.id}`, n])).values()]
      : who === row.who
        ? named.map((key) => ({
            object: key.slice(0, key.indexOf(":")),
            id: key.slice(key.indexOf(":") + 1),
          }))
        : [];
    const allowed = who === "people" ? ["person"] : planSources().map((s) => s.plan.name);
    if (who === "plans" || who === "people") {
      if (!list.length) {
        throw refuse(
          who === "plans" ? "Choose at least one plan." : "Add at least one person.",
          "named",
          "door_nobody",
        );
      }
      for (const one of list) {
        const name = allowed.includes(one.object) ? await titleOf(ctx, one.object, one.id) : null;
        if (name === null) throw new NotFoundError(one.object, one.id);
      }
    }
    const on = input.live ?? live;
    if (on && !row.exit_at && !input.exitChecked) {
      throw refuse(
        "Check that people can always get out of this door, then turn it on.",
        "exitChecked",
        "exit_not_checked",
      );
    }
    if (on && !live) {
      const { link } = await requireLink(ctx);
      const state = await link.doors().catch(() => {
        throw notReached();
      });
      if (state.doors.find((d) => d.id === row.provider_door)?.out) {
        throw refuse(
          "This door is only a way out, so it can't be turned on. People can always leave by it.",
          "live",
          "way_out",
        );
      }
    }
    const position = input.position === undefined ? { lat: row.lat, lng: row.lng } : input.position;
    const values = {
      name: input.name ?? row.name,
      location_id: location,
      room_object: room?.object ?? null,
      room_id: room?.id ?? null,
      who,
      lat: position?.lat ?? null,
      lng: position?.lng ?? null,
      near_metres: input.nearMetres ?? Number(row.near_metres),
      tablet: (input.tablet ?? tablet) ? 1 : 0,
      live: on ? 1 : 0,
      ...(input.exitChecked ? { exit_by: ctx.user.id, exit_at: ctx.now } : {}),
      ...(on === live ? {} : { unreached_since: null, told_at: null }),
      updated_at: ctx.now,
      updated_by: ctx.user.id,
    };
    ctx.write(
      ctx.db.updateTable("core_linked_door").set(values).where("id", "=", row.id),
      ctx.db.deleteFrom("core_linked_door_who").where("door_id", "=", row.id),
    );
    if (who === "plans" || who === "people") {
      ctx.write(
        ctx.db
          .insertInto("core_linked_door_who")
          .values(list.map((n) => ({ door_id: row.id, object_type: n.object, record_id: n.id }))),
      );
    }
    ctx.recordChange({
      object: "location",
      id: location,
      action: "update",
      before: { door: row.name, on: live, for: row.who, room: had?.id ?? null },
      after: { door: values.name, on, for: who, room: room?.id ?? null },
    });
    return { ok: true as const };
  },
});

// --- What happened -------------------------------------------------------------------------------

const HOWS = ["app", "card", "code", "tablet", "staff", "unknown"] as const;

export const doorLinkedEvents = defineOperation({
  name: "door.linked.events",
  description:
    "What happened at the doors that open by themselves, newest first, for up to 90 days: who came " +
    "in and how, and who was refused. several: only entries where more than one person came in and " +
    "nobody has looked yet. Never a card's number or a code. Read-only.",
  input: z.object({
    door: doorId.optional(),
    personId: personId.optional(),
    several: z.boolean().default(false),
    limit: z.number().int().min(1).max(200).default(50),
  }),
  output: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        door: z.object({ id: z.string(), name: z.string(), timezone: z.string() }),
        what: z.enum(["opened", "refused"]),
        person: z.object({ id: z.string(), name: z.string() }).nullable(),
        how: z.enum(HOWS),
        by: z.string().nullable().describe("Who on the staff opened it"),
        reason: z.string().nullable().describe("The code of what stopped them"),
        people: z.number().nullable().describe("How many the door counted"),
        at: z.string(),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    let query = ctx.db
      .selectFrom("core_linked_door_event as e")
      .innerJoin("core_linked_door as d", "d.id", "e.door_id")
      .innerJoin("core_location as l", "l.id", "d.location_id")
      .leftJoin(visibleSource(ctx, "person", "p"), "p.id", "e.person_id")
      .leftJoin("core_user as u", "u.id", "e.by_user")
      .select(["e.id", "e.what", "e.how", "e.reason", "e.people", "e.at", "e.door_id"])
      .select(["d.name as door", "l.timezone", "p.id as person", "p.display_name", "u.name as by"]);
    if (input.door) query = query.where("e.door_id", "=", input.door);
    if (input.personId) query = query.where("e.person_id", "=", input.personId);
    if (input.several) query = query.where("e.people", ">", 1).where("e.looked_at", "is", null);
    const rows = await query
      .orderBy("e.at", "desc")
      .orderBy("e.id", "desc")
      .limit(input.limit)
      .execute();
    return {
      items: rows.map((row) => ({
        id: row.id,
        door: { id: row.door_id, name: row.door, timezone: row.timezone },
        what: row.what,
        person: row.person ? { id: row.person, name: row.display_name ?? "" } : null,
        how: row.how,
        by: row.by ?? null,
        reason: row.reason,
        people: row.people === null ? null : Number(row.people),
        at: row.at,
      })),
    };
  },
});

export const doorLinkedLooked = defineOperation({
  name: "door.linked.looked",
  description:
    "Say that a person has looked at an entry where more than one person came in. It leaves Today. " +
    "Nobody is warned by it.",
  input: z.object({ id: z.string().min(1).max(64).describe("The entry (dle_…)") }),
  output: z.object({ ok: z.literal(true) }),
  permission: "records:write",
  risk: "write",
  ...HUMAN_ONLY,
  async handler(input, ctx) {
    const row = await ctx.db
      .selectFrom("core_linked_door_event")
      .select(["id", "looked_at"])
      .where("id", "=", input.id)
      .executeTakeFirst();
    if (!row) throw new NotFoundError("entry", input.id);
    if (!row.looked_at) {
      ctx.write(
        ctx.db
          .updateTable("core_linked_door_event")
          .set({ looked_at: ctx.now, looked_by: ctx.user.id })
          .where("id", "=", row.id),
      );
    }
    return { ok: true as const };
  },
});

function queueLinkedEvent(
  ctx: HandlerContext,
  event: {
    id?: string;
    door: string;
    providerEvent?: string | null;
    what: "opened" | "refused";
    person: string | null;
    key?: string | null;
    how: (typeof HOWS)[number];
    byUser?: string | null;
    reason?: string | null;
    people?: number | null;
  },
): void {
  ctx.write(
    ctx.db
      .insertInto("core_linked_door_event")
      .values({
        id: event.id ?? newId("linkedDoorEvent"),
        door_id: event.door,
        provider_event: event.providerEvent ?? null,
        what: event.what,
        person_id: event.person,
        key_id: event.key ?? null,
        how: event.how,
        by_user: event.byUser ?? null,
        reason: event.reason ?? null,
        people: event.people ?? null,
        at: ctx.now,
        looked_at: null,
        looked_by: null,
      })
      .onConflict((oc) => oc.columns(["door_id", "provider_event"]).doNothing()),
  );
}

/** Opens a door for someone at it. Its own id for that comes back with what the door says. */
async function openNow(ctx: HandlerContext, door: HostDoor): Promise<string> {
  const ref = newId("linkedDoorEvent");
  const target = await doorsTarget(ctx.db);
  if (target?.connectionId !== door.row.connection_id) throw notReached();
  try {
    await doorsLink(ctx.integrations, target).open({ door: door.row.provider_door, ref });
  } catch (error) {
    console.warn(`doors: not opened: ${error instanceof Error ? error.message : error}`);
    throw notReached();
  }
  return ref;
}

export const doorOpen = defineOperation({
  name: "door.open",
  description:
    "Open a door now, for whoever is at it. Kept with who opened it, and no visit. Only a person on " +
    "the staff can do this: never an AI, an automation or code.",
  input: z.object({ id: doorId }),
  output: z.object({ at: z.string() }),
  permission: "records:write",
  risk: "write",
  ...HUMAN_ONLY,
  async handler(input, ctx) {
    const door = await requireOn(ctx, input.id);
    const id = await openNow(ctx, door);
    queueLinkedEvent(ctx, {
      id,
      door: door.row.id,
      what: "opened",
      person: null,
      how: "staff",
      byUser: ctx.user.id,
    });
    return { at: ctx.now };
  },
});

// --- Cards, fobs and codes -----------------------------------------------------------------------

/**
 * Where a person's card or code is settled: their home, or the first location where one opens doors
 * when it doesn't at home. What it opens is worked out for each door, whatever this says.
 */
async function keySettings(ctx: HandlerContext, person: string, by: "byCard" | "byCode") {
  const home = (await homeOf(ctx.db, person)) ?? "";
  const own = { location: home, door: await loadDoor(ctx.db, home) };
  if (own.door.way === "door" && own.door[by]) return own;
  const others = await ctx.db
    .selectFrom("core_door as d")
    .innerJoin("core_location as l", "l.id", "d.location_id")
    .select("l.id")
    .where("d.linked", "=", 1)
    .where("l.state", "=", "open")
    .where("l.id", "<>", home)
    .orderBy("l.main", "desc")
    .orderBy("l.id")
    .execute();
  for (const { id } of others) {
    const door = await loadDoor(ctx.db, id);
    if (door[by]) return { location: id, door };
  }
  return own;
}

const cardsGiven = async (ctx: HandlerContext, person: string) =>
  Number(
    (
      await ctx.db
        .selectFrom("core_door_key")
        .select((eb) => eb.fn.countAll<number>().as("n"))
        .where("person_id", "=", person)
        .where("kind", "=", "card")
        .executeTakeFirst()
    )?.n ?? 0,
  );

async function requirePerson(ctx: HandlerContext, id: string): Promise<void> {
  const row = await ctx.db
    .selectFrom(visibleSource(ctx, "person"))
    .select("id")
    .where("id", "=", id)
    .executeTakeFirst();
  if (!row) throw new NotFoundError("person", id);
}

const keyOut = z.object({
  id: z.string(),
  kind: z.enum(["card", "code"]),
  label: z.string().nullable().describe("The last letters of a card's number; null for a code"),
  givenAt: z.string(),
  givenBy: z.string().nullable(),
  missing: z
    .boolean()
    .describe(
      "The lock company's connection has no number for it: it opens nothing until given again",
    ),
  stoppedAt: z.string().nullable(),
  stoppedWhy: z.enum(["lost", "returned", "replaced", "stopped"]).nullable(),
});

export const doorKeyList = defineOperation({
  name: "door.key.list",
  description:
    "One person's cards, fobs and code for the doors that open by themselves, and what the next " +
    "card would cost. Never a number or a code. Read-only.",
  input: z.object({ personId }),
  output: z.object({
    cards: z.boolean().describe("Cards and fobs open doors here"),
    codes: z.boolean().describe("People have codes of their own here"),
    manages: z.boolean().describe("You may give and stop them (people:cards)"),
    price: z.object({ amount: z.number(), currency: z.string() }).nullable(),
    items: z.array(keyOut),
  }),
  permission: "records:read",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    await requirePerson(ctx, input.personId);
    const [{ door }, { door: codes }, given, currency, rows, target] = await Promise.all([
      keySettings(ctx, input.personId, "byCard"),
      keySettings(ctx, input.personId, "byCode"),
      cardsGiven(ctx, input.personId),
      loadOrderCurrency(ctx.db),
      ctx.db
        .selectFrom("core_door_key as k")
        .leftJoin("core_user as u", "u.id", "k.given_by")
        .select(["k.id", "k.kind", "k.label", "k.given_at", "k.stopped_at", "k.stopped_why"])
        .select(["k.missing_at", "u.name as by"])
        .where("k.person_id", "=", input.personId)
        .orderBy(sql`k.stopped_at IS NOT NULL`)
        .orderBy("k.given_at", "desc")
        .limit(50)
        .execute(),
      doorsTarget(ctx.db),
    ]);
    const amount = given ? door.nextKeyPrice : door.firstKeyPrice;
    return {
      cards: target !== null && door.way === "door" && door.byCard,
      codes: target !== null && codes.way === "door" && codes.byCode,
      manages: holdsPermission(ctx.user, ctx.permissionGrants, "people:cards"),
      price: currency ? { amount, currency } : null,
      items: rows.map((row) => ({
        id: row.id,
        kind: row.kind,
        label: row.label,
        givenAt: row.given_at,
        givenBy: row.by ?? null,
        missing: row.missing_at !== null && row.stopped_at === null,
        stoppedAt: row.stopped_at,
        stoppedWhy: row.stopped_why,
      })),
    };
  },
});

export const doorKeyGive = defineOperation({
  name: "door.key.give",
  description:
    "Give a person a card or a fob by its number. It opens what they may open, within a minute. Its " +
    "price (the first, or the next) goes on their next payment unless charge is false. stops: an " +
    "older card of theirs that stops now. The number is kept by the connection to the lock company " +
    "only. Only a person can do this.",
  input: z.object({
    personId,
    number: z.string().trim().min(1).max(100).describe("As it is read or printed on the card"),
    charge: z.boolean().default(true),
    stops: z.array(z.string().min(1).max(64)).max(KEYS_MAX).default([]),
  }),
  output: z.object({ id: z.string(), label: z.string(), charged: z.number() }),
  permission: "people:cards",
  risk: "write",
  redact: ["number"],
  ...HUMAN_ONLY,
  async handler(input, ctx) {
    await requirePerson(ctx, input.personId);
    const { door } = await keySettings(ctx, input.personId, "byCard");
    if (door.way !== "door" || !door.byCard) {
      throw new ConflictError("Turn on cards and fobs first, in Settings, Getting in.", {
        rule: "cards_off",
      });
    }
    const { link } = await requireLink(ctx);
    const number = cardNumber(input.number);
    const hmac = await keyHmac(ctx, number);
    const holder = await holderOf(ctx.db, hmac);
    if (holder) {
      throw new ConflictError(
        holder.person_id === input.personId
          ? "They have this card already."
          : "Someone else has this card. Stop theirs first.",
        { rule: "card_taken", field: "number" },
      );
    }
    const live = (await keysOf(ctx, input.personId)).filter((k) => k.kind === "card");
    const stops = live.filter((k) => input.stops.includes(k.id));
    if (live.length - stops.length >= KEYS_MAX) {
      throw new ConflictError("They have too many cards. Stop an old one first.", {
        rule: "too_many_cards",
      });
    }
    const id = newId("doorKey");
    const label = cardLabel(number);
    const price = (await cardsGiven(ctx, input.personId)) ? door.nextKeyPrice : door.firstKeyPrice;
    const charge =
      input.charge && price > 0
        ? await addPendingCharge(ctx, {
            personId: input.personId,
            amount: price,
            title: `Card or fob ${label}`,
          })
        : null;
    await link.keepKey({ id, kind: "card", value: number }).catch(() => {
      throw notReached();
    });
    ctx.write(
      ctx.db.insertInto("core_door_key").values({
        id,
        person_id: input.personId,
        kind: "card",
        label,
        value_hmac: hmac,
        value_enc: null,
        given_by: ctx.user.id,
        given_at: ctx.now,
        charge_id: charge?.id ?? null,
        stopped_at: null,
        stopped_by: null,
        stopped_why: null,
      }),
    );
    queueStopKeys(
      ctx,
      stops.map((k) => k.id),
      "replaced",
      ctx.user.id,
    );
    queueTell(ctx, [input.personId]);
    queueHeld(ctx, input.personId, id);
    ctx.recordChange({
      object: "person",
      id: input.personId,
      action: "update",
      before: null,
      after: { doorCard: label },
    });
    for (const key of stops) {
      await link.dropKey({ id: key.id }).catch((error: unknown) => {
        console.warn(
          `doors: a key is dropped later: ${error instanceof Error ? error.message : error}`,
        );
      });
    }
    return { id, label, charged: charge?.amount ?? 0 };
  },
});

export const doorKeyStop = defineOperation({
  name: "door.key.stop",
  description:
    "Stop a person's card, fob or code: lost, handed back, or stopped. Every door the lock company " +
    "can reach stops taking it at once; reached false: it can't be reached, and is told as soon as " +
    "it can. Only a person can do this.",
  input: z.object({
    id: z.string().min(1).max(64).describe("The card, fob or code (drk_…)"),
    why: z.enum(STOP_WHYS),
  }),
  output: z.object({ reached: z.boolean() }),
  permission: "people:cards",
  risk: "write",
  ...HUMAN_ONLY,
  async handler(input, ctx) {
    const row = await ctx.db
      .selectFrom("core_door_key")
      .select(["id", "person_id", "label", "stopped_at"])
      .where("id", "=", input.id)
      .executeTakeFirst();
    if (!row) throw new NotFoundError("card", input.id);
    if (!row.stopped_at) {
      queueStopKeys(ctx, [row.id], input.why, ctx.user.id);
      queueTell(ctx, [row.person_id]);
      ctx.recordChange({
        object: "person",
        id: row.person_id,
        action: "update",
        before: { doorCard: row.label ?? "code" },
        after: { doorCard: input.why },
      });
    }
    return { reached: await stopAtDoors(ctx, row.id) };
  },
});

/** Drops a key at the lock company now, and says whether every door that is on has heard. */
async function stopAtDoors(ctx: HandlerContext, id: string): Promise<boolean> {
  const target = await doorsTarget(ctx.db);
  if (!target) return false;
  const link = doorsLink(ctx.integrations, target);
  try {
    await link.dropKey({ id });
    const on = (await hostDoors(ctx.db, { connection: target.connectionId })).filter((d) => d.live);
    const { doors } = await link.doors();
    return on.every((d) => doors.find((c) => c.id === d.row.provider_door)?.reached);
  } catch (error) {
    console.warn(
      `doors: a key is dropped later: ${error instanceof Error ? error.message : error}`,
    );
    return false;
  }
}

// --- The member's own phone ----------------------------------------------------------------------

const myReason = z.object({
  code: z.enum(DOOR_REASONS),
  words: z.string(),
  step: z.enum(DOOR_STEPS),
  from: z.string().nullable(),
  documentIds: z.array(z.string()),
});
const mine = (reason: DoorReason) => ({
  code: reason.code,
  words: reason.words,
  step: reason.step,
  from: reason.from,
  documentIds: reason.documentIds ?? [],
});

/** Metres between two places on the ground. */
export function metresBetween(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const half = (x: number) => Math.sin(rad(x) / 2) ** 2;
  const h = half(b.lat - a.lat) + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * half(b.lng - a.lng);
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Pressed again within a few minutes for the same answer: it is on record already. */
async function refusedLately(ctx: HandlerContext, door: string, person: string, reason: string) {
  const last = await ctx.db
    .selectFrom("core_linked_door_event")
    .select(["what", "how", "reason"])
    .where("person_id", "=", person)
    .where("door_id", "=", door)
    .where("at", ">", new Date(Date.parse(ctx.now) - SAME_EVENT_MS).toISOString())
    .orderBy("at", "desc")
    .orderBy("id", "desc")
    .limit(1)
    .executeTakeFirst();
  return last?.what === "refused" && last.how === "app" && last.reason === reason;
}

/** A phone that is not sure where it is gets this much more room, and no more. */
const UNSURE_METRES = 50;

export const meDoorOpen = defineOperation({
  name: "me.door.open",
  description:
    "Open a door you, a signed-in customer, are at. Judged as you press: result is open, no (with " +
    "the reason, as me.getIn gives it) or far (move closer to the door). at is where the phone is: " +
    "used for this one answer and kept nowhere. An entry is a visit.",
  input: z.object({
    door: doorId,
    at: z.object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
      accuracy: z.number().min(0).max(100_000).describe("Metres, as the phone says"),
    }),
  }),
  output: z.object({
    result: z.enum(["open", "no", "far"]),
    reason: myReason.nullable(),
  }),
  permission: "records:read",
  risk: "write",
  audiences: ["customer"],
  hostInternal: true,
  mcp: { expose: false },
  redact: ["at"],
  auditSummary: (output) => ({ result: output.result, reason: output.reason?.code ?? null }),
  async handler(input, ctx) {
    const me = customerId(ctx);
    const door = await requireOn(ctx, input.door);
    const { row } = door;
    const { byApp } = await loadDoor(ctx.db, row.location_id);
    if (!byApp || row.lat === null || row.lng === null) {
      throw new ConflictError("This door does not open from the app.", { rule: "door_not_app" });
    }
    // Who may come in is asked first: somebody who may not is not told how near they are.
    const reason = await judge(ctx, me, door, await hearsOf(ctx, me));
    if (reason) {
      await queueDoorEvent(ctx, {
        location: row.location_id,
        personId: me,
        what: "stopped",
        reason: reason.code,
      });
      if (!(await refusedLately(ctx, row.id, me, reason.code))) {
        queueLinkedEvent(ctx, {
          door: row.id,
          what: "refused",
          person: me,
          how: "app",
          reason: reason.code,
        });
      }
      return { result: "no" as const, reason: mine(reason) };
    }
    const away = metresBetween(input.at, { lat: Number(row.lat), lng: Number(row.lng) });
    if (away > Number(row.near_metres) + Math.min(input.at.accuracy, UNSURE_METRES)) {
      return { result: "far" as const, reason: null };
    }
    const id = await openNow(ctx, door);
    queueLinkedEvent(ctx, { id, door: row.id, what: "opened", person: me, how: "app" });
    await queueCameIn(ctx, me, door);
    return { result: "open" as const, reason: null };
  },
});

export const meDoorCode = defineOperation({
  name: "me.door.code",
  description:
    "Your own code for the doors, as a signed-in customer who may come in; otherwise the reason why " +
    "not. Made the first time it is asked for (fresh: the doors know it within a minute). Show it " +
    "for showFor seconds and ask again. another stops the one you have and makes a new one.",
  input: z.object({
    location: z.string().min(1).max(64).optional(),
    another: z.boolean().default(false),
  }),
  output: z.object({
    code: z.string().nullable(),
    fresh: z.boolean(),
    showFor: z.number().nullable(),
    reason: myReason.nullable(),
  }),
  permission: "records:read",
  risk: "write",
  audiences: ["customer"],
  hostInternal: true,
  mcp: { expose: false },
  redactResult: ["code"],
  auditSummary: (output) => ({ shown: output.code !== null, fresh: output.fresh }),
  async handler(input, ctx) {
    const me = customerId(ctx);
    const { location, door } = input.location
      ? { location: input.location, door: await loadDoor(ctx.db, input.location) }
      : await keySettings(ctx, me, "byCode");
    if (door.way !== "door" || !door.byCode) {
      throw new ConflictError("There are no codes of your own here.", { rule: "codes_off" });
    }
    const { reason } = await mayComeIn(ctx, me, await placeNow(ctx, location), {
      asked: "code",
      self: true,
      why: await hearsOf(ctx, me),
    });
    if (reason) return { code: null, fresh: false, showFor: null, reason: mine(reason) };
    const had = await ctx.db
      .selectFrom("core_door_key")
      .select(["id", "value_enc", "given_at", "missing_at"])
      .where("person_id", "=", me)
      .where("kind", "=", "code")
      .where("stopped_at", "is", null)
      .executeTakeFirst();
    // One the doors have no number for opens nothing: they get another.
    if (had?.value_enc && !had.missing_at && !input.another) {
      const code = new TextDecoder().decode(await doorKeys(ctx).decrypt(had.value_enc));
      const fresh = Date.parse(ctx.now) - Date.parse(had.given_at) < 60_000;
      return { code, fresh, showFor: SHOWN_SECONDS, reason: null };
    }
    const { link } = await requireLink(ctx);
    const id = newId("doorKey");
    const { code, hmac } = await newCode(ctx);
    await link.keepKey({ id, kind: "code", value: code }).catch(() => {
      throw notReached();
    });
    if (had) queueStopKeys(ctx, [had.id], "replaced", null);
    ctx.write(
      ctx.db.insertInto("core_door_key").values({
        id,
        person_id: me,
        kind: "code",
        label: null,
        value_hmac: hmac,
        value_enc: await doorKeys(ctx).encrypt(new TextEncoder().encode(code)),
        given_by: null,
        given_at: ctx.now,
        charge_id: null,
        stopped_at: null,
        stopped_by: null,
        stopped_why: null,
      }),
    );
    queueTell(ctx, [me]);
    queueHeld(ctx, me, id);
    if (had) await link.dropKey({ id: had.id }).catch(() => undefined);
    return { code, fresh: true, showFor: SHOWN_SECONDS, reason: null };
  },
});

/** The live doors at a location that this person could open from the app, and what stops them. */
export async function myDoors(
  ctx: HandlerContext,
  me: string,
  location: string,
): Promise<{ id: string; name: string; reason: DoorReason | null }[]> {
  const target = await doorsTarget(ctx.db);
  if (!target) return [];
  const doors = (await hostDoors(ctx.db, { connection: target.connectionId })).filter(
    (d) => d.live && d.row.location_id === location && d.row.lat !== null,
  );
  const why = await hearsOf(ctx, me);
  const out = [];
  for (const door of doors) {
    out.push({ id: door.row.id, name: door.row.name, reason: await judge(ctx, me, door, why) });
  }
  return out;
}

/** What a member reads of their own cards: whether one was stopped lately, so they know why. */
export async function myStoppedCards(ctx: HandlerContext, me: string) {
  const since = new Date(Date.parse(ctx.now) - 30 * 86_400_000).toISOString();
  const rows = await ctx.db
    .selectFrom("core_door_key")
    .select(["label", "stopped_at"])
    .where("person_id", "=", me)
    .where("kind", "=", "card")
    .where("stopped_at", ">", since)
    .orderBy("stopped_at", "desc")
    .limit(5)
    .execute();
  return rows.map((r) => ({ label: r.label ?? "", at: String(r.stopped_at) }));
}

/** Holding up a code at the check-in tablet opens the doors marked for it. */
export async function openFromTablet(
  ctx: HandlerContext,
  person: string,
  location: string,
): Promise<"open" | "closed" | null> {
  if ((await loadDoor(ctx.db, location)).way !== "door") return null;
  const target = await doorsTarget(ctx.db);
  if (!target) return null;
  const doors = (await hostDoors(ctx.db, { connection: target.connectionId })).filter(
    (d) => d.live && d.tablet && d.row.location_id === location,
  );
  if (!doors.length) return null;
  let opened = false;
  for (const door of doors) {
    if (await judge(ctx, person, door, HEARS_NOTHING)) continue;
    try {
      const id = await openNow(ctx, door);
      queueLinkedEvent(ctx, { id, door: door.row.id, what: "opened", person, how: "tablet" });
      opened = true;
    } catch {
      // Logged. They are checked in, and the tablet sends them to the desk for the door.
    }
  }
  return opened ? "open" : "closed";
}

// --- The host's own step -------------------------------------------------------------------------

function assertSystem(ctx: HandlerContext): void {
  if (ctx.origin.surface !== "system") {
    throw new ForbiddenError(
      `${ctx.operation} is the host's own step: only the platform calls it`,
      {
        rule: "door",
        reason: "host_only",
      },
    );
  }
}

const HOST_STEP = {
  actors: ["automation"] as const,
  hostStep: true,
  mcp: { expose: false },
};

const linkedNow = async (ctx: HandlerContext) => {
  const target = await doorsTarget(ctx.db);
  return target ? hostDoors(ctx.db, { connection: target.connectionId }) : [];
};

export const doorListChanges = defineOperation({
  name: "door.list.changes",
  description:
    "Platform use only (the minute cron, as the host): whose way in may have changed since a moment, " +
    "of the people the doors know, and a mark of everything that decides for all of them.",
  input: z.object({ since: z.string().nullable() }),
  output: z.object({ mark: z.string(), everybody: z.boolean(), people: z.array(z.string()) }),
  permission: "records:read",
  risk: "read",
  ...HOST_STEP,
  async handler(input, ctx) {
    assertSystem(ctx);
    const doors = await linkedNow(ctx);
    const mark = await settingMark(ctx, await listFacts(ctx, doors), doors);
    return { mark, ...(await changedSince(ctx, input.since)) };
  },
});

const keyRef = z.object({ id: z.string(), kind: z.enum(["card", "code"]) });

export const doorListWork = defineOperation({
  name: "door.list.work",
  description:
    "Platform use only (the minute cron, as the host): for some people, when each door opens for " +
    "them in the next three days and with which of their keys.",
  input: z.object({ people: z.array(z.string()).max(50) }),
  output: z.object({
    entries: z.array(
      z.object({
        person: z.string(),
        keys: z.array(keyRef),
        doors: z.array(
          z.object({
            door: z.string(),
            kinds: z.array(z.enum(["card", "code"])),
            times: z.array(z.object({ from: z.string(), until: z.string() })),
          }),
        ),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  ...HOST_STEP,
  async handler(input, call) {
    assertSystem(call);
    const ctx = readingOnce(call);
    const facts = await listFacts(ctx, await linkedNow(ctx));
    const entries = [];
    for (const person of input.people) {
      const keys = await keysOf(ctx, person);
      // With no card and no code nothing is worked out: the app asks as it is pressed.
      entries.push({ person, keys, doors: keys.length ? await timesOf(ctx, person, facts) : [] });
    }
    return { entries };
  },
});

export const doorEventsTake = defineOperation({
  name: "door.events.take",
  description:
    "Platform use only (the minute cron, as the host): what the lock company says happened, each " +
    "taken once and in order. An entry is a visit; a refused try keeps the reason.",
  input: z.object({
    connection: z.string(),
    after: z.string().nullable(),
    events: z
      .array(
        z.object({
          id: z.string().min(1).max(200),
          door: z.string(),
          at: z.string(),
          what: z.enum(["opened", "refused"]),
          person: z.string().nullable(),
          key: z.string().nullable(),
          ref: z.string().nullable(),
          people: z.number().int().min(0).nullable(),
        }),
      )
      .max(1000),
  }),
  output: z.object({ taken: z.number() }),
  permission: "records:write",
  risk: "write",
  ...HOST_STEP,
  redact: ["events"],
  async handler(input, ctx) {
    assertSystem(ctx);
    const doors = await hostDoors(ctx.db, { connection: input.connection });
    const ids = input.events.map((e) => e.id);
    const had = new Set(
      (
        await ctx.db
          .selectFrom("core_linked_door_event as e")
          .innerJoin("core_linked_door as d", "d.id", "e.door_id")
          .select(["e.provider_event", "e.door_id"])
          .where("d.connection_id", "=", input.connection)
          .where("e.provider_event", "in", jsonList(ids))
          .execute()
      ).map((e) => `${e.door_id}:${e.provider_event}`),
    );
    let taken = 0;
    const came = new Set<string>();
    for (const event of [...input.events].sort((a, b) => a.at.localeCompare(b.at))) {
      const door = doors.find((d) => d.row.provider_door === event.door);
      if (!door || had.has(`${door.row.id}:${event.id}`)) continue;
      had.add(`${door.row.id}:${event.id}`);
      if (await takeOne(ctx, door, event, came)) taken++;
    }
    ctx.write(
      ctx.db
        .updateTable("core_door_link")
        .set({ events_after: input.after })
        .where("connection_id", "=", input.connection),
    );
    return { taken };
  },
});

/** Kept for this long, so nothing older is taken in. */
const KEPT_MS = 90 * 86_400_000;

async function takeOne(
  ctx: HandlerContext,
  door: HostDoor,
  event: CompanyEvent,
  came: Set<string>,
): Promise<boolean> {
  // One the host opened is on record already: the door only adds how many came in.
  if (event.ref) {
    const own = await ctx.db
      .selectFrom("core_linked_door_event")
      .select("id")
      .where("id", "=", event.ref)
      .where("door_id", "=", door.row.id)
      .executeTakeFirst();
    if (own) {
      ctx.write(
        ctx.db
          .updateTable("core_linked_door_event")
          .set({ provider_event: event.id, people: event.people })
          .where("id", "=", own.id),
      );
      return true;
    }
  }
  const at = Math.min(Date.parse(event.at), Date.parse(ctx.now));
  if (Number.isNaN(at) || at < Date.parse(ctx.now) - KEPT_MS) return false;
  // When it happened, not when it was heard of.
  const then = Object.create(ctx, { now: { value: new Date(at).toISOString() } }) as HandlerContext;
  const key = event.key
    ? await ctx.db
        .selectFrom("core_door_key")
        .select(["id", "kind", "person_id", "stopped_at"])
        .where("id", "=", event.key)
        .executeTakeFirst()
    : undefined;
  const person = key
    ? await ctx.db
        .selectFrom(visibleSource(orgReader(ctx.db), "person"))
        .select("id")
        .where("id", "=", key.person_id)
        .executeTakeFirst()
    : undefined;
  let reason: string | null = null;
  if (person && event.what === "opened") {
    // Two entries of one person in one batch start their pass once.
    await queueCameIn(then, person.id, door, !came.has(person.id));
    came.add(person.id);
  } else if (person) {
    const stopped = key?.stopped_at && key.stopped_at <= then.now;
    reason = stopped
      ? "key_stopped"
      : ((await judge(then, person.id, door, HEARS_NOTHING))?.code ?? null);
    if (reason && !stopped) {
      await queueDoorEvent(then, {
        location: door.row.location_id,
        personId: person.id,
        what: "stopped",
        reason,
      });
    }
  }
  queueLinkedEvent(then, {
    door: door.row.id,
    providerEvent: event.id,
    what: event.what,
    person: person?.id ?? null,
    key: key?.id ?? null,
    how: key?.kind ?? "unknown",
    reason,
    people: event.people,
  });
  return true;
}

export const linkedDoorOperations = [
  doorLinkedList,
  doorLinkedFind,
  doorLinkedUpdate,
  doorLinkedEvents,
  doorLinkedLooked,
  doorOpen,
  doorKeyList,
  doorKeyGive,
  doorKeyStop,
  meDoorOpen,
  meDoorCode,
  doorListChanges,
  doorListWork,
  doorEventsTake,
] as const;
