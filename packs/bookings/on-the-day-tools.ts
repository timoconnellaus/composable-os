// What staff do on the day of a class (stage 173): keep a small class on, put another staff member
// on it, let somebody back in after their place was given away, sort who is here into groups, and
// see who has stopped coming. A walk-in is bookFor with walkIn. The host holds every rule.
import {
  defineTool,
  type ExtensionContext,
  type ObjectSpec,
  OpsCallError,
  z,
} from "@composable-os/sdk";
import { smallOf } from "./ahead.ts";
import { GIVEN_AWAY, NO_SHOW_GIVEN } from "./on-the-day.ts";
import {
  BOOKING,
  bookingRefusal,
  byIds,
  CLASS,
  detailsOf,
  everyPage,
  flag,
  type ListShape,
  num,
  type RecordShape,
  text,
} from "./tools.ts";

const CLASS_TYPE = "bookings.classtype";
const CLASS_COACH = "bookings.classcoach";
const STOPPED = "bookings.stopped";
const DAY_MS = 86_400_000;
/** Who sets classes up: staff, never a coach's role (an undeclared name no pack role holds). */
const TIMETABLE = "bookings:timetable";

const id = z.string().min(1).max(64);

const no = <R extends string>(reason: R, message: string) => ({
  result: "refused" as const,
  reason,
  message,
});

// --- Someone who stopped coming ------------------------------------------------------------------

/** That staff have dealt with somebody who stopped coming, until they have been in again. */
export const stoppedObject: ObjectSpec = {
  label: "Stopped coming, dealt with",
  plural: "Stopped coming, dealt with",
  icon: "user-check",
  navigation: "none",
  titleField: "title",
  titleDefault: { from: ["person"] },
  description:
    "That staff have spoken to a {term:customer} who had not been in for a while, so Today says " +
    "nothing more until they have come and stopped again.",
  fields: {
    title: { type: "text", label: "Title" },
    person: { type: "relation", label: "{Term:customer}", to: "person", required: true },
    since: {
      type: "datetime",
      label: "Last came",
      required: true,
      description: "When they last came, or when their plan began.",
    },
  },
  unique: [{ fields: ["person", "since"] }],
  indexes: [["person"]],
};

async function settings(ctx: ExtensionContext): Promise<Record<string, unknown>> {
  const { values } = await ctx.ops.call<{ values: Record<string, unknown> }>(
    "extensionSettings.mine",
    {},
  );
  return values;
}

const stoppedPerson = z.object({
  personId: z.string(),
  name: z.string(),
  days: z.number().describe("Whole days since they were last in"),
  since: z.string().describe("When they last came, or when their plan began"),
  never: z.boolean().describe("They have not been in since their plan began"),
  plan: z.string(),
});

export const stoppedComing = defineTool({
  description:
    "Who has a plan and has not been in for as many days as the business set (Class settings, On " +
    "the day), longest away first. Each is said until staff mark it dealt with, or they come in. " +
    "Someone on hold, or already leaving, is left out. Read-only.",
  input: z.object({}),
  output: z.object({
    days: z.number().nullable().describe("The business's number of days; null: it is off"),
    people: z.array(stoppedPerson),
  }),
  risk: "read",
  permission: "bookings:desk",
  async handler(_input, ctx) {
    const days = num((await settings(ctx)).stoppedDays);
    if (!days) return { days: null, people: [] };
    const { items } = await ctx.ops.call<{
      items: {
        personId: string;
        name: string;
        lastAt: string | null;
        since: string;
        days: number;
        plan: string;
      }[];
    }>("visit.stopped", { days, limit: 100 });
    if (!items.length) return { days, people: [] };
    const done = await everyPage(ctx, "record.list", {
      object: STOPPED,
      filter: { field: "person", op: "in", value: items.map((i) => i.personId) },
    });
    const dealt = new Set(
      done.map((d) => `${text(d.values.person)} ${Date.parse(text(d.values.since) ?? "")}`),
    );
    return {
      days,
      people: items
        .filter((i) => !dealt.has(`${i.personId} ${Date.parse(i.since)}`))
        .map((i) => ({
          personId: i.personId,
          name: i.name,
          days: i.days,
          since: i.since,
          never: i.lastAt === null,
          plan: i.plan,
        })),
    };
  },
});

