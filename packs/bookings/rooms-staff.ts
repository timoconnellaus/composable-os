// Rooms at the desk (stage 158): one day of a room, booking someone in, moving and cancelling for
// them, taking the money, and keeping the room for something else. Staff are told what a booking
// passes (the room's hours, how far ahead, how often) and go on when they say so; the room itself,
// how many it fits and the ages stay the host's to refuse.
import {
  adultValues,
  anywaySchema,
  defineTool,
  OpsCallError,
  throughAnyway,
  z,
} from "@composable-os/sdk";
import { gearOn, listedGear, paidHow } from "./gear-said.ts";
import {
  type Ctx,
  DAY,
  dateOf,
  id,
  instant,
  type ListShape,
  LOOK_DAYS,
  MINUTE,
  minutesOf,
  money,
  type RecordShape,
  ROOM,
} from "./one-to-ones.ts";
import { namesOf, type RoomClaim, whenIn, whoHas } from "./room-claims.ts";
import {
  bookedRoom,
  costOfRoom,
  extrasFor,
  heldFor,
  lengthsOfRooms,
  noRoom,
  priceAt,
  ROOM_BOOKING,
  type RoomFreeShape,
  type RoomLength,
  type RoomRefused,
  roomBooked,
  roomFacts,
  roomRefusalOf,
  roomRefused,
  roomTime,
  somewhere,
  toPay,
} from "./rooms.ts";
import { byIds, detailsOf, flag, locationsOf, num, placeIn, staffCaller, text } from "./tools.ts";
import { withInput, withOf } from "./with-adult.ts";

export const ROOM_BLOCK = "bookings.roomblock";
/** The front desk: any member of staff, or a coach granted it. */
const DESK = "bookings:desk";

/** Paid by card in the app (stage 171): its money is the order's, never the desk's to change. */
const byCard = (v: Record<string, unknown>) =>
  text(v.paidOrder) !== null && text(v.paidAt) !== null;

/** Who is paying for a held booking in the app now, and until when it is kept for them. */
async function payingNow(ctx: Ctx, v: Record<string, unknown>): Promise<RoomRefused> {
  const person = text(v.person);
  const [names, order] = await Promise.all([
    namesOf(ctx, [person]),
    // Only for the time: without it the answer still says who.
    ctx.ops
      .call<{ expiresAt?: string | null }>("order.get", { id: text(v.paidOrder) ?? "" })
      .catch(() => null),
  ]);
  const until = order?.expiresAt ? whenIn(order.expiresAt, text(v.timezone) ?? "UTC") : null;
  return noRoom(
    "being_paid",
    `${names.get(person ?? "") ?? "Someone"} is paying for it in the app now. ` +
      `${until ? `It is kept for them until ${until}` : "It is kept for them for a few minutes"}: ` +
      "try again after that.",
  );
}

const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// --- One day ---------------------------------------------------------------------------------------

const dayItem = z.object({
  kind: z.enum(["booking", "block", "class", "other"]),
  id: z.string().nullable(),
  title: z.string().nullable().describe("Who booked it, what it is kept for, or the class"),
  startsAt: z.string(),
  endsAt: z.string(),
  freeAt: z.string().describe("When the room is free again, the minutes kept free after it added"),
  people: z.number().nullable().describe("A booking's; null for anything else"),
  personId: z.string().nullable(),
  included: z.boolean().describe("A plan includes it"),
  owes: money.describe("Still to pay at the desk"),
  paid: z.boolean(),
  byCard: z.boolean().describe("Paid by card in the app, so not the desk's to give back or undo"),
  paying: z.boolean().describe("Held for a few minutes while they pay for it in the app"),
  lengthId: z.string().nullable(),
  note: z.string().nullable(),
  gear: listedGear.describe("What they said about each thing the room needs"),
  gearDue: z.number(),
  gearPaid: z.enum(["with_booking", "at_desk"]).nullable(),
});

