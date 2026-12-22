// The tools of the gym's online programs (stage 101, ADR 1360): the list a coach reads, a date
// kept for a person, and the people who were waiting for a date started once they have it.
//
// When each person starts is the program's setting (online.ts), applied where a person is given
// the program (`x.programs.assign`).
import { defineTool, type ExtensionContext, OpsCallError, z } from "@composable-os/sdk";
import { type Layout, weeksAsRun } from "./layout.ts";
import { onlineStart, startRuleOf, startSettingsOf } from "./online.ts";
import {
  all,
  and,
  assign,
  date,
  type Filter,
  gymToday,
  id,
  list,
  num,
  personDates,
  type RecordShape,
  text,
} from "./tools.ts";

const PROGRAM = "programs.program";
const ASSIGNMENT = "programs.assignment";
const SESSION = "programs.session";
const KEYDATE = "programs.keydate";

const ruleOut = z.object({
  n: z.number(),
  unit: z.enum(["days", "weeks"]),
  side: z.enum(["before", "after"]),
  from: z.enum(["gym", "got", "finish", "own"]),
  program: z.string().optional(),
  own: z.string().optional(),
  late: z.enum(["fit", "first"]).optional(),
});

async function personName(ctx: ExtensionContext, personId: string): Promise<string | null> {
  try {
    const person = await ctx.ops.call<{ displayName?: string | null }>("person.get", {
      id: personId,
    });
    return text(person.displayName);
  } catch (error) {
    if (error instanceof OpsCallError && error.code === "not_found") return null;
    throw error;
  }
}

export const onlineList = defineTool({
  description:
    "The gym's online programs as a coach reads them: each one's length and sessions a week, " +
    "whether it is published, when each person starts (their first day, one date, or so long " +
    "before or after a date of theirs), the program people go on to, and its people: how many " +
    "are in each week of it today, how many start later, and how many wait for a date. With " +
    "programId, that program alone, with the people who wait, by name. Read-only.",
  input: z.object({ programId: id.optional() }),
  output: z.object({
    today: z.string(),
    programs: z.array(
      z.object({
        id: z.string(),
        title: z.string(),
        weeks: z.number(),
        sessionsPerWeek: z.number().nullable(),
        published: z.boolean(),
        starts: z.enum(["join", "date", "rule"]),
        startsOn: z.string().nullable(),
        rule: ruleOut.nullable(),
        after: z.string().nullable().describe("The program people go on to"),
        people: z.number().describe("Everyone on it or about to be"),
        byWeek: z.array(z.number()).describe("People in each week today, week 1 first"),
        later: z.number().describe("People whose first day is still to come"),
        waiting: z.number().describe("People who wait for the date their start counts from"),
        waitingPeople: z
          .array(z.object({ personId: z.string(), name: z.string().nullable() }))
          .optional(),
        ownDates: z.array(z.string()).describe("The names of the dates the gym keeps for people"),
      }),
    ),
  }),
  risk: "read",
  permission: "programs:online",
  async handler(input, ctx) {
    const today = await gymToday(ctx);
    const records = input.programId
      ? [await ctx.ops.call<RecordShape>("record.get", { object: PROGRAM, id: input.programId })]
      : (
          await all(
            ctx,
            PROGRAM,
            { field: "kind", op: "eq", value: "course" },
            { field: "title", direction: "asc" },
            200,
          )
        ).items;
    // The names a start rule may count from: "Competition", and each one a program's rule names.
    // Never the names on people's kept dates: a member writes those.
    const names = new Set<string>(["Competition"]);
    const ruled = input.programId
      ? (
          await all(
            ctx,
            PROGRAM,
            { field: "kind", op: "eq", value: "course" },
            { field: "title", direction: "asc" },
            200,
          )
        ).items
      : records;
    for (const r of ruled) {
      const own = startRuleOf(r.values.startRule)?.own;
      if (own) names.add(own);
    }
    const ownDates = [...names].sort();
    const programs = [];
    for (const record of records) {
      if (text(record.values.kind) !== "course") continue;
      const layout = record.values.layout as Layout | null;
      const weeks = layout?.weeks ? weeksAsRun(layout).length : 0;
      const settings = startSettingsOf(record.values);
      const theirs = await all(
        ctx,
        ASSIGNMENT,
        and(
          { field: "program", op: "eq", value: record.id },
          { field: "state", op: "in", value: ["generating", "active", "waiting", "starting"] },
        ) as Filter,
        { field: "startDate", direction: "asc" },
        2_000,
      );
      const byWeek = Array.from({ length: Math.max(1, weeks) }, () => 0);
      let later = 0;
      const waitingPeople: { personId: string; name: string | null }[] = [];
      for (const a of theirs.items) {
        if (text(a.values.state) === "waiting" || text(a.values.state) === "starting") {
          const personId = text(a.values.person) ?? "";
          waitingPeople.push({
            personId,
            name: input.programId ? await personName(ctx, personId) : null,
          });
          continue;
        }
        if ((text(a.values.startDate) ?? "") > today) {
          later += 1;
          continue;
        }
        // The week of it they are in: the week of their next session not done.
        const next = await list(ctx, SESSION, {
          filter: and(
            { field: "assignment", op: "eq", value: a.id },
            { field: "state", op: "eq", value: "planned" },
          ) as Filter,
          sort: { field: "number", direction: "asc" },
          limit: 1,
        });
        const week = num(next.items[0]?.values.week) ?? byWeek.length;
        const at = Math.max(1, Math.min(byWeek.length, week)) - 1;
        byWeek[at] = (byWeek[at] ?? 0) + 1;
      }
      let published = true;
      try {
        await ctx.ops.call("record.version", { object: PROGRAM, id: record.id });
      } catch (error) {
        if (!(error instanceof OpsCallError) || error.code !== "not_found") throw error;
        published = false;
      }
      programs.push({
        id: record.id,
        title: text(record.values.title) ?? record.title ?? "",
        weeks,
        sessionsPerWeek: num(record.values.sessionsPerWeek),
        published,
        starts: settings.starts,
        startsOn: settings.date ?? null,
        rule: settings.starts === "rule" ? startRuleOf(record.values.startRule) : null,
        after: text(record.values.after),
        people: theirs.items.length,
        byWeek,
        later,
        waiting: waitingPeople.length,
        ...(input.programId ? { waitingPeople } : {}),
        ownDates,
      });
    }
    return { today, programs };
  },
});

