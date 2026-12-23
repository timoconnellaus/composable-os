// Usual hours (stage 104 step 8, ADR 1389). A trade crew works the same hours every week, so a
// person has usual hours, and a day that differs is an exception; nobody fills shifts.
//
// Nothing new is kept for when someone works: a person's usual hours are their weekly open hours
// in the host (`staffing.hours.*`, ADR 0762), each with its unpaid break, and an exception is
// that day's own hours there (kind `day`), which stand in place of the weekly ones. Hours say
// when someone is at work, not what they are on: they claim nobody's time, so a visit or a shift
// is booked inside them as before. A weekday not worked can carry a reason (`dayoff`): giving
// hours on such a day is refused once, saying why, and goes ahead when the caller says so.
//
// Whoever rosters (`rostering:manage`). Changing hours is a person's act: an assistant may ask,
// and a person applies it.
import { defineTool, type ExtensionContext, OpsCallError, z } from "@composable-os/sdk";
import {
  addDays,
  DAY_OFF_REASON_KEYS,
  type DayOff,
  type DayOffReason,
  type HoursLine,
  hoursProblem,
  instantAt,
  lineAt,
  localOf,
  minutesOf,
  paidMinutes,
  paidMinutesAWeek,
  sameLine,
  timeOf,
  WEEKDAY_KEYS,
  type Weekday,
  weekdayLabel,
  weekdayOf,
} from "./hours.ts";

const MANAGE = "rostering:manage";
const DAY_OFF = "rostering.dayoff";

interface HostRecord {
  id: string;
  title: string | null;
  values: Record<string, unknown>;
}
interface Page {
  items: HostRecord[];
  nextCursor?: string | null;
}
type Filter = { field: string; op: string; value?: unknown } | { and: Filter[] } | { or: Filter[] };

/** One of the host's hours entries (`staffing.hours.list`). */
interface Entry {
  id: string;
  account: string;
  name: string;
  kind: "weekly" | "extra" | "day";
  weekdays: string[];
  startTime: string | null;
  endTime: string | null;
  fromDate: string | null;
  untilDate: string | null;
  startsAt: string | null;
  endsAt: string | null;
  zone: string;
  onlyFor: { object: string; id: string }[];
  breakMinutes: number;
}

const text = (value: unknown): string | null => (typeof value === "string" && value ? value : null);
/** The id a relation or a user field holds, whichever way the host answers it. */
const idOf = (value: unknown): string | null => {
  if (typeof value === "string") return value || null;
  if (value && typeof value === "object" && "id" in value)
    return text((value as { id: unknown }).id);
  return null;
};
const refuse = (rule: string, message: string, extra: Record<string, unknown> = {}) =>
  new OpsCallError("conflict", message, { rule, ...extra });

async function all(ctx: ExtensionContext, object: string, filter?: Filter, max = 2000) {
  const found: HostRecord[] = [];
  let cursor: string | null | undefined;
  do {
    const page = await ctx.ops.call<Page>("record.list", {
      object,
      limit: 100,
      ...(filter ? { filter } : {}),
      ...(cursor ? { cursor } : {}),
    });
    found.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor && found.length < max);
  return found.slice(0, max);
}

/** The organisation's zone and today's date there. */
const now = (ctx: ExtensionContext) =>
  ctx.ops.call<{ zone: string; today: string }>("staffing.me", {});

/**
 * The host's hours entries that apply between two local dates, of one person or of everyone:
 * those open for every kind of work. Hours for some kinds only (a coach's assessments) are an
 * appointment book's, and are left as they are.
 */
async function entries(ctx: ExtensionContext, from: string, to: string | null, who?: string) {
  const found = await ctx.ops.call<{ items: Entry[] }>("staffing.hours.list", {
    from,
    ...(to ? { to } : {}),
    ...(who ? { account: who } : {}),
  });
  return found.items.filter((entry) => entry.onlyFor.length === 0);
}