export const roomDay = defineTool({
  description:
    "Rooms at the desk: every room with what it is (booked whole or by the place, how many it " +
    "fits), and what is in it on one local date (default today): each booking with who it is " +
    "for, how many and what is still to pay, each time it is kept for something else and why, " +
    "and each class and one to one. With roomId, only that room. Read-only.",
  input: z.object({
    date: localDate.optional().describe("The local date, YYYY-MM-DD; left out, today"),
    roomId: id.optional(),
  }),
  output: z.object({
    date: z.string(),
    today: z.string(),
    timeZone: z.string(),
    currency: z.string().nullable(),
    rooms: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        location: somewhere,
        bookable: z.boolean().describe("{Term:customers} book it themselves"),
        byPlace: z.boolean(),
        most: z.number().nullable(),
        hours: z.string().nullable(),
        lengths: z.array(z.object({ id: z.string(), minutes: z.number() })),
        items: z.array(dayItem),
      }),
    ),
  }),
  risk: "read",
  permission: DESK,
  live: true,
  async handler(input, ctx) {
    const found = await ctx.ops.call<ListShape>("record.list", {
      object: ROOM,
      ...(input.roomId ? { filter: { field: "id", op: "eq", value: input.roomId } } : {}),
      sort: { field: "name", direction: "asc" },
      limit: 100,
    });
    const ids = found.items.map((r) => r.id);
    const around = input.date ?? new Date().toISOString().slice(0, 10);
    const read = (date: string) =>
      ids.length
        ? ctx.ops.call<{ claims: (RoomClaim & { thing: { id: string } })[]; zone: string }>(
            "rooms.week",
            { from: date, to: date, roomIds: ids },
          )
        : Promise.resolve({ claims: [], zone: "UTC" });
    let week = await read(around);
    const today = dateOf(new Date().toISOString(), week.zone);
    const date = input.date ?? today;
    if (date !== around) week = await read(date);
    const claims = week.claims;
    const [bookings, lengths, settings] = await Promise.all([
      byIds(
        ctx,
        "record.list",
        ROOM_BOOKING,
        claims.filter((c) => c.object === ROOM_BOOKING).map((c) => c.id),
      ),
      lengthsOfRooms(ctx, "record.list", ids),
      ctx.ops.call<{ currency: string | null }>("order.settings.get", {}),
    ]);
    const names = await namesOf(
      ctx,
      [...bookings.values()].map((v) => text(v.person)),
    );
    const locations = await locationsOf(ctx, "location.list", found.items);
    for (const roomId of ids.slice(0, 20)) ctx.live.watch(ROOM_BOOKING, "room", roomId);
    return {
      date,
      today,
      timeZone: week.zone,
      currency: settings.currency,
      rooms: found.items.map((r) => ({
        id: r.id,
        name: text(r.values.name) ?? "",
        location: placeIn(locations, r.values.location),
        bookable: flag(r.values.bookable),
        byPlace: flag(r.values.byPlace),
        most: num(r.values.most),
        hours: text(r.values.hours),
        lengths: (lengths.get(r.id) ?? []).map((l) => ({ id: l.id, minutes: l.minutes })),
        items: claims
          .filter((c) => c.thing.id === r.id)
          .map((c) => {
            const v = c.object === ROOM_BOOKING ? bookings.get(c.id ?? "") : undefined;
            const personId = text(v?.person);
            const kind =
              c.object === ROOM_BOOKING
                ? ("booking" as const)
                : c.object === ROOM_BLOCK
                  ? ("block" as const)
                  : c.object === "bookings.class"
                    ? ("class" as const)
                    : ("other" as const);
            return {
              kind,
              id: c.id,
              title: kind === "booking" ? (names.get(personId ?? "") ?? null) : c.title,
              startsAt: c.startsAt ?? c.takenFrom,
              endsAt: c.endsAt ?? c.takenTo,
              freeAt: c.takenTo,
              people: v ? (num(v.people) ?? 1) : null,
              personId,
              included: v ? text(v.holder) !== null && !flag(v.owes) : false,
              owes: v && v.state !== "pending" ? toPay(v) : null,
              paid: v ? text(v.paidAt) !== null : false,
              byCard: v ? byCard(v) : false,
              paying: v?.state === "pending",
              lengthId: text(v?.length),
              note: text(v?.note),
              gear: v ? gearOn(v) : [],
              gearDue: num(v?.gearDue) ?? 0,
              gearPaid: paidHow(v?.gearPaid),
            };
          }),
      })),
    };
  },
});