export const stoppedDone = defineTool({
  description:
    "Mark somebody who stopped coming as dealt with: Today says nothing more of them until they " +
    "have been in and stopped again. `since` is the one stoppedComing gave.",
  input: z.object({ personId: id, since: z.string().datetime({ offset: true }) }),
  output: z.object({ result: z.literal("done"), personId: z.string() }),
  risk: "write",
  permission: "bookings:desk",
  async handler(input, ctx) {
    try {
      await ctx.ops.call("record.create", {
        object: STOPPED,
        values: { person: input.personId, since: input.since },
      });
    } catch (error) {
      // Somebody else pressed it first: it is done.
      if (detailsOf(error).rule !== "unique") throw error;
    }
    return { result: "done" as const, personId: input.personId };
  },
});

// --- A class with too few people ------------------------------------------------------------------

export const smallClasses = defineTool({
  description:
    "Classes with fewer people booked than they need, that staff are asked about now: the time to " +
    "decide has come and the class has not started. Say keepClass to run it, or cancelClass to " +
    "call it off and tell whoever is booked. Read-only.",
  input: z.object({}),
  output: z.object({
    classes: z.array(
      z.object({
        id: z.string(),
        title: z.string().nullable(),
        startsAt: z.string().nullable(),
        timeZone: z.string().nullable(),
        has: z.number(),
        needs: z.number(),
      }),
    ),
  }),
  risk: "read",
  permission: "bookings:cancelClasses",
  async handler(_input, ctx) {
    const now = Date.now();
    // The furthest ahead it is ever looked at is a week.
    const soon = await everyPage(ctx, "record.list", {
      object: CLASS,
      filter: {
        and: [
          { field: "state", op: "eq", value: "scheduled" },
          { field: "startsAt", op: "gt", value: new Date(now).toISOString() },
          { field: "startsAt", op: "lte", value: new Date(now + 7 * DAY_MS).toISOString() },
        ],
      },
      sort: { field: "startsAt", direction: "asc" },
    });
    if (!soon.length) return { classes: [] };
    const small = await smallOf(
      ctx,
      soon.map((c) => c.id),
    );
    const asked = new Map(
      small
        .filter((s) => !s.byItself && s.has < s.needs && Date.parse(s.at) <= now)
        .map((s) => [s.id, s]),
    );
    const classes = soon.filter((c) => asked.has(c.id));
    const types = await byIds(
      ctx,
      "record.list",
      CLASS_TYPE,
      classes.map((c) => text(c.values.classType)),
    );
    return {
      classes: classes.map((c) => ({
        id: c.id,
        title:
          text(c.values.title) ?? text(types.get(text(c.values.classType) ?? "")?.name) ?? null,
        startsAt: text(c.values.startsAt),
        timeZone: text(c.values.timezone),
        has: asked.get(c.id)?.has ?? 0,
        needs: asked.get(c.id)?.needs ?? 0,
      })),
    };
  },
});

export const keepClass = defineTool({
  description:
    "Run a class however few are booked: it is not called off for having too few people, and " +
    "nobody is asked about it again. `keep` false puts it back under the business's rule.",
  input: z.object({ classId: id, keep: z.boolean().default(true) }),
  output: z.object({ result: z.enum(["kept", "as_usual"]), classId: z.string() }),
  risk: "write",
  personApproves: true,
  permission: "bookings:cancelClasses",
  async handler(input, ctx) {
    await ctx.ops.call("record.update", {
      object: CLASS,
      id: input.classId,
      values: { keepOn: input.keep },
    });
    return {
      result: input.keep ? ("kept" as const) : ("as_usual" as const),
      classId: input.classId,
    };
  },
});

// --- Who else gives a class ----------------------------------------------------------------------

/** The later classes of the same weekly class, still on. */
async function laterOf(ctx: ExtensionContext, klass: RecordShape): Promise<string[]> {
  const series = text(klass.values.series);
  const from = text(klass.values.startsAt);
  if (!series || !from) return [];
  const later = await everyPage(ctx, "record.list", {
    object: CLASS,
    filter: {
      and: [
        { field: "series", op: "eq", value: series },
        { field: "state", op: "eq", value: "scheduled" },
        { field: "startsAt", op: "gt", value: from },
      ],
    },
    sort: { field: "startsAt", direction: "asc" },
  });
  return later.map((c) => c.id);
}

