// The same time every week with one coach (stage 174, ADR 2341). A coach holds it with a client:
// the host keeps the time from anyone else (`staffed.open.held`), and each week is booked as its
// booking opens, by the pack's own hourly automation, as an ordinary one to one the host judges and
// a pass or membership pays for. A week it can't book (the coach is away, the business is closed)
// is left out, and told once. This holds no rule: what is free, who pays and what a limit says are
// the host's answers.
import {
  addDays,
  dateIn,
  defineAutomation,
  defineTool,
  type ExtensionContext,
  formatMinuteOfDay,
  momentAt,
  OpsCallError,
  z,
} from "@composable-os/sdk";
import { MAIL, type Send, sendAll } from "./automations.ts";
import { type MissReason, WEEKLY, WEEKLY_MISS } from "./one-to-one-objects.ts";
import {
  APPOINTMENT,
  allWith,
  atLocation,
  extrasOf,
  type FreeShape,
  forTwoOf,
  id,
  instant,
  LENGTH,
  type LengthOut,
  type ListShape,
  lengthsOf,
  MINUTE,
  no,
  type OptionsShape,
  paysAsMember,
  priceFor,
  type RecordShape,
  refused,
  SERVICE,
  STAFF_MEMBER,
} from "./one-to-ones.ts";
import { nameOf, ownProfile, ownSession, weekLater } from "./one-to-ones-coach.ts";
import { byIds, detailsOf, familyOf, flag, num, staffCaller, text } from "./tools.ts";

type Ctx = ExtensionContext;

/** How far ahead a week is booked when neither the one to one nor the business says. */
const OPENS_DAYS = 28;
/** The most weeks one run books for one client: the next run goes on from there. */
const WEEKS_A_RUN = 12;
/** What stands in the way until somebody does something about it: tried again, told once. */
const WAITS = new Set<MissReason>(["nothing_pays", "on_hold"]);
const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

/** A local date's weekday, 1 (Monday) to 7. */
export const weekdayOf = (date: string) =>
  ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
/** "every Tuesday, 9:30 am". */
const everyWeek = (values: Record<string, unknown>) =>
  `every ${DAYS[(num(values.weekday) ?? 1) - 1]}, ${formatMinuteOfDay(num(values.minute) ?? 0)}`;

/** The first date of its weekday on or after `date`. */
const firstOn = (date: string, weekday: number) =>
  addDays(date, (weekday - weekdayOf(date) + 7) % 7);

interface Missed {
  date: string;
  reason: MissReason;
}

/** Why the host refused a booking, as a weekly time says it. */
function reasonOf(error: unknown): MissReason {
  if (!(error instanceof OpsCallError)) throw error;
  const { rule } = detailsOf(error);
  if (rule === "allowance") return "nothing_pays";
  if (rule === "person_on_hold") return "on_hold";
  if (typeof rule !== "string") return "other";
  return ["double_booked", "capacity", "room_taken", "client_busy", "not_free_time"].includes(rule)
    ? "busy"
    : "other";
}

/** Whether what would pay is a membership that is paused then, or now, and nothing else pays. */
async function pausedNow(ctx: Ctx, values: Record<string, unknown>, personId: string) {
  const { items } = await ctx.ops.call<OptionsShape>("allowance.options", {
    object: APPOINTMENT,
    personId,
    values,
  });
  if (items.some((o) => o.reason === null)) return false;
  // A pause that has not begun yet, with this week inside it (ADR 2221).
  if (items.some((o) => o.reason === "paused")) return true;
  for (const held of items.filter((o) => o.reason === "not_live")) {
    const found = await ctx.ops
      .call<RecordShape>("record.get", { object: held.object, id: held.id })
      .catch(() => null);
    if (text(found?.values.status) === "paused") return true;
  }
  return false;
}

/** How far ahead a service is booked, in days. */
async function opensDaysOf(ctx: Ctx, service: Record<string, unknown>): Promise<number> {
  const own = num(service.opensDays);
  if (own !== null) return own;
  const { items } = await ctx.ops.call<{
    items: { extension: string; values: Record<string, unknown> }[];
  }>("extensionSettings.list", { extension: "bookings" });
  const set = items.find((item) => item.extension === "bookings")?.values;
  return num(set?.appointmentOpensDays) ?? OPENS_DAYS;
}