// --- Booking someone in ----------------------------------------------------------------------------

/** What staff are told before they go on. */
const ask = z.object({
  result: z.literal("ask"),
  warnings: z.array(z.string()).describe("What it passes, in words; call again with sure to go on"),
});

const WARN: Record<string, string> = {
  overlap: "They have a room booked at that time already.",
  in_row: "It is straight before or after another booking of theirs.",
  in_day: "They have had it as often as one person can that day.",
  in_week: "They have had it as often as one person can that week.",
};

async function warningsFor(
  ctx: Ctx,
  room: RecordShape,
  at: { startsAt: string; endsAt: string; personId: string; moving?: string },
): Promise<string[]> {
  const passes = await ctx.ops.call<{ hours: boolean; far: boolean; limit: string | null }>(
    "rooms.passes",
    {
      object: ROOM_BOOKING,
      roomId: room.id,
      startsAt: at.startsAt,
      endsAt: at.endsAt,
      client: at.personId,
      ...(at.moving ? { moving: at.moving } : {}),
    },
  );
  return [
    ...(passes.hours ? ["The room is not open then."] : []),
    ...(passes.far
      ? [`{Term:customers} can only book ${num(room.values.aheadDays) ?? 0} days ahead.`]
      : []),
    ...(passes.limit ? [WARN[passes.limit] ?? ""] : []),
  ].filter(Boolean);
}

/** A refusal at the desk: whose booking is in the way, and "their" for "your". */
async function deskRefusal(
  ctx: Ctx,
  error: unknown,
  what: "book" | "move" | "cancel",
  at: { roomId: string; startsAt: string; endsAt: string; moving?: string } | null,
): Promise<RoomRefused> {
  const refusal = roomRefusalOf(error, what);
  const code = detailsOf(error).rule;
  if (refusal.reason === "taken" && at) {
    const who = await whoHas(ctx, at.roomId, at.startsAt, at.endsAt, at.moving).catch(() => null);
    return {
      ...refusal,
      message:
        code === "room_full"
          ? "There is not that much room left then."
          : who
            ? `${who} has the room then. Pick another time.`
            : "The room is taken then. Pick another time.",
    };
  }
  if (refusal.reason === "nothing_pays") {
    return {
      ...refusal,
      message:
        refusal.detail === "no_uses_left"
          ? "They have used all the room bookings in their plan for that week."
          : "Their plan does not include this room.",
    };
  }
  return refusal;
}

/** The room's own zone, which its days and prices are read in. */
async function zoneOf(ctx: Ctx, roomId: string): Promise<string> {
  const day = new Date().toISOString().slice(0, 10);
  const { zone } = await ctx.ops.call<{ zone: string }>("rooms.week", {
    from: day,
    to: day,
    roomIds: [roomId],
  });
  return zone;
}

