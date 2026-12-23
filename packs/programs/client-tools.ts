// The tools of a coach's clients (stage 101, ADR 1360): a client's program started or lined up
// next, its sessions kept up with the program as it is changed, and the list a coach reads.
//
// A client's program has no Publish: its people's sessions that are not done follow the working
// copy (`clientRefresh`, called after each save), on the client's training days or, with none,
// numbered and done in order. A small group is one client: each person has an assignment of the
// one program, and the tools write them together.
//
// They ask for `programs:clients`, which the coach role does not hold yet: whether a coach sees
// this screen, and whose clients, is the owner's to decide (stage 101, choices left).
//
// Like the class tools, these delete nothing themselves: the host holds a tool's delete for a
// person's approval, so each names what is left to delete and the person's own call deletes it.
import { defineTool, type ExtensionContext, OpsCallError, z } from "@composable-os/sdk";
import {
  clientEnd,
  clientSlots,
  clientWeek,
  groupName,
  nextStart,
  trainingDays,
} from "./clients.ts";
import { type Layout, MAX_SESSIONS_PER_WEEK, MAX_WEEKS, weeksAsRun } from "./layout.ts";
import { addDays, dateInZone, mondayOf } from "./timetable.ts";
import {
  all,
  and,
  date,
  gymToday,
  gymZone,
  id,
  list,
  num,
  type RecordShape,
  savedWarmups,
  text,
  withWarmup,
} from "./tools.ts";

const PROGRAM = "programs.program";
const ASSIGNMENT = "programs.assignment";
const SESSION = "programs.session";
const CLIENT = "programs.client";
const PHASE = "programs.phase";
const LOG = "programs.log";

/** Sessions written in one call: record.createMany's cap (ADR 0448). */
const SESSIONS_PER_BATCH = 50;
const LIVE = ["generating", "active"];

interface ClientShape {
  id: string;
  name: string;
  people: string[];
  days: number[];
  sessionsPerWeek: number | null;
}

function clientOf(record: RecordShape): ClientShape {
  const people = record.values.people;
  return {
    id: record.id,
    name: text(record.values.name) ?? record.title ?? "",
    people: Array.isArray(people) ? people.map(String) : people ? [String(people)] : [],
    days: trainingDays(record.values.days),
    sessionsPerWeek: num(record.values.sessionsPerWeek),
  };
}

async function clientGet(ctx: ExtensionContext, clientId: string): Promise<ClientShape> {
  return clientOf(await ctx.ops.call<RecordShape>("record.get", { object: CLIENT, id: clientId }));
}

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

/** A client's assignments that are running or to come, the earliest first. */
async function liveOf(ctx: ExtensionContext, clientId: string): Promise<RecordShape[]> {
  const page = await list(ctx, ASSIGNMENT, {
    filter: and(
      { field: "client", op: "eq", value: clientId },
      { field: "state", op: "in", value: LIVE },
    ) as Record<string, unknown>,
    sort: { field: "startDate", direction: "asc" },
    limit: 200,
  });
  return page.items;
}

const sessionsOf = (ctx: ExtensionContext, assignmentId: string) =>
  all(
    ctx,
    SESSION,
    { field: "assignment", op: "eq", value: assignmentId },
    { field: "date", direction: "asc" },
    10_000,
  );

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * One person's sessions of a client's program made or brought up to the program as it is written
 * now. A session that is done or skipped is left as it was; one still planned takes the program's
 * plan and the client's day; one the program no longer has is named as stale, for whoever asked
 * to delete. Returns how many sessions the assignment has after it.
 */
