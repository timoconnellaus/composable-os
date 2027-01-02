// Stand-ins for a coach who is away (stage 174, ADR 2346): each of their one to ones, who is free
// for it and gives that service, and one press that hands them over, or asks the client to pick
// another time. Who is free is the host's answer (staffing.free, the record itself left out), asked
// again as each is handed over, so nobody who is busy or does not give the service can stand in.
import { defineTool, type ExtensionContext, OpsCallError, z } from "@composable-os/sdk";
import {
  APPOINTMENT,
  extrasOf,
  type FreeShape,
  id,
  type ListShape,
  type RecordShape,
  SERVICE,
  STAFF_MEMBER,
} from "./one-to-ones.ts";
import { nameOf } from "./one-to-ones-coach.ts";
import { byIds, detailsOf, flag, localOf, text } from "./tools.ts";

type Ctx = ExtensionContext;

const DAY = 86_400_000;
/** How far ahead time off is read for what it leaves uncovered. */
const AHEAD_DAYS = 60;
/** The most bookings one list shows, and one press hands over. */
const MOST = 40;

const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const staffOut = z.object({ id: z.string(), name: z.string().nullable() });

interface AwayShape {
  /** False: the caller may read only their own. */
  everyone: boolean;
  items: {
    account: string;
    kind: "leave" | "regular" | "other";
    startsAt: string | null;
    endsAt: string | null;
    weekdays: string[];
    startTime: string | null;
    endTime: string | null;
    fromDate: string | null;
    untilDate: string | null;
    zone: string;
  }[];
}

/** Whether a time off covers any of a booking. */
export function isAway(off: AwayShape["items"][number], startsAt: string, endsAt: string): boolean {
  if (off.kind !== "regular") {
    return Boolean(off.startsAt && off.endsAt && off.startsAt < endsAt && off.endsAt > startsAt);
  }
  const at = localOf(startsAt, off.zone);
  const end = localOf(endsAt, off.zone);
  if (!off.startTime || !off.endTime || !off.weekdays.includes(at.weekday)) return false;
  if (off.fromDate && at.date < off.fromDate) return false;
  if (off.untilDate && at.date > off.untilDate) return false;
  const until = end.date === at.date ? end.time : "24:00";
  // Past midnight, the evening it starts on is the day it is set for.
  const offUntil = off.endTime <= off.startTime ? "24:00" : off.endTime;
  return at.time < offUntil && until > off.startTime;
}

/** The booked one to ones between two moments, of one coach or of all. */
async function bookedBetween(ctx: Ctx, from: string, to: string, staffMember?: string) {
  const page = await ctx.ops.call<ListShape>("record.list", {
    object: APPOINTMENT,
    filter: {
      and: [
        { field: "state", op: "eq", value: "booked" },
        { field: "startsAt", op: "gte", value: from },
        { field: "startsAt", op: "lt", value: to },
        ...(staffMember ? [{ field: "staffMember", op: "eq", value: staffMember }] : []),
      ],
    },
    sort: { field: "startsAt", direction: "asc" },
    limit: 200,
  });
  return page.items;
}

export const coverNeeded = defineTool({
  description:
    "Which {term:staffmembers} are away in the next 60 days while people are booked with them for " +
    "a one to one, with how many bookings nobody has taken yet and the first and last date. Only " +
    "somebody who may read time off is told who is away: timeOff false, for anyone else, who " +
    "picks the {term:staffmember} and the dates themselves (coverBookings). Read-only.",
  input: z.object({}),
  output: z.object({
    timeOff: z.boolean(),
    staffMembers: z.array(
      staffOut.extend({
        bookings: z.number().int(),
        from: z.string().describe("The local date of the first"),
        to: z.string().describe("The local date of the last"),
      }),
    ),
  }),
  risk: "read",
  // Who is away is read by a person at the screen, never by an assistant.
  humanOnly: true,
  permission: "bookings:appointments",
  async handler(_input, ctx) {
    const now = Date.now();
    // utc-day: a day more at each end, so it is every zone's; the exact times are compared below.
    const day = (at: number) => new Date(at).toISOString().slice(0, 10);
    const off = await ctx.ops.call<AwayShape>("staffing.awayList", {
      from: day(now - DAY),
      to: day(now + (AHEAD_DAYS + 1) * DAY),
    });
    if (!off.everyone) return { timeOff: false, staffMembers: [] };
    if (!off.items.length) return { timeOff: true, staffMembers: [] };
    const coaches = await ctx.ops.call<ListShape>("record.list", {
      object: STAFF_MEMBER,
      filter: { field: "user", op: "in", value: [...new Set(off.items.map((o) => o.account))] },
      limit: 200,
    });
    const found = await Promise.all(
      coaches.items.map(async (coach) => {
        const theirs = off.items.filter((o) => o.account === text(coach.values.user));
        const items = await bookedBetween(
          ctx,
          new Date(now).toISOString(),
          new Date(now + AHEAD_DAYS * DAY).toISOString(),
          coach.id,
        );
        const open = items.filter(
          ({ values: v }) =>
            !text(v.cover) &&
            theirs.some((o) => isAway(o, text(v.startsAt) ?? "", text(v.endsAt) ?? "")),
        );
        const dates = open.map(
          (a) => localOf(text(a.values.startsAt) ?? "", text(a.values.timezone) ?? "UTC").date,
        );
        return {
          id: coach.id,
          name: text(coach.values.name),
          bookings: open.length,
          from: dates[0] ?? "",
          to: dates.at(-1) ?? "",
        };
      }),
    );
    return {
      timeOff: true,
      staffMembers: found
        .filter((f) => f.bookings > 0)
        .sort((a, b) => a.from.localeCompare(b.from)),
    };
  },
});