/**
 * Says of a staff member's places on some classes, whether still on them or not, that they are on
 * the class every week or not: what the host reads when it makes the next one.
 */
async function sayEveryWeek(
  ctx: ExtensionContext,
  classIds: readonly string[],
  staffMember: string,
  everyWeek: boolean,
) {
  for (let i = 0; i < classIds.length; i += 200) {
    const said = await everyPage(ctx, "record.list", {
      object: CLASS_COACH,
      filter: {
        and: [
          { field: "class", op: "in", value: classIds.slice(i, i + 200) },
          { field: "staffMember", op: "eq", value: staffMember },
          { field: "everyWeek", op: "eq", value: !everyWeek },
        ],
      },
    });
    for (const { id } of said) {
      await ctx.ops.call("record.update", { object: CLASS_COACH, id, values: { everyWeek } });
    }
  }
}

/** On this one class so far, and now on every week. */
async function everyWeekOn(ctx: ExtensionContext, classId: string, staffMember: string) {
  const { items } = await ctx.ops.call<ListShape>("record.list", {
    object: CLASS_COACH,
    filter: {
      and: [
        { field: "class", op: "eq", value: classId },
        { field: "staffMember", op: "eq", value: staffMember },
        { field: "state", op: "eq", value: "booked" },
      ],
    },
    limit: 1,
  });
  const row = items[0];
  if (!row || flag(row.values.everyWeek)) return;
  await ctx.ops.call("record.update", {
    object: CLASS_COACH,
    id: row.id,
    values: { everyWeek: true },
  });
}

/** Puts a staff member on one class; the host refuses one who is on something else then. */
async function putOn(
  ctx: ExtensionContext,
  classId: string,
  staffMember: string,
  everyWeek: boolean,
): Promise<"added" | "on_it" | "busy"> {
  try {
    await ctx.ops.call("record.create", {
      object: CLASS_COACH,
      values: { class: classId, staffMember, ...(everyWeek ? { everyWeek: true } : {}) },
    });
    return "added";
  } catch (error) {
    if (!(error instanceof OpsCallError)) throw error;
    const { rule } = detailsOf(error);
    if (rule === "unique") {
      if (everyWeek) await everyWeekOn(ctx, classId, staffMember);
      return "on_it";
    }
    if (rule === "staffing") return "busy";
    throw error;
  }
}

export const classCoachAdd = defineTool({
  description:
    "Put another staff member on a class beside the one who takes it, for this class or (with " +
    "everyWeek) for every later class of the same weekly class too. Where the business counts " +
    "places for each staff member, the class takes more people. Refused when they are on " +
    "something else then; with everyWeek, `skipped` says how many later classes that was.",
  input: z.object({ classId: id, staffMemberId: id, everyWeek: z.boolean().default(false) }),
  output: z.union([
    z.object({
      result: z.literal("added"),
      classId: z.string(),
      classes: z.number().describe("How many classes they are on by this"),
      skipped: z.number().describe("Later classes they are on something else for"),
    }),
    z.object({
      result: z.literal("refused"),
      reason: z.enum(["not_found", "takes_it", "on_it", "busy"]),
      message: z.string(),
    }),
  ]),
  risk: "write",
  // Who works a class is a person's to change (ADR 0626): an AI's call waits for a person.
  personApproves: true,
  permission: TIMETABLE,
  async handler(input, ctx) {
    let klass: RecordShape;
    try {
      klass = await ctx.ops.call<RecordShape>("record.get", { object: CLASS, id: input.classId });
    } catch (error) {
      if (error instanceof OpsCallError && error.code === "not_found") {
        return no("not_found", "No such class.");
      }
      throw error;
    }
    if (text(klass.values.staffMember) === input.staffMemberId) {
      return no("takes_it", "They take this class already.");
    }
    const everyWeek = input.everyWeek && Boolean(text(klass.values.series));
    const first = await putOn(ctx, klass.id, input.staffMemberId, everyWeek);
    if (first === "on_it" && !everyWeek) return no("on_it", "They are on this class already.");
    if (first === "busy") return no("busy", "They are on something else at that time.");
    let [classes, skipped] = [first === "added" ? 1 : 0, 0];
    const later = everyWeek ? await laterOf(ctx, klass) : [];
    // Taken off every week before now, and back: also where they are busy this once.
    if (everyWeek) await sayEveryWeek(ctx, [klass.id, ...later], input.staffMemberId, true);
    for (const one of later) {
      const out = await putOn(ctx, one, input.staffMemberId, true);
      if (out === "added") classes += 1;
      if (out === "busy") skipped += 1;
    }
    return { result: "added" as const, classId: klass.id, classes, skipped };
  },
});

