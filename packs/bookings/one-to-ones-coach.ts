// A coach's own day of one to ones (stage 152): today's list, one opened, marked, and the client's
// next one booked. Whose list it is comes from who is signed in, never from the call: another's one
// to one is answered as one that is not there, whatever id is sent.
import { defineTool, OpsCallError, z } from "@composable-os/sdk";
import { WEEKLY } from "./one-to-one-objects.ts";
import { secondKept } from "./one-to-one-rules.ts";
import {
  APPOINTMENT,
  allWith,
  atLocation,
  booked,
  bookedAnswer,
  type Ctx,
  DAY,
  dateOf,
  extrasOf,
  type FreeShape,
  forTwoOf,
  id,
  instant,
  LENGTH,
  type ListShape,
  LOOK_DAYS,
  lengthsOf,
  MINUTE,
  minutesOf,
  no,
  type OptionsShape,
  paysAsMember,
  paysThere,
  priceFor,
  type RecordShape,
  ROOM,
  refusalOf,
  refused,
  SERVICE,
  STAFF_MEMBER,
  STATES,
  timeOut,
} from "./one-to-ones.ts";
import { byIds, detailsOf, flag, num, staffCaller, text } from "./tools.ts";

/** The caller's own profile, or null when their staff account has none. */
export async function ownProfile(ctx: Ctx): Promise<RecordShape | null> {
  const caller = staffCaller(ctx);
  if (!caller?.userId) return null;
  const found = await ctx.ops.call<ListShape>("record.list", {
    object: STAFF_MEMBER,
    filter: { field: "user", op: "eq", value: caller.userId },
    limit: 1,
  });
  return found.items[0] ?? null;
}

/** One of the caller's own one to ones, or null: another's, or none. */
export async function ownSession(ctx: Ctx, appointmentId: string): Promise<RecordShape | null> {
  const me = await ownProfile(ctx);
  if (!me) return null;
  try {
    const found = await ctx.ops.call<RecordShape>("record.get", {
      object: APPOINTMENT,
      id: appointmentId,
    });
    return text(found.values.staffMember) === me.id ? found : null;
  } catch (error) {
    if (error instanceof OpsCallError && error.code === "not_found") return null;
    throw error;
  }
}

const notTheirs = () => no("not_found", "That is not one of your sessions.");

const clientOut = z.object({ id: z.string(), name: z.string().nullable() }).nullable();

const sessionOut = z.object({
  second: z.string().nullable().describe("Who comes with them, for two"),
  weekly: z.boolean().describe("Booked by a time kept every week"),
  id: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  minutes: z.number(),
  state: z.enum(STATES).nullable(),
  title: z.string().nullable(),
  client: clientOut,
  room: z.string().nullable(),
  video: z.boolean(),
});

export async function nameOf(ctx: Ctx, personId: string | null): Promise<string | null> {
  if (!personId) return null;
  try {
    const person = await ctx.ops.call<{ displayName?: string | null } | null>("person.get", {
      id: personId,
    });
    return person?.displayName ?? null;
  } catch (error) {
    if (error instanceof OpsCallError && error.code === "not_found") return null;
    throw error;
  }
}

/** Sessions as a coach reads them: what, when, who for and where. */
async function sessionsOut(ctx: Ctx, items: RecordShape[]): Promise<z.infer<typeof sessionOut>[]> {
  const people = [
    ...new Set(items.flatMap((a) => [text(a.values.person), text(a.values.secondPerson)])),
  ].filter((p): p is string => p !== null);
  const [services, rooms, names] = await Promise.all([
    byIds(
      ctx,
      "record.list",
      SERVICE,
      items.map((a) => text(a.values.service)),
    ),
    byIds(
      ctx,
      "record.list",
      ROOM,
      items.map((a) => text(a.values.room)),
    ),
    Promise.all(people.map(async (p) => [p, await nameOf(ctx, p)] as const)),
  ]);
  const byPerson = new Map(names);
  return items.map((a) => {
    const v = a.values;
    const personId = text(v.person);
    const service = services.get(text(v.service) ?? "") ?? {};
    return {
      id: a.id,
      startsAt: text(v.startsAt) ?? "",
      endsAt: text(v.endsAt) ?? "",
      minutes: minutesOf(v),
      state: (text(v.state) as (typeof STATES)[number] | null) ?? null,
      title: text(service.title),
      client: personId ? { id: personId, name: byPerson.get(personId) ?? null } : null,
      room: text(rooms.get(text(v.room) ?? "")?.name),
      video: flag(service.video),
      second: byPerson.get(text(v.secondPerson) ?? "") ?? text(v.secondName),
      weekly: text(v.weekly) !== null,
    };
  });
}