/** A service and one of its lengths as they are at a location, or null when it is not offered. */
async function serviceAt(
  ctx: Ctx,
  serviceId: string,
  lengthId: string | null,
  location: string | null,
  /** Whose price it is, where people on a plan pay another (ADR 2430). */
  personId: string,
): Promise<{ service: Record<string, unknown>; length: LengthOut } | null> {
  const [usual, lengths] = await Promise.all([
    ctx.ops.call<RecordShape>("record.get", { object: SERVICE, id: serviceId }).catch(() => null),
    allWith(ctx, "record.list", LENGTH, "id", lengthId ? [lengthId] : []),
  ]);
  if (!usual) return null;
  const where = { location: location ?? undefined };
  const [here, { items: others }] = await Promise.all([
    atLocation(ctx, SERVICE, [usual], where),
    atLocation(ctx, LENGTH, lengths, where),
  ]);
  const service = here.items[0]?.values ?? usual.values;
  const member = await paysAsMember(ctx, { ...usual, values: service }, others, personId);
  const length = lengthsOf(service, others, member).find((l) => l.id === lengthId);
  return length && !flag(service.notHere) ? { service, length } : null;
}

/** One time kept every week: what overlapping another is judged by. */
export interface KeptTime {
  weekday: number;
  minute: number;
  minutes: number;
  /** Local dates; no `until`: no end. */
  from: string;
  until: string | null;
  zone: string;
  /** Minutes kept free in the coach's time around it. */
  before: number;
  after: number;
}

/** Whether two times one coach keeps ever overlap, the minutes kept free around each included. */
export function keptOverlap(a: KeptTime, b: KeptTime): boolean {
  const both = a.from > b.from ? a.from : b.from;
  // The weeks around the first both are on: after that they repeat. One past midnight meets the
  // next day's, so a week each side is looked at.
  const spans = (k: KeptTime) =>
    [-7, 0, 7]
      .map((days) => addDays(firstOn(both, k.weekday), days))
      .filter((date) => date >= k.from && !(k.until && date > k.until))
      .map((date) => {
        const start = Date.parse(momentAt(date, Math.floor(k.minute / 60), k.minute % 60, k.zone));
        return [start - k.before * MINUTE, start + (k.minutes + k.after) * MINUTE] as const;
      });
  return spans(a).some(([from, to]) => spans(b).some(([start, end]) => start < to && end > from));
}

/** Whether another time the coach keeps for somebody overlaps this one. */
async function overlapsKept(
  ctx: Ctx,
  staffMember: string,
  time: Omit<KeptTime, "before" | "after">,
  service: Record<string, unknown>,
): Promise<boolean> {
  const kept = (await allWith(ctx, "record.list", WEEKLY, "staffMember", [staffMember])).filter(
    (w) => text(w.values.state) === "active",
  );
  const services = await byIds(
    ctx,
    "record.list",
    SERVICE,
    kept.map((w) => text(w.values.service)),
  );
  const gaps = (s: Record<string, unknown> | undefined) => ({
    before: num(s?.bufferBefore) ?? 0,
    after: num(s?.bufferAfter) ?? 0,
  });
  return kept.some(({ values: v }) =>
    keptOverlap(
      { ...time, ...gaps(service) },
      {
        weekday: num(v.weekday) ?? 1,
        minute: num(v.minute) ?? 0,
        minutes: num(v.minutes) ?? 0,
        from: text(v.from) ?? "",
        until: text(v.until),
        zone: text(v.timezone) ?? "UTC",
        ...gaps(services.get(text(v.service) ?? "")),
      },
    ),
  );
}