async function fillClient(
  ctx: ExtensionContext,
  assignment: { id: string; programId: string; personId: string; startDate: string },
  program: { title: string; layout: Layout },
  days: readonly number[],
): Promise<{ count: number; stale: string[]; weeks: number }> {
  const runWeeks = weeksAsRun(program.layout);
  const slots = clientSlots(
    assignment.startDate,
    days,
    runWeeks.map((w) => w.sessions.length),
  );
  const existing = new Map(
    (await sessionsOf(ctx, assignment.id)).items.map((s) => [text(s.values.key) ?? s.id, s]),
  );
  const saved = await savedWarmups(
    ctx,
    runWeeks.flatMap((w) => w.sessions),
  );
  const wanted = new Set<string>();
  const creates: Record<string, unknown>[] = [];
  for (const slot of slots) {
    const written = runWeeks[slot.week - 1]?.sessions[slot.position];
    if (!written) continue;
    const key = `${assignment.id}:${slot.week}:${slot.position}`;
    wanted.add(key);
    const plan = withWarmup(written, saved);
    const values = {
      name: plan.name ?? `Session ${slot.number}`,
      date: slot.date,
      number: slot.number,
      day: slot.day,
      focus: plan.focus ?? null,
      plan,
      programTitle: program.title,
    };
    const there = existing.get(key);
    if (!there) {
      creates.push({
        ...values,
        assignment: assignment.id,
        program: assignment.programId,
        kind: "personal",
        person: assignment.personId,
        week: slot.week,
        position: slot.position,
        key,
      });
      continue;
    }
    // What was done stays as it was done.
    if ((text(there.values.state) ?? "planned") !== "planned") continue;
    const now = there.values;
    const changed =
      text(now.name) !== values.name ||
      text(now.date) !== values.date ||
      num(now.number) !== values.number ||
      num(now.day) !== values.day ||
      text(now.focus) !== values.focus ||
      text(now.programTitle) !== values.programTitle ||
      !same(now.plan, values.plan);
    if (changed) await ctx.ops.call("record.update", { object: SESSION, id: there.id, values });
  }
  const stale: string[] = [];
  let kept = 0;
  for (const [key, record] of existing) {
    if (wanted.has(key) || (text(record.values.state) ?? "planned") !== "planned") kept += 1;
    else stale.push(record.id);
  }
  for (let start = 0; start < creates.length; start += SESSIONS_PER_BATCH) {
    await ctx.ops.call("record.createMany", {
      object: SESSION,
      records: creates.slice(start, start + SESSIONS_PER_BATCH),
    });
  }
  return { count: kept + creates.length, stale, weeks: runWeeks.length };
}

/** A new client program's layout: `weeks` weeks of `perWeek` empty sessions, in the first phase. */
async function blankLayout(ctx: ExtensionContext, weeks: number, perWeek: number): Promise<Layout> {
  const phases = await list(ctx, PHASE, { sort: { field: "order", direction: "asc" }, limit: 1 });
  const phase = phases.items[0]?.id;
  const blank = () => ({ sessions: Array.from({ length: perWeek }, () => ({ blocks: [] })) });
  return {
    weeks: Array.from({ length: weeks }, (_, w) =>
      phase && w > 0 ? { repeat: true, sessions: [] } : blank(),
    ),
    ...(phase ? { phases: [{ phase, from: 1, to: weeks }] } : {}),
  } as Layout;
}