export const coachOneToOnes = defineTool({
  description:
    "The signed-in {term:staffmember}'s own one to ones on one local date (default today): who, what, " +
    "when and where, with those marked done or not come. Never another's. Read-only.",
  input: z.object({
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .describe("The local date, YYYY-MM-DD; left out, today"),
  }),
  output: z.object({
    date: z.string(),
    timeZone: z.string(),
    profile: z
      .boolean()
      .describe("Whether their staff account is set up to give one to ones and classes"),
    sessions: z.array(sessionOut),
  }),
  risk: "read",
  permission: "bookings:staffmember",
  live: true,
  async handler(input, ctx) {
    const around = input.date ?? new Date().toISOString().slice(0, 10);
    const { zone } = await ctx.ops.call<{ zone: string }>("staffing.week", {
      from: around,
      to: around,
    });
    const date = input.date ?? dateOf(new Date().toISOString(), zone);
    const me = await ownProfile(ctx);
    if (!me) return { date, timeZone: zone, profile: false, sessions: [] };
    ctx.live.watch(APPOINTMENT, "staffMember", me.id);
    const noon = Date.parse(`${date}T12:00:00Z`);
    const page = await ctx.ops.call<ListShape>("record.list", {
      object: APPOINTMENT,
      filter: {
        and: [
          { field: "staffMember", op: "eq", value: me.id },
          { field: "state", op: "in", value: ["booked", "attended", "no_show"] },
          { field: "startsAt", op: "gte", value: new Date(noon - 26 * 60 * MINUTE).toISOString() },
          { field: "startsAt", op: "lt", value: new Date(noon + 26 * 60 * MINUTE).toISOString() },
        ],
      },
      sort: { field: "startsAt", direction: "asc" },
      limit: 100,
    });
    const today = page.items.filter((a) => dateOf(text(a.values.startsAt) ?? "", zone) === date);
    return { date, timeZone: zone, profile: true, sessions: await sessionsOut(ctx, today) };
  },
});

/** What pays for a client's one to one, as their coach is told it: no price of anything held. */
const paidOut = z.object({
  title: z.string().nullable().describe("The pass or membership it uses; null when none"),
  left: z.number().nullable().describe("Sessions left on it now; null is unlimited"),
  until: z.string().nullable().describe("When it ends"),
  there: z.boolean().describe("They pay at the business when they come"),
  paid: z.boolean().describe("With there: the desk has taken it"),
  direct: z.boolean().describe("They pay the {term:staffmember} directly"),
});

