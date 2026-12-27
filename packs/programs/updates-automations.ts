// What happens by itself with weekly updates (stage 176). Once a day the ones due next are made,
// each with its own copy of the questions: from the moment its client is asked, a later change
// alters nothing asked or sent. A client is asked at eight, or as soon as one is set up for today. At the hour it is
// due, one not sent is missed; after several in a row the coach is told once, and the client may be
// sent a notice in the gym's own words. A week does not count while the client's membership is
// paused or the coach is on leave. None of these reads an answer: the host gives an automation none
// (ADR 2360).
import {
  type AutomationContext,
  defineAutomation,
  type ExtensionContext,
} from "@composable-os/sdk";
import { addDays, dateInZone } from "./timetable.ts";
import { all, and, type Filter, gymZone, type RecordShape, text } from "./tools.ts";
import {
  type DueState,
  dueOn,
  hourInZone,
  instantAt,
  missedInARow,
  OPENS_HOUR,
  updateName,
} from "./updates.ts";
import {
  ANSWER,
  DUE,
  LOOKED_AFTER,
  questionsOf,
  rhythmOf,
  UPDATE,
  type UpdateSettings,
  updateSettings,
} from "./updates-tools.ts";

const ASSIGNMENT = "programs.assignment";

/** The email-send connection the host sends from: a person binds it, which is their consent. */
const MAIL = {
  id: "mail",
  gatekeeper: "email-send",
  purpose: "Tell {term:customers} about their updates",
} as const;

const SETTINGS = ["settings.timezone", "extensionSettings.mine"] as const;
/** What says whether a week counts: a membership paused, a coach on leave, someone under 18. */
const COUNTS = ["subscription.list", "staffing.now", "record.adultMayKeep"] as const;

// --- Who, and whether it counts -------------------------------------------------------------------

/** Each person's coach now: the one on the newest program that is running. */
async function coachesOf(ctx: ExtensionContext, people: readonly string[]) {
  const out = new Map<string, string>();
  for (let at = 0; at < people.length; at += 200) {
    const page = await all(
      ctx,
      ASSIGNMENT,
      and(
        { field: "person", op: "in", value: people.slice(at, at + 200) },
        { field: "state", op: "in", value: LOOKED_AFTER },
        { field: "coach", op: "is_not_null" },
      ) as Filter,
      { field: "startDate", direction: "desc" },
      2000,
    );
    for (const a of page.items) {
      const person = text(a.values.person);
      const coach = text(a.values.coach);
      if (person && coach && !out.has(person)) out.set(person, coach);
    }
  }
  return out;
}

/** Whether every membership this person has running is paused: they are not training now. */
async function isPaused(ctx: ExtensionContext, person: string): Promise<boolean> {
  const { items } = await ctx.ops.call<{ items: { state: string }[] }>("subscription.list", {
    filter: {
      and: [
        {
          or: [
            { field: "holderPersonId", op: "eq", value: person },
            {
              and: [
                { field: "holderPersonId", op: "is_null" },
                { field: "payerPersonId", op: "eq", value: person },
              ],
            },
          ],
        },
        { field: "state", op: "in", value: ["trialing", "active", "past_due", "paused"] },
      ],
    },
    limit: 50,
  });
  return items.length > 0 && items.every((s) => s.state === "paused");
}

interface Coach {
  name: string | null;
  onLeave: boolean;
}

/** These coaches' names, and who is on leave now. */
async function staffNow(ctx: ExtensionContext, coaches: readonly string[]) {
  const out = new Map<string, Coach>();
  for (let at = 0; at < coaches.length; at += 200) {
    const { accounts } = await ctx.ops.call<{ accounts: ({ account: string } & Coach)[] }>(
      "staffing.now",
      { accounts: coaches.slice(at, at + 200) },
    );
    for (const { account, ...coach } of accounts) out.set(account, coach);
  }
  return out;
}

/** Whether this person may be asked: nobody under 18 is, by the host's own answer (ADR 2360). */
const mayAsk = async (ctx: ExtensionContext, person: string) =>
  (
    await ctx.ops.call<{ may: boolean }>("record.adultMayKeep", {
      object: ANSWER,
      personId: person,
    })
  ).may;

/** The coach its client has now, put on the update when it is another's; null with none. */
async function coachNow(ctx: ExtensionContext, due: RecordShape): Promise<Coach | null> {
  const person = text(due.values.person) ?? "";
  const coach = (await coachesOf(ctx, [person])).get(person);
  if (!coach) return null;
  const now = (await staffNow(ctx, [coach])).get(coach) ?? { name: null, onLeave: false };
  if (coach !== text(due.values.coach)) {
    await ctx.ops.call("record.update", {
      object: DUE,
      id: due.id,
      values: { coach, coachName: now.name },
    });
  }
  return now;
}