export const clientProgram = defineTool({
  description:
    "Start a client's program, or line up their next one, from the week of a start date: a new " +
    "program with the name given (title; 6 weeks unless weeks says otherwise, with as many " +
    "sessions a week as the client's days, or sessionsPerWeek), or one already written " +
    "(programId: used as it is when it is this client's own and nobody is on it, otherwise a " +
    "copy made for this client, which does not follow its original). Each person of the client " +
    "gets its sessions, on the client's training days or, with none, numbered and done in " +
    "order. It needs no publishing: the sessions follow the program as it is changed " +
    "(x.programs.clientRefresh). Left out, the start is the Monday after the client's last " +
    "program ends. A program of theirs still running that week ends the day before, and its " +
    "sessions from then on that are not done are named (staleSessionIds): delete each with " +
    "record.delete. One that starts the same week is refused. Returns what " +
    "x.programs.clientUndo needs to take it back.",
  input: z
    .object({
      clientId: id,
      startDate: date.optional().describe("Any day of its first week; left out, after the last"),
      programId: id.optional().describe("A program already written, to use or start from"),
      title: z.string().trim().min(1).max(200).optional().describe("A new program's name"),
      weeks: z.number().int().min(1).max(MAX_WEEKS).default(6).describe("A new program's length"),
    })
    .refine((v) => Boolean(v.programId) !== Boolean(v.title), {
      message: "Name a program already written (programId) or a new one (title), not both",
    }),
  output: z.object({
    programId: z.string(),
    title: z.string(),
    startDate: z.string(),
    endDate: z.string(),
    weeks: z.number(),
    madeProgram: z.boolean().describe("The program was made by this call: new, or a copy"),
    assignmentIds: z.array(z.string()).describe("One for each person of the client"),
    sessions: z.number().describe("Sessions made, for all its people"),
    shortened: z
      .array(
        z.object({ assignmentId: z.string(), endDate: z.string(), was: z.string().nullable() }),
      )
      .describe("The program each person was on, ended the day before this one starts"),
    staleSessionIds: z
      .array(z.string())
      .describe("Sessions of the program cut short that will not be done: delete each"),
  }),
  risk: "bulk-write",
  permission: "programs:clients",
  async handler(input, ctx) {
    const client = await clientGet(ctx, input.clientId);
    if (!client.people.length) {
      throw new OpsCallError("invalid_input", "This client has no person yet: add one first", {
        clientId: client.id,
      });
    }
    const today = await gymToday(ctx);
    const live = await liveOf(ctx, client.id);
    const lastEnd =
      live
        .map((a) => text(a.values.endDate) ?? "")
        .sort()
        .at(-1) ?? null;
    const startDate = mondayOf(input.startDate ?? nextStart(lastEnd, today));
    if (startDate < mondayOf(today)) {
      throw new OpsCallError(
        "invalid_input",
        "A program cannot start before this week: choose this week or a later one",
        { startDate, earliest: mondayOf(today) },
      );
    }
    const sameStart = live.find((a) => text(a.values.startDate) === startDate);
    if (sameStart) {
      throw new OpsCallError(
        "invalid_input",
        `${text(sameStart.values.title) ?? "Another program"} starts then. Choose another date.`,
        { assignmentId: sameStart.id, startDate },
      );
    }

    // The program: one already written, a copy of it for this client, or a new one.
    let programId: string;
    let title: string;
    let layout: Layout;
    let madeProgram = false;
    const whose = {
      client: client.id,
      ...(client.people.length === 1 ? { person: client.people[0] } : {}),
    };
    if (input.programId) {
      const source = await ctx.ops.call<RecordShape>("record.get", {
        object: PROGRAM,
        id: input.programId,
      });
      title = text(source.values.title) ?? source.title ?? "Program";
      layout = (source.values.layout ?? { weeks: [{ sessions: [] }] }) as Layout;
      const others = await list(ctx, ASSIGNMENT, {
        filter: and(
          { field: "program", op: "eq", value: source.id },
          { field: "state", op: "in", value: [...LIVE, "ended"] },
        ) as Record<string, unknown>,
        limit: 1,
      });
      if (text(source.values.client) === client.id && !others.items.length) {
        programId = source.id;
      } else {
        const copy = await ctx.ops.call<RecordShape>("record.create", {
          object: PROGRAM,
          values: {
            title,
            kind: "client",
            ...whose,
            theme: source.values.theme ?? null,
            guidance: source.values.guidance ?? null,
            layout,
            copiedFrom: source.id,
          },
        });
        programId = copy.id;
        madeProgram = true;
      }
    } else {
      title = input.title as string;
      const perWeek = Math.max(
        1,
        Math.min(MAX_SESSIONS_PER_WEEK, client.sessionsPerWeek ?? (client.days.length || 1)),
      );
      layout = await blankLayout(ctx, input.weeks, perWeek);
      const made = await ctx.ops.call<RecordShape>("record.create", {
        object: PROGRAM,
        values: { title, kind: "client", ...whose, layout },
      });
      programId = made.id;
      madeProgram = true;
    }
    const weeks = weeksAsRun(layout).length;
    const endDate = clientEnd(startDate, weeks);

    // The program each person is on that week ends the day before; what is left of it is named.
    const shortened: { assignmentId: string; endDate: string; was: string | null }[] = [];
    const staleSessionIds: string[] = [];
    for (const running of live) {
      const from = text(running.values.startDate) ?? "";
      const until = text(running.values.endDate);
      if (from >= startDate || (until ?? "9999-12-31") < startDate) continue;
      const cut = addDays(startDate, -1);
      shortened.push({ assignmentId: running.id, endDate: cut, was: until });
      await ctx.ops.call("record.update", {
        object: ASSIGNMENT,
        id: running.id,
        values: { endDate: cut },
      });
      for (const s of (await sessionsOf(ctx, running.id)).items) {
        const planned = (text(s.values.state) ?? "planned") === "planned";
        if (planned && (text(s.values.date) ?? "") >= startDate) staleSessionIds.push(s.id);
      }
    }

    const assignmentIds: string[] = [];
    let sessions = 0;
    for (const personId of client.people) {
      const name = await personName(ctx, personId);
      const assignment = await ctx.ops.call<RecordShape>("record.create", {
        object: ASSIGNMENT,
        values: {
          title: `${title}${name ? ` for ${name}` : ""}`,
          program: programId,
          kind: "personal",
          person: personId,
          client: client.id,
          startDate,
          endDate,
          ...(client.days.length ? {} : { numbered: true }),
          ...(ctx.caller?.kind === "staff"
            ? { assignedBy: ctx.caller.userId, assignedByName: ctx.caller.name }
            : {}),
        },
      });
      // The same call made twice at one moment (a double press): neither saw the other's when it
      // looked for a program starting then. Of the two, the one with the lower id goes on; this
      // one is taken back before it has a session, with the program it made for it. Settled on
      // the client's first person alone, so of two presses for a group one goes on for everyone.
      const twin = (personId === client.people[0] ? await liveOf(ctx, client.id) : []).find(
        (a) =>
          a.id < assignment.id &&
          !assignmentIds.includes(a.id) &&
          text(a.values.person) === personId &&
          text(a.values.startDate) === startDate,
      );
      if (twin) {
        await ctx.ops.call("record.update", {
          object: ASSIGNMENT,
          id: assignment.id,
          from: "generating",
          values: { state: "cancelled" },
        });
        if (madeProgram) {
          await ctx.ops.call("record.delete", { object: PROGRAM, id: programId });
        }
        throw new OpsCallError(
          "invalid_input",
          `${text(twin.values.title) ?? "Another program"} starts then. Choose another date.`,
          { assignmentId: twin.id, startDate },
        );
      }
      const filled = await fillClient(
        ctx,
        { id: assignment.id, programId, personId, startDate },
        { title, layout },
        client.days,
      );
      await ctx.ops.call("record.update", {
        object: ASSIGNMENT,
        id: assignment.id,
        from: "generating",
        values: { state: "active", sessionCount: filled.count },
      });
      assignmentIds.push(assignment.id);
      sessions += filled.count;
    }
    return {
      programId,
      title,
      startDate,
      endDate,
      weeks,
      madeProgram,
      assignmentIds,
      sessions,
      shortened,
      staleSessionIds,
    };
  },
});