/** Books each week of a weekly time that is open for booking, and keeps what came of it. */
export async function bookWeeks(
  ctx: Ctx,
  weekly: RecordShape,
): Promise<{ booked: number; missed: Missed[]; ended: boolean }> {
  const w = weekly.values;
  const personId = text(w.person);
  const staffMember = text(w.staffMember) as string;
  const zone = text(w.timezone) ?? "UTC";
  const location = text(w.location);
  const lengthId = text(w.lengthOption);
  const out = { booked: 0, missed: [] as Missed[], ended: false };
  if (text(w.state) !== "active" || !personId) return out;
  const now = Date.now();
  const today = dateIn(new Date(now).toISOString(), zone);
  const until = text(w.until);
  const found = await serviceAt(ctx, text(w.service) as string, lengthId, location, personId);
  const change: Record<string, unknown> = {};
  const keep = async () => {
    const changed = Object.entries(change).filter(([field, value]) => w[field] !== value);
    if (!changed.length) return;
    await ctx.ops.call("record.update", {
      object: WEEKLY,
      id: weekly.id,
      values: Object.fromEntries(changed),
    });
  };
  if (until && until < today) {
    change.state = "ended";
    await keep();
    return { ...out, ended: true };
  }
  if (!found) return out;
  const { service, length } = found;
  const last = addDays(today, await opensDaysOf(ctx, service));
  const after = text(w.through);
  const start = [text(w.from) ?? today, today, after ? addDays(after, 1) : today].sort().at(-1);
  const coach = (await byIds(ctx, "record.list", STAFF_MEMBER, [staffMember])).get(staffMember);
  const direct = flag(coach?.paysDirect);
  const two = text(w.secondPerson) || text(w.secondName) ? { split: false } : null;
  const price = direct
    ? priceFor(
        length,
        (await extrasOf(ctx, "record.list", text(w.service) as string)).get(staffMember) ?? 0,
        two,
      )
    : null;

  const miss = async (date: string, startsAt: string, reason: MissReason) => {
    out.missed.push({ date, reason });
    // Told once until it is sorted, not every hour or every week.
    // A week booked just now, in this run, sorted it: the next one that waits is told again.
    if (WAITS.has(reason) && flag(change.toldUnpaid ?? w.toldUnpaid)) return;
    try {
      await ctx.ops.call("record.create", {
        object: WEEKLY_MISS,
        values: {
          weekly: weekly.id,
          person: personId,
          service: text(w.service),
          staffMember,
          date,
          startsAt,
          reason,
        },
      });
    } catch (error) {
      // Another run left the same week out.
      if (!(error instanceof OpsCallError) || error.code !== "conflict") throw error;
    }
  };

  let date = firstOn(start as string, num(w.weekday) ?? 1);
  for (let i = 0; i < WEEKS_A_RUN && date <= last && !(until && date > until); i++) {
    const at = num(w.minute) ?? 0;
    const startsAt = momentAt(date, Math.floor(at / 60), at % 60, zone);
    if (Date.parse(startsAt) <= now) {
      change.through = date;
      date = addDays(date, 7);
      continue;
    }
    const values = {
      service: text(w.service),
      ...(lengthId ? { lengthOption: lengthId } : {}),
      staffMember,
      startsAt,
      endsAt: new Date(Date.parse(startsAt) + length.minutes * MINUTE).toISOString(),
      timezone: zone,
      ...(location ? { location } : {}),
    };
    const made = await ctx.ops.call<ListShape>("record.list", {
      object: APPOINTMENT,
      filter: {
        and: [
          { field: "weekly", op: "eq", value: weekly.id },
          { field: "startsAt", op: "eq", value: startsAt },
        ],
      },
      limit: 1,
    });
    let reason: MissReason | null = null;
    if (!made.items.length) {
      const free = await ctx.ops.call<FreeShape & { why?: "away" | "closed" | "busy" | null }>(
        "staffing.free",
        {
          object: APPOINTMENT,
          kind: text(w.service),
          ...(lengthId ? { length: lengthId } : {}),
          providers: [staffMember],
          client: personId,
          ...(location ? { location } : {}),
          at: startsAt,
        },
      );
      reason = free.times.length ? null : (free.why ?? "busy");
      if (!reason) {
        try {
          await ctx.ops.call("record.create", {
            object: APPOINTMENT,
            values: {
              ...values,
              person: personId,
              weekly: weekly.id,
              ...(text(w.secondPerson) ? { secondPerson: text(w.secondPerson) } : {}),
              ...(text(w.secondName) ? { secondName: text(w.secondName) } : {}),
              ...(price ? { owes: true, direct: true, amount: price.amount ?? 0 } : {}),
            },
          });
          out.booked++;
          change.holding = true;
          change.toldUnpaid = false;
        } catch (error) {
          reason = reasonOf(error);
        }
      }
    }
    if (reason === "nothing_pays" && (await pausedNow(ctx, values, personId))) {
      // Paused: kept only when the coach says so, and then nobody is told every week.
      if (flag(w.keepPaused)) change.holding = true;
      else {
        change.state = "ended";
        change.endedFor = "paused";
        out.ended = true;
      }
      break;
    }
    if (reason) await miss(date, startsAt, reason);
    if (reason && WAITS.has(reason)) {
      change.holding = false;
      change.toldUnpaid = true;
      break;
    }
    change.through = date;
    date = addDays(date, 7);
  }
  await keep();
  return out;
}