const weekday = z.enum(WEEKDAY_KEYS);
const reason = z.enum(DAY_OFF_REASON_KEYS);
const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "a date, YYYY-MM-DD");
const account = z.string().min(1).max(64);
const lineInput = z.object({
  days: z.array(weekday).min(1).max(7),
  starts: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "a time, HH:MM"),
  length: z.number().int().min(5).max(1440).describe("Minutes from start to finish"),
  breakMinutes: z.number().int().min(0).max(600).default(0).describe("Unpaid"),
});
const lineShape = lineInput.extend({
  id: z.string(),
  firstDate: z.string(),
  lastDate: z.string().nullable(),
});
type Line = z.infer<typeof lineShape>;
const dayOffShape = z.object({ weekday, reason });
const usualShape = z.object({
  account: z.string(),
  lines: z.array(lineShape).describe("The hours that apply today"),
  later: z.array(lineShape).describe("Hours set to start on a later date"),
  daysOff: z.array(dayOffShape).describe("Weekdays not worked that carry a reason"),
  paidMinutes: z.number().describe("Paid minutes in a usual week"),
});

/** A weekly entry as a line of usual hours. */
function lineOf(entry: Entry): Line {
  const starts = (entry.startTime ?? "00:00").slice(0, 5);
  const ends = (entry.endTime ?? "00:00").slice(0, 5);
  const span = minutesOf(ends) - minutesOf(starts);
  return {
    id: entry.id,
    days: WEEKDAY_KEYS.filter((day) => entry.weekdays.includes(day)),
    starts,
    // An end at or before the start runs into the next day.
    length: span > 0 ? span : span + 1440,
    breakMinutes: entry.breakMinutes,
    firstDate: entry.fromDate ?? "",
    lastDate: entry.untilDate,
  };
}

const linesOf = (found: readonly Entry[], who: string) =>
  found.filter((entry) => entry.kind === "weekly" && entry.account === who).map(lineOf);

async function daysOffOf(ctx: ExtensionContext, who?: string) {
  const found = await all(ctx, DAY_OFF, who ? { field: "staff", op: "eq", value: who } : undefined);
  return found.flatMap((row) => {
    const person = idOf(row.values.staff);
    const day = weekday.safeParse(row.values.weekday);
    const why = reason.safeParse(row.values.reason);
    return person && day.success && why.success
      ? [{ id: row.id, account: person, weekday: day.data, reason: why.data }]
      : [];
  });
}

/** Whether a line applies on a local date. */
const onDate = (line: Line, date: string) =>
  line.firstDate <= date && (line.lastDate === null || line.lastDate >= date);

async function readUsual(ctx: ExtensionContext, who: string, today: string) {
  const lines = linesOf(await entries(ctx, today, null, who), who);
  const current = lines.filter((line) => onDate(line, today));
  return {
    account: who,
    lines: current,
    later: lines.filter((line) => line.firstDate > today),
    daysOff: (await daysOffOf(ctx, who)).map(({ weekday, reason }) => ({ weekday, reason })),
    paidMinutes: paidMinutesAWeek(current),
  };
}

/** A line as the host keeps it: weekly hours from a date, until another when it stops. */
const weekly = (line: HoursLine, zone: string, fromDate: string, untilDate?: string) => ({
  kind: "weekly",
  weekdays: line.days,
  startTime: line.starts,
  endTime: timeOf(minutesOf(line.starts) + line.length),
  breakMinutes: line.breakMinutes,
  fromDate,
  ...(untilDate ? { untilDate } : {}),
  zone,
});

export const usualHours = defineTool({
  description:
    "One person's usual hours: the days they work each week, when each starts, its length and " +
    "its unpaid break, hours set to start on a later date, and the weekdays they do not work " +
    "that carry a reason (TAFE, training, a rostered day off). Whoever rosters.",
  input: z.object({ account }),
  output: usualShape,
  risk: "read",
  permission: MANAGE,
  async handler(input, ctx) {
    const { today } = await now(ctx);
    return readUsual(ctx, input.account, today);
  },
});