export const onlineStartWaiting = defineTool({
  description:
    "Start the people who were waiting for a date to start an online program, where the date is " +
    "now known: a person named (personId), the people of one program (programId), or everyone " +
    "waiting. Each is given the program again from today's rules (x.programs.assign), and the " +
    "entry that waited is cancelled. Someone whose date is still not known goes on waiting, and " +
    "so does someone the program could not be given to (notStarted says why). Safe to run twice " +
    "at once: a person is started by one run only. " +
    "Called after a date is kept for a person (x.programs.keyDateSet) and when the Online " +
    "screen is opened.",
  input: z.object({ personId: id.optional(), programId: id.optional() }),
  output: z.object({
    started: z.array(
      z.object({ assignmentId: z.string(), personId: z.string(), startDate: z.string() }),
    ),
    waiting: z.number().describe("Still waiting"),
    notStarted: z
      .array(z.object({ personId: z.string(), programId: z.string(), reason: z.string() }))
      .describe("People whose date is known but who could not be given the program: they wait on"),
  }),
  risk: "bulk-write",
  permission: "programs:online",
  async handler(input, ctx) {
    const today = await gymToday(ctx);
    const held = await all(
      ctx,
      ASSIGNMENT,
      and(
        { field: "state", op: "in", value: ["waiting", "starting"] },
        input.personId ? { field: "person", op: "eq", value: input.personId } : null,
        input.programId ? { field: "program", op: "eq", value: input.programId } : null,
      ) as Filter,
      { field: "startDate", direction: "asc" },
      200,
    );
    const programs = new Map<string, RecordShape>();
    const started = [];
    const notStarted: { personId: string; programId: string; reason: string }[] = [];
    let waiting = 0;
    for (const entry of held.items) {
      const programId = text(entry.values.program);
      const personId = text(entry.values.person);
      if (!programId || !personId) continue;
      if (text(entry.values.state) === "starting") {
        // Taken by a run today: that run's, or one that stopped part-way. They go on waiting,
        // and from the next day it is taken again, from the day it was first taken.
        if ((text(entry.values.claimedOn) ?? today) >= today) {
          waiting += 1;
          continue;
        }
        try {
          await ctx.ops.call("record.update", {
            object: ASSIGNMENT,
            id: entry.id,
            from: "starting",
            values: { state: "waiting", claimedOn: null },
          });
        } catch (error) {
          if (!(error instanceof OpsCallError) || error.code !== "conflict") throw error;
          continue;
        }
      }
      if (!programs.has(programId)) {
        programs.set(
          programId,
          await ctx.ops.call<RecordShape>("record.get", { object: PROGRAM, id: programId }),
        );
      }
      const program = programs.get(programId) as RecordShape;
      const settings = startSettingsOf(program.values);
      const layout = program.values.layout as Layout | null;
      const start = onlineStart(
        settings,
        await personDates(ctx, personId, today, settings),
        layout?.weeks ? weeksAsRun(layout).length : 1,
      );
      if ("waiting" in start) {
        waiting += 1;
        continue;
      }
      // The day it was first taken: a try after a run that stopped gives the program from the
      // same day, so what that run gave is found (x.programs.assign answers with it), not doubled.
      const from = text(entry.values.startingFrom) ?? today;
      // Taken from the state it was read in: of two runs that both read it waiting (a date kept,
      // the automation that follows it, the Online screen opening), one takes it and the other
      // leaves this person to that run. It is not ended until they have the program, so a run
      // that stops part-way leaves them listed as waiting.
      try {
        await ctx.ops.call("record.update", {
          object: ASSIGNMENT,
          id: entry.id,
          from: "waiting",
          values: { state: "starting", claimedOn: today, startingFrom: from },
        });
      } catch (error) {
        if (!(error instanceof OpsCallError) || error.code !== "conflict") throw error;
        continue;
      }
      // Then they are given the program as anyone is. The pack's own tool, called as code: a tool
      // does not call its pack's tools as operations.
      try {
        const out = await assign.handler({ programId, personId, startDate: from }, ctx);
        started.push({ assignmentId: out.assignmentId, personId, startDate: out.startDate });
      } catch (error) {
        // Not given (the program unpublished since, a person removed): they wait as they did,
        // and the rest of the list goes on. Nothing was given, so a later start is from its own day.
        await ctx.ops.call("record.update", {
          object: ASSIGNMENT,
          id: entry.id,
          from: "starting",
          values: { state: "waiting", claimedOn: null, startingFrom: null },
        });
        waiting += 1;
        notStarted.push({
          personId,
          programId,
          reason: error instanceof Error ? error.message : "Not started",
        });
        continue;
      }
      // They have it: the entry that waited ends.
      await ctx.ops.call("record.update", {
        object: ASSIGNMENT,
        id: entry.id,
        from: "starting",
        values: { state: "cancelled" },
      });
    }
    return { started, waiting, notStarted };
  },
});