const TAKEN = "It overlaps a time you already keep for somebody every week. Pick another.";

const MISS_WORDS: Record<MissReason, string> = {
  away: "you are away",
  closed: "the {term:business} is closed",
  busy: "the time is not free",
  nothing_pays: "nothing they hold pays for it",
  on_hold: "their bookings are on hold",
  other: "it could not be booked",
};

const missedOut = z
  .array(
    z.object({
      date: z.string().describe("The local date"),
      reason: z.enum(["away", "closed", "busy", "nothing_pays", "on_hold", "other"]),
    }),
  )
  .describe("Weeks to come that were left out, and why");

export const coachHoldWeekly = defineTool({
  description:
    "The signed-in {term:staffmember} keeps a client the same day and time every week, like one of " +
    "their own one to ones: from a first time (default a week after it), until a date or with no " +
    "end. Nobody else can book the time. Each week is booked as its booking opens, from the " +
    "client's pass or membership; a week the {term:staffmember} is away or the {term:business} is " +
    "closed is left out, and the client is told. Refused when nothing the client holds pays, when " +
    "the time is somebody else's, or where the business does not let {term:staffmembers} do it.",
  input: z.object({
    appointmentId: id.describe("The one it is like: one of their own"),
    startsAt: instant.optional().describe("The first one; left out, the same time a week later"),
    until: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .describe("The last local date it may be on; left out, no end"),
    keepPaused: z
      .boolean()
      .default(false)
      .describe("Keep the time for them while their membership is paused; off, it stops then"),
  }),
  output: z.union([
    z.object({
      result: z.literal("held"),
      weeklyId: z.string(),
      booked: z.number().int().describe("Weeks booked now"),
      missed: missedOut,
      message: z.string(),
    }),
    refused,
  ]),
  risk: "write",
  permission: "bookings:staffmember",
  async handler(input, ctx) {
    const own = await ownSession(ctx, input.appointmentId);
    const person = text(own?.values.person);
    if (!own || !person) return no("not_found", "That is not one of your sessions.");
    const v = own.values;
    const zone = text(v.timezone) ?? "UTC";
    const startsAt = input.startsAt
      ? new Date(input.startsAt).toISOString()
      : weekLater(text(v.startsAt) ?? "", zone);
    if (Date.parse(startsAt) <= Date.now()) {
      return no("too_late", "That time has passed. Pick a later one.");
    }
    const location = text(v.location);
    const lengthId = text(v.lengthOption);
    const serviceId = text(v.service) as string;
    const staffMember = text(v.staffMember) as string;
    const [found, name, profiles] = await Promise.all([
      serviceAt(ctx, serviceId, lengthId, location, person),
      nameOf(ctx, person),
      byIds(ctx, "record.list", STAFF_MEMBER, [staffMember]),
    ]);
    if (!found) {
      return no("not_offered", "That length is not offered any more. Ask the desk to book it.");
    }
    if (found.service.coachWeekly === false) {
      return no("not_offered", "Weekly times are off for this one. A manager can turn them on.");
    }
    const second = text(v.secondPerson) ?? text(v.secondName);
    const direct = flag(profiles.get(staffMember)?.paysDirect);
    if (second && !direct && forTwoOf(found.service) !== "only") {
      return no("not_offered", "A pass pays for one person. Book each week for two at the desk.");
    }
    const date = dateIn(startsAt, zone);
    if (input.until && input.until < date) {
      return no("not_open", "The last day is before the first one. Pick a later day.");
    }
    if (!direct) {
      const { items } = await ctx.ops.call<OptionsShape>("allowance.options", {
        object: APPOINTMENT,
        personId: person,
        values: {
          service: serviceId,
          lengthOption: lengthId,
          startsAt,
          timezone: zone,
          ...(location ? { location } : {}),
        },
      });
      if (!items.some((o) => o.reason === null)) {
        return no(
          "nothing_pays",
          `Nothing ${name ?? "they"} ${name ? "has" : "have"} covers it. They need a new pass first.`,
          { code: "allowance", detail: items[0]?.reason ?? null },
        );
      }
    }
    const [hours = 0, minutes = 0] = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .format(new Date(startsAt))
      .split(":")
      .map(Number);
    const time = {
      weekday: weekdayOf(date),
      minute: hours * 60 + minutes,
      minutes: found.length.minutes,
      from: date,
    };
    const until = input.until ?? null;
    if (await overlapsKept(ctx, staffMember, { ...time, until, zone }, found.service)) {
      return no("taken", TAKEN);
    }
    const caller = staffCaller(ctx);
    let made: RecordShape;
    try {
      made = await ctx.ops.call<RecordShape>("record.create", {
        object: WEEKLY,
        values: {
          person,
          service: serviceId,
          ...(lengthId ? { lengthOption: lengthId } : {}),
          staffMember,
          ...(location ? { location } : {}),
          ...time,
          ...(input.until ? { until: input.until } : {}),
          keepPaused: input.keepPaused,
          holding: true,
          ...(text(v.secondPerson) ? { secondPerson: text(v.secondPerson) } : {}),
          ...(text(v.secondName) ? { secondName: text(v.secondName) } : {}),
          ...(caller?.userId ? { setBy: caller.userId } : {}),
        },
      });
    } catch (error) {
      if (error instanceof OpsCallError && error.code === "conflict") {
        return no("taken", TAKEN);
      }
      throw error;
    }
    const { booked, missed } = await bookWeeks(ctx, made);
    const first = missed[0];
    return {
      result: "held" as const,
      weeklyId: made.id,
      booked,
      missed,
      message: `${name ?? "They"} ${name ? "has" : "have"} ${everyWeek(made.values)}.${
        first ? ` Not booked on ${first.date}: ${MISS_WORDS[first.reason]}.` : ""
      }`,
    };
  },
});