export const setUsualHours = defineTool({
  description:
    "Set one person's usual hours from a date (today when left out, never earlier): every set " +
    "of days with its start, length and unpaid break, and the weekdays not worked that carry a " +
    "reason. Hours that do not change are left as they are, and so is a day given hours of its " +
    "own. No lines: the person has no usual hours from then. Refused if two sets overlap on a " +
    "day or a day is both worked and not worked. Hours say when someone is at work: what they " +
    "are booked on is not changed. Whoever rosters; an assistant may ask, and a person applies it.",
  input: z.object({
    account,
    lines: z.array(lineInput).max(14),
    daysOff: z.array(dayOffShape).max(7).default([]),
    from: localDate.optional(),
  }),
  output: usualShape,
  risk: "write",
  permission: MANAGE,
  personApproves: true,
  async handler(input, ctx) {
    const { today, zone } = await now(ctx);
    const from = input.from ?? today;
    if (from < today) throw refuse("hours_in_the_past", "Usual hours change from today or later");
    const problem = hoursProblem(input.lines, input.daysOff);
    if (problem) throw refuse("hours_problem", problem);

    const had = linesOf(await entries(ctx, from, null, input.account), input.account);
    // Hours that go on unchanged are left alone.
    const stays = new Set<string>();
    const wanted = input.lines.filter((line) => {
      const same = had.find(
        (h) => !stays.has(h.id) && h.lastDate === null && h.firstDate <= from && sameLine(h, line),
      );
      if (same) stays.add(same.id);
      return !same;
    });
    // The new hours go in before the old ones end: a tool's writes are not one write, and if
    // one is refused part way the person is left with more hours than asked, never with none.
    for (const line of wanted) {
      await ctx.ops.call("staffing.hours.set", {
        account: input.account,
        ...weekly(line, zone, from),
      });
    }
    for (const line of had) {
      if (stays.has(line.id)) continue;
      if (line.firstDate >= from) {
        // It never applies from this date: removed whole.
        await ctx.ops.call("staffing.hours.clear", { id: line.id });
      } else {
        await ctx.ops.call("staffing.hours.set", {
          id: line.id,
          ...weekly(line, zone, line.firstDate, addDays(from, -1)),
        });
      }
    }

    const reasons = await daysOffOf(ctx, input.account);
    for (const row of reasons) {
      const next = input.daysOff.find((d) => d.weekday === row.weekday);
      if (!next) await ctx.ops.call("record.delete", { object: DAY_OFF, id: row.id });
      else if (next.reason !== row.reason) {
        await ctx.ops.call("record.update", {
          object: DAY_OFF,
          id: row.id,
          values: { reason: next.reason },
        });
      }
    }
    for (const day of input.daysOff) {
      if (reasons.some((row) => row.weekday === day.weekday)) continue;
      await ctx.ops.call("record.create", {
        object: DAY_OFF,
        values: {
          title: weekdayLabel(day.weekday),
          staff: input.account,
          weekday: day.weekday,
          reason: day.reason,
        },
      });
    }
    return readUsual(ctx, input.account, from);
  },
});

const dayShape = z.object({
  date: z.string(),
  weekday,
  usual: z
    .object({ starts: z.string(), length: z.number(), breakMinutes: z.number() })
    .nullable()
    .describe("What they usually work that day; null on a day not usually worked"),
  off: reason.nullable().describe("Why the day is not usually worked, when a reason was given"),
  hours: z.array(
    z.object({
      startsAt: z.string(),
      endsAt: z.string(),
      breakMinutes: z.number(),
      paidMinutes: z.number(),
      asUsual: z.boolean().describe("False: an exception, that day only"),
    }),
  ),
});

/** The hours of an entry that is a range of instants (a day's own, or extra hours). */
function spanOf(entry: Entry) {
  if (!entry.startsAt || !entry.endsAt) return null;
  const minutes = Math.round((Date.parse(entry.endsAt) - Date.parse(entry.startsAt)) / 60_000);
  return {
    startsAt: new Date(entry.startsAt).toISOString(),
    endsAt: new Date(entry.endsAt).toISOString(),
    breakMinutes: entry.breakMinutes,
    paidMinutes: Math.max(0, minutes - entry.breakMinutes),
    asUsual: false,
  };
}