/**
 * Whether this one does not count: its client has no coach now, or is paused or under 18, or the
 * coach is away. The update is given the coach they have now on the way.
 */
async function isExcused(ctx: ExtensionContext, due: RecordShape): Promise<boolean> {
  const person = text(due.values.person) ?? "";
  const coach = await coachNow(ctx, due);
  return !coach || coach.onLeave || (await isPaused(ctx, person)) || !(await mayAsk(ctx, person));
}

/** Moves an update on from `from`; false when it has moved already (the client sent it). */
async function move(ctx: ExtensionContext, id: string, from: DueState, to: DueState) {
  try {
    await ctx.ops.call("record.update", { object: DUE, id, from, values: { state: to } });
    return true;
  } catch (error) {
    if ((error as { code?: string }).code !== "conflict") throw error;
    return false;
  }
}

// --- Making the next ones ------------------------------------------------------------------------

/** One person's update from a set-up: their own, or their plan's. */
export interface Asked {
  setUp: RecordShape;
  person: string;
}

/**
 * How long before its client is asked one may be made: a day, for the next daily run (at an hour of
 * the automations' own clock, which need not be the business's), and some for one that runs late.
 */
const AHEAD = 26 * 3_600_000;

const nameOf = async (ctx: ExtensionContext, person: string) =>
  text(
    (await ctx.ops.call<{ displayName?: string | null }>("person.get", { id: person })).displayName,
  );

/**
 * Makes the updates of these set-ups that are due today, or tomorrow when they are asked for
 * before the next run, for whoever has a coach now. Made once however often it runs; one nobody
 * has been asked for yet is put right by what its set-up says now. One whose hour has passed is
 * not made: nobody is asked for something already late.
 */
export async function makeNext(
  ctx: ExtensionContext,
  asked: readonly Asked[],
  now = new Date(),
): Promise<{ made: number }> {
  const zone = await gymZone(ctx);
  const today = dateInZone(now, zone);
  const due = [today, addDays(today, 1)].flatMap((day) => {
    const opens = instantAt(day, OPENS_HOUR, zone);
    if (opens.getTime() - now.getTime() > AHEAD) return [];
    return asked
      .filter(({ setUp }) => dueOn(rhythmOf(setUp), day))
      .map(({ setUp, person }) => ({
        setUp,
        person,
        day,
        opensAt: opens > now ? opens : now,
        dueAt: instantAt(day, rhythmOf(setUp).hour, zone),
      }))
      .filter((d) => d.dueAt > now);
  });
  if (!due.length) return { made: 0 };
  const coaches = await coachesOf(ctx, [...new Set(due.map((d) => d.person))]);
  const staff = await staffNow(ctx, [...new Set(coaches.values())]);
  let made = 0;
  for (const { setUp, person, day, opensAt, dueAt } of due) {
    const coach = coaches.get(person);
    if (!coach) continue;
    const { every } = rhythmOf(setUp);
    const values = {
      title: updateName(every),
      coach,
      coachName: staff.get(coach)?.name ?? null,
      every,
      dueAt: dueAt.toISOString(),
      questions: { all: questionsOf(setUp) },
    };
    const have = (
      await all(
        ctx,
        DUE,
        and(
          { field: "update", op: "eq", value: setUp.id },
          { field: "person", op: "eq", value: person },
          { field: "day", op: "eq", value: day },
        ) as Filter,
        { field: "dueAt", direction: "desc" },
        1,
      )
    ).items[0];
    const unasked = have && Date.parse(text(have.values.opensAt) ?? "") > now.getTime();
    if (have && !unasked) continue;
    if (!(await mayAsk(ctx, person))) {
      if (have?.values.state === "waiting") await move(ctx, have.id, "waiting", "excused");
      continue;
    }
    if (have) {
      await ctx.ops.call("record.update", {
        object: DUE,
        id: have.id,
        // Let go of when its set-up was turned off, and wanted again.
        values: have.values.state === "excused" ? { ...values, state: "waiting" } : values,
      });
      continue;
    }
    try {
      await ctx.ops.call("record.create", {
        object: DUE,
        values: {
          ...values,
          update: setUp.id,
          person,
          personName: await nameOf(ctx, person),
          day,
          opensAt: opensAt.toISOString(),
          timezone: zone,
        },
      });
      made += 1;
    } catch (error) {
      // Made by another run a moment before.
      if ((error as { code?: string }).code !== "conflict") throw error;
    }
  }
  return { made };
}