export const roomSlots = defineTool({
  description:
    "Staff pick a time for someone: a room's free start times over the next 28 days (or from a " +
    "time) for one of its lengths and so many people, by day, with what each costs them. With " +
    "roomBookingId, for moving that one. Read-only.",
  input: z.object({
    roomId: id,
    lengthId: id.optional(),
    people: z.number().int().min(1).max(1_000).default(1),
    personId: id.optional(),
    from: instant.optional(),
    roomBookingId: id.optional(),
  }),
  output: z.object({
    timeZone: z.string(),
    included: z.boolean().describe("A plan of theirs includes it"),
    days: z.array(z.object({ date: z.string(), times: z.array(roomTime) })),
  }),
  risk: "read",
  permission: DESK,
  async handler(input, ctx) {
    const [room, lengths] = await Promise.all([
      ctx.ops.call<RecordShape>("record.get", { object: ROOM, id: input.roomId }),
      lengthsOfRooms(ctx, "record.list", [input.roomId]),
    ]);
    const moving = input.roomBookingId
      ? await ctx.ops.call<RecordShape>("record.get", {
          object: ROOM_BOOKING,
          id: input.roomBookingId,
        })
      : null;
    const own = lengths.get(input.roomId) ?? [];
    const wanted = moving ? text(moving.values.length) : (input.lengthId ?? own[0]?.id);
    const length = own.find((l) => l.id === wanted) ?? null;
    if (!length && !moving) throw new OpsCallError("not_found", "No such length.");
    const personId = moving ? (text(moving.values.person) ?? undefined) : input.personId;
    const people = moving ? (num(moving.values.people) ?? 1) : input.people;
    const from = input.from ? Date.parse(input.from) : Date.now();
    const [free, held] = await Promise.all([
      ctx.ops.call<RoomFreeShape>("rooms.free", {
        object: ROOM_BOOKING,
        roomId: input.roomId,
        ...(moving ? { moving: moving.id } : { length: (length as RoomLength).id }),
        people,
        ...(personId ? { client: personId } : {}),
        from: new Date(from).toISOString(),
        to: new Date(from + LOOK_DAYS * DAY).toISOString(),
      }),
      personId
        ? heldFor(ctx, input.roomId, new Date(from).toISOString(), personId)
        : { member: false, includes: [] },
    ]);
    const days = new Map<string, z.infer<typeof roomTime>[]>();
    for (const t of free.times) {
      const date = dateOf(t.startsAt, free.zone);
      const price = length
        ? costOfRoom(length, {
            startsAt: t.startsAt,
            zone: free.zone,
            people,
            shared: flag(room.values.byPlace),
            member: held.member,
          })
        : num(moving?.values.amount);
      const passes = t.passes as z.infer<typeof roomTime>["passes"];
      const slot = { startsAt: t.startsAt, endsAt: t.endsAt, left: t.left, price, passes };
      days.set(date, [...(days.get(date) ?? []), slot]);
    }
    return {
      timeZone: free.zone,
      included: held.includes.length > 0,
      days: [...days].map(([date, times]) => ({ date, times })),
    };
  },
});