export const clientRefresh = defineTool({
  description:
    "Bring a client's sessions up to their program as it is written now, and to their training " +
    "days: called after the program is saved (programId) or the client's days are changed " +
    "(clientId). For each person on it, the sessions not yet done take the program's plan, name " +
    "and the client's day (numbered and done in order when the client has no set days); sessions " +
    "the program gained are made; a session done or skipped is left as it was. The program's " +
    "last day follows its length. Sessions the program no longer has are named " +
    "(staleSessionIds): it deletes nothing itself, so delete each with record.delete. A program " +
    "that is not a client's own is left alone.",
  input: z
    .object({ programId: id.optional(), clientId: id.optional() })
    .refine((v) => Boolean(v.programId) !== Boolean(v.clientId), {
      message: "Name the program that changed (programId) or the client whose days did (clientId)",
    }),
  output: z.object({
    refreshed: z.array(
      z.object({ assignmentId: z.string(), sessions: z.number(), endDate: z.string() }),
    ),
    staleSessionIds: z.array(z.string()),
  }),
  risk: "bulk-write",
  permission: "programs:clients",
  async handler(input, ctx) {
    const entries = input.clientId
      ? await liveOf(ctx, input.clientId)
      : (
          await list(ctx, ASSIGNMENT, {
            filter: and(
              { field: "program", op: "eq", value: input.programId },
              { field: "state", op: "in", value: LIVE },
            ) as Record<string, unknown>,
            sort: { field: "startDate", direction: "asc" },
            limit: 200,
          })
        ).items.filter((a) => text(a.values.client));
    const programs = new Map<string, { title: string; layout: Layout } | null>();
    const clients = new Map<string, ClientShape>();
    const refreshed = [];
    const staleSessionIds: string[] = [];
    for (const entry of entries) {
      const programId = text(entry.values.program);
      const clientId = text(entry.values.client);
      const personId = text(entry.values.person);
      const startDate = text(entry.values.startDate);
      if (!programId || !clientId || !personId || !startDate) continue;
      if (!programs.has(programId)) {
        const record = await ctx.ops.call<RecordShape>("record.get", {
          object: PROGRAM,
          id: programId,
        });
        programs.set(
          programId,
          // Only a client's own program follows its working copy: a library program given to
          // them (x.programs.assign) keeps the version it was given at.
          text(record.values.client)
            ? {
                title: text(record.values.title) ?? record.title ?? "Program",
                layout: (record.values.layout ?? { weeks: [{ sessions: [] }] }) as Layout,
              }
            : null,
        );
      }
      const program = programs.get(programId);
      if (!program) continue;
      if (!clients.has(clientId)) clients.set(clientId, await clientGet(ctx, clientId));
      const client = clients.get(clientId) as ClientShape;
      const filled = await fillClient(
        ctx,
        { id: entry.id, programId, personId, startDate },
        program,
        client.days,
      );
      // Cut short for the next program: its last day stays, and nothing past it is wanted.
      const was = text(entry.values.endDate);
      const full = clientEnd(startDate, filled.weeks);
      const cut = was && was < full && (await cutShort(ctx, clientId, startDate, was));
      const endDate = cut ? (was as string) : full;
      if (cut) {
        for (const s of (await sessionsOf(ctx, entry.id)).items) {
          const planned = (text(s.values.state) ?? "planned") === "planned";
          if (planned && (text(s.values.date) ?? "") > endDate) staleSessionIds.push(s.id);
        }
      }
      staleSessionIds.push(...filled.stale);
      const name = await personName(ctx, personId);
      await ctx.ops.call("record.update", {
        object: ASSIGNMENT,
        id: entry.id,
        values: {
          title: `${program.title}${name ? ` for ${name}` : ""}`,
          endDate,
          sessionCount: filled.count,
          numbered: client.days.length === 0,
        },
      });
      refreshed.push({ assignmentId: entry.id, sessions: filled.count, endDate });
    }
    return { refreshed, staleSessionIds: [...new Set(staleSessionIds)] };
  },
});