/** Who else is free for a booking and gives its service: never its own coach. */
async function standInsFor(ctx: Ctx, appointment: RecordShape, only?: string): Promise<string[]> {
  const v = appointment.values;
  const own = text(v.staffMember);
  const free = await ctx.ops.call<FreeShape>("staffing.free", {
    object: APPOINTMENT,
    kind: text(v.service),
    moving: appointment.id,
    ...(text(v.person) ? { client: text(v.person) } : {}),
    ...(text(v.location) ? { location: text(v.location) } : {}),
    ...(only ? { providers: [only] } : {}),
    at: text(v.startsAt),
  });
  const ids = (free.times[0]?.providers ?? []).filter((p) => p !== own);
  if (!ids.length) return [];
  // One paid directly can't take over from one who isn't, or the other way round: the client has
  // already paid, or been told who to pay.
  const coaches = await byIds(ctx, "record.list", STAFF_MEMBER, ids);
  return ids.filter((p) => flag(coaches.get(p)?.paysDirect) === flag(v.direct));
}

const bookingOut = z.object({
  id: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  timeZone: z.string().nullable(),
  service: z.string().nullable(),
  person: staffOut.nullable(),
  free: z
    .array(
      staffOut.extend({ extra: z.number().describe("What they cost on top, to other clients") }),
    )
    .describe("Who is free then and gives it"),
  asked: z.boolean().describe("They were asked to pick another time"),
});

export const coverBookings = defineTool({
  description:
    "The one to ones booked with one {term:staffmember} between two local dates, each with who " +
    "else is free at that time and gives that service. Nobody who is busy, away or does not give " +
    "it is in the list. Hand them over with coverSave. Read-only.",
  input: z.object({ staffMemberId: id, from: localDate, to: localDate }),
  output: z.object({
    staffMember: staffOut,
    bookings: z.array(bookingOut),
    more: z.boolean().describe("There are more than are listed: hand these over, then look again"),
  }),
  risk: "read",
  permission: "bookings:appointments",
  async handler(input, ctx) {
    const [coach, wide] = await Promise.all([
      byIds(ctx, "record.list", STAFF_MEMBER, [input.staffMemberId]),
      bookedBetween(
        ctx,
        new Date(Math.max(Date.now(), Date.parse(`${input.from}T00:00:00Z`) - DAY)).toISOString(),
        new Date(Date.parse(`${input.to}T00:00:00Z`) + 2 * DAY).toISOString(),
        input.staffMemberId,
      ),
    ]);
    const all = wide.filter(({ values: v }) => {
      const { date } = localOf(text(v.startsAt) ?? "", text(v.timezone) ?? "UTC");
      return date >= input.from && date <= input.to;
    });
    const items = all.slice(0, MOST);
    const services = await byIds(
      ctx,
      "record.list",
      SERVICE,
      items.map((a) => text(a.values.service)),
    );
    const extras = new Map(
      await Promise.all(
        [...services.keys()].map(async (s) => [s, await extrasOf(ctx, "record.list", s)] as const),
      ),
    );
    const free = await Promise.all(items.map((a) => standInsFor(ctx, a)));
    const names = await byIds(ctx, "record.list", STAFF_MEMBER, [...new Set(free.flat())]);
    return {
      staffMember: {
        id: input.staffMemberId,
        name: text(coach.get(input.staffMemberId)?.name),
      },
      bookings: await Promise.all(
        items.map(async (a, i) => {
          const v = a.values;
          const person = text(v.person);
          const service = text(v.service) ?? "";
          return {
            id: a.id,
            startsAt: text(v.startsAt) ?? "",
            endsAt: text(v.endsAt) ?? "",
            timeZone: text(v.timezone),
            service: text(services.get(service)?.title),
            person: person ? { id: person, name: await nameOf(ctx, person) } : null,
            free: (free[i] ?? [])
              .map((p) => ({
                id: p,
                name: text(names.get(p)?.name),
                extra: extras.get(service)?.get(p) ?? 0,
              }))
              .sort((x, y) => (x.name ?? "").localeCompare(y.name ?? "")),
            asked: text(v.cover) === "asked",
          };
        }),
      ),
      more: all.length > items.length || wide.length === 200,
    };
  },
});

