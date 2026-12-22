// Usual hours (stage 104 step 8, ADR 1389). A trade crew works the same hours every week, so a
// person has usual hours, and a day that differs is an exception; nobody fills shifts.
//
// Nothing new is kept for when someone works: a person's usual hours are weekly duty series of
// the pack's hours duty (`duty.usualHours`) with them as the regular person, and the host makes
// their dated shifts ahead as it does any series' (`recurring`). An exception is that day's shift
// with other times, or a shift of its own on a day not usually worked. So the host's rules hold
// here as everywhere: nobody is on two shifts at once, time off is the host's, and a person's
// week reads the same in the roster. A weekday not worked can carry a reason (`dayoff`): giving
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
  lineAt,
  localOf,
  paidMinutes,
  paidMinutesAWeek,
  sameLine,
  WEEKDAY_KEYS,
  type Weekday,
  weekdayLabel,
  weekdayOf,
} from "./hours.ts";

const MANAGE = "rostering:manage";
const DUTY = "rostering.duty";
const SERIES = "rostering.dutyseries";
const SHIFT = "rostering.shift";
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

const text = (value: unknown): string | null => (typeof value === "string" && value ? value : null);
const num = (value: unknown): number => (typeof value === "number" ? value : 0);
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

/** The duties whose series are usual hours. With `make`, the first use makes one. */
async function hoursDuties(ctx: ExtensionContext, make = false): Promise<string[]> {
  const found = await all(ctx, DUTY, { field: "usualHours", op: "eq", value: true }, 20);
  if (found.length || !make) return found.map((duty) => duty.id);
  const made = await ctx.ops.call<HostRecord>("record.create", {
    object: DUTY,
    values: { name: "Work", usualHours: true, lengthMinutes: 480 },
  });
  return [made.id];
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

function lineOf(series: HostRecord): Line {
  const v = series.values;
  const days = Array.isArray(v.weekdays) ? v.weekdays : [];
  return {
    id: series.id,
    days: WEEKDAY_KEYS.filter((day) => days.includes(day)),
    starts: text(v.time) ?? "00:00",
    length: num(v.length),
    breakMinutes: num(v.breakMinutes),
    firstDate: text(v.firstDate) ?? "",
    lastDate: text(v.lastDate),
  };
}

/** The live hours series, of one person or of everyone, by account. */
async function hoursSeries(ctx: ExtensionContext, duties: readonly string[], who?: string) {
  const by = new Map<string, Line[]>();
  if (!duties.length) return by;
  const active: Filter = { field: "state", op: "eq", value: "active" };
  const found = await all(
    ctx,
    SERIES,
    who ? { and: [active, { field: "staff", op: "eq", value: who }] } : active,
  );
  for (const series of found) {
    const person = idOf(series.values.staff);
    if (!person || !duties.includes(idOf(series.values.duty) ?? "")) continue;
    by.set(person, [...(by.get(person) ?? []), lineOf(series)]);
  }
  return by;
}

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
  const duties = await hoursDuties(ctx);
  const lines = (await hoursSeries(ctx, duties, who)).get(who) ?? [];
  const current = lines.filter((line) => onDate(line, today));
  return {
    account: who,
    lines: current,
    later: lines.filter((line) => line.firstDate > today),
    daysOff: (await daysOffOf(ctx, who)).map(({ weekday, reason }) => ({ weekday, reason })),
    paidMinutes: paidMinutesAWeek(current),
  };
}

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
    "reason. Their shifts from that date follow; hours that do not change are left as they are, " +
    "with any day changed by hand. No lines: the person has no usual hours from then. Refused " +
    "if two sets overlap on a day or a day is both worked and not worked; the host refuses " +
    "hours that would put them on two shifts at once. Whoever rosters; an assistant may ask, " +
    "and a person applies it.",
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
    const { today } = await now(ctx);
    const from = input.from ?? today;
    if (from < today) throw refuse("hours_in_the_past", "Usual hours change from today or later");
    const problem = hoursProblem(input.lines, input.daysOff);
    if (problem) throw refuse("hours_problem", problem);

    const duties = await hoursDuties(ctx, input.lines.length > 0);
    const had = (await hoursSeries(ctx, duties, input.account)).get(input.account) ?? [];
    // Hours that go on unchanged are left alone, so a day already changed by hand stays as it is.
    const stays = new Set<string>();
    const wanted = input.lines.filter((line) => {
      const same = had.find(
        (h) => !stays.has(h.id) && h.lastDate === null && h.firstDate <= from && sameLine(h, line),
      );
      if (same) stays.add(same.id);
      return !same;
    });
    for (const line of had) {
      if (stays.has(line.id)) continue;
      if (line.firstDate >= from) {
        // It never applies from this date: ended whole.
        await ctx.ops.call("record.update", {
          object: SERIES,
          id: line.id,
          values: { state: "ended" },
        });
      } else if (line.lastDate === null || line.lastDate >= from) {
        await ctx.ops.call("record.update", {
          object: SERIES,
          id: line.id,
          values: { lastDate: addDays(from, -1) },
        });
      }
    }
    for (const line of wanted) {
      await ctx.ops.call("record.create", {
        object: SERIES,
        values: {
          duty: duties[0],
          weekdays: line.days,
          time: line.starts,
          length: line.length,
          breakMinutes: line.breakMinutes,
          firstDate: from,
          staff: input.account,
        },
      });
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
  shifts: z.array(
    z.object({
      id: z.string(),
      startsAt: z.string(),
      endsAt: z.string(),
      breakMinutes: z.number(),
      paidMinutes: z.number(),
      asUsual: z.boolean().describe("False: an exception, that day only"),
    }),
  ),
});