/** Whether a client's program that ends on `endDate` was ended for one that starts the day after. */
async function cutShort(
  ctx: ExtensionContext,
  clientId: string,
  startDate: string,
  endDate: string,
): Promise<boolean> {
  const next = addDays(endDate, 1);
  return (await liveOf(ctx, clientId)).some(
    (a) => text(a.values.startDate) === next && next > startDate,
  );
}

export const clientUndo = defineTool({
  description:
    "Take back a client's program that has not started: the way back from " +
    "x.programs.clientProgram. Each person's assignment of it is cancelled, and the program each " +
    "was on gets its last day back (restore). It deletes nothing itself: it answers with the " +
    "sessions to delete (staleSessionIds) and, with removeProgram, the program when nobody else " +
    "is on it (removableProgramId); delete each with record.delete, then call " +
    "x.programs.clientRefresh for the client so the sessions of the program given back are made " +
    "again. Refused once any of its sessions is done or skipped.",
  input: z.object({
    clientId: id,
    programId: id,
    restore: z
      .array(z.object({ assignmentId: id, endDate: date.nullable() }))
      .max(20)
      .default([])
      .describe("The programs cut short for it, and the last day each had"),
    removeProgram: z.boolean().default(false),
  }),
  output: z.object({
    cancelled: z.number(),
    staleSessionIds: z.array(z.string()),
    removableProgramId: z.string().nullable(),
  }),
  risk: "write",
  permission: "programs:clients",
  async handler(input, ctx) {
    const mine = (await liveOf(ctx, input.clientId)).filter(
      (a) => text(a.values.program) === input.programId,
    );
    const staleSessionIds: string[] = [];
    for (const entry of mine) {
      for (const s of (await sessionsOf(ctx, entry.id)).items) {
        if ((text(s.values.state) ?? "planned") !== "planned") {
          throw new OpsCallError(
            "invalid_input",
            "This program has started: a program that has started is ended, not taken back",
            { assignmentId: entry.id },
          );
        }
        staleSessionIds.push(s.id);
      }
    }
    for (const entry of mine) {
      await ctx.ops.call("record.update", {
        object: ASSIGNMENT,
        id: entry.id,
        values: { state: "cancelled" },
      });
    }
    const theirs = new Set((await liveOf(ctx, input.clientId)).map((a) => a.id));
    for (const back of input.restore) {
      // Only a program of this client's that is still running.
      if (!theirs.has(back.assignmentId) || !back.endDate) continue;
      await ctx.ops.call("record.update", {
        object: ASSIGNMENT,
        id: back.assignmentId,
        values: { endDate: back.endDate },
      });
    }
    let removableProgramId: string | null = null;
    if (input.removeProgram) {
      const others = await list(ctx, ASSIGNMENT, {
        filter: and(
          { field: "program", op: "eq", value: input.programId },
          { field: "state", op: "in", value: [...LIVE, "ended"] },
        ) as Record<string, unknown>,
        limit: 1,
      });
      if (!others.items.length) removableProgramId = input.programId;
    }
    return { cancelled: mine.length, staleSessionIds, removableProgramId };
  },
});

