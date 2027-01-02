// The next class each of some people is booked into (issue 1497): read by a screen that is about a
// person and not about classes, for one person or a whole list of them at once (ADR 1385). Staff
// who work the desk read it; a coach's role does not.
import { defineTool, z } from "@composable-os/sdk";
import {
  BOOKING,
  byIds,
  CLASS,
  CLASS_TYPE,
  everyPage,
  flag,
  locationsOf,
  named,
  placeIn,
  type RecordShape,
  text,
  timeZone,
} from "./tools.ts";

const nextClass = z.object({
  personId: z.string(),
  classId: z.string(),
  title: z.string().nullable().describe("The class's name"),
  startsAt: z.string().describe("When it starts (ISO 8601, UTC)"),
  endsAt: z.string().nullable(),
  timeZone,
  coach: z.string().nullable().describe("Who takes it"),
  room: z.string().nullable(),
  location: named.describe("The location it is at; null when the business has one"),
  free: z.boolean().describe("It is their free first class"),
});
export type NextClass = z.infer<typeof nextClass>;

export const nextClasses = defineTool({
  description:
    "The next class each of these people is booked into: when it is, who takes it and where, and " +
    "whether it is their free first class. Someone with nothing booked is left out, and a class " +
    "that was cancelled or has ended is not said. Read-only.",
  input: z.object({
    personIds: z.array(z.string().min(1).max(64)).min(1).max(100),
  }),
  output: z.object({ items: z.array(nextClass) }),
  risk: "read",
  permission: "bookings:desk",
  async handler(input, ctx) {
    const bookings = await everyPage(ctx, "record.list", {
      object: BOOKING,
      filter: {
        and: [
          { field: "person", op: "in", value: [...new Set(input.personIds)] },
          { field: "state", op: "eq", value: "booked" },
        ],
      },
      sort: { field: "id", direction: "desc" },
    });
    const classIds = [...new Set(bookings.map((b) => text(b.values.class)))];
    const classes = new Map<string, Record<string, unknown>>();
    for (let i = 0; i < classIds.length; i += 200) {
      for (const [id, values] of await byIds(
        ctx,
        "record.list",
        CLASS,
        classIds.slice(i, i + 200),
      )) {
        classes.set(id, values);
      }
    }
    const now = Date.now();
    // Each person's soonest class still to end: one that is on now is still theirs to come to.
    const next = new Map<string, { booking: RecordShape; klass: RecordShape; startsAt: string }>();
    for (const booking of bookings) {
      const personId = text(booking.values.person);
      const classId = text(booking.values.class);
      const values = classId ? classes.get(classId) : undefined;
      const startsAt = text(values?.startsAt);
      if (!personId || !classId || !values || !startsAt) continue;
      if (text(values.state) === "cancelled") continue;
      if (Date.parse(text(values.endsAt) ?? startsAt) <= now) continue;
      const held = next.get(personId);
      if (held && Date.parse(held.startsAt) <= Date.parse(startsAt)) continue;
      next.set(personId, { booking, klass: { id: classId, values }, startsAt });
    }
    const found = [...next.values()].map((one) => one.klass);
    const names = (object: string, field: string) =>
      byIds(
        ctx,
        "record.list",
        object,
        found.map((c) => text(c.values[field])),
      );
    const [types, coaches, rooms, locations] = await Promise.all([
      names(CLASS_TYPE, "classType"),
      names("bookings.staffmember", "staffMember"),
      names("bookings.room", "room"),
      locationsOf(ctx, "location.list", found),
    ]);
    const nameOf = (among: Map<string, Record<string, unknown>>, value: unknown) =>
      text(among.get(text(value) ?? "")?.name);
    return {
      items: [...next].map(([personId, { booking, klass, startsAt }]) => ({
        personId,
        classId: klass.id,
        title: text(klass.values.title) ?? nameOf(types, klass.values.classType),
        startsAt,
        endsAt: text(klass.values.endsAt),
        timeZone: text(klass.values.timezone),
        coach: nameOf(coaches, klass.values.staffMember),
        room: nameOf(rooms, klass.values.room),
        location: placeIn(locations, klass.values.location),
        free: flag(booking.values.free),
      })),
    };
  },
});