export const roomFor = defineTool({
  description:
    "Staff book a room for someone on file: how long (one of its lengths, or any minutes), when " +
    "and for how many. `pays` is what pays: plan, a membership of theirs that includes the room " +
    "(extra people are paid for at the desk); there, they pay the room's price when they come; " +
    "paid, the desk has taken it. Outside the room's hours, further ahead than {term:customers} " +
    "may book, or more often than one person can, it answers ask with what it passes: call " +
    "again with sure. The room being taken and more people than it fits are refused. So are its " +
    "ages, what it needs first (a level or a skill), and a person on hold or limited in what " +
    "they can book: a person on the staff goes on " +
    "by naming the refusal's code in anyway.rules (a hold or a limit needs a reason). Charges " +
    "nothing itself.",
  input: z.object({
    roomId: id,
    personId: id,
    startsAt: instant,
    lengthId: id.optional(),
    minutes: z.number().int().min(5).max(1_440).optional().describe("With no lengthId"),
    people: z.number().int().min(1).max(1_000).default(1),
    pays: z.enum(["plan", "there", "paid"]).default("plan"),
    amount: z.number().min(0).max(100_000).optional().describe("Left out, the room's price"),
    note: z.string().max(2_000).optional(),
    sure: z.boolean().default(false),
    anyway: anywaySchema.optional(),
    ...withInput,
  }),
  output: z.union([roomBooked, ask, roomRefused]),
  risk: "write",
  permission: DESK,
  async handler(input, ctx) {
    let at: Parameters<typeof deskRefusal>[3] = null;
    try {
      const [room, all, zone] = await Promise.all([
        ctx.ops.call<RecordShape>("record.get", { object: ROOM, id: input.roomId }),
        lengthsOfRooms(ctx, "record.list", [input.roomId]),
        zoneOf(ctx, input.roomId),
      ]);
      const length = (all.get(input.roomId) ?? []).find((l) => l.id === input.lengthId) ?? null;
      const minutes = length?.minutes ?? input.minutes;
      if (!minutes) throw new OpsCallError("invalid_input", "Say how long it is for.");
      const startsAt = new Date(input.startsAt).toISOString();
      const endsAt = new Date(Date.parse(startsAt) + minutes * MINUTE).toISOString();
      at = { roomId: input.roomId, startsAt, endsAt };
      if (!input.sure) {
        const warnings = await warningsFor(ctx, room, {
          startsAt,
          endsAt,
          personId: input.personId,
        });
        if (warnings.length) return { result: "ask" as const, warnings };
      }
      const { byPlace: shared, name } = roomFacts(room);
      const { member } = await heldFor(ctx, input.roomId, startsAt, input.personId);
      const priced = !length
        ? null
        : input.pays === "plan"
          ? extrasFor(length, input.people, shared, priceAt(length, startsAt, zone, member))
          : costOfRoom(length, { startsAt, zone, people: input.people, shared, member });
      const amount = input.amount ?? priced;
      const staff = staffCaller(ctx);
      const made = await throughAnyway(input.anyway, (past) =>
        ctx.ops.call<RecordShape>("record.create", {
          object: ROOM_BOOKING,
          values: {
            room: input.roomId,
            ...(length ? { length: length.id } : {}),
            person: input.personId,
            startsAt,
            endsAt,
            people: input.people,
            ...(input.pays === "plan" ? {} : { owes: true }),
            ...(amount ? { amount } : {}),
            ...(input.pays === "paid" ? { paidAt: new Date().toISOString() } : {}),
            ...(staff?.userId ? { bookedBy: staff.userId } : {}),
            ...(input.note ? { note: input.note } : {}),
            ...adultValues(input),
            ...past,
          },
        }),
      );
      return bookedRoom(made, room, `Booked: ${name}.`);
    } catch (error) {
      return deskRefusal(ctx, error, "book", at);
    }
  },
});