// --- What a coach reads ----------------------------------------------------------------------------

const clientProgramOut = z.object({
  programId: z.string(),
  title: z.string(),
  startDate: z.string(),
  endDate: z.string().nullable(),
  weeks: z.number(),
  week: z.number().nullable().describe("The week of it today is in; null before it starts"),
});
const personDone = z.object({
  personId: z.string(),
  state: z.string().describe("planned, done or skipped"),
  on: z.string().nullable().describe("The day it was marked"),
});
const clientSession = z.object({
  week: z.number(),
  position: z.number().describe("Its place in its week, from 0"),
  number: z.number().nullable(),
  name: z.string().nullable().describe("The session's own name, when it has one"),
  date: z.string().nullable().describe("The day it falls on; null when done in order"),
  people: z.array(personDone).describe("Each person's, in the client's order"),
});
const clientOut = z.object({
  id: z.string(),
  name: z.string(),
  people: z.array(z.object({ id: z.string(), name: z.string().nullable() })),
  days: z.array(z.number()).describe("Training days, 1 Monday to 7 Sunday"),
  sessionsPerWeek: z.number().nullable(),
  now: clientProgramOut.nullable().describe("The program they are on today"),
  next: z.array(clientProgramOut).describe("Programs lined up after it, the earliest first"),
  upNext: clientSession.nullable().describe("The first session nobody has done yet"),
});

/** A client's programs from their people's assignments: one entry a program and start. */
function programsOf(live: readonly RecordShape[], today: string) {
  const seen = new Map<string, z.infer<typeof clientProgramOut> & { assignments: RecordShape[] }>();
  for (const a of live) {
    const programId = text(a.values.program);
    const startDate = text(a.values.startDate);
    if (!programId || !startDate) continue;
    const key = `${programId}:${startDate}`;
    const found = seen.get(key);
    if (found) {
      found.assignments.push(a);
      continue;
    }
    const endDate = text(a.values.endDate);
    const weeks = endDate
      ? Math.max(
          1,
          Math.round((Date.parse(endDate) - Date.parse(startDate) + 86_400_000) / (7 * 86_400_000)),
        )
      : 1;
    const title = (text(a.values.title) ?? "").replace(/ for .*$/, "");
    seen.set(key, {
      programId,
      title,
      startDate,
      endDate,
      weeks,
      week: clientWeek(startDate, weeks, today),
      assignments: [a],
    });
  }
  return [...seen.values()].sort((x, y) => x.startDate.localeCompare(y.startDate));
}