export const hoursWeek = defineTool({
  description:
    "Seven days of everyone's hours from a date: for each person with usual hours, their usual " +
    "lines and paid minutes a week, and for each day what they usually work, why not when a " +
    "reason was given, and the hours they are down for that day, marked when they differ from " +
    "the usual (an exception), with the week's paid minutes. Whoever rosters.",
  input: z.object({ from: localDate }),
  output: z.object({
    zone: z.string(),
    dates: z.array(z.string()),
    people: z.array(
      z.object({
        account: z.string(),
        name: z.string().nullable(),
        lines: z.array(lineShape),
        usualMinutes: z.number(),
        weekMinutes: z.number(),
        days: z.array(dayShape),
      }),
    ),
  }),
  risk: "read",
  permission: MANAGE,
  async handler(input, ctx) {
    const { zone } = await now(ctx);
    const dates = Array.from({ length: 7 }, (_, i) => addDays(input.from, i));
    const last = dates[6] ?? input.from;
    // A day either side: an entry is kept as instants, and its local date may be the next one.
    const found = await entries(ctx, addDays(input.from, -1), addDays(last, 1));
    const reasons = await daysOffOf(ctx);
    const names = new Map(found.map((entry) => [entry.account, entry.name]));
    const people = [...names.keys()].map((who) => {
      const mine = found.filter((entry) => entry.account === who);
      const all = linesOf(mine, who);
      const current = all.filter(
        (line) => line.firstDate <= last && (line.lastDate ?? last) >= input.from,
      );
      let weekMinutes = 0;
      const days = dates.map((date) => {
        const day = weekdayOf(date);
        const lines = all.filter((line) => onDate(line, date) && line.days.includes(day));
        const own = mine.find((entry) => entry.kind === "day" && entry.fromDate === date);
        const extra = mine.filter(
          (entry) =>
            entry.kind === "extra" &&
            entry.startsAt !== null &&
            localOf(entry.startsAt, zone).date === date,
        );
        const hours = [
          // A day's own hours stand in place of its usual ones.
          ...(own
            ? [spanOf(own)]
            : lines.map((line) => {
                const startsAt = instantAt(date, line.starts, zone);
                return {
                  startsAt,
                  endsAt: new Date(Date.parse(startsAt) + line.length * 60_000).toISOString(),
                  breakMinutes: line.breakMinutes,
                  paidMinutes: paidMinutes(line),
                  asUsual: true,
                };
              })),
          ...extra.map(spanOf),
        ]
          .flatMap((span) => (span ? [span] : []))
          .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
        for (const span of hours) weekMinutes += span.paidMinutes;
        const usual = lineAt(lines, day);
        return {
          date,
          weekday: day,
          usual: usual
            ? { starts: usual.starts, length: usual.length, breakMinutes: usual.breakMinutes }
            : null,
          off: reasons.find((r) => r.account === who && r.weekday === day)?.reason ?? null,
          hours,
        };
      });
      return {
        account: who,
        name: names.get(who) || null,
        lines: current,
        usualMinutes: current.reduce((sum, line) => sum + paidMinutes(line) * line.days.length, 0),
        weekMinutes,
        days,
      };
    });
    people.sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
    return { zone, dates, people };
  },
});

const instant = z.string().datetime({ offset: true });
const was = z
  .object({ startsAt: instant, endsAt: instant, breakMinutes: z.number().int().min(0).max(600) })
  .nullable()
  .describe("The day's own hours before the exception; null when it had none");

/** The person's own hours for a local date, if the day has any. */
async function dayEntry(ctx: ExtensionContext, who: string, date: string) {
  const found = await entries(ctx, addDays(date, -1), addDays(date, 1), who);
  return found.find((entry) => entry.kind === "day" && entry.fromDate === date) ?? null;
}

/** An instant as the local date and time the host's hours are given in. */
const localStamp = (at: string, zone: string) => {
  const local = localOf(at, zone);
  return `${local.date}T${local.time}`;
};