/** The set-ups that are on and are a person's own. */
export async function ownSetUps(ctx: ExtensionContext): Promise<Asked[]> {
  const { items } = await all(
    ctx,
    UPDATE,
    and({ field: "on", op: "eq", value: true }, { field: "person", op: "is_not_null" }) as Filter,
    { field: "createdAt", direction: "asc" },
    5000,
  );
  return items.map((setUp) => ({ setUp, person: text(setUp.values.person) ?? "" }));
}

export const MAKES = {
  reads: [UPDATE, DUE, ASSIGNMENT, "person"],
  calls: [...SETTINGS, "person.get", "staffing.now", "record.adultMayKeep"],
  writes: [
    { object: DUE, action: "create" as const, count: 2000 },
    { object: DUE, action: "update" as const, count: 2000 },
  ],
};

// --- When one is not sent -------------------------------------------------------------------------

/** Newest first, the states of this client's updates from the same set-up up to this one. */
async function runTo(ctx: ExtensionContext, due: RecordShape): Promise<number> {
  const { items } = await all(
    ctx,
    DUE,
    and(
      { field: "update", op: "eq", value: text(due.values.update) },
      { field: "person", op: "eq", value: text(due.values.person) },
      { field: "dueAt", op: "lte", value: text(due.values.dueAt) },
    ) as Filter,
    { field: "dueAt", direction: "desc" },
    200,
  );
  return missedInARow(items.map((r) => (r.values.state as DueState | null) ?? "waiting"));
}

/** Closes one whose hour has come: excused or missed. Returns how many are missed in a row now. */
async function close(ctx: ExtensionContext, due: RecordShape): Promise<number> {
  if (await isExcused(ctx, due)) {
    await move(ctx, due.id, "waiting", "excused");
    return 0;
  }
  return (await move(ctx, due.id, "waiting", "missed")) ? runTo(ctx, due) : 0;
}

/**
 * What a run of this many missed sets off, once each: the coach is told at the gym's number, and
 * the client is sent the notice at its own. The notice's words go on the record, where the message
 * about it and the client's own screen read them.
 */
async function afterMissed(
  ctx: AutomationContext,
  due: RecordShape,
  count: number,
  settings: UpdateSettings,
): Promise<{ told: boolean; notice: boolean }> {
  const told = count === settings.tellAfter && text(due.values.coach) !== null;
  if (told) {
    await ctx.notify(
      { field: "coach" },
      {
        title: `${text(due.values.personName) ?? "Someone"} missed ${count} updates in a row`,
        body: "A message is ready to send, on Today.",
      },
    );
  }
  const notice = count === settings.noticeAfter && settings.noticeWords !== "";
  if (notice) {
    await ctx.ops.call("record.update", {
      object: DUE,
      id: due.id,
      values: { notice: settings.noticeWords, noticeAt: new Date().toISOString() },
    });
  }
  return { told, notice };
}

const AFTER_MISSED = {
  reads: [DUE, ASSIGNMENT],
  calls: [...COUNTS, ...SETTINGS],
  writes: [{ object: DUE, action: "update" as const, count: 3 }],
  notifies: [{ to: { field: "coach" }, message: "Someone missed several updates in a row" }],
};

const readDue = (ctx: ExtensionContext, id: string) =>
  ctx.ops.call<RecordShape>("record.get", { object: DUE, id });

// --- The automations ------------------------------------------------------------------------------

export const updatesDaily = defineAutomation({
  label: "Make the next updates",
  description:
    "Once a day, makes the updates to be asked for in the next day, each for its " +
    "{term:customer}'s coach, and closes any left open from before. Only while Weekly updates is on.",
  trigger: { type: "schedule", cron: "0 3 * * *" },
  steps: [
    {
      name: "close",
      label: "Close what was left open",
      reads: [DUE, ASSIGNMENT],
      calls: [...COUNTS, ...SETTINGS],
      writes: [{ object: DUE, action: "update", count: 4000 }],
    },
    { name: "make", label: "Make the next ones", ...MAKES },
  ],
  async run(_event, step, ctx) {
    // The host was down at the hour they were due. Nobody is told of it now.
    const closed = await step.do("close", async () => {
      const { items } = await all(
        ctx,
        DUE,
        and(
          { field: "state", op: "eq", value: "waiting" },
          { field: "dueAt", op: "lt", value: new Date().toISOString() },
        ) as Filter,
        { field: "dueAt", direction: "asc" },
        2000,
      );
      const { on } = items.length ? await updateSettings(ctx) : { on: false };
      for (const due of items) {
        if (on) await close(ctx, due);
        else await move(ctx, due.id, "waiting", "excused");
      }
      return items.length;
    });
    const { made } = await step.do("make", async () =>
      (await updateSettings(ctx)).on ? makeNext(ctx, await ownSetUps(ctx)) : { made: 0 },
    );
    return { closed, made };
  },
});