/** The gym's day a session was marked on; null when it has not been. */
const markedOn = (session: RecordShape, zone: string): string | null => {
  const at = text(session.values.completedAt);
  return at ? dateInZone(new Date(at), zone) : null;
};

/** The sessions of a client's program, one a place, with each person's state. */
async function sessionsFor(
  ctx: ExtensionContext,
  client: ClientShape,
  assignments: readonly RecordShape[],
  numbered: boolean,
  zone: string,
): Promise<z.infer<typeof clientSession>[]> {
  const byPlace = new Map<string, z.infer<typeof clientSession>>();
  for (const a of assignments) {
    const personId = text(a.values.person) ?? "";
    for (const s of (await sessionsOf(ctx, a.id)).items) {
      const week = num(s.values.week) ?? 1;
      const position = num(s.values.position) ?? 0;
      const key = `${week}:${position}`;
      const plan = (s.values.plan ?? null) as { name?: string } | null;
      const place = byPlace.get(key) ?? {
        week,
        position,
        number: num(s.values.number),
        name: plan?.name ?? null,
        date: numbered ? null : text(s.values.date),
        people: [],
      };
      place.people.push({
        personId,
        state: text(s.values.state) ?? "planned",
        on: markedOn(s, zone),
      });
      byPlace.set(key, place);
    }
  }
  const order = new Map(client.people.map((p, i) => [p, i]));
  return [...byPlace.values()]
    .map((p) => ({
      ...p,
      people: [...p.people].sort(
        (x, y) => (order.get(x.personId) ?? 99) - (order.get(y.personId) ?? 99),
      ),
    }))
    .sort((x, y) => x.week - y.week || x.position - y.position);
}

export const clients = defineTool({
  description:
    "The gym's clients as a coach reads them: each one's people, training days, the program " +
    "they are on today with the week it is in, the programs lined up after it, and the first " +
    "session nobody has done yet. With clientId, that client alone, with every session of the " +
    "program they are on (sessions): each person's state, and the day it was marked. Read-only.",
  input: z.object({ clientId: id.optional() }),
  output: z.object({
    today: z.string(),
    clients: z.array(clientOut.extend({ sessions: z.array(clientSession).optional() })),
  }),
  risk: "read",
  permission: "programs:clients",
  async handler(input, ctx) {
    const zone = await gymZone(ctx);
    const today = dateInZone(new Date(), zone);
    const records = input.clientId
      ? [await ctx.ops.call<RecordShape>("record.get", { object: CLIENT, id: input.clientId })]
      : (await all(ctx, CLIENT, undefined, { field: "name", direction: "asc" }, 500)).items;
    const names = new Map<string, string | null>();
    const out = [];
    for (const record of records) {
      const client = clientOf(record);
      for (const p of client.people) if (!names.has(p)) names.set(p, await personName(ctx, p));
      const live = programsOf(await liveOf(ctx, client.id), today);
      const now =
        live.filter((p) => p.startDate <= today && (p.endDate ?? "9999-12-31") >= today).at(-1) ??
        null;
      const next = live.filter((p) => p.startDate > today);
      const numbered = client.days.length === 0;
      const sessions = now ? await sessionsFor(ctx, client, now.assignments, numbered, zone) : [];
      const upNext =
        sessions.find(
          (s) =>
            s.people.every((p) => p.state === "planned") && (s.date === null || s.date >= today),
        ) ?? null;
      const strip = ({ assignments: _a, ...rest }: (typeof live)[number]) => rest;
      out.push({
        id: client.id,
        name: client.name || groupName(client.people.map((p) => names.get(p) ?? "")),
        people: client.people.map((p) => ({ id: p, name: names.get(p) ?? null })),
        days: client.days,
        sessionsPerWeek: client.sessionsPerWeek,
        now: now ? strip(now) : null,
        next: next.map(strip),
        upNext,
        ...(input.clientId ? { sessions } : {}),
      });
    }
    return { today, clients: out };
  },
});