const weeklyOut = z.object({
  id: z.string(),
  person: z.object({ id: z.string(), name: z.string().nullable() }).nullable(),
  service: z.string().nullable(),
  staffMember: z.object({ id: z.string(), name: z.string().nullable() }),
  weekday: z.number().int().describe("1 is Monday"),
  minute: z.number().int().describe("Local start time, in minutes after midnight"),
  minutes: z.number().int(),
  from: z.string(),
  until: z.string().nullable(),
  keepPaused: z.boolean(),
  holding: z.boolean().describe("Nobody else can book it now; false: nothing they hold pays"),
  missed: missedOut,
});

/** Weekly times with their names, and the weeks to come that were left out. */
async function weeklyTimes(
  ctx: Ctx,
  items: RecordShape[],
  reads: { list: "record.list" | "public.list"; missed: "record.list" | "my.list" },
  name: (personId: string) => Promise<string | null>,
): Promise<z.infer<typeof weeklyOut>[]> {
  if (!items.length) return [];
  const [services, staff, misses] = await Promise.all([
    byIds(
      ctx,
      reads.list,
      SERVICE,
      items.map((w) => text(w.values.service)),
    ),
    byIds(
      ctx,
      reads.list,
      STAFF_MEMBER,
      items.map((w) => text(w.values.staffMember)),
    ),
    ctx.ops.call<ListShape>(reads.missed, {
      object: WEEKLY_MISS,
      filter: {
        and: [
          { field: "weekly", op: "in", value: items.map((w) => w.id) },
          { field: "startsAt", op: "gte", value: new Date().toISOString() },
        ],
      },
      sort: { field: "startsAt", direction: "asc" },
      limit: 100,
    }),
  ]);
  return Promise.all(
    items.map(async ({ id: weeklyId, values: v }) => {
      const personId = text(v.person);
      const staffMember = text(v.staffMember) ?? "";
      return {
        id: weeklyId,
        person: personId ? { id: personId, name: await name(personId) } : null,
        service: text(services.get(text(v.service) ?? "")?.title),
        staffMember: { id: staffMember, name: text(staff.get(staffMember)?.name) },
        weekday: num(v.weekday) ?? 1,
        minute: num(v.minute) ?? 0,
        minutes: num(v.minutes) ?? 0,
        from: text(v.from) ?? "",
        until: text(v.until),
        keepPaused: flag(v.keepPaused),
        holding: flag(v.holding),
        missed: misses.items
          .filter((m) => text(m.values.weekly) === weeklyId)
          .map((m) => ({
            date: text(m.values.date) ?? "",
            reason: (text(m.values.reason) ?? "other") as MissReason,
          })),
      };
    }),
  );
}

const byTime = { sort: { field: "weekday", direction: "asc" }, limit: 100 } as const;