export const addException = defineTool({
  description:
    "Give one person different hours on one day, that day only: a late start, an early " +
    "finish, a Saturday. The day's hours stand in place of what they usually work then; their " +
    "usual hours stay as they are. On a weekday marked not worked with a reason (TAFE) it is " +
    "refused once, saying why (`usually_off`), and goes ahead with `anyway`. Hours say when " +
    "someone is at work: what they are booked on is not changed. Answers what the day had, for " +
    "`undoException`. Whoever rosters; an assistant may ask, and a person applies it.",
  input: z.object({
    account,
    date: localDate.describe("The local date the hours start on"),
    startsAt: instant,
    endsAt: instant,
    breakMinutes: z.number().int().min(0).max(600).default(0),
    anyway: z.boolean().optional().describe("Go ahead on a day marked not worked"),
  }),
  output: z.object({ account: z.string(), date: z.string(), was }),
  risk: "write",
  permission: MANAGE,
  personApproves: true,
  async handler(input, ctx) {
    const { zone, today } = await now(ctx);
    const minutes = (Date.parse(input.endsAt) - Date.parse(input.startsAt)) / 60_000;
    if (!(minutes >= 5 && minutes <= 1440)) {
      throw refuse("hours_problem", "The finish is after the start, on the same day or the next");
    }
    if (input.breakMinutes >= minutes)
      throw refuse("hours_problem", "The break is longer than the day");
    if (localOf(input.startsAt, zone).date !== input.date) {
      throw refuse("hours_problem", "The hours start on another day");
    }
    if (input.date < today) throw refuse("hours_in_the_past", "That day has passed");
    const day: Weekday = weekdayOf(input.date);
    const off = (await daysOffOf(ctx, input.account)).find((row) => row.weekday === day);
    if (off && !input.anyway) {
      throw refuse("usually_off", `They do not usually work ${weekdayLabel(day)}s`, {
        weekday: day,
        reason: off.reason satisfies DayOffReason,
      });
    }
    const before = await dayEntry(ctx, input.account, input.date);
    // The host keeps one entry for the day: a second changes the first.
    await ctx.ops.call("staffing.hours.set", {
      account: input.account,
      kind: "day",
      startsAt: localStamp(input.startsAt, zone),
      endsAt: localStamp(input.endsAt, zone),
      breakMinutes: input.breakMinutes,
      zone,
    });
    return {
      account: input.account,
      date: input.date,
      was:
        before?.startsAt && before.endsAt
          ? {
              startsAt: new Date(before.startsAt).toISOString(),
              endsAt: new Date(before.endsAt).toISOString(),
              breakMinutes: before.breakMinutes,
            }
          : null,
    };
  },
});

export const undoException = defineTool({
  description:
    "Take back an exception just added: the day goes back to the hours of its own it had " +
    "(`was`, as addException answered), or to what the person usually works when it had none. " +
    "Refused when the day has no hours of its own (`not_hours`). Whoever rosters; an assistant " +
    "may ask, and a person applies it.",
  input: z.object({ account, date: localDate, was }),
  output: z.object({ removed: z.boolean() }),
  risk: "write",
  permission: MANAGE,
  personApproves: true,
  async handler(input, ctx) {
    const { today, zone } = await now(ctx);
    // As adding one: a day gone by keeps the hours it had.
    if (input.date < today) throw refuse("hours_in_the_past", "That day has passed");
    const entry = await dayEntry(ctx, input.account, input.date);
    if (!entry) throw refuse("not_hours", "That day has no hours of its own");
    if (!input.was) {
      await ctx.ops.call("staffing.hours.clear", { id: entry.id });
      return { removed: true };
    }
    if (localOf(input.was.startsAt, zone).date !== input.date) {
      throw refuse("hours_problem", "The hours start on another day");
    }
    await ctx.ops.call("staffing.hours.set", {
      id: entry.id,
      kind: "day",
      startsAt: localStamp(input.was.startsAt, zone),
      endsAt: localStamp(input.was.endsAt, zone),
      breakMinutes: input.was.breakMinutes,
      zone,
    });
    return { removed: false };
  },
});

export type { DayOff, HoursLine };