const whenOf = (v: Record<string, unknown>) =>
  new Intl.DateTimeFormat("en-AU", {
    timeZone: text(v.timezone) ?? "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(text(v.startsAt) ?? 0));

export const coverSave = defineTool({
  description:
    "Hands one to ones to a stand-in, or asks the client to pick another time (staffMemberId " +
    "null). Each stand-in is checked again as it is handed over: one who is not free then, or does " +
    "not give that service, is refused and the booking stays as it was. The time and what was paid " +
    "stay the same. Each client is told once, and each stand-in once, with all of theirs. A client " +
    "may then cancel for free, whatever the time, and gets the session back.",
  input: z.object({
    bookings: z
      .array(
        z.object({
          appointmentId: id,
          staffMemberId: id.nullable().describe("Who takes it; null: ask the client"),
        }),
      )
      .min(1)
      .max(MOST),
  }),
  output: z.object({
    covered: z.number().int(),
    asked: z.number().int(),
    left: z.array(
      z.object({ appointmentId: z.string(), message: z.string().describe("Why it was left") }),
    ),
    message: z.string(),
  }),
  risk: "write",
  // Who works a session is a person's to change (ADR 0626): an AI's call waits for a person.
  personApproves: true,
  permission: "bookings:appointments",
  async handler(input, ctx) {
    const taken = new Map<string, RecordShape[]>();
    const left: { appointmentId: string; message: string }[] = [];
    let asked = 0;
    // One at a time: a stand-in given one is then not free for another at the same time.
    for (const { appointmentId, staffMemberId } of input.bookings) {
      const found = await ctx.ops
        .call<RecordShape>("record.get", { object: APPOINTMENT, id: appointmentId })
        .catch(() => null);
      const v = found?.values;
      if (
        !found ||
        !v ||
        text(v.state) !== "booked" ||
        !(Date.parse(text(v.startsAt) ?? "") > Date.now())
      ) {
        left.push({ appointmentId, message: "It is not booked any more." });
        continue;
      }
      const old = text(v.staffMember);
      if (staffMemberId === null) {
        if (text(v.cover) !== "asked") {
          await ctx.ops.call("record.update", {
            object: APPOINTMENT,
            id: appointmentId,
            values: { cover: "asked" },
          });
        }
        asked++;
        continue;
      }
      if (staffMemberId === old) {
        left.push({ appointmentId, message: "That is who has it now. Pick somebody else." });
        continue;
      }
      const busy = "They are not free then, or do not give it. Pick somebody else.";
      if (!(await standInsFor(ctx, found, staffMemberId)).includes(staffMemberId)) {
        left.push({ appointmentId, message: busy });
        continue;
      }
      try {
        await ctx.ops.call("record.update", {
          object: APPOINTMENT,
          id: appointmentId,
          values: {
            staffMember: staffMemberId,
            // Handed over twice, it is still for whoever they booked; back with them, nobody
            // stands in and a cancel costs what it did.
            ...(staffMemberId === text(v.coverFor)
              ? { cover: null, coverFor: null }
              : { cover: "stand_in", coverFor: text(v.coverFor) ?? old }),
          },
        });
        taken.set(staffMemberId, [...(taken.get(staffMemberId) ?? []), found]);
      } catch (error) {
        if (!(error instanceof OpsCallError) || typeof detailsOf(error).rule !== "string") {
          throw error;
        }
        left.push({ appointmentId, message: busy });
      }
    }
    // Each stand-in once, with all of theirs, on the account their profile names.
    const coaches = await byIds(ctx, "record.list", STAFF_MEMBER, [...taken.keys()]);
    for (const [coach, items] of taken) {
      const userId = text(coaches.get(coach)?.user);
      if (!userId) continue;
      await ctx.ops.call("notification.send", {
        to: [{ userId }],
        title:
          items.length === 1
            ? "You are standing in for one session"
            : `You are standing in for ${items.length} sessions`,
        body: items.map((a) => whenOf(a.values)).join("\n"),
      });
    }
    const covered = [...taken.values()].reduce((n, items) => n + items.length, 0);
    const people = covered + asked;
    return {
      covered,
      asked,
      left,
      message: [
        covered ? `${covered} ${covered === 1 ? "booking has" : "bookings have"} a stand-in.` : "",
        asked ? `${asked} asked to pick another time.` : "",
        // Sent at once or held for a person to send, as Settings, Messages says: never said as sent.
        people ? "Any message to them that needs a yes is in Approvals." : "",
        left.length ? `${left.length} not changed.` : "",
      ]
        .filter(Boolean)
        .join(" "),
    };
  },
});

export const coverTools = { coverNeeded, coverBookings, coverSave };