export const roomMoveFor = defineTool({
  description:
    "Staff move someone's room booking to another time of the same room, as long and for as many " +
    "people as it is, before it starts. What paid moves with it. Answers ask with what the new " +
    "time passes, as roomFor does; refused when the room is taken then, or for the person, whom " +
    "anyway lets past as in roomFor.",
  input: z.object({
    roomBookingId: id,
    startsAt: instant,
    sure: z.boolean().default(false),
    anyway: anywaySchema.optional(),
  }),
  output: z.union([roomBooked.extend({ fromRoomBookingId: z.string() }), ask, roomRefused]),
  risk: "write",
  permission: DESK,
  recordAction: { object: ROOM_BOOKING, idInput: "roomBookingId", label: "Move" },
  async handler(input, ctx) {
    let at: Parameters<typeof deskRefusal>[3] = null;
    try {
      const old = await ctx.ops.call<RecordShape>("record.get", {
        object: ROOM_BOOKING,
        id: input.roomBookingId,
      });
      const v = old.values;
      if (text(v.state) === "pending") return payingNow(ctx, v);
      if (text(v.state) !== "booked") {
        return noRoom("not_booked", "This one is not booked any more.");
      }
      const roomId = text(v.room) as string;
      const personId = text(v.person) as string;
      const startsAt = new Date(input.startsAt).toISOString();
      if (Date.parse(startsAt) === Date.parse(text(v.startsAt) ?? "")) {
        return noRoom("same_time", "It is already at that time. Pick another.");
      }
      const endsAt = new Date(Date.parse(startsAt) + minutesOf(v) * MINUTE).toISOString();
      at = { roomId, startsAt, endsAt, moving: old.id };
      const [room, all] = await Promise.all([
        ctx.ops.call<RecordShape>("record.get", { object: ROOM, id: roomId }),
        lengthsOfRooms(ctx, "record.list", [roomId]),
      ]);
      if (!input.sure) {
        const warnings = await warningsFor(ctx, room, {
          startsAt,
          endsAt,
          personId,
          moving: old.id,
        });
        if (warnings.length) return { result: "ask" as const, warnings };
      }
      const length = (all.get(roomId) ?? []).find((l) => l.id === text(v.length)) ?? null;
      const staff = staffCaller(ctx);
      // What they were let past before stays with the booking, and what the new time needs joins it.
      const kept = Array.isArray(v.anywayRules) ? (v.anywayRules as string[]) : [];
      const write = (past: { anywayRules?: string[]; anywayReason?: string }) => {
        const rules = [...new Set([...kept, ...(past.anywayRules ?? [])])];
        const reason = past.anywayReason ?? text(v.anywayReason);
        return ctx.ops.call<RecordShape>("record.create", {
          object: ROOM_BOOKING,
          values: {
            room: roomId,
            ...(length ? { length: length.id } : {}),
            person: personId,
            startsAt,
            endsAt,
            people: num(v.people) ?? 1,
            movedFrom: old.id,
            ...withOf(v),
            // Staff agreed what it costs with them: it stays, and the desk may change it.
            ...(num(v.amount) ? { amount: num(v.amount) } : {}),
            ...(text(v.paidAt) ? { paidAt: text(v.paidAt) } : {}),
            ...(text(v.note) ? { note: text(v.note) } : {}),
            ...(rules.length
              ? { anywayRules: rules, ...(reason ? { anywayReason: reason } : {}) }
              : {}),
            ...(staff?.userId ? { bookedBy: staff.userId } : {}),
          },
        });
      };
      const made = await throughAnyway(input.anyway, write);
      return { ...bookedRoom(made, room, "Moved."), fromRoomBookingId: old.id };
    } catch (error) {
      return deskRefusal(ctx, error, "move", at);
    }
  },
});

export const roomCancelFor = defineTool({
  description:
    "Staff cancel someone's room booking: the time is open again and a plan's booking goes " +
    "back. They are told it is cancelled; the reason is for staff. Money taken at the desk is for the " +
    "desk to give back; what was paid by card goes back to it once a person approves the refund.",
  input: z.object({ roomBookingId: id, reason: z.string().trim().max(500).optional() }),
  output: z.union([
    z.object({
      result: z.literal("cancelled"),
      roomBookingId: z.string(),
      paid: z.boolean().describe("They had paid at the desk: give it back there"),
      refund: z
        .boolean()
        .describe(
          "They had paid by card: its refund waits for approval, nothing is given back here",
        ),
    }),
    roomRefused,
  ]),
  risk: "write",
  permission: DESK,
  recordAction: { object: ROOM_BOOKING, idInput: "roomBookingId", label: "Cancel" },
  async handler(input, ctx) {
    try {
      const old = await ctx.ops.call<RecordShape>("record.get", {
        object: ROOM_BOOKING,
        id: input.roomBookingId,
      });
      if (text(old.values.state) === "pending") return payingNow(ctx, old.values);
      const after = await ctx.ops.call<RecordShape>("record.update", {
        object: ROOM_BOOKING,
        id: input.roomBookingId,
        from: "booked",
        values: {
          state: "cancelled_by_us",
          ...(input.reason ? { cancelledReason: input.reason } : {}),
        },
      });
      return {
        result: "cancelled" as const,
        roomBookingId: after.id,
        paid: text(after.values.paidAt) !== null && !byCard(after.values),
        refund: byCard(after.values),
      };
    } catch (error) {
      return deskRefusal(ctx, error, "cancel", null);
    }
  },
});