export const classCoachRemove = defineTool({
  description:
    "Take a staff member off a class they give beside the one who takes it (also's id on the " +
    "class), or with everyWeek off every later class of the same weekly class too. Nobody booked " +
    "loses their place: the class says how many it is over by.",
  input: z.object({ id, everyWeek: z.boolean().default(false) }),
  output: z.object({
    result: z.enum(["removed", "already"]),
    classes: z.number().describe("How many classes they are off by this"),
  }),
  risk: "write",
  personApproves: true,
  permission: TIMETABLE,
  async handler(input, ctx) {
    const row = await ctx.ops.call<RecordShape>("record.get", {
      object: CLASS_COACH,
      id: input.id,
    });
    const off = [row];
    let later: string[] = [];
    if (input.everyWeek) {
      const klass = await ctx.ops.call<RecordShape>("record.get", {
        object: CLASS,
        id: text(row.values.class) ?? "",
      });
      later = await laterOf(ctx, klass);
      for (let i = 0; i < later.length; i += 200) {
        off.push(
          ...(await everyPage(ctx, "record.list", {
            object: CLASS_COACH,
            filter: {
              and: [
                { field: "class", op: "in", value: later.slice(i, i + 200) },
                { field: "staffMember", op: "eq", value: text(row.values.staffMember) },
                { field: "state", op: "eq", value: "booked" },
              ],
            },
          })),
        );
      }
    }
    let classes = 0;
    for (const one of off) {
      if (text(one.values.state) !== "booked") continue;
      await ctx.ops.call("record.update", {
        object: CLASS_COACH,
        id: one.id,
        from: "booked",
        // Off this one only: they are still on it every week, so the next one made has them (index.ts, `also`).
        values: { state: "cancelled", ...(input.everyWeek ? { everyWeek: false } : {}) },
      });
      classes += 1;
    }
    // Those they were taken off once before say it too, or the next one made would have them again.
    const [klass, coach] = [text(row.values.class), text(row.values.staffMember)];
    if (input.everyWeek && klass && coach) {
      await sayEveryWeek(ctx, [klass, ...later], coach, false);
    }
    return { result: classes ? ("removed" as const) : ("already" as const), classes };
  },
});

// --- On the list ---------------------------------------------------------------------------------

/** What the host says when something must be agreed to or signed before a booking. */
const TO_SIGN = new Set(["agreements_due", "agreements_changed", "guardian_signs"]);