/** The person's hours shifts that start in a span of instants, scheduled ones only. */
async function hoursShifts(
  ctx: ExtensionContext,
  duties: readonly string[],
  from: string,
  to: string,
  who?: string,
) {
  if (!duties.length) return [];
  const found = await all(ctx, SHIFT, {
    and: [
      { field: "startsAt", op: "gte", value: from },
      { field: "startsAt", op: "lt", value: to },
      { field: "state", op: "eq", value: "scheduled" },
      ...(who ? [{ field: "staff", op: "eq", value: who }] : []),
    ],
  });
  return found.filter((shift) => duties.includes(idOf(shift.values.duty) ?? ""));
}

/** The instants that surely hold every shift starting on these local dates, in any zone. */
const around = (first: string, last: string) => ({
  from: new Date(Date.parse(`${first}T00:00:00Z`) - 14 * 3_600_000).toISOString(),
  to: new Date(Date.parse(`${addDays(last, 1)}T00:00:00Z`) + 14 * 3_600_000).toISOString(),
});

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
    const duties = await hoursDuties(ctx);
    const series = await hoursSeries(ctx, duties);
    const span = around(input.from, last);
    const shifts = await hoursShifts(ctx, duties, span.from, span.to);
    const reasons = await daysOffOf(ctx);
    const names = new Map(
      (
        await ctx.ops.call<{ people: { account: string; name: string }[] }>("staffing.people", {})
      ).people.map((p) => [p.account, p.name]),
    );
    const accounts = new Set([
      ...series.keys(),
      ...shifts.flatMap((shift) => idOf(shift.values.staff) ?? []),
    ]);
    const people = [...accounts].map((who) => {
      const all = series.get(who) ?? [];
      const current = all.filter(
        (line) => line.firstDate <= last && (line.lastDate ?? last) >= input.from,
      );
      let weekMinutes = 0;
      const days = dates.map((date) => {
        const day = weekdayOf(date);
        const lines = all.filter((line) => onDate(line, date));
        const usual = lineAt(lines, day);
        const mine = shifts
          .filter((shift) => idOf(shift.values.staff) === who)
          .flatMap((shift) => {
            const startsAt = text(shift.values.startsAt);
            const endsAt = text(shift.values.endsAt);
            if (!startsAt || !endsAt) return [];
            const at = localOf(startsAt, zone);
            if (at.date !== date) return [];
            const minutes = Math.round((Date.parse(endsAt) - Date.parse(startsAt)) / 60_000);
            const breakMinutes = num(shift.values.breakMinutes);
            const line = lineAt(lines, day, at.time);
            const paid = Math.max(0, minutes - breakMinutes);
            weekMinutes += paid;
            return [
              {
                id: shift.id,
                startsAt,
                endsAt,
                breakMinutes,
                paidMinutes: paid,
                asUsual:
                  line !== null && line.length === minutes && line.breakMinutes === breakMinutes,
              },
            ];
          })
          .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
        return {
          date,
          weekday: day,
          usual: usual
            ? { starts: usual.starts, length: usual.length, breakMinutes: usual.breakMinutes }
            : null,
          off: reasons.find((r) => r.account === who && r.weekday === day)?.reason ?? null,
          shifts: mine,
        };
      });
      return {
        account: who,
        name: names.get(who) ?? null,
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

const was = z
  .object({ startsAt: z.string(), endsAt: z.string(), breakMinutes: z.number() })
  .nullable()
  .describe("The day's hours before the exception; null when the day had none");
const instant = z.string().datetime({ offset: true });

export const addException = defineTool({
  description:
    "Give one person different hours on one day, that day only: an extra morning, an early " +
    "finish, a Saturday. A day they already work has its hours changed; a day they do not gets " +
    "hours of its own. Their usual hours stay as they are. On a weekday marked not worked with " +
    "a reason (TAFE) it is refused once, saying why (`usually_off`), and goes ahead with " +
    "`anyway`. The host refuses hours that would put them on two shifts at once. Answers what " +
    "the day was, for `undoException`. Whoever rosters; an assistant may ask, and a person " +
    "applies it.",
  input: z.object({
    account,
    date: localDate.describe("The local date the hours start on"),
    startsAt: instant,
    endsAt: instant,
    breakMinutes: z.number().int().min(0).max(600).default(0),
    anyway: z.boolean().optional().describe("Go ahead on a day marked not worked"),
  }),
  output: z.object({ shiftId: z.string(), was }),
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
    const duties = await hoursDuties(ctx, true);
    const span = around(input.date, input.date);
    const there = (await hoursShifts(ctx, duties, span.from, span.to, input.account)).filter(
      (shift) => localOf(text(shift.values.startsAt) ?? "", zone).date === input.date,
    );
    const first = there[0];
    if (first) {
      const before = {
        startsAt: text(first.values.startsAt) ?? input.startsAt,
        endsAt: text(first.values.endsAt) ?? input.endsAt,
        breakMinutes: num(first.values.breakMinutes),
      };
      await ctx.ops.call("record.update", {
        object: SHIFT,
        id: first.id,
        values: {
          startsAt: input.startsAt,
          endsAt: input.endsAt,
          breakMinutes: input.breakMinutes,
        },
      });
      return { shiftId: first.id, was: before };
    }
    const made = await ctx.ops.call<HostRecord>("record.create", {
      object: SHIFT,
      values: {
        duty: duties[0],
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        timezone: zone,
        staff: input.account,
        breakMinutes: input.breakMinutes,
      },
    });
    return { shiftId: made.id, was: null };
  },
});

export const undoException = defineTool({
  description:
    "Take back an exception just added: the day goes back to the hours it had (`was`, as " +
    "addException answered), or to none when it had none. Only a shift of someone's hours. " +
    "Whoever rosters; an assistant may ask, and a person applies it.",
  input: z.object({ shiftId: z.string().min(1).max(64), was }),
  output: z.object({ shiftId: z.string(), removed: z.boolean() }),
  risk: "write",
  permission: MANAGE,
  personApproves: true,
  async handler(input, ctx) {
    const shift = await ctx.ops.call<HostRecord>("record.get", {
      object: SHIFT,
      id: input.shiftId,
    });
    const duties = await hoursDuties(ctx);
    if (!duties.includes(idOf(shift.values.duty) ?? "")) {
      throw refuse("not_hours", "That shift is not part of anyone's hours");
    }
    if (!input.was) {
      await ctx.ops.call("record.delete", { object: SHIFT, id: shift.id });
      return { shiftId: shift.id, removed: true };
    }
    await ctx.ops.call("record.update", { object: SHIFT, id: shift.id, values: input.was });
    return { shiftId: shift.id, removed: false };
  },
});

export type { DayOff, HoursLine };