export const coachOneToOne = defineTool({
  description:
    "One of the signed-in {term:staffmember}'s own one to ones: who it is for, when and where, the staff " +
    "note, what pays for it with how many sessions are left, and when they last came to one of " +
    "theirs. Another's is not found. Read-only.",
  input: z.object({ appointmentId: id }),
  output: z.union([
    z.object({
      result: z.literal("found"),
      session: sessionOut,
      timeZone: z.string().nullable(),
      note: z.string().nullable(),
      pays: paidOut,
      last: z.string().nullable().describe("When they last came to one with this person"),
      nextWeek: z.string().describe("The same local time a week later (ISO 8601)"),
      mayHold: z
        .boolean()
        .describe("They can be kept the same time every week (coachHoldWeekly), and are not yet"),
    }),
    refused,
  ]),
  risk: "read",
  permission: "bookings:staffmember",
  live: true,
  async handler(input, ctx) {
    const own = await ownSession(ctx, input.appointmentId);
    if (!own) return notTheirs();
    const v = own.values;
    ctx.live.watch(APPOINTMENT, "staffMember", text(v.staffMember) as string);
    const [session] = await sessionsOut(ctx, [own]);
    const holder = text(v.holder);
    const person = text(v.person);
    const [options, before, service, kept] = await Promise.all([
      person && holder
        ? ctx.ops
            .call<OptionsShape>("allowance.options", {
              object: APPOINTMENT,
              personId: person,
              values: {
                service: text(v.service),
                lengthOption: text(v.lengthOption),
                startsAt: text(v.startsAt),
                timezone: text(v.timezone),
                ...(text(v.location) ? { location: text(v.location) } : {}),
              },
            })
            .catch(() => null)
        : null,
      person
        ? ctx.ops.call<ListShape>("record.list", {
            object: APPOINTMENT,
            filter: {
              and: [
                { field: "person", op: "eq", value: person },
                { field: "staffMember", op: "eq", value: text(v.staffMember) },
                { field: "state", op: "eq", value: "attended" },
                { field: "startsAt", op: "lt", value: text(v.startsAt) },
              ],
            },
            sort: { field: "startsAt", direction: "desc" },
            limit: 1,
          })
        : { items: [] as RecordShape[] },
      byIds(ctx, "record.list", SERVICE, [text(v.service)]),
      person
        ? ctx.ops.call<ListShape>("record.list", {
            object: WEEKLY,
            filter: {
              and: [
                { field: "person", op: "eq", value: person },
                { field: "staffMember", op: "eq", value: text(v.staffMember) },
                { field: "service", op: "eq", value: text(v.service) },
                { field: "state", op: "eq", value: "active" },
              ],
            },
            limit: 1,
          })
        : { items: [] as RecordShape[] },
    ]);
    const held = options?.items.find((o) => o.id === holder);
    return {
      result: "found" as const,
      session: session as z.infer<typeof sessionOut>,
      timeZone: text(v.timezone),
      note: text(v.note),
      pays: {
        title: held?.title ?? null,
        left: held?.left ?? null,
        until: held?.until ?? null,
        there: flag(v.owes),
        paid: text(v.paidAt) !== null || flag(v.paidOtherwise),
        direct: flag(v.direct),
      },
      last: text(before.items[0]?.values.startsAt),
      mayHold:
        person !== null &&
        !kept.items.length &&
        service.get(text(v.service) ?? "")?.coachWeekly !== false,
      nextWeek: weekLater(text(v.startsAt) ?? "", text(v.timezone) ?? "UTC"),
    };
  },
});

/** The same time of day a week later in `zone`, across a change of clocks. */
export function weekLater(at: string, zone: string): string {
  const clock = (instant: number) => {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-GB", {
        timeZone: zone,
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
        .formatToParts(new Date(instant))
        .map((p) => [p.type, Number(p.value)]),
    ) as Record<string, number>;
    return Date.UTC(
      parts.year as number,
      (parts.month as number) - 1,
      parts.day,
      parts.hour,
      parts.minute,
    );
  };
  const from = Date.parse(at);
  const plain = from + 7 * DAY;
  return new Date(plain + (clock(from) + 7 * DAY - clock(plain))).toISOString();
}