const didSet = z.object({
  setNumber: z.number().nullable(),
  reps: z.number().nullable(),
  seconds: z.number().nullable(),
  load: z.number().nullable(),
  rpe: z.number().nullable(),
});

export const clientDid = defineTool({
  description:
    "What each person of a client did in one session of their program (its week and its place " +
    "in the week), to read beside what was planned: for each person, whether it is done or " +
    "skipped and when, and the sets they logged at each exercise. For a session not yet done, " +
    "the sets of the last time they did that place in an earlier week of the same program " +
    "(last). Read-only.",
  input: z.object({
    programId: id,
    clientId: id,
    week: z.number().int().min(1).max(MAX_WEEKS),
    position: z.number().int().min(0).max(MAX_SESSIONS_PER_WEEK),
  }),
  output: z.object({
    people: z.array(
      z.object({
        personId: z.string(),
        name: z.string().nullable(),
        state: z.string().nullable().describe("planned, done or skipped; null: no such session"),
        on: z.string().nullable(),
        did: z.array(z.object({ exerciseId: z.string(), sets: z.array(didSet) })),
        last: z
          .object({
            week: z.number(),
            on: z.string().nullable(),
            did: z.array(z.object({ exerciseId: z.string(), sets: z.array(didSet) })),
          })
          .nullable(),
      }),
    ),
  }),
  risk: "read",
  permission: "programs:clients",
  async handler(input, ctx) {
    const client = await clientGet(ctx, input.clientId);
    const zone = await gymZone(ctx);
    const assignments = (
      await list(ctx, ASSIGNMENT, {
        filter: and(
          { field: "client", op: "eq", value: client.id },
          { field: "program", op: "eq", value: input.programId },
          { field: "state", op: "in", value: [...LIVE, "ended"] },
        ) as Record<string, unknown>,
        sort: { field: "startDate", direction: "desc" },
        limit: 50,
      })
    ).items;
    const setsOf = async (sessionId: string) => {
      const logs = await all(
        ctx,
        LOG,
        { field: "session", op: "eq", value: sessionId },
        { field: "setNumber", direction: "asc" },
        400,
      );
      const by = new Map<string, z.infer<typeof didSet>[]>();
      for (const l of logs.items) {
        const exercise = text(l.values.exercise);
        if (!exercise) continue;
        const sets = by.get(exercise) ?? [];
        sets.push({
          setNumber: num(l.values.setNumber),
          reps: num(l.values.actualReps),
          seconds: num(l.values.actualSeconds),
          load: num(l.values.actualLoad),
          rpe: num(l.values.rpe),
        });
        by.set(exercise, sets);
      }
      return [...by].map(([exerciseId, sets]) => ({ exerciseId, sets }));
    };
    const people = [];
    for (const personId of client.people) {
      const assignment = assignments.find((a) => text(a.values.person) === personId);
      const sessions = assignment ? (await sessionsOf(ctx, assignment.id)).items : [];
      const at = (week: number) =>
        sessions.find(
          (s) => num(s.values.week) === week && num(s.values.position) === input.position,
        );
      const here = at(input.week);
      const state = here ? (text(here.values.state) ?? "planned") : null;
      let last = null;
      if (state !== "done") {
        for (let w = input.week - 1; w >= 1 && !last; w--) {
          const before = at(w);
          if (before && text(before.values.state) === "done") {
            last = {
              week: w,
              on: markedOn(before, zone),
              did: await setsOf(before.id),
            };
          }
        }
      }
      people.push({
        personId,
        name: await personName(ctx, personId),
        state,
        on: here ? markedOn(here, zone) : null,
        did: here && state === "done" ? await setsOf(here.id) : [],
        last,
      });
    }
    return { people };
  },
});