export const roomPaid = defineTool({
  description:
    "The desk takes the money for a room booking that has something to pay, or, with paid false, " +
    "puts that right. It records that it was paid and when; it charges nothing itself. Refused for " +
    "one paid for by card in the app, or being paid for there now.",
  input: z.object({ roomBookingId: id, paid: z.boolean().default(true) }),
  output: z.union([
    z.object({
      result: z.literal("saved"),
      roomBookingId: z.string(),
      paidAt: z.string().nullable(),
    }),
    roomRefused,
  ]),
  risk: "write",
  permission: DESK,
  recordAction: { object: ROOM_BOOKING, idInput: "roomBookingId", label: "Mark paid" },
  async handler(input, ctx) {
    const found = await ctx.ops.call<RecordShape>("record.get", {
      object: ROOM_BOOKING,
      id: input.roomBookingId,
    });
    if (text(found.values.state) === "pending") return payingNow(ctx, found.values);
    if (text(found.values.paidOrder)) {
      return noRoom(
        "other",
        "This one was paid by card in the app. Cancel the booking to give the money back.",
      );
    }
    if (!num(found.values.amount)) {
      return noRoom("other", "There is nothing to pay for this one.");
    }
    const already = text(found.values.paidAt);
    const paidAt = input.paid ? (already ?? new Date().toISOString()) : null;
    if (paidAt !== already) {
      await ctx.ops.call("record.update", {
        object: ROOM_BOOKING,
        id: found.id,
        values: { paidAt },
      });
    }
    return { result: "saved" as const, roomBookingId: found.id, paidAt };
  },
});

// --- Keeping it for something else -----------------------------------------------------------------

const affected = z.object({
  roomBookingId: z.string(),
  personId: z.string().nullable(),
  name: z.string().nullable(),
  startsAt: z.string(),
  endsAt: z.string(),
  people: z.number(),
  paid: z.boolean(),
  byCard: z.boolean().describe("Paid by card in the app: cancelled, its refund waits for approval"),
});

