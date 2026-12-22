// The tools of the gym's online programs (stage 101, ADR 1350): the list a coach reads, a date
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
    const names = new Set<string>(["Competition"]);
    const kept = await list(ctx, KEYDATE, { limit: 200 });
    for (const k of kept.items) {
      const name = text(k.values.name);
      if (name) names.add(name);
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
          { field: "state", op: "in", value: ["generating", "active", "waiting"] },
        ) as Filter,
        { field: "startDate", direction: "asc" },
        2_000,
      );
      const byWeek = Array.from({ length: Math.max(1, weeks) }, () => 0);
      let later = 0;
      const waitingPeople: { personId: string; name: string | null }[] = [];
      for (const a of theirs.items) {
        if (text(a.values.state) === "waiting") {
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
    "entry that waited is cancelled. Someone whose date is still not known goes on waiting. " +
    "Called after a date is kept for a person (x.programs.keyDateSet) and when the Online " +
    "screen is opened.",
  input: z.object({ personId: id.optional(), programId: id.optional() }),
  output: z.object({
    started: z.array(
      z.object({ assignmentId: z.string(), personId: z.string(), startDate: z.string() }),
    ),
    waiting: z.number().describe("Still waiting"),
  }),
  risk: "bulk-write",
  permission: "programs:online",
  async handler(input, ctx) {
    const today = await gymToday(ctx);
    const held = await all(
      ctx,
      ASSIGNMENT,
      and(
        { field: "state", op: "eq", value: "waiting" },
        input.personId ? { field: "person", op: "eq", value: input.personId } : null,
        input.programId ? { field: "program", op: "eq", value: input.programId } : null,
      ) as Filter,
      { field: "startDate", direction: "asc" },
      200,
    );
    const programs = new Map<string, RecordShape>();
    const started = [];
    let waiting = 0;
    for (const entry of held.items) {
      const programId = text(entry.values.program);
      const personId = text(entry.values.person);
      if (!programId || !personId) continue;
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
      // The entry that waited ends, then they are given the program as anyone is.
      await ctx.ops.call("record.update", {
        object: ASSIGNMENT,
        id: entry.id,
        values: { state: "cancelled" },
      });
      // The pack's own tool, called as code: a tool does not call its pack's tools as operations.
      const out = await assign.handler({ programId, personId, startDate: today }, ctx);
      started.push({ assignmentId: out.assignmentId, personId, startDate: out.startDate });
    }
    return { started, waiting };
  },
});

export const keyDateSet = defineTool({
  description:
    "Keep a date for a person by name (Competition, Holiday), or change the one kept: an online " +
    "program may start so long before or after it. Anyone who was waiting for this date to " +
    "start a program is started (x.programs.onlineStartWaiting).",
  input: z.object({
    personId: id,
    name: z.string().trim().min(1).max(60),
    date,
  }),
  output: z.object({
    id: z.string(),
    started: z.number().describe("Programs this person was waiting to start, now started"),
  }),
  risk: "write",
  permission: "programs:online",
  async handler(input, ctx) {
    const kept = await list(ctx, KEYDATE, {
      filter: and(
        { field: "person", op: "eq", value: input.personId },
        { field: "name", op: "eq", value: input.name },
      ) as Filter,
      limit: 1,
    });
    const record = kept.items[0]
      ? await ctx.ops.call<RecordShape>("record.update", {
          object: KEYDATE,
          id: kept.items[0].id,
          values: { date: input.date },
        })
      : await ctx.ops.call<RecordShape>("record.create", {
          object: KEYDATE,
          values: { name: input.name, person: input.personId, date: input.date },
        });
    const out = await onlineStartWaiting.handler({ personId: input.personId }, ctx);
    return { id: record.id, started: out.started.length };
  },
});