/** The times that are on, of one coach or one client, as staff read them. */
async function staffWeekly(ctx: Ctx, field: "staffMember" | "person", value: string) {
  const found = await ctx.ops.call<ListShape>("record.list", {
    object: WEEKLY,
    filter: {
      and: [
        { field: "state", op: "eq", value: "active" },
        { field, op: "eq", value },
      ],
    },
    ...byTime,
  });
  const reads = { list: "record.list", missed: "record.list" } as const;
  return weeklyTimes(ctx, found.items, reads, (personId) => nameOf(ctx, personId));
}

export const coachWeeklyTimes = defineTool({
  description:
    "The times the signed-in {term:staffmember} keeps every week, and for whom, with the weeks to " +
    "come that were left out and why. Never another's. Read-only.",
  input: z.object({}),
  output: z.object({ times: z.array(weeklyOut) }),
  risk: "read",
  permission: "bookings:staffmember",
  async handler(_input, ctx) {
    const me = await ownProfile(ctx);
    return { times: me ? await staffWeekly(ctx, "staffMember", me.id) : [] };
  },
});

export const weeklyTimesFor = defineTool({
  description:
    "The times kept every week for one client (personId) or by one {term:staffmember} " +
    "(staffMemberId), with the weeks to come that were left out and why. Read-only.",
  input: z
    .object({ personId: id.optional(), staffMemberId: id.optional() })
    .refine((i) => (i.personId === undefined) !== (i.staffMemberId === undefined), {
      message: "Give a client or a {term:staffmember}",
    }),
  output: z.object({ times: z.array(weeklyOut) }),
  risk: "read",
  permission: ["bookings:desk", "bookings:appointments"],
  async handler(input, ctx) {
    return {
      times: input.personId
        ? await staffWeekly(ctx, "person", input.personId)
        : await staffWeekly(ctx, "staffMember", input.staffMemberId as string),
    };
  },
});

const stopped = z.union([
  z.object({ result: z.literal("stopped"), weeklyId: z.string(), message: z.string() }),
  refused,
]);
const STOPPED =
  "The weekly time has stopped. What is already booked stays booked until it is cancelled.";
const gone = () => no("not_found", "That weekly time is not there any more.");

const readWeekly = (ctx: Ctx, weeklyId: string) =>
  ctx.ops.call<RecordShape>("record.get", { object: WEEKLY, id: weeklyId }).catch(() => null);

/** Staff stop one: the client is told (weeklyTimeSaid). */
async function stopOne(ctx: Ctx, weekly: RecordShape) {
  if (text(weekly.values.state) === "active") {
    await ctx.ops.call("record.update", {
      object: WEEKLY,
      id: weekly.id,
      from: "active",
      values: { state: "ended", endedFor: "asked", holding: false },
    });
  }
  return { result: "stopped" as const, weeklyId: weekly.id, message: STOPPED };
}

export const coachStopWeekly = defineTool({
  description:
    "Stops a time the signed-in {term:staffmember} keeps every week. Nothing more is booked and " +
    "others can book the time; what is already booked stays booked. The client is told.",
  input: z.object({ weeklyId: id }),
  output: stopped,
  risk: "write",
  permission: "bookings:staffmember",
  async handler(input, ctx) {
    const [found, me] = await Promise.all([readWeekly(ctx, input.weeklyId), ownProfile(ctx)]);
    if (!found || !me || me.id !== text(found.values.staffMember)) return gone();
    return stopOne(ctx, found);
  },
});

export const weeklyTimeStop = defineTool({
  description:
    "Stops a time any {term:staffmember} keeps every week for a client. Nothing more is booked " +
    "and others can book the time; what is already booked stays booked. The client is told.",
  input: z.object({ weeklyId: id }),
  output: stopped,
  risk: "write",
  permission: ["bookings:desk", "bookings:appointments"],
  async handler(input, ctx) {
    const found = await readWeekly(ctx, input.weeklyId);
    return found ? stopOne(ctx, found) : gone();
  },
});