export const roomBlock = defineTool({
  description:
    "Keep a room for something else for a time (cleaning, a party, a repair), so nobody can book " +
    "it, or close it for some days. When people have it booked then, nothing is changed and the " +
    "answer is affected with who they are: call again with cancel set to their roomBookingIds, " +
    "and each is cancelled by the business and told, then the time is blocked. If someone else has " +
    "booked since, nothing is changed and the answer is affected again. While someone is paying for " +
    "one in the app, nothing is changed and it says who and until when. A class or a one to one in " +
    "the room then is refused, and named: move it first.",
  input: z.object({
    roomId: id,
    startsAt: instant,
    endsAt: instant,
    reason: z.string().trim().min(1).max(200).describe("What for: Cleaning, a private party"),
    cancel: z
      .array(id)
      .min(1)
      .max(1_000)
      .optional()
      .describe("The bookings to cancel: every roomBookingId of the affected answer"),
  }),
  output: z.union([
    z.object({
      result: z.literal("blocked"),
      blockId: z.string(),
      cancelled: z.number(),
    }),
    z.object({ result: z.literal("affected"), bookings: z.array(affected) }),
    roomRefused,
  ]),
  risk: "destructive",
  personApproves: true,
  permission: DESK,
  async handler(input, ctx) {
    const startsAt = new Date(input.startsAt).toISOString();
    const endsAt = new Date(input.endsAt).toISOString();
    if (!(Date.parse(endsAt) > Date.parse(startsAt))) {
      return noRoom("other", "It must end after it starts.");
    }
    if (Date.parse(endsAt) - Date.parse(startsAt) > 31 * DAY) {
      return noRoom("other", "A room is closed for at most 31 days at a time.");
    }
    if (Date.parse(endsAt) <= Date.now()) return noRoom("other", "That time has passed.");
    const { claims } = await ctx.ops.call<{ claims: RoomClaim[] }>("rooms.check", {
      roomId: input.roomId,
      starts: startsAt,
      ends: endsAt,
    });
    const other = claims.find((c) => c.object !== ROOM_BOOKING);
    if (other) {
      const zone = await zoneOf(ctx, input.roomId);
      return noRoom(
        "taken",
        `${other.title ?? "Something else"} is in the room then, ${whenIn(other.startsAt ?? other.takenFrom, zone)}. Move that first, or pick another time.`,
      );
    }
    const held = await byIds(
      ctx,
      "record.list",
      ROOM_BOOKING,
      claims.map((c) => c.id),
    );
    // Someone who has come is not cancelled on: the time after theirs can be kept.
    const here = [...held.values()].find((v) => text(v.state) === "attended");
    if (here) {
      const who = (await namesOf(ctx, [text(here.person)])).get(text(here.person) ?? "");
      const zone = await zoneOf(ctx, input.roomId);
      return noRoom(
        "taken",
        `${who ?? "Someone"} is here for it, until ${whenIn(text(here.endsAt) ?? endsAt, zone)}. Pick a time after that.`,
      );
    }
    // One held while somebody pays is not taken from under them, and not one of the others is
    // cancelled before that is known.
    const paying = [...held.values()].find((v) => text(v.state) === "pending");
    if (paying) return payingNow(ctx, paying);
    // Only the bookings staff were shown are cancelled: one made since is shown first.
    const shown = new Set(input.cancel);
    if ([...held.keys()].some((bookingId) => !shown.has(bookingId))) {
      const names = await namesOf(
        ctx,
        [...held.values()].map((v) => text(v.person)),
      );
      return {
        result: "affected" as const,
        bookings: [...held]
          .map(([bookingId, v]) => ({
            roomBookingId: bookingId,
            personId: text(v.person),
            name: names.get(text(v.person) ?? "") ?? null,
            startsAt: text(v.startsAt) ?? "",
            endsAt: text(v.endsAt) ?? "",
            people: num(v.people) ?? 1,
            paid: text(v.paidAt) !== null,
            byCard: byCard(v),
          }))
          .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
      };
    }
    try {
      for (const bookingId of held.keys()) {
        await ctx.ops.call("record.update", {
          object: ROOM_BOOKING,
          id: bookingId,
          from: "booked",
          values: { state: "cancelled_by_us", cancelledReason: input.reason },
        });
      }
      const made = await ctx.ops.call<RecordShape>("record.create", {
        object: ROOM_BLOCK,
        values: { room: input.roomId, startsAt, endsAt, reason: input.reason },
      });
      return { result: "blocked" as const, blockId: made.id, cancelled: held.size };
    } catch (error) {
      // Booked by someone meanwhile: they are shown, and asked about, as the others were.
      return deskRefusal(ctx, error, "book", { roomId: input.roomId, startsAt, endsAt });
    }
  },
});

export const roomUnblock = defineTool({
  description:
    "Open a blocked time of a room again, so it can be booked. Bookings cancelled for it stay " +
    "cancelled.",
  input: z.object({ blockId: id }),
  output: z.object({ result: z.literal("open"), blockId: z.string() }),
  risk: "write",
  permission: DESK,
  async handler(input, ctx) {
    await ctx.ops.call("record.update", {
      object: ROOM_BLOCK,
      id: input.blockId,
      from: "on",
      values: { state: "off" },
    });
    return { result: "open" as const, blockId: input.blockId };
  },
});

/** The desk's tools, as the pack registers them. */
export const staffRoomTools = {
  roomDay,
  roomSlots,
  roomFor,
  roomMoveFor,
  roomCancelFor,
  roomPaid,
  roomBlock,
  roomUnblock,
};