export const letBackIn = defineTool({
  description:
    "Let in somebody whose place was given away because they had not come by the business's time: " +
    "they get a place again if there is one, spending the class as any booking does, and are " +
    "ticked. Refused when the class is full now, or when what they paid for it is already being " +
    "refunded: add them as a walk-in and take the payment again. It asks everything a booking " +
    "asks: somebody on hold or suspended, or with something to sign first, is not let in.",
  input: z.object({ bookingId: id }),
  output: z.union([
    z.object({ result: z.literal("in"), bookingId: z.string(), message: z.string() }),
    z.object({
      result: z.literal("refused"),
      reason: z
        .enum([
          "not_found",
          "changed",
          "full",
          "no_use",
          "refunded",
          "closed",
          "not_today",
          "sign",
          "rules",
        ])
        .describe(
          "sign: they have something to agree to or sign first. rules: another rule a booking is " +
            "held to (on hold, suspended, their age, a level it needs), said in message.",
        ),
      message: z.string(),
    }),
  ]),
  risk: "write",
  permission: ["bookings:desk", "bookings:staffmember"],
  grantLiftsRoleLimits: true,
  async handler(input, ctx) {
    const staff = ctx.caller?.kind === "staff" ? ctx.caller : null;
    let booking: RecordShape | undefined;
    try {
      booking = await ctx.ops.call<RecordShape>("record.get", {
        object: BOOKING,
        id: input.bookingId,
      });
      const state = text(booking.values.state) ?? "";
      if (state !== GIVEN_AWAY && state !== NO_SHOW_GIVEN) {
        return no("changed", "It changed meanwhile. Look again.");
      }
      await ctx.ops.call("record.update", {
        object: BOOKING,
        id: booking.id,
        from: state,
        values: { state: "booked" },
      });
      await ctx.ops.call("record.update", {
        object: BOOKING,
        id: booking.id,
        from: "booked",
        values: {
          state: "attended",
          markedAt: new Date().toISOString(),
          markedBy: staff?.userId ?? null,
          markedByName: staff?.name || null,
        },
      });
      return { result: "in" as const, bookingId: booking.id, message: "Let in, and ticked." };
    } catch (error) {
      if (!(error instanceof OpsCallError)) throw error;
      const { rule } = detailsOf(error);
      if (error.code === "not_found") return no("not_found", "No such booking.");
      if (rule === "capacity") return no("full", "The class is full now.");
      if (rule === "allowance") {
        return no("no_use", "Nothing they hold pays for it. Add them as a walk-in instead.");
      }
      if (rule === "refunded") {
        return no(
          "refunded",
          "Their payment is being refunded. Add them as a walk-in and take the payment again.",
        );
      }
      if (rule === "role_today") {
        return no("not_today", "A {term:staffmember} lets people in to today's classes only.");
      }
      if (rule === "state_window_closed" || rule === "state_window_not_open") {
        return no("closed", "This class is over, or its list is not open yet.");
      }
      if (rule === "unique") return no("changed", "They have a place in this class already.");
      if (typeof rule === "string" && TO_SIGN.has(rule)) {
        return no("sign", "They have something to sign first. Let them in once it is signed.");
      }
      if (rule === "person_on_hold") {
        return no("rules", "They can't be let in: their bookings are on hold.");
      }
      if (error.code === "conflict" && !rule) {
        return no("changed", "It changed meanwhile. Look again.");
      }
      if (!booking) throw error;
      const { classId, personId } = {
        classId: text(booking.values.class) ?? "",
        personId: text(booking.values.person) ?? undefined,
      };
      return no("rules", (await bookingRefusal(ctx, error, classId, personId)).message);
    }
  },
});

export const setGroup = defineTool({
  description:
    "Put people on a class's list into a group or a lane, for this class only (null: out of any " +
    "group). Bookings of another class are refused.",
  input: z.object({
    classId: id,
    bookingIds: z.array(id).min(1).max(100),
    group: z.string().trim().min(1).max(40).nullable().describe('Such as "Lane 2"'),
  }),
  output: z.object({ classId: z.string(), group: z.string().nullable(), changed: z.number() }),
  risk: "write",
  permission: "bookings:staffmember",
  async handler(input, ctx) {
    const found = await byIds(ctx, "record.list", BOOKING, input.bookingIds);
    for (const bookingId of input.bookingIds) {
      if (text(found.get(bookingId)?.class) !== input.classId) {
        throw new OpsCallError("invalid_input", "Every booking must be on this class", {
          reason: "other_class",
        });
      }
    }
    let changed = 0;
    for (const [bookingId, values] of found) {
      if (text(values.group) === input.group) continue;
      await ctx.ops.call("record.update", {
        object: BOOKING,
        id: bookingId,
        values: { group: input.group },
      });
      changed += 1;
    }
    return { classId: input.classId, group: input.group, changed };
  },
});

export const onTheDayTools = {
  smallClasses,
  keepClass,
  classCoachAdd,
  classCoachRemove,
  letBackIn,
  setGroup,
  stoppedComing,
  stoppedDone,
};