export const coachMark = defineTool({
  description:
    "The signed-in {term:staffmember} marks one of their own one to ones on its day, once it has started: " +
    "done (they came) or no_show (they did not; the session stays used). One may be changed into " +
    "the other the same day. Another's is not found. After the day, the desk changes it.",
  input: z.object({ appointmentId: id, mark: z.enum(["done", "no_show"]) }),
  output: z.union([
    z.object({ result: z.enum(["done", "no_show"]), appointmentId: z.string() }),
    refused,
  ]),
  risk: "write",
  permission: "bookings:staffmember",
  async handler(input, ctx) {
    const own = await ownSession(ctx, input.appointmentId);
    if (!own) return notTheirs();
    const state = text(own.values.state) ?? "";
    const to = input.mark === "done" ? "attended" : "no_show";
    const answer = { result: input.mark, appointmentId: own.id };
    if (state === to) return answer;
    if (!["booked", "attended", "no_show"].includes(state)) {
      return no("not_booked", "This one was cancelled or moved. Go back and look again.");
    }
    const staff = staffCaller(ctx);
    try {
      await ctx.ops.call("record.update", {
        object: APPOINTMENT,
        id: own.id,
        from: state,
        values: {
          state: to,
          markedAt: new Date().toISOString(),
          markedBy: staff?.userId ?? null,
          markedByName: staff?.name || null,
        },
      });
      return answer;
    } catch (error) {
      return refusalOf(error, "mark");
    }
  },
});

export const coachTimes = defineTool({
  description:
    "When the signed-in {term:staffmember} is free for another one to one like one of their own (the same " +
    "client, service and length), by day for the next 28 days. Another's is not found. Read-only.",
  input: z.object({ appointmentId: id }),
  output: z.union([
    z.object({
      result: z.literal("times"),
      timeZone: z.string(),
      days: z.array(z.object({ date: z.string(), times: z.array(timeOut) })),
    }),
    refused,
  ]),
  risk: "read",
  permission: "bookings:staffmember",
  async handler(input, ctx) {
    const own = await ownSession(ctx, input.appointmentId);
    if (!own) return notTheirs();
    const v = own.values;
    const now = Date.now();
    try {
      const free = await ctx.ops.call<FreeShape>("staffing.free", {
        object: APPOINTMENT,
        kind: text(v.service),
        ...(text(v.lengthOption) ? { length: text(v.lengthOption) } : {}),
        providers: [text(v.staffMember)],
        ...(text(v.person) ? { client: text(v.person) } : {}),
        ...(text(v.location) ? { location: text(v.location) } : {}),
        from: new Date(now).toISOString(),
        to: new Date(now + LOOK_DAYS * DAY).toISOString(),
      });
      const days = new Map<string, z.infer<typeof timeOut>[]>();
      for (const t of free.times) {
        const date = dateOf(t.startsAt, free.zone);
        const slot = { startsAt: t.startsAt, endsAt: t.endsAt, staffMemberIds: t.providers };
        days.set(date, [...(days.get(date) ?? []), slot]);
      }
      return {
        result: "times" as const,
        timeZone: free.zone,
        days: [...days].map(([date, times]) => ({ date, times })),
      };
    } catch (error) {
      return refusalOf(error, "book");
    }
  },
});

/** What stops the person rather than the time, and the desk may see to. */
const DESK_ONLY = new Set(["on_hold", "limited", "ages", "birth_date_needed"]);