export const updateSetUp = defineAutomation({
  label: "Ask, when an update is set up",
  description:
    "When a coach sets up an update that is due today, asks for it today. A change to the " +
    "questions, the day or the hour goes into the next one. Turned off, one still waiting to be " +
    "sent no longer counts.",
  trigger: { type: "record", object: UPDATE, on: ["created", "updated"] },
  rails: { debounceSeconds: 0 },
  steps: [
    {
      name: "stop",
      label: "Let go of one no longer asked for",
      reads: [UPDATE, DUE],
      writes: [{ object: DUE, action: "update", count: 500 }],
    },
    { name: "make", label: "Make the next ones", ...MAKES },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no set-up" };
    const stopped = await step.do("stop", async () => {
      const setUp = await ctx.ops.call<RecordShape>("record.get", { object: UPDATE, id });
      const off = setUp.values.on === false;
      const now = Date.now();
      const { items } = await all(
        ctx,
        DUE,
        and(
          { field: "update", op: "eq", value: id },
          { field: "state", op: "eq", value: "waiting" },
        ) as Filter,
        { field: "dueAt", direction: "desc" },
        500,
      );
      // On, only one nobody has been asked for and no longer due that day.
      const gone = items.filter(
        (due) =>
          off ||
          (Date.parse(text(due.values.opensAt) ?? "") > now &&
            !dueOn(rhythmOf(setUp), text(due.values.day) ?? "")),
      );
      for (const due of gone) await move(ctx, due.id, "waiting", "excused");
      return gone.length;
    });
    const { made } = await step.do("make", async () => {
      if (!(await updateSettings(ctx)).on) return { made: 0 };
      const setUp = await ctx.ops.call<RecordShape>("record.get", { object: UPDATE, id });
      const person = text(setUp.values.person);
      if (setUp.values.on === false || !person) return { made: 0 };
      return makeNext(ctx, [{ setUp, person }]);
    });
    return { stopped, made };
  },
});

export const updateOpens = defineAutomation({
  label: "Tell a client their update is due today",
  description:
    "On the day an update is due, tells the {term:customer} it is ready to fill in. Not when their " +
    "membership is paused, they have no coach now, the coach is on leave or they are under 18: " +
    "that one doesn't count. Message: Update due.",
  trigger: { type: "dateRelative", object: DUE, field: "opensAt", minutesAfter: 0 },
  conditions: { field: "state", op: "eq", value: "waiting" },
  connections: [MAIL],
  steps: [
    {
      name: "check",
      label: "See whether this one counts",
      reads: [DUE, ASSIGNMENT],
      calls: [...COUNTS, ...SETTINGS],
      writes: [{ object: DUE, action: "update", count: 2 }],
    },
    { name: "send", label: "Tell the {term:customer}" },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no update" };
    const by = await step.do("check", async (): Promise<number | null> => {
      const due = await readDue(ctx, id);
      if (due.values.state !== "waiting" || !(await updateSettings(ctx)).on) return null;
      // The coach they have today, who may have changed since it was made. With none, nobody asks.
      if (!(await isExcused(ctx, due))) {
        return hourInZone(text(due.values.dueAt) ?? "", text(due.values.timezone) ?? "UTC");
      }
      await move(ctx, id, "waiting", "excused");
      return null;
    });
    if (by === null) return { sent: 0 };
    return step.do("send", () =>
      ctx.routineMail.send({ kind: "updateDue", record: id, values: { by: `h${by}` } }),
    );
  },
});

export const updateCoach = defineAutomation({
  label: "Give an open update to a new coach",
  description:
    "When a {term:customer}'s coach changes, puts the new one on the update they can still send, " +
    "so it goes to someone who can read it.",
  trigger: { type: "record", object: ASSIGNMENT, on: ["created", "updated"] },
  conditions: { field: "coach", op: "is_not_null" },
  rails: { debounceSeconds: 0 },
  steps: [
    {
      name: "give",
      label: "Put the new coach on it",
      reads: [ASSIGNMENT, DUE],
      calls: ["staffing.now"],
      writes: [{ object: DUE, action: "update", count: 40 }],
    },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no program" };
    return step.do("give", async () => {
      const given = await ctx.ops.call<RecordShape>("record.get", { object: ASSIGNMENT, id });
      const person = text(given.values.person);
      if (!person) return { looked: 0 };
      const { items } = await all(
        ctx,
        DUE,
        and(
          { field: "person", op: "eq", value: person },
          { field: "opensAt", op: "lte", value: new Date().toISOString() },
        ) as Filter,
        { field: "dueAt", direction: "desc" },
        100,
      );
      // The newest of each: one behind it has closed, and stays the coach's who asked for it. One
      // sent stays with who it was sent to.
      const newest = new Map<string | null, RecordShape>();
      for (const due of items) {
        const from = text(due.values.update);
        if (!newest.has(from)) newest.set(from, due);
      }
      for (const due of newest.values()) {
        if (due.values.state !== "sent") await coachNow(ctx, due);
      }
      return { looked: newest.size };
    });
  },
});