export const myWeeklyTimes = defineTool({
  description:
    "The times a {term:staffmember} keeps every week for the signed-in customer and their " +
    "children, with the weeks to come that were left out and why. Read-only.",
  input: z.object({}),
  output: z.object({ times: z.array(weeklyOut) }),
  risk: "read",
  audiences: ["customer"],
  async handler(_input, ctx) {
    const [found, family] = await Promise.all([
      ctx.ops.call<ListShape>("my.list", {
        object: WEEKLY,
        filter: { field: "state", op: "eq", value: "active" },
        ...byTime,
      }),
      familyOf(ctx),
    ]);
    const names = new Map(
      [family.self, ...family.dependants].map((p) => [p.personId, p.name] as const),
    );
    return {
      times: await weeklyTimes(
        ctx,
        found.items,
        { list: "public.list", missed: "my.list" },
        async (personId) => names.get(personId) ?? null,
      ),
    };
  },
});

export const stopWeeklyTime = defineTool({
  description:
    "Stops a time kept every week for the signed-in customer or their child. Nothing more is " +
    "booked and others can book the time; what is already booked stays booked.",
  input: z.object({ weeklyId: id }),
  output: stopped,
  risk: "write",
  audiences: ["customer"],
  async handler(input, ctx) {
    try {
      await ctx.ops.call("my.update", {
        object: WEEKLY,
        id: input.weeklyId,
        from: "active",
        values: { state: "ended" },
      });
      return { result: "stopped" as const, weeklyId: input.weeklyId, message: STOPPED };
    } catch (error) {
      if (error instanceof OpsCallError && ["not_found", "conflict"].includes(error.code)) {
        return gone();
      }
      throw error;
    }
  },
});

/** One step has 30 seconds: it takes no more than this many, and starts none after this long. */
const GROUP = 25;
const GROUP_MS = 12_000;
/** A step runs once in a run, so each group has one of its own. */
const GROUPS = Array.from({ length: 10 }, (_, i) => `book${i + 1}`);

/** Books the weeks of some of the weekly times, from the one at `from`, and says where it stopped. */
async function bookGroup(ctx: Ctx, ids: readonly string[], from: number) {
  const began = Date.now();
  const out = { booked: 0, missed: 0, failed: 0, next: from };
  while (
    out.next < Math.min(ids.length, from + GROUP) &&
    (out.next === from || Date.now() - began < GROUP_MS)
  ) {
    const weeklyId = ids[out.next++] as string;
    try {
      const weekly = await ctx.ops.call<RecordShape>("record.get", {
        object: WEEKLY,
        id: weeklyId,
      });
      const done = await bookWeeks(ctx, weekly);
      out.booked += done.booked;
      out.missed += done.missed.length;
    } catch {
      // One that can't be read or written keeps nobody else from their week; the next hour tries
      // it again.
      out.failed++;
    }
  }
  return out;
}

/** Every weekly time that is on, looked at each hour: the weeks whose booking has opened. */
export const weeklyTimesBooked = defineAutomation({
  label: "Book one to ones kept every week",
  description:
    "Each hour, books the weeks whose booking has opened for every client a {term:staffmember} " +
    "keeps the same time for, from their pass or membership. A week the {term:staffmember} is " +
    "away or the {term:business} is closed is left out.",
  trigger: { type: "schedule", cron: "7 * * * *" },
  steps: [
    { name: "find", label: "Find the times kept", reads: [WEEKLY] },
    ...GROUPS.map((name, i) => ({
      name,
      label: `Book each week that has opened, part ${i + 1} of ${GROUPS.length}`,
      reads: [SERVICE, LENGTH, STAFF_MEMBER, APPOINTMENT],
      writes: [{ object: APPOINTMENT }, { object: WEEKLY }, { object: WEEKLY_MISS }],
      calls: [
        "staffing.free",
        "allowance.options",
        "extensionSettings.list",
        "location.values.at",
        "order.onPlan",
      ],
    })),
  ],
  async run(_event, step, ctx) {
    const ids = await step.do("find", async () => {
      const all: string[] = [];
      let cursor: string | null | undefined;
      do {
        const page: ListShape = await ctx.ops.call<ListShape>("record.list", {
          object: WEEKLY,
          filter: { field: "state", op: "eq", value: "active" },
          sort: { field: "createdAt", direction: "asc" },
          limit: 100,
          ...(cursor ? { cursor } : {}),
        });
        all.push(...page.items.map((w) => w.id));
        cursor = page.nextCursor;
      } while (cursor);
      // Each hour starts further on, so all have their turn however many a run gets through: by
      // as many as a run always looks at, one a step, so none is passed over in a slow hour.
      const hour = Math.floor(Date.now() / (60 * MINUTE));
      const start = all.length ? (hour * GROUPS.length) % all.length : 0;
      return [...all.slice(start), ...all.slice(0, start)];
    });
    const done = { booked: 0, missed: 0, failed: 0 };
    let next = 0;
    for (const name of GROUPS) {
      if (next >= ids.length) break;
      const from = next;
      const came = await step.do(name, () => bookGroup(ctx, ids, from));
      done.booked += came.booked;
      done.missed += came.missed;
      done.failed += came.failed;
      next = came.next;
    }
    return { ...done, left: ids.length - next };
  },
});