export const coachBookNext = defineTool({
  description:
    "The signed-in {term:staffmember} books the same client's next one to one like one of their own: the " +
    "same service, length and {term:staffmember}, at a start time. It is paid for by what the client holds that covers it, else, where the " +
    "business allows it, at the business when they come. Refused when the {term:staffmember} is on " +
    "anything else then or nothing pays. Another's client is not found.",
  input: z.object({
    appointmentId: id.describe("The one it follows: one of their own"),
    startsAt: instant.describe("When (coachOneToOne gives nextWeek, the same time a week later)"),
  }),
  output: z.union([booked, refused]),
  risk: "write",
  permission: "bookings:staffmember",
  async handler(input, ctx) {
    const own = await ownSession(ctx, input.appointmentId);
    const person = text(own?.values.person);
    if (!own || !person) return notTheirs();
    const v = own.values;
    const starts = new Date(input.startsAt).toISOString();
    if (Date.parse(starts) <= Date.now()) {
      return no("too_late", "That time has passed. Pick a later one.");
    }
    const staff = staffCaller(ctx);
    const lengthId = text(v.lengthOption);
    const serviceId = text(v.service) as string;
    const where = { location: text(v.location) ?? undefined };
    const [usual, lengths] = await Promise.all([
      ctx.ops.call<RecordShape>("record.get", { object: SERVICE, id: serviceId }),
      allWith(ctx, "record.list", LENGTH, "id", lengthId ? [lengthId] : []),
    ]);
    const [here, { items: others }] = await Promise.all([
      atLocation(ctx, SERVICE, [usual], where),
      atLocation(ctx, LENGTH, lengths, where),
    ]);
    const service = here.items[0] ?? usual;
    // A new booking at the same location, so it lasts, costs and uses what that length does now.
    const member = await paysAsMember(ctx, service, others, person);
    const length = lengthsOf(service.values, others, member).find((l) => l.id === lengthId);
    if (!length) {
      return no("not_offered", "That length is not offered any more. Ask the desk to book it.");
    }
    // Whoever came with them comes again, and one who is paid directly still is.
    const again = secondKept(v);
    delete again.secondPaidAt;
    delete again.secondOwes;
    const two =
      again.secondPerson || again.secondName
        ? { split: flag(service.values.pairSplit) && num(v.secondOwes) !== null }
        : null;
    const profile = (await byIds(ctx, "record.list", STAFF_MEMBER, [text(v.staffMember)])).get(
      text(v.staffMember) ?? "",
    );
    const direct = flag(profile?.paysDirect);
    delete again.direct;
    const make = (pays: Record<string, unknown>) =>
      ctx.ops.call<RecordShape>("record.create", {
        object: APPOINTMENT,
        values: {
          service: serviceId,
          ...(lengthId ? { lengthOption: lengthId } : {}),
          person,
          staffMember: text(v.staffMember),
          startsAt: starts,
          endsAt: new Date(Date.parse(starts) + length.minutes * MINUTE).toISOString(),
          ...(where.location ? { location: where.location } : {}),
          ...(staff?.userId ? { bookedBy: staff.userId } : {}),
          ...again,
          ...pays,
        },
      });
    const name = await nameOf(ctx, person);
    const say = () => (name ? `${name} is booked.` : "Booked.");
    try {
      // A pass pays for one person, or for two on a one to one that is only for two.
      const passPays = !direct && (!two || forTwoOf(service.values) === "only");
      try {
        if (passPays) return await bookedAnswer(ctx, await make({}), say, "record.list");
      } catch (error) {
        if (detailsOf(error).rule !== "allowance") throw error;
      }
      const extras = await extrasOf(ctx, "record.list", serviceId);
      const { amount, second } = priceFor(length, extras.get(text(v.staffMember) ?? "") ?? 0, two);
      if (!(direct || paysThere(service.values)) || amount === null) {
        return no(
          "nothing_pays",
          `Nothing ${name ?? "they"} ${name ? "has" : "have"} covers it. They need a new pass first.`,
          { code: "allowance" },
        );
      }
      const pays = {
        owes: true,
        amount,
        ...(second === null ? {} : { secondOwes: second }),
        ...(direct ? { direct: true } : {}),
      };
      return await bookedAnswer(ctx, await make(pays), say, "record.list");
    } catch (error) {
      const refusal = refusalOf(error, "book");
      if (refusal.reason === "taken") {
        return { ...refusal, message: "You are on something else then. Pick another time." };
      }
      // Only the desk books someone anyway, or adds their date of birth.
      return DESK_ONLY.has(refusal.reason)
        ? { ...refusal, message: `${refusal.message} Ask the desk to book it.` }
        : refusal;
    }
  },
});

/** The coach's tools, as the pack registers them. */
export const coachOneToOneTools = {
  coachOneToOnes,
  coachOneToOne,
  coachMark,
  coachTimes,
  coachBookNext,
};