export const updateSent = defineAutomation({
  label: "Keep who an update was sent to",
  description:
    "When a {term:customer} sends an update just after their coach changed, puts it in the new " +
    "coach's list: it was sent to them.",
  trigger: { type: "fieldChanged", object: DUE, field: "state" },
  conditions: { field: "state", op: "eq", value: "sent" },
  rails: { debounceSeconds: 0 },
  steps: [
    {
      name: "give",
      label: "Put it in the new coach's list",
      reads: [ASSIGNMENT, DUE],
      calls: ["staffing.now"],
      writes: [{ object: DUE, action: "update", count: 1 }],
    },
  ],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no update" };
    return step.do("give", async () => ({
      coached: (await coachNow(ctx, await readDue(ctx, id))) !== null,
    }));
  },
});

export const updateCloses = defineAutomation({
  label: "When an update isn't sent in time",
  description:
    "At the hour an update is due, marks one not sent as missed, or as excused when the " +
    "{term:customer}'s membership is paused, they have no coach now, the coach is on leave or they " +
    "are under 18. At the gym's number missed in a row, tells the coach once. It can still be sent, marked late.",
  trigger: { type: "dateRelative", object: DUE, field: "dueAt", minutesAfter: 0 },
  conditions: { field: "state", op: "eq", value: "waiting" },
  steps: [{ name: "close", label: "Mark it, and tell the coach", ...AFTER_MISSED }],
  async run(event, step, ctx) {
    const id = event.record?.id;
    if (!id) return { skipped: "no update" };
    return step.do("close", async () => {
      const due = await readDue(ctx, id);
      const settings = await updateSettings(ctx);
      if (due.values.state === "missed") {
        // Tried again after a failure part-way: the coach is told if they had not been.
        return { missed: true, ...(await afterMissed(ctx, due, await runTo(ctx, due), settings)) };
      }
      if (due.values.state !== "waiting") return { missed: false };
      if (!settings.on) {
        await move(ctx, id, "waiting", "excused");
        return { missed: false };
      }
      const count = await close(ctx, due);
      if (!count) return { missed: false };
      return { missed: true, ...(await afterMissed(ctx, due, count, settings)) };
    });
  },
});

/** Sends one of the messages about an update when the moment it is about is written on it. */
const whenWritten = (
  field: "repliedAt" | "noteAt" | "noticeAt",
  kind: "updateReplied" | "updateNote" | "updateNotice",
  label: string,
  description: string,
) =>
  defineAutomation({
    label,
    description,
    trigger: { type: "fieldChanged", object: DUE, field },
    rails: { debounceSeconds: 0 },
    connections: [MAIL],
    steps: [{ name: "send", label: "Tell the {term:customer}" }],
    async run(event, step, ctx) {
      const id = event.record?.id;
      if (!id || !text(event.record?.data?.[field])) return { sent: 0 };
      return step.do("send", () => ctx.routineMail.send({ kind, record: id }));
    },
  });

export const updateReplied = whenWritten(
  "repliedAt",
  "updateReplied",
  "Tell a client their coach replied",
  "When a coach answers an update, tells the {term:customer} there is a reply to read, without its " +
    "words. Message: Coach replied.",
);
export const updateNoted = whenWritten(
  "noteAt",
  "updateNote",
  "Send a coach's message about missed updates",
  "When a coach writes to a {term:customer} who has missed several updates, sends their words. " +
    "Message: Coach's message.",
);
export const updateNoticed = whenWritten(
  "noticeAt",
  "updateNotice",
  "Send the notice after missed updates",
  "When a {term:customer} has missed as many updates in a row as Programs settings say, sends them " +
    "the notice in the business's own words. Message: Missed updates notice.",
);

export const updatesAutomations = {
  updatesDaily,
  updateSetUp,
  updateOpens,
  updateCoach,
  updateSent,
  updateCloses,
  updateReplied,
  updateNoted,
  updateNoticed,
};