export const keyDateSet = defineTool({
  description:
    "Keep a date for a person by name (Competition, Holiday), or change the one kept: an online " +
    "program may start so long before or after it. Staff name the person, and anyone who was " +
    "waiting for this date to start a program is started at once. A member keeps their own " +
    "(never naming a person), and only a date one of their programs waits for; the programs " +
    "that waited start a few seconds later.",
  input: z.object({
    personId: id.optional().describe("Staff: the person. A member is always themselves."),
    name: z.string().trim().min(1).max(60),
    date,
  }),
  output: z.object({
    id: z.string(),
    started: z.number().describe("Programs this person was waiting to start, now started"),
  }),
  risk: "write",
  audiences: ["staff", "customer"],
  permission: "programs:online",
  customerFields: {
    [KEYDATE]: ["name", "date"],
    [ASSIGNMENT]: ["state", "waitingOn", "waitingName"],
  },
  async handler(input, ctx) {
    const customer = ctx.caller?.kind === "customer";
    if (customer && input.personId) {
      throw new OpsCallError(
        "invalid_input",
        "A member never names a person: it is always themselves",
      );
    }
    if (!customer && !input.personId) {
      throw new OpsCallError("invalid_input", "Name the person (personId)");
    }
    const kept = await list(ctx, KEYDATE, {
      filter: and(
        customer ? null : { field: "person", op: "eq", value: input.personId as string },
        { field: "name", op: "eq", value: input.name },
      ) as Filter,
      limit: 1,
    });
    // A member names no date of their own invention: only one a program of theirs waits for, or
    // one already kept for them.
    if (customer && !kept.items[0]) {
      const waits = await list(ctx, ASSIGNMENT, {
        filter: and(
          { field: "state", op: "in", value: ["waiting", "starting"] },
          { field: "waitingOn", op: "eq", value: "own" },
          { field: "waitingName", op: "eq", value: input.name },
        ) as Filter,
        limit: 1,
      });
      if (!waits.items.length) {
        throw new OpsCallError("invalid_input", "None of your programs waits for this date", {
          name: input.name,
        });
      }
    }
    const record = kept.items[0]
      ? await ctx.ops.call<RecordShape>(customer ? "my.update" : "record.update", {
          object: KEYDATE,
          id: kept.items[0].id,
          values: { date: input.date },
        })
      : await ctx.ops.call<RecordShape>(customer ? "my.create" : "record.create", {
          object: KEYDATE,
          values: {
            name: input.name,
            date: input.date,
            ...(customer ? {} : { person: input.personId }),
          },
        });
    // A member's own programs are started by the automation that follows the date (as the
    // extension): a member's call makes no sessions.
    if (customer) return { id: record.id, started: 0 };
    const out = await onlineStartWaiting.handler({ personId: input.personId as string }, ctx);
    return { id: record.id, started: out.started.length };
  },
});