/** "tue": which of the declared weekdays an email says. */
const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export const weeklyTimeSaid = defineAutomation({
  label: "One to one kept every week, or stopped",
  description:
    "When a {term:staffmember} keeps a client the same time every week, or it is stopped by the " +
    "{term:business} or because they paused, emails them. One the {term:customer} stopped " +
    "themselves sends nothing. Routine email: One to ones every week.",
  trigger: { type: "record", object: WEEKLY, on: ["created", "updated"] },
  rails: { debounceSeconds: 0 },
  connections: [MAIL],
  steps: [
    { name: "compose", label: "Read what was kept or stopped", reads: [WEEKLY] },
    { name: "send", label: "Email the {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const weeklyId = event.record?.id;
    const made = !event.change || event.change.action === "created";
    if (!weeklyId || !(made || event.change?.diff.state)) return { skipped: "nothing to say" };
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      const { values: v } = await ctx.ops.call<RecordShape>("record.get", {
        object: WEEKLY,
        id: weeklyId,
      });
      const weekday = DAY_KEYS[(num(v.weekday) ?? 1) - 1] ?? "mon";
      const minute = num(v.minute) ?? 0;
      const first = momentAt(
        text(v.from) ?? "",
        Math.floor(minute / 60),
        minute % 60,
        text(v.timezone) ?? "UTC",
      );
      const values = { weekday, first };
      if (made) {
        return text(v.state) === "active" ? [{ record: weeklyId, message: "kept", values }] : [];
      }
      const why = text(v.endedFor);
      if (text(v.state) !== "ended" || !why) return [];
      return [{ record: weeklyId, message: why === "paused" ? "paused" : "stopped", values }];
    });
    if (!sends.length) return { sent: 0 };
    return step.do("send", () => sendAll(ctx, "oneToOneWeekly", sends));
  },
});

export const weeklyWeekMissed = defineAutomation({
  label: "One to one week not booked",
  description:
    "When a week of a time kept for somebody could not be booked, emails them why, once: the " +
    "{term:staffmember} is away, the {term:business} is closed, the time was not free, or nothing " +
    "they hold pays. Routine email: One to one weeks not booked.",
  trigger: { type: "record", object: WEEKLY_MISS, on: ["created"] },
  connections: [MAIL],
  steps: [
    { name: "compose", label: "Read which week and why", reads: [WEEKLY_MISS] },
    { name: "send", label: "Email the {term:customer} (and their guardians)" },
  ],
  async run(event, step, ctx) {
    const missId = event.record?.id;
    if (!missId) return { skipped: "no week" };
    const sends = await step.do("compose", async (): Promise<Send[]> => {
      const { values: v } = await ctx.ops.call<RecordShape>("record.get", {
        object: WEEKLY_MISS,
        id: missId,
      });
      const when = text(v.startsAt);
      if (!when || Date.parse(when) <= Date.now()) return [];
      const reason = (text(v.reason) ?? "other") as MissReason;
      // The week is worked out here, so it is passed on as a moment, which the host words.
      return [{ record: missId, message: MISS_MESSAGE[reason], values: { when } }];
    });
    if (!sends.length) return { sent: 0 };
    return step.do("send", () => sendAll(ctx, "oneToOneMissed", sends));
  },
});
/** Which message says each reason. */
const MISS_MESSAGE: Record<MissReason, string> = {
  away: "away",
  closed: "closed",
  busy: "notFree",
  nothing_pays: "unpaid",
  on_hold: "onHold",
  other: "refused",
};

export const weeklyAutomations = { weeklyTimesBooked, weeklyTimeSaid, weeklyWeekMissed };

export const weeklyOneToOneTools = {
  coachHoldWeekly,
  coachWeeklyTimes,
  coachStopWeekly,
  weeklyTimesFor,
  weeklyTimeStop,
  myWeeklyTimes,
  stopWeeklyTime,
};