export const startsMine = defineTool({
  description:
    "For the signed-in member: the online programs they have that have not started, each with " +
    "what it waits for (a date of their own by its name, with the date kept if there is one; " +
    "another program to be finished) or the day it starts. Read-only.",
  input: z.object({}),
  output: z.object({
    today: z.string(),
    waiting: z.array(
      z.object({
        assignmentId: z.string(),
        title: z.string(),
        on: z.enum(["own", "finish", "gym"]).nullable(),
        name: z.string().nullable().describe("The date's name, or the other program's title"),
        kept: z.string().nullable().describe("own: the date kept now, when there is one"),
      }),
    ),
    later: z.array(
      z.object({ assignmentId: z.string(), title: z.string(), startDate: z.string() }),
    ),
  }),
  risk: "read",
  audiences: ["customer"],
  customerFields: {
    [ASSIGNMENT]: ["title", "state", "startDate", "numbered", "waitingOn", "waitingName"],
    [KEYDATE]: ["name", "date"],
    [SESSION]: ["assignment", "programTitle"],
  },
  async handler(_input, ctx) {
    const today = await gymToday(ctx);
    const mine = await list(ctx, ASSIGNMENT, {
      filter: and(
        { field: "numbered", op: "eq", value: true },
        { field: "state", op: "in", value: ["waiting", "starting", "active"] },
      ) as Filter,
      sort: { field: "startDate", direction: "asc" },
      limit: 50,
    });
    const dates = await list(ctx, KEYDATE, { limit: 50 });
    const keptBy = new Map(dates.items.map((d) => [text(d.values.name), text(d.values.date)]));
    const waiting = [];
    const later = [];
    for (const a of mine.items) {
      const title = text(a.values.title) ?? "Program";
      if (text(a.values.state) !== "active") {
        const on = (["own", "finish", "gym"] as const).find((v) => v === a.values.waitingOn);
        const name = text(a.values.waitingName);
        waiting.push({
          assignmentId: a.id,
          title,
          on: on ?? null,
          name,
          kept: on === "own" && name ? (keptBy.get(name) ?? null) : null,
        });
      } else {
        const startDate = text(a.values.startDate);
        if (!startDate || startDate <= today) continue;
        // The program's own name, as their sessions carry it (an assignment's title names them).
        const first = await list(ctx, SESSION, {
          filter: { field: "assignment", op: "eq", value: a.id },
          limit: 1,
        });
        later.push({
          assignmentId: a.id,
          title: text(first.items[0]?.values.programTitle) ?? title,
          startDate,
        });
      }
    }
    return { today, waiting, later };
  },
});
