// The Programs tools. They become operations x.programs.<tool>, run in the sandbox, and reach
// the host only through ctx.ops. None of them holds a rule: what a layout may hold, who may read
// a session or write a log, which moves a session may make and that a move is made once are all
// the host's (the document schema, the customer and signed-in scopes, `states` and `from`). A
// tool composes those, and works out what is asked of it (a session's dates, a set's target from
// its plan, bests over a person's sets).
//
// Called by a customer, a tool runs as that customer (ADR 0414): its calls are my.* and see only
// what the seam shows them. Called by staff, it uses record.* and names the person.
import { defineTool, type ExtensionContext, OpsCallError, z } from "@composable-os/sdk";
import { laneExercise, laneGroups, openNotes, parseLoading, splitRounds } from "./display.ts";
import {
  type BankExercise,
  type DraftPlan,
  draftLayout,
  norm,
  pickExercises,
  readBrief,
} from "./draft.ts";
import {
  type Ladder,
  type Layout,
  type Prescription,
  type ProgressionFacts,
  type ProgressionShape,
  prescriptions,
  progressionsIn,
  resolveProgressions,
  type Session,
  type SetTarget,
} from "./layout.ts";
import { dataOf, layoutOf, PROGRAM_DATA, type ProgramData } from "./program-data.ts";
import { BODY_AREAS, defaultMeasure, TRAINING_TYPES } from "./training.ts";

const EXERCISE = "programs.exercise";
const PROGRAM = "programs.program";
const ASSIGNMENT = "programs.assignment";
const SESSION = "programs.session";
const LOG = "programs.log";
/**
 * The coach role's tools (ADR 0889): a client's training, read and logged for them. Any member of
 * staff calls them as before; the coach role holds them for the People it looks after only.
 */
const COACH = "programs:coach";

/** Sessions written in one call: record.createMany's cap (ADR 0448). */
const SESSIONS_PER_BATCH = 50;
/** The most sets a history or progress reads (pages of 200). */
const SETS_READ_MAX = 2000;

interface RecordShape {
  id: string;
  title?: string | null;
  values: Record<string, unknown>;
}
interface ListShape {
  items: RecordShape[];
  nextCursor?: string | null;
}
type Filter = Record<string, unknown>;

const id = z.string().min(1).max(64);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "A date: YYYY-MM-DD");
const text = (value: unknown): string | null =>
  value === null || value === undefined ? null : String(value);
const num = (value: unknown): number | null =>
  typeof value === "number" ? value : value == null ? null : Number(value);

const isCustomer = (ctx: ExtensionContext) => ctx.caller?.kind === "customer";

/** A page of records: the caller's own (and shared) for a customer, any for staff. */
function list(
  ctx: ExtensionContext,
  object: string,
  input: {
    filter?: Filter;
    sort?: { field: string; direction: "asc" | "desc" };
    limit?: number;
    cursor?: string;
  },
): Promise<ListShape> {
  return ctx.ops.call<ListShape>(isCustomer(ctx) ? "my.list" : "record.list", { object, ...input });
}

function get(ctx: ExtensionContext, object: string, recordId: string): Promise<RecordShape> {
  return ctx.ops.call<RecordShape>(isCustomer(ctx) ? "my.get" : "record.get", {
    object,
    id: recordId,
  });
}

/** Every page, up to `cap` records. */
async function all(
  ctx: ExtensionContext,
  object: string,
  filter: Filter | undefined,
  sort: { field: string; direction: "asc" | "desc" },
  cap: number,
): Promise<{ items: RecordShape[]; capped: boolean }> {
  const items: RecordShape[] = [];
  let cursor: string | undefined;
  do {
    const page = await list(ctx, object, {
      ...(filter ? { filter } : {}),
      sort,
      limit: 200,
      ...(cursor ? { cursor } : {}),
    });
    items.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor && items.length < cap);
  return { items: items.slice(0, cap), capped: Boolean(cursor) || items.length > cap };
}

/** Staff name the person a call is about; a customer is always themselves, and never names one. */
function personFilter(ctx: ExtensionContext, personId: string | undefined): Filter | null {
  if (isCustomer(ctx)) {
    if (personId)
      throw new OpsCallError(
        "invalid_input",
        "A member never names a person: it is always themselves",
      );
    return null;
  }
  if (!personId) throw new OpsCallError("invalid_input", "Name the person (personId)");
  return { field: "person", op: "eq", value: personId };
}

function addDays(day: string, days: number): string {
  const at = new Date(`${day}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
}

const todayUtc = () => new Date().toISOString().slice(0, 10);

const and = (...filters: (Filter | null | undefined)[]): Filter | undefined => {
  const kept = filters.filter((f): f is Filter => Boolean(f));
  return kept.length === 0 ? undefined : kept.length === 1 ? kept[0] : { and: kept };
};

/** A test on day 1 needs assessments, stage 93 step 3: refused until they are built. */
const TEST_START_PROBLEM = {
  path: "startLevel",
  message:
    "A test on day 1 sets the starting level once assessments are built: choose each person " +
    "picks, or everyone at level 1",
};

// --- Assign --------------------------------------------------------------------------------------

export const assign = defineTool({
  description:
    "Give a published program to a person or to a class type from a start date: pins the " +
    "program's current published version and makes one session per session of its layout, " +
    "numbered 1, 2, 3 in order (week w's session on day d is dated start + 7(w-1) + (d-1)). " +
    "An online program goes to a person only; its sessions are done in order on any day, each " +
    "dated only as a suggestion, spread by its sessions a week from the start. Editing the program " +
    "later changes none of them; publish a new version and assign again. Refused when the " +
    "program has never been published. Safe to call again with the same program, person or " +
    "class type and start date: it finishes what an interrupted call began.",
  input: z
    .object({
      programId: id,
      personId: id.optional().describe("A person: a client program"),
      classTypeId: id.optional().describe("A class type: a class program"),
      startDate: date,
    })
    .refine((v) => Boolean(v.personId) !== Boolean(v.classTypeId), {
      message: "Name a person or a class type, not both",
    }),
  output: z.object({
    assignmentId: z.string(),
    programVersion: z.number(),
    sessions: z.number(),
    startDate: z.string(),
    endDate: z.string(),
  }),
  // Many sessions in one call.
  risk: "bulk-write",
  // Staff, and a coach through the role (stage 79 step 12): their own clients only, the role's
  // limit on assignments (a new one must be about someone they look after).
  permission: "programs:assign",
  async handler(input, ctx) {
    const program = await ctx.ops.call<RecordShape>("record.get", {
      object: PROGRAM,
      id: input.programId,
    });
    let version: { version: number; values: Record<string, unknown> };
    try {
      version = await ctx.ops.call("record.version", { object: PROGRAM, id: input.programId });
    } catch (error) {
      if (error instanceof OpsCallError && error.code === "not_found") {
        throw new OpsCallError(
          "invalid_input",
          "This program has not been published: a person with the publish permission publishes it first",
          { programId: input.programId },
        );
      }
      throw error;
    }
    const layout = version.values.layout as Layout;
    const weeks = layout.weeks.length;
    let endDate = addDays(input.startDate, weeks * 7 - 1);
    const kind = input.personId ? "personal" : "class";
    // An online program (stage 93 step 19): one person's, done in order from the day they join.
    const online = text(version.values.kind) === "course";
    if (online && !input.personId) {
      throw new OpsCallError(
        "invalid_input",
        "An online program is given to a person, from the day they join, never to a class type",
      );
    }
    const perWeek =
      num(version.values.sessionsPerWeek) ??
      Math.max(1, Math.min(7, layout.weeks[0]?.sessions.length ?? 1));
    const startLevel = online ? (text(version.values.startLevel) ?? "pick") : null;
    if (startLevel === "test") {
      throw new OpsCallError("invalid_input", TEST_START_PROBLEM.message);
    }
    if (online) {
      const total = layout.weeks.reduce((n, w) => n + w.sessions.length, 0);
      endDate = addDays(input.startDate, Math.max(0, Math.floor(((total - 1) * 7) / perWeek)));
    }
    const programTitle = text(version.values.title) ?? program.title ?? "Program";
    const forWhom = input.personId
      ? text(
          (
            await ctx.ops.call<{ displayName?: string | null }>("person.get", {
              id: input.personId,
            })
          ).displayName,
        )
      : text(
          (
            await ctx.ops.call<RecordShape>("record.get", {
              object: "bookings.classtype",
              id: input.classTypeId as string,
            })
          ).title,
        );
    const who = input.personId
      ? { field: "person", value: input.personId }
      : { field: "classType", value: input.classTypeId as string };

    // An earlier call that stopped part-way left its assignment making sessions: finish it.
    const earlier = await ctx.ops.call<ListShape>("record.list", {
      object: ASSIGNMENT,
      filter: {
        and: [
          { field: "program", op: "eq", value: input.programId },
          { field: who.field, op: "eq", value: who.value },
          { field: "startDate", op: "eq", value: input.startDate },
          { field: "programVersion", op: "eq", value: version.version },
          { field: "state", op: "eq", value: "generating" },
        ],
      },
      limit: 1,
    });
    const assignmentId =
      earlier.items[0]?.id ??
      (
        await ctx.ops.call<RecordShape>("record.create", {
          object: ASSIGNMENT,
          values: {
            title: `${programTitle}${forWhom ? ` for ${forWhom}` : ""}`,
            program: input.programId,
            programVersion: version.version,
            kind,
            [who.field]: who.value,
            startDate: input.startDate,
            endDate,
            ...(online ? { numbered: true, startLevel } : {}),
            ...(ctx.caller?.kind === "staff"
              ? { assignedBy: ctx.caller.userId, assignedByName: ctx.caller.name }
              : {}),
          },
        })
      ).id;

    const made = new Set(
      (
        await all(
          ctx,
          SESSION,
          { field: "assignment", op: "eq", value: assignmentId },
          { field: "date", direction: "asc" },
          10_000,
        )
      ).items.map((s) => text(s.values.key)),
    );
    const wanted: Record<string, unknown>[] = [];
    let number = 0;
    layout.weeks.forEach((week, w) => {
      week.sessions.forEach((session, position) => {
        number += 1;
        const key = `${assignmentId}:${w + 1}:${position}`;
        if (made.has(key)) return;
        wanted.push({
          name: session.name,
          assignment: assignmentId,
          program: input.programId,
          programVersion: version.version,
          kind,
          [who.field]: who.value,
          // Online: a suggested day, the sessions spread evenly over each week from the start.
          date: online
            ? addDays(input.startDate, Math.floor(((number - 1) * 7) / perWeek))
            : addDays(input.startDate, w * 7 + session.day - 1),
          week: w + 1,
          number,
          day: session.day,
          position,
          key,
          ...(session.focus ? { focus: session.focus } : {}),
          plan: session,
          programTitle,
          ...(who.field === "classType" && forWhom ? { classTypeName: forWhom } : {}),
        });
      });
    });
    for (let start = 0; start < wanted.length; start += SESSIONS_PER_BATCH) {
      await ctx.ops.call("record.createMany", {
        object: SESSION,
        records: wanted.slice(start, start + SESSIONS_PER_BATCH),
      });
    }
    const sessions = made.size + wanted.length;
    // The "done" state last, from the state it was in (ADR 0437): a second call cannot do it twice.
    try {
      await ctx.ops.call("record.update", {
        object: ASSIGNMENT,
        id: assignmentId,
        from: "generating",
        values: { state: "active", sessionCount: sessions },
      });
    } catch (error) {
      if (!(error instanceof OpsCallError) || error.code !== "conflict") throw error;
    }
    return {
      assignmentId,
      programVersion: version.version,
      sessions,
      startDate: input.startDate,
      endDate,
    };
  },
});

// --- Reading sessions ----------------------------------------------------------------------------

const lastSet = z.object({
  date: z.string().nullable(),
  reps: z.number().nullable(),
  seconds: z.number().nullable(),
  load: z.number().nullable(),
  rpe: z.number().nullable(),
  level: z.number().nullable(),
});
const exerciseOut = z.object({
  id: z.string(),
  name: z.string().nullable(),
  video: z.string().nullable(),
  cues: z.string().nullable(),
  measure: z.string().nullable(),
  last: z
    .array(lastSet)
    .describe("The sets of the last time this person did it, before this session"),
});
const loggedSet = z.object({
  id: z.string(),
  item: z.string().nullable(),
  exercise: z.string().nullable(),
  setNumber: z.number().nullable(),
  level: z.number().nullable(),
  progression: z.string().nullable().describe("An item naming a progression: which one"),
  progressionLevel: z.number().nullable().describe("The progression's level the set was done at"),
  target: z.object({
    reps: z.number().nullable(),
    seconds: z.number().nullable(),
    load: z.number().nullable(),
  }),
  actual: z.object({
    reps: z.number().nullable(),
    seconds: z.number().nullable(),
    load: z.number().nullable(),
  }),
  rpe: z.number().nullable(),
  note: z.string().nullable(),
  recordedAs: z.string().nullable(),
  recordedByName: z.string().nullable(),
  exerciseName: z.string().nullable().describe("The exercise's name, as it was when logged"),
});
const sessionOut = z.object({
  id: z.string(),
  name: z.string().nullable(),
  date: z.string().nullable(),
  week: z.number().nullable(),
  number: z
    .number()
    .nullable()
    .optional()
    .describe("Session 1, 2, 3 of its assignment, in order (stage 93 step 19)"),
  day: z.number().nullable(),
  kind: z.string().nullable(),
  classType: z.string().nullable(),
  assignment: z.string().nullable(),
  programVersion: z.number().nullable(),
  programTitle: z.string().nullable(),
  classTypeName: z.string().nullable(),
  focus: z.string().nullable(),
  state: z.string().nullable(),
  plan: z
    .record(z.string(), z.unknown())
    .nullable()
    .describe("The session of the layout: blocks, items, levels and typed sets"),
});
type SessionOut = z.infer<typeof sessionOut>;

function sessionOf(record: RecordShape): SessionOut {
  const v = record.values;
  return {
    id: record.id,
    name: text(v.name),
    date: text(v.date),
    week: num(v.week),
    number: num(v.number),
    day: num(v.day),
    kind: text(v.kind),
    classType: text(v.classType),
    assignment: text(v.assignment),
    programVersion: num(v.programVersion),
    programTitle: text(v.programTitle),
    classTypeName: text(v.classTypeName),
    focus: text(v.focus),
    state: text(v.state),
    plan: (v.plan as Record<string, unknown> | null) ?? null,
  };
}

function loggedOf(record: RecordShape): z.infer<typeof loggedSet> {
  const v = record.values;
  return {
    id: record.id,
    item: text(v.item),
    exercise: text(v.exercise),
    setNumber: num(v.setNumber),
    level: num(v.level),
    progression: text(v.progression),
    progressionLevel: num(v.progressionLevel),
    target: { reps: num(v.targetReps), seconds: num(v.targetSeconds), load: num(v.targetLoad) },
    actual: { reps: num(v.actualReps), seconds: num(v.actualSeconds), load: num(v.actualLoad) },
    rpe: num(v.rpe),
    note: text(v.note),
    recordedAs: text(v.recordedAs),
    recordedByName: text(v.recordedByName),
    exerciseName: text(v.exerciseName),
  };
}

/**
 * The exercises a session's plan names, from the bank, with the person's last time at each.
 * `person` is whose sets: null for a member (the seam gives them their own), a filter for staff,
 * or `false` when the call is about no one (a coach reading a class): no last times then.
 */
async function exercisesFor(
  ctx: ExtensionContext,
  session: SessionOut,
  person: Filter | null | false,
): Promise<z.infer<typeof exerciseOut>[]> {
  const plan = session.plan as Session | null;
  if (!plan) return [];
  const ids = [
    ...new Set([
      ...(plan.warmup?.exercises ?? []).map((p) => p.exercise),
      ...prescriptions(plan).map((p) => p.prescription.exercise),
    ]),
  ];
  if (!ids.length) return [];
  const bank = await list(ctx, EXERCISE, {
    filter: { field: "id", op: "in", value: ids },
    limit: 200,
  });
  // The person's sets of these exercises before this session, newest first: the last time.
  const earlier =
    person === false
      ? { items: [] as RecordShape[] }
      : await all(
          ctx,
          LOG,
          and(
            { field: "exercise", op: "in", value: ids },
            { field: "session", op: "neq", value: session.id },
            session.date ? { field: "date", op: "lte", value: session.date } : null,
            person,
          ),
          { field: "date", direction: "desc" },
          400,
        );
  return ids.map((exerciseId) => {
    const found = bank.items.find((e) => e.id === exerciseId);
    const mine = earlier.items.filter((l) => l.values.exercise === exerciseId);
    const lastSession = mine[0]?.values.session;
    return {
      id: exerciseId,
      name: text(found?.values.name),
      video: text(found?.values.video),
      cues: text(found?.values.cues),
      measure: text(found?.values.measure),
      last: mine
        .filter((l) => l.values.session === lastSession)
        .sort((a, b) => (num(a.values.setNumber) ?? 0) - (num(b.values.setNumber) ?? 0))
        .map((l) => ({
          date: text(l.values.date),
          reps: num(l.values.actualReps),
          seconds: num(l.values.actualSeconds),
          load: num(l.values.actualLoad),
          rpe: num(l.values.rpe),
          level: num(l.values.level),
        })),
    };
  });
}

const personInput = id.optional().describe("Staff: the person. A member is always themselves.");

/**
 * A person's sessions of a day, with their online programs' (stage 93 step 19, decisions 33 and
 * 38): an online program's sessions are done in order on any day, so its session for today is the
 * next one not yet done, with any marked done that day, never one by its suggested date.
 */
async function withNumbered(
  ctx: ExtensionContext,
  dated: RecordShape[],
  person: Filter | null,
  day: string,
): Promise<RecordShape[]> {
  const numbered = await list(ctx, ASSIGNMENT, {
    filter: and(
      { field: "numbered", op: "eq", value: true },
      { field: "state", op: "eq", value: "active" },
      person,
    ) as Filter,
    sort: { field: "startDate", direction: "asc" },
    limit: 50,
  });
  if (!numbered.items.length) return dated;
  const ids = new Set(numbered.items.map((a) => a.id));
  const out = dated.filter((r) => !ids.has(text(r.values.assignment) ?? ""));
  for (const assignment of numbered.items) {
    const mine = { field: "assignment", op: "eq", value: assignment.id };
    const [done, next] = await Promise.all([
      list(ctx, SESSION, {
        filter: and(
          mine,
          { field: "completedAt", op: "gte", value: `${day}T00:00:00.000Z` },
          { field: "completedAt", op: "lt", value: `${addDays(day, 1)}T00:00:00.000Z` },
          person,
        ) as Filter,
        sort: { field: "number", direction: "asc" },
        limit: 20,
      }),
      list(ctx, SESSION, {
        filter: and(mine, { field: "state", op: "eq", value: "planned" }, person) as Filter,
        sort: { field: "number", direction: "asc" },
        limit: 1,
      }),
    ]);
    for (const r of [...done.items, ...next.items]) {
      if (!out.some((o) => o.id === r.id)) out.push(r);
    }
  }
  return out;
}

export const today = defineTool({
  description:
    "A person's own sessions on a date (default today, UTC: pass the person's local date); for " +
    "an online program, done in order on any day, its next session not yet done and any done " +
    "that day. Each with its plan (blocks, items, levels and typed targets), the bank exercises it uses " +
    "and the numbers of the last time they did each. A member sees their own; staff name the " +
    "person. A class type's sessions are programs.classToday. coachName is who assigned the " +
    "person's latest active program, when someone did, so an empty day can name who programs " +
    "them. Read-only.",
  input: z.object({ date: date.optional(), personId: personInput }),
  output: z.object({
    date: z.string(),
    sessions: z.array(sessionOut.extend({ exercises: z.array(exerciseOut) })),
    coachName: z.string().optional(),
  }),
  risk: "read",
  audiences: ["staff", "customer"],
  permission: COACH,
  async handler(input, ctx) {
    const day = input.date ?? todayUtc();
    const person = personFilter(ctx, input.personId);
    const page = await list(ctx, SESSION, {
      filter: and(
        { field: "date", op: "eq", value: day },
        { field: "kind", op: "eq", value: "personal" },
        person,
      ),
      sort: { field: "week", direction: "asc" },
      limit: 50,
    });
    const sessions = [];
    for (const record of await withNumbered(ctx, page.items, person, day)) {
      // A progression item is the person's own level of it.
      const session = await resolvedSession(ctx, sessionOf(record), person);
      sessions.push({ ...session, exercises: await exercisesFor(ctx, session, person) });
    }
    // Who programs the person: the one who assigned their latest active program.
    const latest = await list(ctx, ASSIGNMENT, {
      filter: and(
        { field: "kind", op: "eq", value: "personal" },
        { field: "state", op: "eq", value: "active" },
        person,
      ),
      sort: { field: "startDate", direction: "desc" },
      limit: 1,
    });
    const coachName = text(latest.items[0]?.values.assignedByName);
    return { date: day, sessions, ...(coachName ? { coachName } : {}) };
  },
});

export const sessionGet = defineTool({
  description:
    "One session: its plan, the bank exercises it uses with the person's last numbers at each, " +
    "and the sets logged on it so far. A member reads their own sessions and their class " +
    "types' (where `personId` is never given); staff read any, and name the person for a " +
    "class session's logs. Read-only.",
  input: z.object({ sessionId: id, personId: personInput }),
  output: z.object({
    session: sessionOut,
    exercises: z.array(exerciseOut),
    logged: z.array(loggedSet),
  }),
  risk: "read",
  audiences: ["staff", "customer"],
  permission: COACH,
  async handler(input, ctx) {
    const record = await get(ctx, SESSION, input.sessionId);
    const owner = sessionPerson(ctx, record, input.personId);
    // A coach reading a class session for no one in particular: every logged set, no last times.
    const person = owner
      ? { field: "person", op: "eq", value: owner }
      : isCustomer(ctx)
        ? null
        : false;
    // A progression item is the person's own level of it; read about no one, every level it covers.
    const session = await resolvedSession(ctx, sessionOf(record), person);
    const logged = await all(
      ctx,
      LOG,
      and({ field: "session", op: "eq", value: input.sessionId }, person || null),
      { field: "setNumber", direction: "asc" },
      400,
    );
    return {
      session,
      exercises: await exercisesFor(ctx, session, person),
      logged: logged.items.map(loggedOf),
    };
  },
});

/**
 * Whose numbers a session is read or logged for: for a member, themselves (the seam already
 * holds them to it, so null); for staff, the session's person, or the person they name on a class
 * session. A personal session is its person's, so naming another is a mistake in the call.
 */
function sessionPerson(
  ctx: ExtensionContext,
  record: RecordShape,
  personId: string | undefined,
): string | null {
  if (isCustomer(ctx)) {
    if (personId) {
      throw new OpsCallError(
        "invalid_input",
        "A member never names a person: it is always themselves",
      );
    }
    return null;
  }
  if (record.values.kind === "class") return personId ?? null;
  const own = text(record.values.person);
  if (personId && personId !== own) {
    throw new OpsCallError(
      "invalid_input",
      "This session is another person's: leave personId out, or name its person",
    );
  }
  return own;
}

export const classToday = defineTool({
  description:
    "A class type's sessions on a date (default today, UTC), with their plans: every level of " +
    "every item, typed targets, and the bank exercises. What a coach runs a class from and a " +
    "member reads before it. Notes for coaches only are left out for members. Read-only.",
  input: z.object({ classTypeId: id, date: date.optional() }),
  output: z.object({
    date: z.string(),
    sessions: z.array(sessionOut.extend({ exercises: z.array(exerciseOut) })),
  }),
  risk: "read",
  audiences: ["staff", "customer"],
  async handler(input, ctx) {
    const day = input.date ?? todayUtc();
    const page = await list(ctx, SESSION, {
      filter: {
        and: [
          { field: "date", op: "eq", value: day },
          { field: "kind", op: "eq", value: "class" },
          { field: "classType", op: "eq", value: input.classTypeId },
        ],
      },
      sort: { field: "week", direction: "asc" },
      limit: 20,
    });
    const sessions = [];
    for (const record of page.items) {
      // A member's own last numbers and levels on a class's exercises are theirs; a coach's call
      // is about no one, so a progression item shows every level it covers.
      const person = isCustomer(ctx) ? null : false;
      const session = await resolvedSession(ctx, sessionOf(record), person);
      sessions.push({ ...session, exercises: await exercisesFor(ctx, session, person) });
    }
    return { date: day, sessions };
  },
});

// --- Logging -------------------------------------------------------------------------------------

/** The prescription and its set's target that `item` (and `level`) names in a session's plan. */
function targetIn(
  plan: Session,
  item: string,
  exercise: string | undefined,
  level: number | undefined,
  setNumber: number,
): { prescription: Prescription; target: SetTarget | null; level: number | null } {
  const found = prescriptions(plan).filter((p) => p.item === item);
  if (!found.length) {
    throw new OpsCallError("invalid_input", `This session has no item ${item}`, { item });
  }
  const levels = [...new Set(found.map((p) => p.level))];
  // An item's exercises for everyone (level null) are logged with or without the level taken.
  const everyone = found.filter((p) => p.level === null);
  if (levels.some((l) => l !== null) && level === undefined && !everyone.length) {
    throw new OpsCallError("invalid_input", `Item ${item} has levels: say which was taken`, {
      item,
      levels,
    });
  }
  if (level !== undefined && !levels.includes(level)) {
    throw new OpsCallError("invalid_input", `Item ${item} has no level ${level}`, { item, levels });
  }
  const atLevel =
    level === undefined
      ? levels.some((l) => l !== null)
        ? everyone
        : found
      : [...found.filter((p) => p.level === level), ...everyone];
  const match = exercise ? atLevel.filter((p) => p.prescription.exercise === exercise) : atLevel;
  if (!match.length || (!exercise && match.length > 1)) {
    throw new OpsCallError(
      "invalid_input",
      exercise
        ? `Item ${item}${level ? ` at level ${level}` : ""} does not have that exercise`
        : `Item ${item} has more than one exercise: say which`,
      { item, exercises: atLevel.map((p) => p.prescription.exercise) },
    );
  }
  const chosen = match[0] as (typeof match)[number];
  return {
    prescription: chosen.prescription,
    target: chosen.prescription.sets[setNumber - 1] ?? null,
    // An exercise for everyone keeps the level the person took, when they say it.
    level: chosen.level ?? level ?? null,
  };
}

const actual = z.object({
  reps: z.number().int().min(0).max(999).optional(),
  seconds: z.number().int().min(0).max(7200).optional(),
  load: z.number().min(0).max(1000).optional().describe("Kilograms"),
});
const rpe = z
  .number()
  .min(1)
  .max(10)
  .refine((n) => Number.isInteger(n * 2), "In halves: 7 or 7.5")
  .optional()
  .describe("How hard it felt, 1 to 10 in halves");

/**
 * What names one set of one person (ADR 0448, amended 2026-11-24): the session, the item, the
 * exercise and the set's number. The log declares it unique per person, so the database keeps one
 * row per set however many saves of it arrive at once.
 */
const setKeyOf = (sessionId: string, item: string, exercise: string, setNumber: number) =>
  `${sessionId}/${item}/${exercise}/${setNumber}`;

/** The live rows of one set: the caller's own for a member, the named person's for staff. */
async function setRows(
  ctx: ExtensionContext,
  set: { sessionId: string; item: string; exercise: string; setNumber: number },
  person: string | null,
): Promise<RecordShape[]> {
  const page = await list(ctx, LOG, {
    filter: and(
      { field: "session", op: "eq", value: set.sessionId },
      { field: "item", op: "eq", value: set.item },
      { field: "exercise", op: "eq", value: set.exercise },
      { field: "setNumber", op: "eq", value: set.setNumber },
      person ? { field: "person", op: "eq", value: person } : null,
    ),
    sort: { field: "setNumber", direction: "asc" },
    limit: 20,
  });
  return page.items;
}

export const logAdd = defineTool({
  description:
    "Log one set done on a session: the item (A1), the exercise when the item has more than " +
    "one, the level taken when it has levels, which set (1, 2, …), what was done (reps, " +
    "seconds, load) and how hard it felt (RPE). The target is taken from the session's plan, " +
    "and who recorded it is the caller. A member logs on their own sessions and their class " +
    "types'; a coach logs for a client (on a class session, naming them). Nobody logs on a " +
    "session that is not theirs. A set already logged (a retried save, a second device) is " +
    "not logged twice: its numbers and effort become these, and its note is kept unless one " +
    "is given. Returns the set.",
  input: z.object({
    sessionId: id,
    item: z.string().min(1).max(6),
    exerciseId: id.optional(),
    level: z.number().int().min(1).max(5).optional(),
    progressionLevel: z
      .number()
      .int()
      .min(1)
      .max(12)
      .optional()
      .describe(
        "An item naming a progression: the level done, when not the person's own (default)",
      ),
    setNumber: z.number().int().min(1).max(30),
    actual,
    rpe,
    note: z.string().max(500).optional(),
    personId: personInput,
  }),
  output: loggedSet,
  risk: "write",
  audiences: ["staff", "customer"],
  permission: COACH,
  customerFields: {
    [LOG]: [
      "label",
      "exerciseName",
      "session",
      "assignment",
      "exercise",
      "item",
      "setNumber",
      "level",
      "progression",
      "progressionLevel",
      "date",
      "targetReps",
      "targetSeconds",
      "targetLoad",
      "recordedAs",
      "setKey",
    ],
  },
  async handler(input, ctx) {
    // A member reads only sessions that are theirs or their class types': another's is not found.
    const record = await get(ctx, SESSION, input.sessionId);
    const session = sessionOf(record);
    const person = sessionPerson(ctx, record, input.personId);
    if (!isCustomer(ctx) && !person) {
      throw new OpsCallError("invalid_input", "A class session: name the person (personId)");
    }
    if (!session.plan) throw new OpsCallError("invalid_input", "This session has no plan");
    // A progression item is logged at the person's own level, or the level they say they did.
    const resolved = await resolvedSession(
      ctx,
      session,
      person ? { field: "person", op: "eq", value: person } : null,
      input.progressionLevel ? { item: input.item, level: input.progressionLevel } : undefined,
    );
    const facts = factsOf(resolved.plan, input.item);
    const { prescription, target, level } = targetIn(
      resolved.plan as unknown as Session,
      input.item,
      input.exerciseId,
      input.level,
      input.setNumber,
    );
    const values: Record<string, unknown> = {
      label: `${input.item} set ${input.setNumber}`,
      session: input.sessionId,
      assignment: session.assignment,
      exercise: prescription.exercise,
      exerciseName: text((await get(ctx, EXERCISE, prescription.exercise)).values.name),
      item: input.item,
      setNumber: input.setNumber,
      level,
      progression: facts?.id ?? null,
      progressionLevel: facts?.level ?? null,
      date: session.date,
      targetReps: target?.kind === "reps" ? target.reps : null,
      targetSeconds: target && target.kind !== "reps" ? target.seconds : null,
      targetLoad: target?.load ?? null,
      actualReps: input.actual.reps ?? null,
      actualSeconds: input.actual.seconds ?? null,
      actualLoad: input.actual.load ?? null,
      rpe: input.rpe ?? null,
      note: input.note ?? null,
      recordedAs: isCustomer(ctx) ? "self" : "staff",
      setKey: setKeyOf(input.sessionId, input.item, prescription.exercise, input.setNumber),
    };
    const set = {
      sessionId: input.sessionId,
      item: input.item,
      exercise: prescription.exercise,
      setNumber: input.setNumber,
    };
    // Logged already: the same set again changes its numbers, so a save sent twice logs it once.
    const again = async () => {
      const [row] = await setRows(ctx, set, person);
      if (!row) return null;
      return loggedOf(
        await ctx.ops.call<RecordShape>(isCustomer(ctx) ? "my.update" : "record.update", {
          object: LOG,
          id: row.id,
          values: {
            level,
            progression: values.progression,
            progressionLevel: values.progressionLevel,
            actualReps: values.actualReps,
            actualSeconds: values.actualSeconds,
            actualLoad: values.actualLoad,
            rpe: values.rpe,
            ...(input.note !== undefined ? { note: input.note } : {}),
          },
        }),
      );
    };
    const logged = await again();
    if (logged) return logged;
    const caller = ctx.caller?.kind === "staff" ? ctx.caller : null;
    try {
      if (isCustomer(ctx)) {
        // The host makes it the caller's, and refuses a session they cannot see (ADR 0447).
        return loggedOf(await ctx.ops.call<RecordShape>("my.create", { object: LOG, values }));
      }
      return loggedOf(
        await ctx.ops.call<RecordShape>("record.create", {
          object: LOG,
          values: {
            ...values,
            person,
            ...(caller ? { recordedBy: caller.userId, recordedByName: caller.name } : {}),
          },
        }),
      );
    } catch (error) {
      // Two saves of one set at once: the database kept the first (`unique` on the log); this
      // one changes it.
      if (!(error instanceof OpsCallError) || error.code !== "conflict") throw error;
      const changed = await again();
      if (!changed) throw error;
      return changed;
    }
  },
});

export const logUpdate = defineTool({
  description:
    "Change a logged set's numbers, effort or note. A member changes their own sets only; " +
    "staff any. The target, the exercise and who recorded it stay as they were. Returns the set.",
  input: z.object({
    logId: id,
    actual: actual.optional(),
    rpe,
    note: z.string().max(500).nullable().optional(),
  }),
  output: loggedSet,
  risk: "write",
  audiences: ["staff", "customer"],
  permission: COACH,
  async handler(input, ctx) {
    const values: Record<string, unknown> = {
      ...(input.actual?.reps !== undefined ? { actualReps: input.actual.reps } : {}),
      ...(input.actual?.seconds !== undefined ? { actualSeconds: input.actual.seconds } : {}),
      ...(input.actual?.load !== undefined ? { actualLoad: input.actual.load } : {}),
      ...(input.rpe !== undefined ? { rpe: input.rpe } : {}),
      ...(input.note !== undefined ? { note: input.note } : {}),
    };
    if (!Object.keys(values).length) {
      return loggedOf(await get(ctx, LOG, input.logId));
    }
    return loggedOf(
      await ctx.ops.call<RecordShape>(isCustomer(ctx) ? "my.update" : "record.update", {
        object: LOG,
        id: input.logId,
        values,
      }),
    );
  },
});

export const logRemove = defineTool({
  description:
    "Take back a set logged by mistake (un-tick it): the set with this number of a session's " +
    "item and exercise. A member takes back their own; a coach a client's (on a class session, " +
    "naming them). A set that is not logged changes nothing, so a retried call is safe. The " +
    "row goes to the Trash, where staff can restore it. For staff the Trash is an " +
    "extension's delete, so the org's approval policy may hold it for a person: `waiting` " +
    "counts those. Returns how many rows were taken back.",
  input: z.object({
    sessionId: id,
    item: z.string().min(1).max(6),
    exerciseId: id,
    setNumber: z.number().int().min(1).max(30),
    personId: personInput,
  }),
  output: z.object({
    removed: z.number().int(),
    waiting: z.number().int().describe("Staff: rows whose removal waits for a person's approval"),
  }),
  risk: "write",
  audiences: ["staff", "customer"],
  permission: COACH,
  async handler(input, ctx) {
    // A session the caller may not read is not found, as for logging on it.
    const record = await get(ctx, SESSION, input.sessionId);
    const person = sessionPerson(ctx, record, input.personId);
    if (!isCustomer(ctx) && !person) {
      throw new OpsCallError("invalid_input", "A class session: name the person (personId)");
    }
    const rows = await setRows(
      ctx,
      {
        sessionId: input.sessionId,
        item: input.item,
        exercise: input.exerciseId,
        setNumber: input.setNumber,
      },
      person,
    );
    let removed = 0;
    let waiting = 0;
    for (const row of rows) {
      try {
        await ctx.ops.call(isCustomer(ctx) ? "my.delete" : "record.delete", {
          object: LOG,
          id: row.id,
        });
        removed += 1;
      } catch (error) {
        // The approval policy holds an extension's delete for a person: it is queued, not lost.
        if (!(error instanceof OpsCallError) || error.code !== "pending_approval") throw error;
        waiting += 1;
      }
    }
    return { removed, waiting };
  },
});

export const sessionComplete = defineTool({
  description:
    "Mark one of a person's sessions done or skipped (or back to planned). A member marks their " +
    "own; staff any personal session. A class type's sessions are not marked by members. Made " +
    "from the session's current state, so two marks at once count once. Returns the session.",
  input: z.object({
    sessionId: id,
    state: z.enum(["done", "skipped", "planned"]).default("done"),
  }),
  output: z.object({ changed: z.boolean(), session: sessionOut }),
  risk: "write",
  audiences: ["staff", "customer"],
  permission: COACH,
  customerFields: { [SESSION]: ["state", "completedAt"] },
  async handler(input, ctx) {
    const current = sessionOf(await get(ctx, SESSION, input.sessionId));
    if (current.state === input.state) return { changed: false, session: current };
    const from = current.state ?? "planned";
    const marked =
      input.state === "planned" ? { completedAt: null } : { completedAt: new Date().toISOString() };
    const caller = ctx.caller?.kind === "staff" ? ctx.caller : null;
    try {
      const after = await ctx.ops.call<RecordShape>(
        isCustomer(ctx) ? "my.update" : "record.update",
        {
          object: SESSION,
          id: input.sessionId,
          from,
          values: {
            state: input.state,
            ...marked,
            ...(caller
              ? input.state === "planned"
                ? { completedBy: null, completedByName: null }
                : { completedBy: caller.userId, completedByName: caller.name }
              : {}),
          },
        },
      );
      return { changed: true, session: sessionOf(after) };
    } catch (error) {
      if (!(error instanceof OpsCallError) || error.code !== "conflict") throw error;
      // Marked by someone else meanwhile: report the session as it is now.
      return { changed: false, session: sessionOf(await get(ctx, SESSION, input.sessionId)) };
    }
  },
});

// --- History and progress ------------------------------------------------------------------------

const best = z.object({
  load: z.number().nullable().describe("Heaviest load in one set"),
  reps: z.number().nullable().describe("Most reps in one set"),
  seconds: z.number().nullable().describe("Longest time in one set"),
});

/** Bests over sets: the heaviest, the most reps, the longest. */
function bestOf(sets: RecordShape[]): z.infer<typeof best> {
  const max = (field: string) => {
    const values = sets.map((s) => num(s.values[field])).filter((n): n is number => n !== null);
    return values.length ? Math.max(...values) : null;
  };
  return { load: max("actualLoad"), reps: max("actualReps"), seconds: max("actualSeconds") };
}

export const history = defineTool({
  description:
    "Every set a person logged of one exercise, oldest first (date, set, level, target and " +
    "what was done, effort), and their bests at it (heaviest load, most reps, longest time). " +
    "A member reads their own; staff name the person. At most 2,000 sets; `capped` says when " +
    "there were more. Read-only.",
  input: z.object({
    exerciseId: id,
    personId: personInput,
    from: date.optional(),
    until: date.optional(),
  }),
  output: z.object({
    exercise: z.object({ id: z.string(), name: z.string().nullable() }),
    sets: z.array(loggedSet.extend({ date: z.string().nullable() })),
    best,
    capped: z.boolean(),
  }),
  risk: "read",
  audiences: ["staff", "customer"],
  permission: COACH,
  async handler(input, ctx) {
    const person = personFilter(ctx, input.personId);
    const exercise = await get(ctx, EXERCISE, input.exerciseId);
    const sets = await all(
      ctx,
      LOG,
      and(
        { field: "exercise", op: "eq", value: input.exerciseId },
        person,
        input.from ? { field: "date", op: "gte", value: input.from } : null,
        input.until ? { field: "date", op: "lte", value: input.until } : null,
      ),
      { field: "date", direction: "asc" },
      SETS_READ_MAX,
    );
    return {
      exercise: { id: exercise.id, name: text(exercise.values.name) },
      sets: sets.items.map((s) => ({ ...loggedOf(s), date: text(s.values.date) })),
      best: bestOf(sets.items),
      capped: sets.capped,
    };
  },
});

/** Every bank exercise a layout names, wherever it is (a warm-up, an item, a level). */
function exercisesNamed(layout: unknown, into = new Set<string>()): Set<string> {
  if (Array.isArray(layout)) for (const v of layout) exercisesNamed(v, into);
  else if (layout && typeof layout === "object")
    for (const [k, v] of Object.entries(layout)) {
      if (k === "exercise" && typeof v === "string") into.add(v);
      else exercisesNamed(v, into);
    }
  return into;
}

export const bankUsage = defineTool({
  description:
    "How many programs use each bank exercise: the working copy of every program this person " +
    "may read, counted once a program however often it names the exercise. Give exerciseIds for " +
    "those only; an exercise no program uses is 0. What the bank's list shows beside each " +
    "exercise. Read-only. Whoever may read the bank: any member of staff, and a coach.",
  input: z.object({ exerciseIds: z.array(id).max(500).optional() }),
  output: z.object({
    usage: z.array(z.object({ exerciseId: z.string(), programs: z.number() })),
    capped: z.boolean().describe("More programs than were read: the counts may be low"),
  }),
  risk: "read",
  audiences: ["staff"],
  permission: COACH,
  async handler(input, ctx) {
    const programs = await all(
      ctx,
      PROGRAM,
      undefined,
      { field: "updatedAt", direction: "desc" },
      2000,
    );
    const counts = new Map<string, number>();
    for (const p of programs.items)
      for (const e of exercisesNamed(p.values.layout)) counts.set(e, (counts.get(e) ?? 0) + 1);
    const ids = input.exerciseIds ?? [...counts.keys()].sort();
    return {
      usage: ids.map((exerciseId) => ({ exerciseId, programs: counts.get(exerciseId) ?? 0 })),
      capped: programs.capped,
    };
  },
});

export const progress = defineTool({
  description:
    "A person's training at a glance: for each exercise they logged, how many sets, the first " +
    "and last date, and their bests; and for each of their assignments, sessions planned, done " +
    "and skipped. Optionally only one assignment. A member reads their own; staff name the " +
    "person. Worked out over at most 2,000 sets (`capped`). Read-only.",
  input: z.object({ personId: personInput, assignmentId: id.optional() }),
  output: z.object({
    exercises: z.array(
      z.object({
        id: z.string(),
        name: z.string().nullable(),
        sets: z.number(),
        first: z.string().nullable(),
        last: z.string().nullable(),
        best,
      }),
    ),
    assignments: z.array(
      z.object({
        id: z.string(),
        title: z.string().nullable(),
        sessions: z.number(),
        done: z.number(),
        skipped: z.number(),
        planned: z.number(),
      }),
    ),
    capped: z.boolean(),
  }),
  risk: "read",
  audiences: ["staff", "customer"],
  permission: COACH,
  async handler(input, ctx) {
    const person = personFilter(ctx, input.personId);
    const only = input.assignmentId
      ? { field: "assignment", op: "eq", value: input.assignmentId }
      : null;
    const sets = await all(
      ctx,
      LOG,
      and(person, only),
      { field: "date", direction: "asc" },
      SETS_READ_MAX,
    );
    const byExercise = new Map<string, RecordShape[]>();
    for (const set of sets.items) {
      const exercise = text(set.values.exercise);
      if (exercise) byExercise.set(exercise, [...(byExercise.get(exercise) ?? []), set]);
    }
    const ids = [...byExercise.keys()];
    const names = new Map<string, string | null>();
    for (let start = 0; start < ids.length; start += 200) {
      const page = await list(ctx, EXERCISE, {
        filter: { field: "id", op: "in", value: ids.slice(start, start + 200) },
        limit: 200,
      });
      for (const e of page.items) names.set(e.id, text(e.values.name));
    }
    const assignments = await all(
      ctx,
      ASSIGNMENT,
      and(
        person,
        { field: "kind", op: "eq", value: "personal" },
        input.assignmentId ? { field: "id", op: "eq", value: input.assignmentId } : null,
      ),
      { field: "startDate", direction: "asc" },
      100,
    );
    const summaries = [];
    for (const assignment of assignments.items) {
      const sessions = await all(
        ctx,
        SESSION,
        { field: "assignment", op: "eq", value: assignment.id },
        { field: "date", direction: "asc" },
        1000,
      );
      const count = (state: string) =>
        sessions.items.filter((s) => s.values.state === state).length;
      summaries.push({
        id: assignment.id,
        title: text(assignment.values.title),
        sessions: sessions.items.length,
        done: count("done"),
        skipped: count("skipped"),
        planned: count("planned"),
      });
    }
    return {
      exercises: ids.map((exerciseId) => {
        const mine = byExercise.get(exerciseId) ?? [];
        return {
          id: exerciseId,
          name: names.get(exerciseId) ?? null,
          sets: mine.length,
          first: text(mine[0]?.values.date),
          last: text(mine.at(-1)?.values.date),
          best: bestOf(mine),
        };
      }),
      assignments: summaries,
      capped: sets.capped,
    };
  },
});

// --- Where a person stands on an exercise (the builder's column beside each exercise) -------------

/** The window a standing is worked out over: the last three months. */
const STANDING_DAYS = 90;
/** How many days of a standing's trend and history are answered. */
const STANDING_TREND = 12;
const STANDING_HISTORY = 8;

/**
 * An estimated one-rep max from a set of several reps (Epley: load × (1 + reps ÷ 30)); a single
 * rep is the max itself. Past twelve reps the estimate is no guide, so those sets give none.
 */
export function oneRepMaxOf(load: number, reps: number): number | null {
  if (!(load > 0) || !(reps >= 1) || reps > 12) return null;
  return reps === 1 ? load : load * (1 + reps / 30);
}

/** A load a bar can be set to: the nearest 2.5 kg. */
const toBarStep = (kg: number) => Math.round(kg / 2.5) * 2.5;
const round1 = (n: number) => Math.round(n * 10) / 10;

const standingDay = z.object({
  date: z.string().describe("The day, YYYY-MM-DD"),
  value: z.number().describe("The day's figure, in the measure's unit"),
  reps: z.number().nullable().describe("The reps of the set the figure comes from"),
  load: z.number().nullable().describe("Its load in kilograms"),
  seconds: z.number().nullable().describe("Its time or hold in seconds"),
  tested: z.boolean().describe("A one-rep max lifted for one rep, not estimated"),
  best: z.boolean().describe("The best day of the window"),
});

export const standing = defineTool({
  description:
    "Where one person stands on each exercise named, from the sets they logged in the last 90 " +
    "days: the measure (an estimated one-rep max in kilograms for a loaded exercise, worked " +
    "out from each set by Epley's formula and taken as lifted when the set was one rep; else " +
    "the most reps in a set, or the longest hold or time in seconds), the latest day's figure " +
    "with its date, how far it has moved since the first day of the window, the figures day by " +
    "day for a trend, and the latest days as history with the best marked; and the person's " +
    "name. Give percents for " +
    "an exercise to get each as kilograms of the person's one-rep max, to the nearest 2.5 kg. " +
    "An exercise with no sets in the window has no measure. What the program builder shows " +
    "beside each exercise of one person's program. Read-only. Staff, and a coach for a client " +
    "they look after; never a member.",
  input: z.object({
    personId: id.describe("The person"),
    exercises: z
      .array(
        z.object({
          exerciseId: id,
          percents: z
            .array(z.number().min(1).max(200))
            .max(20)
            .optional()
            .describe("Percentages of the one-rep max to answer in kilograms"),
        }),
      )
      .max(60)
      .describe("The exercises to answer; none answers the person's name alone"),
  }),
  output: z.object({
    person: z.object({ id: z.string(), name: z.string().nullable() }),
    from: z.string().describe("The first day of the window"),
    exercises: z.array(
      z.object({
        exerciseId: z.string(),
        measure: z
          .enum(["oneRepMax", "reps", "seconds"])
          .nullable()
          .describe("What the figures are; null with no sets in the window"),
        latest: standingDay.nullable(),
        change: z
          .object({
            by: z.number().describe("The latest figure less the first, in the measure's unit"),
            since: z.string().describe("The first day of the window with a figure"),
          })
          .nullable()
          .describe("Null with one day only"),
        trend: z.array(z.number()).describe("The day's figures, oldest first, the latest last"),
        history: z.array(standingDay).describe("The latest days, newest first"),
        loads: z
          .array(z.object({ percent: z.number(), kg: z.number() }))
          .describe("Each percent asked for as kilograms; empty without a one-rep max"),
      }),
    ),
    capped: z.boolean().describe("More sets than were read: a figure may be out of date"),
  }),
  risk: "read",
  audiences: ["staff"],
  permission: COACH,
  async handler(input, ctx) {
    const from = addDays(todayUtc(), -STANDING_DAYS);
    // A coach asking about someone they do not look after gets no name, as they get no sets.
    const person = await ctx.ops
      .call<{ displayName?: string | null }>("person.get", { id: input.personId })
      .catch((error: unknown) => {
        if (error instanceof OpsCallError) return null;
        throw error;
      });
    const who = { id: input.personId, name: text(person?.displayName) };
    const asked = [...new Set(input.exercises.map((e) => e.exerciseId))];
    if (!asked.length) return { person: who, from, exercises: [], capped: false };
    const sets = await all(
      ctx,
      LOG,
      and(
        { field: "person", op: "eq", value: input.personId },
        { field: "exercise", op: "in", value: asked },
        { field: "date", op: "gte", value: from },
      ),
      { field: "date", direction: "asc" },
      SETS_READ_MAX,
    );
    const byExercise = new Map<string, RecordShape[]>();
    for (const set of sets.items) {
      const exercise = text(set.values.exercise);
      if (exercise) byExercise.set(exercise, [...(byExercise.get(exercise) ?? []), set]);
    }
    return {
      person: who,
      from,
      exercises: input.exercises.map((e) => ({
        exerciseId: e.exerciseId,
        ...standingOf(byExercise.get(e.exerciseId) ?? [], e.percents ?? []),
      })),
      capped: sets.capped,
    };
  },
});

type StandingDay = z.infer<typeof standingDay>;

/** One exercise's standing from a person's sets of it, oldest first. */
function standingOf(sets: RecordShape[], percents: readonly number[]) {
  const loaded = sets.some(
    (s) => (num(s.values.actualLoad) ?? 0) > 0 && (num(s.values.actualReps) ?? 0) > 0,
  );
  const counted = sets.some((s) => (num(s.values.actualReps) ?? 0) > 0);
  const measure = loaded ? "oneRepMax" : counted ? "reps" : "seconds";
  // The best set of each day, by the measure.
  const days = new Map<string, StandingDay>();
  for (const set of sets) {
    const day = text(set.values.date);
    if (!day) continue;
    const reps = num(set.values.actualReps);
    const load = num(set.values.actualLoad);
    const seconds = num(set.values.actualSeconds);
    const value =
      measure === "oneRepMax"
        ? oneRepMaxOf(load ?? 0, reps ?? 0)
        : measure === "reps"
          ? reps
          : seconds;
    if (value === null || !(value > 0)) continue;
    const was = days.get(day);
    if (was && was.value >= value) continue;
    days.set(day, {
      date: day,
      value: measure === "oneRepMax" ? round1(value) : value,
      reps,
      load,
      seconds,
      tested: measure === "oneRepMax" && reps === 1,
      best: false,
    });
  }
  const byDay = [...days.values()];
  const latest = byDay.at(-1) ?? null;
  const first = byDay[0];
  if (!latest || !first)
    return { measure: null, latest: null, change: null, trend: [], history: [], loads: [] };
  const top = Math.max(...byDay.map((d) => d.value));
  const marked = byDay.map((d) => ({ ...d, best: d.value === top }));
  // The first day at the top is the best: a later day that only equals it is not marked.
  let seen = false;
  for (const d of marked) {
    if (d.best && seen) d.best = false;
    if (d.best) seen = true;
  }
  const last = marked.at(-1) ?? latest;
  return {
    measure: measure as "oneRepMax" | "reps" | "seconds",
    latest: last,
    change: byDay.length > 1 ? { by: round1(latest.value - first.value), since: first.date } : null,
    trend: marked.slice(-STANDING_TREND).map((d) => d.value),
    history: marked.slice(-STANDING_HISTORY).reverse(),
    loads:
      measure === "oneRepMax"
        ? percents.map((percent) => ({ percent, kg: toBarStep((latest.value * percent) / 100) }))
        : [],
  };
}

// --- Drafting, saving and reading a program ------------------------------------------------------------

/** The bank, as a draft and a saved program find exercises in it. */
async function bankOf(ctx: ExtensionContext): Promise<BankExercise[]> {
  const rows = await all(ctx, EXERCISE, undefined, { field: "name", direction: "asc" }, 2000);
  return rows.items.map((e) => ({
    id: e.id,
    name: text(e.values.name) ?? "",
    measure: text(e.values.measure),
    theme: text(e.values.theme),
    level: text(e.values.level),
  }));
}

const workingCopy = z.object({
  programId: z.string(),
  title: z.string(),
  weeks: z.number(),
  sessions: z.number(),
  published: z.literal(false).describe("Always false: a person publishes it"),
});

export const draft = defineTool({
  description:
    'Draft a program from a brief ("12 weeks of handstand strength, 3 sessions a week") as a ' +
    "working copy for a coach to edit: weeks of sessions of blocks of exercises taken only from " +
    "the bank, with default sets. The assistant reads the brief with the extract model role when " +
    "the deployment has AI, and the numbers and words in it otherwise. It never publishes: a " +
    "person with the publish permission does, after editing. Returns the new program.",
  input: z.object({
    brief: z.string().trim().min(3).max(2000),
    title: z.string().trim().min(1).max(200).optional(),
    kind: z.enum(["class", "client", "course"]).default("client"),
  }),
  output: workingCopy.extend({
    exercises: z.array(z.object({ id: z.string(), name: z.string() })),
  }),
  risk: "write",
  async handler(input, ctx) {
    const bank = await bankOf(ctx);
    if (!bank.length) {
      throw new OpsCallError("invalid_input", "The exercise bank is empty: add exercises first");
    }
    const floor = readBrief(input.brief);
    let plan: DraftPlan = floor;
    try {
      // A model role, never a model id: the deployment decides which model reads it.
      const read = await ctx.ai.extract(input.brief, {
        weeks: "How many weeks the program runs, a whole number",
        sessionsPerWeek: "How many sessions a week, a whole number from 1 to 7",
        focus: "The themes, body areas or moves it is about, as a comma-separated list",
      });
      const weeks = Number(read.weeks);
      const perWeek = Number(read.sessionsPerWeek);
      const focus = typeof read.focus === "string" ? read.focus.toLowerCase().split(/[,;]/) : [];
      plan = {
        weeks: Number.isInteger(weeks) && weeks >= 1 && weeks <= 52 ? weeks : floor.weeks,
        sessionsPerWeek:
          Number.isInteger(perWeek) && perWeek >= 1 && perWeek <= 7
            ? perWeek
            : floor.sessionsPerWeek,
        focus: [...new Set([...focus.map((f) => f.trim()).filter(Boolean), ...floor.focus])],
      };
    } catch {
      // No AI on this deployment, or it failed: the brief's own numbers and words.
    }
    const chosen = pickExercises(bank, plan.focus).slice(0, 12);
    const layout = draftLayout(plan, chosen);
    const title = input.title ?? `Draft: ${input.brief.slice(0, 60)}`;
    const created = await ctx.ops.call<RecordShape>("record.create", {
      object: PROGRAM,
      values: {
        title,
        kind: input.kind,
        guidance: `Drafted from the brief: ${input.brief}`.slice(0, 5000),
        layout,
      },
    });
    return {
      programId: created.id,
      title,
      weeks: layout.weeks.length,
      sessions: layout.weeks.reduce((n, w) => n + w.sessions.length, 0),
      published: false as const,
      exercises: chosen.map((e) => ({ id: e.id, name: e.name })),
    };
  },
});

/** JSON with every object's keys in order: the same content gives the same text. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined && v !== null)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

/** Two 53-bit string hashes (cyrb53) as hex: whether a program still holds what was written. */
function contentHash(text: string): string {
  const one = (seed: number) => {
    let h1 = 0xdeadbeef ^ seed;
    let h2 = 0x41c6ce57 ^ seed;
    for (let i = 0; i < text.length; i += 1) {
      const c = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761);
      h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, "0");
  };
  return `${one(1)}${one(2)}`;
}

/** What a save writes of a program, as one hash: kept beside a keyed program, so a re-run never overwrites an edit. */
function savedHashOf(values: Record<string, unknown>): string {
  return contentHash(
    canonical({
      title: values.title,
      kind: values.kind,
      theme: values.theme,
      guidance: values.guidance,
      layout: values.layout,
      // An online program's set-up, only when it has one, so an earlier save's hash still holds.
      ...(values.sessionsPerWeek != null || values.where != null || values.startLevel != null
        ? {
            setup: [
              values.sessionsPerWeek ?? null,
              values.where ?? null,
              values.startLevel ?? null,
            ],
          }
        : {}),
    }),
  );
}

const PROBLEM = z.object({ path: z.string(), message: z.string() });

export const programSave = defineTool({
  description:
    "Make or change a program from structured data: how an agent loads a coach's program from " +
    "their document (programs are data; there is no text form). Give the whole program: title, " +
    "kind (class, client or course), guidance for coaches, and its weeks of sessions (a name, a " +
    "day of the week 1 to 7, a focus, a warm-up's words and exercises), blocks (A, B, … with " +
    "rounds as a number and, when written otherwise, as words such as 'Approx 4-7 rounds') and " +
    "items (labels as written, A1, B3, B4). An item has exercises for everyone, up to five levels " +
    "(1 to 5, numbers may skip; a level is one exercise, or two or three done together or as " +
    "alternatives, written 'or'), or both. Each exercise is a bank exercise, named by its id or " +
    "its exact bank name, with one entry per set (reps with a range, load, tempo such as 32X1 and " +
    "rest; time; or holds) and the coach's own words as its note. Notes are for coaches only, " +
    "never shown to members or on the TV, unless marked members: true. An exercise the bank does " +
    "not have is a problem, never guessed: add it to the bank (record.create on " +
    "programs.exercise) and save again. Without programId or key it creates a program; with " +
    "programId it replaces that program's title, kind, theme, guidance and layout; with key (the " +
    "document's name in the source) it makes one program per key, saved again it is changed while " +
    "it still holds what was last saved under that key, unchanged when the data is the same, and " +
    "a conflict, left alone, when someone has edited it since. dryRun checks everything and says " +
    "what would happen, writing nothing; a save with problems is refused with them. Always a " +
    "working copy: a person publishes it, and a published version is what is assigned to a person " +
    "or a class type. Read it back with x.programs.programGet.",
  input: z.object({
    program: PROGRAM_DATA,
    programId: id.optional().describe("Change this program; leave out to make one"),
    key: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .optional()
      .describe("The program's key in the source (its document's name): one program per key"),
    dryRun: z
      .boolean()
      .default(false)
      .describe("Check only and say what would happen; write nothing"),
  }),
  output: workingCopy.extend({
    programId: z.string().nullable().describe("Null only for a dry run that would make one"),
    outcome: z.enum(["created", "updated", "unchanged", "conflict", "invalid"]),
    items: z.number(),
    problems: z
      .array(PROBLEM)
      .describe("What keeps it from being saved, with where it is (a dry run's check)"),
  }),
  risk: "write",
  async handler(input, ctx) {
    if (input.programId && input.key) {
      throw new OpsCallError("invalid_input", "Give programId or key, not both");
    }
    const bank = await bankOf(ctx);
    // An item naming a progression names one the host has, by its id or its name.
    const named = await list(ctx, "programs.progression", { limit: 200 });
    const progressions = named.items.map((r) => ({ id: r.id, name: text(r.values.name) ?? "" }));
    const { layout, problems } = layoutOf(input.program, bank, progressions);
    if (input.program.startLevel === "test") problems.push(TEST_START_PROBLEM);
    const values: Record<string, unknown> = {
      title: input.program.title,
      // Online is stored as stage 42's `course` kind (stage 93 step 19).
      kind: input.program.kind === "online" ? "course" : input.program.kind,
      // Null when the data has none, so a change clears what an earlier save said.
      theme: input.program.theme ?? null,
      guidance: input.program.guidance ?? null,
      layout,
      ...(input.program.sessionsPerWeek !== undefined
        ? { sessionsPerWeek: input.program.sessionsPerWeek }
        : {}),
      ...(input.program.where !== undefined ? { where: input.program.where } : {}),
      ...(input.program.startLevel !== undefined ? { startLevel: input.program.startLevel } : {}),
    };
    const sessions = layout.weeks.flatMap((w) => w.sessions);
    const summary = {
      title: input.program.title,
      weeks: layout.weeks.length,
      sessions: sessions.length,
      items: sessions.reduce((n, s) => n + s.blocks.reduce((m, b) => m + b.items.length, 0), 0),
      published: false as const,
      problems,
    };
    const hash = savedHashOf(values);
    const existing = input.programId
      ? await ctx.ops.call<RecordShape>("record.get", { object: PROGRAM, id: input.programId })
      : input.key
        ? (
            await ctx.ops.call<ListShape>("record.list", {
              object: PROGRAM,
              filter: { field: "importKey", op: "eq", value: input.key },
              limit: 1,
            })
          ).items[0]
        : undefined;
    // Under a key: someone edited it since it was last saved under that key, so it is left alone
    // (a save between this read and the update below is not seen: record.update has no version
    // guard, ADR 0448).
    const edited =
      input.key !== undefined &&
      existing !== undefined &&
      savedHashOf(existing.values) !== text(existing.values.importedHash);
    const outcome = existing
      ? edited
        ? "conflict"
        : hash === savedHashOf(existing.values)
          ? "unchanged"
          : "updated"
      : "created";
    const answer = (programId: string | null, said: typeof outcome | "invalid") => ({
      ...summary,
      programId,
      outcome: said,
    });
    if (input.dryRun) return answer(existing?.id ?? null, problems.length ? "invalid" : outcome);
    if (problems.length) {
      const shown = problems.slice(0, 20).map((p) => `${p.path}: ${p.message}`);
      const more = problems.length > 20 ? ` (and ${problems.length - 20} more)` : "";
      throw new OpsCallError(
        "invalid_input",
        `The program cannot be saved: ${shown.join("; ")}${more}`,
      );
    }
    if (existing && outcome !== "updated") return answer(existing.id, outcome);
    const keyed = input.key ? { importKey: input.key, importedHash: hash } : {};
    if (existing) {
      await ctx.ops.call<RecordShape>("record.update", {
        object: PROGRAM,
        id: existing.id,
        values: { ...values, ...(input.key ? { importedHash: hash } : {}) },
      });
      return answer(existing.id, "updated");
    }
    const created = await ctx.ops.call<RecordShape>("record.create", {
      object: PROGRAM,
      values: { ...values, ...keyed },
    });
    return answer(created.id, "created");
  },
});

export const programGet = defineTool({
  description:
    "Read a program as data, in the shape x.programs.programSave takes: its title, kind, theme, " +
    "guidance and weeks of sessions, blocks, items, levels and sets, each exercise by its bank " +
    "id, with the names of the bank exercises it uses beside it. The working copy, as a coach " +
    "last saved it, and which version is published. Use it to check a program after saving it, " +
    "or to change one: read it, change the data, and save it with its programId.",
  input: z.object({ programId: id }),
  output: z.object({
    programId: z.string(),
    program: PROGRAM_DATA,
    exercises: z
      .array(z.object({ id: z.string(), name: z.string() }))
      .describe("The bank exercises it uses, by id"),
    publishedVersion: z.number().nullable().describe("The published version, or null if none"),
    key: z.string().nullable().describe("The key it was saved under, if any"),
  }),
  risk: "read",
  async handler(input, ctx) {
    const record = await ctx.ops.call<RecordShape>("record.get", {
      object: PROGRAM,
      id: input.programId,
    });
    const layout = (record.values.layout ?? { weeks: [{ sessions: [] }] }) as Layout;
    const kind = text(record.values.kind);
    const program: ProgramData = dataOf(
      {
        title: text(record.values.title) ?? "",
        kind: kind === "class" || kind === "course" ? kind : "client",
        theme: text(record.values.theme),
        guidance: text(record.values.guidance),
        sessionsPerWeek: num(record.values.sessionsPerWeek),
        where: text(record.values.where),
        startLevel: text(record.values.startLevel),
      },
      layout,
    );
    const used = new Set<string>();
    for (const w of layout.weeks) {
      for (const s of w.sessions) {
        for (const p of s.warmup?.exercises ?? []) used.add(p.exercise);
        for (const x of prescriptions(s)) used.add(x.prescription.exercise);
      }
    }
    const bank = used.size > 0 ? await bankOf(ctx) : [];
    return {
      programId: record.id,
      program,
      exercises: bank.filter((e) => used.has(e.id)).map((e) => ({ id: e.id, name: e.name })),
      publishedVersion: num(record.values.publishedVersion),
      key: text(record.values.importKey),
    };
  },
});

// --- A class's program on a screen (stage 83 step 5; ADRs 1030 and 1032) ------------------------

/** A screen showing a class's program (no staff role holds it). */
export const PROGRAMS_SCREEN = "programs:screen";

const laneExerciseOut = z.object({
  name: z.string(),
  rx: z
    .string()
    .describe("The target, tidied for the wall: 8–12 sec · legs as straight as possible"),
  tempo: z.string(),
  note: z.string(),
});
const laneMovement = z.object({
  label: z.string(),
  name: z.string().describe("The movement's own name, or empty"),
  kind: z
    .enum(["all", "levels", "setup"])
    .describe("setup: for everyone, its levels only a choice of set-up, drawn inside its ALL lane"),
  everyone: z
    .array(laneExerciseOut)
    .describe("Done by everyone (an ALL movement, or beside the levels)"),
  levels: z.array(
    z.object({
      level: z.number(),
      exercises: z.array(laneExerciseOut).describe("The exercise, or those done together"),
      alternatives: z.array(laneExerciseOut).describe("Another choice at the level"),
      notes: z.array(z.string()),
    }),
  ),
  notes: z.array(z.string()),
});
const screenPage = z.object({
  label: z.string().describe("Warm-up, or the block's label"),
  warmup: z.boolean(),
  rounds: z.string().nullable().describe("The rounds as the coach wrote them: Approx 4-7 rounds"),
  roundsNote: z.string().nullable().describe("What follows the rounds: depending on time"),
  loading: z
    .object({
      title: z.string(),
      rounds: z.array(z.object({ round: z.number(), count: z.string(), unit: z.string() })),
      note: z.string(),
    })
    .nullable()
    .describe("Loading across rounds, when written as Round 1 = 8 reps, …"),
  loadingText: z.string().nullable().describe("Loading as written, when it is not round by round"),
  text: z.string().nullable().describe("A warm-up's words"),
  drills: z.array(laneExerciseOut).describe("A warm-up's exercises"),
  groups: z.array(
    z.object({
      kind: z.enum(["all", "levels"]),
      movements: z.array(laneMovement),
      rows: z.array(
        z.object({ level: z.number().optional(), gap: z.array(z.number()).optional() }),
      ),
    }),
  ),
  notes: z.array(z.string()).describe("Notes written for everyone in the class"),
});

/** A session's plan as a wall shows it: the warm-up (when it has one), then a page per block. */
function screenPages(plan: Session, name: (id: string) => string): z.infer<typeof screenPage>[] {
  const pages: z.infer<typeof screenPage>[] = [];
  const warm = plan.warmup;
  if (warm && (warm.text || warm.exercises?.length)) {
    pages.push({
      label: "Warm-up",
      warmup: true,
      rounds: null,
      roundsNote: null,
      loading: null,
      loadingText: null,
      text: warm.text ?? null,
      drills: (warm.exercises ?? []).map((p) => laneExercise(p, name)),
      groups: [],
      notes: [],
    });
  }
  for (const block of plan.blocks) {
    const written = block.roundsText ?? (block.rounds ? `${block.rounds} rounds` : "");
    const split = splitRounds(written);
    const loading = parseLoading(block.loading);
    pages.push({
      label: block.label,
      warmup: false,
      rounds: split.rounds || null,
      roundsNote: split.note || null,
      loading,
      loadingText: !loading && block.loading ? block.loading : null,
      text: null,
      drills: [],
      groups: laneGroups(block.items, name),
      notes: openNotes(block.notes),
    });
  }
  return pages;
}

export const screenClass = defineTool({
  description:
    "A class's program on a screen on the wall: with no class type, the class types with a class " +
    "session on the date (to pick from); with one, its session that day as pages (the warm-up, " +
    "then each block) and the page showing. Only notes written for everyone. Called by a screen " +
    "showing it, with exactly these arguments.",
  input: z.object({
    date: date
      .optional()
      .describe(
        "The business's date (the screen's today); left out, today in UTC until it sets it",
      ),
    classTypeId: id.optional().describe("The class type; left out, the screen's list of them"),
    page: z.number().int().min(0).max(40).default(0).describe("The page showing: 0 is the first"),
  }),
  output: z.object({
    date: z.string(),
    classTypes: z
      .array(z.object({ id: z.string(), name: z.string() }))
      .describe("The class types with a class session on the date"),
    session: z
      .object({
        classTypeId: z.string(),
        classTypeName: z.string().nullable(),
        name: z.string().nullable(),
        focus: z.string().nullable(),
        programTitle: z.string().nullable(),
        notes: z.array(z.string()),
        pages: z.array(screenPage),
      })
      .nullable(),
    page: z.number(),
  }),
  risk: "read",
  audiences: ["device"],
  permission: PROGRAMS_SCREEN,
  async handler(input, ctx) {
    const on = input.date ?? todayUtc();
    const day = await list(ctx, SESSION, {
      filter: {
        and: [
          { field: "date", op: "eq", value: on },
          { field: "kind", op: "eq", value: "class" },
        ],
      },
      sort: { field: "week", direction: "asc" },
      limit: 100,
    });
    const types = new Map<string, string>();
    for (const record of day.items) {
      const s = sessionOf(record);
      if (s.classType && !types.has(s.classType)) {
        types.set(s.classType, s.classTypeName ?? s.name ?? "Class");
      }
    }
    const classTypes = [...types].map(([id, name]) => ({ id, name }));
    classTypes.sort((a, b) => a.name.localeCompare(b.name));
    const found = input.classTypeId
      ? day.items.map(sessionOf).find((s) => s.classType === input.classTypeId)
      : undefined;
    if (!found || !input.classTypeId) {
      return { date: on, classTypes, session: null, page: 0 };
    }
    // On the wall a progression item is every level it covers, as a coach reads it.
    const plan = (await resolvedSession(ctx, found, false)).plan as Session | null;
    const ids = plan
      ? [
          ...new Set([
            ...(plan.warmup?.exercises ?? []).map((p) => p.exercise),
            ...prescriptions(plan).map((p) => p.prescription.exercise),
          ]),
        ]
      : [];
    const bank = ids.length
      ? await list(ctx, EXERCISE, { filter: { field: "id", op: "in", value: ids }, limit: 200 })
      : { items: [] as RecordShape[] };
    const names = new Map(bank.items.map((e) => [e.id, text(e.values.name) ?? "Exercise"]));
    const pages = plan ? screenPages(plan, (id) => names.get(id) ?? "Exercise") : [];
    return {
      date: on,
      classTypes,
      session: {
        classTypeId: input.classTypeId,
        classTypeName: found.classTypeName,
        name: found.name,
        focus: found.focus,
        programTitle: found.programTitle,
        notes: openNotes(plan?.notes),
        pages,
      },
      page: Math.min(input.page, Math.max(0, pages.length - 1)),
    };
  },
});

// --- The bank in bulk (stage 93 step 1, ADR 1270) ----------------------------------------------------

/** Who adds to and changes the bank in bulk: staff, and coaches through their role. */
const BANK = "programs:bank";

const typeKey = z.enum(TRAINING_TYPES);
const areaKey = z.enum(BODY_AREAS);
const exerciseIn = z
  .object({
    id: id.optional().describe("The bank exercise to change, by id; left out, matched by name"),
    name: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .describe("Its name. Matched case, spaces and punctuation aside; never guessed"),
    type: typeKey
      .optional()
      .describe(
        "The main kind of training it is: strength, power, muscle, muscularEndurance, " +
          "conditioning, aerobicEndurance, skill, mobility, stability or recovery",
      ),
    secondType: typeKey.optional().describe("Another kind it also is, never the main one"),
    area: z
      .array(areaKey)
      .min(1)
      .max(2)
      .optional()
      .describe("What it works, one or two of: push, pull, legs, core, fullBody"),
    joints: z
      .array(z.string().min(1).max(40))
      .max(10)
      .optional()
      .describe("The gym's joints and regions for filtering: shoulders, wrists, hips"),
    measure: z
      .enum(["weight_reps", "reps", "time", "hold"])
      .optional()
      .describe("What one set records. A new exercise left without it is measured as its type is"),
    theme: z.string().max(40).optional().describe("The gym's own grouping: mobility, handstands"),
    level: z.enum(["beginner", "intermediate", "advanced"]).optional(),
    equipment: z.array(z.string().min(1).max(40)).max(10).optional(),
    video: z.string().url().max(500).optional().describe("A link to a demo video"),
    cues: z.string().max(2000).optional().describe("The coach's cues, one a line"),
  })
  .refine((e) => !e.type || !e.secondType || e.type !== e.secondType, {
    message: "The second type cannot be the main type",
    path: ["secondType"],
  });

const FIELDS = [
  "name",
  "type",
  "secondType",
  "area",
  "joints",
  "measure",
  "theme",
  "level",
  "equipment",
  "video",
  "cues",
] as const;

const exerciseOutcome = z.object({
  name: z.string(),
  id: z.string().nullable().describe("Its bank id; null on a dry run of a new one"),
  outcome: z.enum(["made", "changed", "unchanged", "problem"]),
  problem: z.string().optional(),
});

/** A bank value as the upsert compares it: arrays in order, empty as nothing. */
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a ?? null) === JSON.stringify(Array.isArray(b) && !b.length ? null : (b ?? null));

export const exercisesUpsert = defineTool({
  description:
    "Add exercises to the bank, or change ones already in it, many at once: what loading a " +
    "gym's programs starts with, before x.programs.programSave names them. Each is matched by " +
    "id, or else by its exact name (case, spaces and punctuation aside); a name the bank has " +
    "twice is a problem, never guessed. Give each its training type (one of ten, with an " +
    "optional second that is never the same) and one or two body areas. A new exercise left " +
    "without a measure is measured as its type is (strength: weight and reps; skill: a hold). " +
    "Only the fields given change. Answers each as made, changed or unchanged; with dryRun, " +
    "says so and writes nothing. Run it twice with the same input and the second run changes " +
    'nothing. Example: { exercises: [{ name: "Back squat", type: "strength", area: ["legs"] }] }',
  input: z.object({
    exercises: z.array(exerciseIn).min(1).max(200),
    dryRun: z.boolean().optional().describe("Say what would happen, and write nothing"),
  }),
  output: z.object({
    exercises: z.array(exerciseOutcome),
    dryRun: z.boolean(),
  }),
  risk: "bulk-write",
  permission: BANK,
  async handler(input, ctx) {
    const rows = await all(ctx, EXERCISE, undefined, { field: "name", direction: "asc" }, 5000);
    const byId = new Map(rows.items.map((r) => [r.id, r]));
    const byName = new Map<string, RecordShape[]>();
    for (const r of rows.items) {
      const key = norm(text(r.values.name) ?? "");
      byName.set(key, [...(byName.get(key) ?? []), r]);
    }
    const out: z.infer<typeof exerciseOutcome>[] = [];
    const seen = new Set<string>();
    for (const e of input.exercises) {
      const key = norm(e.name);
      if (seen.has(e.id ?? key)) {
        out.push({ name: e.name, id: null, outcome: "problem", problem: "Given twice" });
        continue;
      }
      seen.add(e.id ?? key);
      const named = byName.get(key) ?? [];
      const found = e.id ? byId.get(e.id) : named.length === 1 ? named[0] : undefined;
      if (e.id && !found) {
        out.push({ name: e.name, id: e.id, outcome: "problem", problem: "No such exercise" });
        continue;
      }
      if (!e.id && named.length > 1) {
        out.push({
          name: e.name,
          id: null,
          outcome: "problem",
          problem: `The bank has ${named.length} exercises with this name: give the id`,
        });
        continue;
      }
      const given: Record<string, unknown> = {};
      for (const field of FIELDS) if (e[field] !== undefined) given[field] = e[field];
      if (!found) {
        const values = { ...given, measure: e.measure ?? defaultMeasure(e.type) };
        if (input.dryRun) {
          out.push({ name: e.name, id: null, outcome: "made" });
          continue;
        }
        const made = await ctx.ops.call<RecordShape>("record.create", { object: EXERCISE, values });
        out.push({ name: e.name, id: made.id, outcome: "made" });
        continue;
      }
      // What changes: only the fields given, and only those whose value differs.
      const changes = Object.fromEntries(
        Object.entries(given).filter(([field, value]) => !same(value, found.values[field])),
      );
      const next = { ...found.values, ...changes };
      if (next.type && next.type === next.secondType) {
        out.push({
          name: e.name,
          id: found.id,
          outcome: "problem",
          problem: "The second type cannot be the main type",
        });
        continue;
      }
      if (!Object.keys(changes).length) {
        out.push({ name: e.name, id: found.id, outcome: "unchanged" });
        continue;
      }
      if (!input.dryRun) {
        await ctx.ops.call("record.update", { object: EXERCISE, id: found.id, values: changes });
      }
      out.push({ name: e.name, id: found.id, outcome: "changed" });
    }
    return { exercises: out, dryRun: Boolean(input.dryRun) };
  },
});

// --- Progressions and each person's level (stage 93 step 2, ADR 1270) ----------------------------
//
// The owner calls a progression's rungs levels (2026-12-12); the spec's "step" operations are the
// level operations here. A position is one person's level on one progression, changed only by
// these tools; every change is a move.

const PROGRESSION = "programs.progression";
const POSITION = "programs.position";
const MOVE = "programs.move";

/** A progression's ladder as the host keeps it: level n is `levels[n - 1]`. */
function ladderOf(record: RecordShape): Ladder["levels"] {
  const ladder = record.values.ladder as Ladder | null | undefined;
  return Array.isArray(ladder?.levels) ? ladder.levels : [];
}

/** The progressions a session's plan names, as the reads resolve them. */
async function progressionShapes(
  ctx: ExtensionContext,
  ids: readonly string[],
): Promise<Map<string, ProgressionShape>> {
  if (!ids.length) return new Map();
  const page = await list(ctx, PROGRESSION, {
    filter: { field: "id", op: "in", value: [...ids] },
    limit: 200,
  });
  return new Map(
    page.items.map((r) => [
      r.id,
      { id: r.id, name: text(r.values.name) ?? "", levels: ladderOf(r) },
    ]),
  );
}

/**
 * Each progression's level for one person: a member's own (`person` null, the seam holds them to
 * it), the named person's for staff (a filter), or none for a read about no one (`false`).
 */
async function levelsFor(
  ctx: ExtensionContext,
  ids: readonly string[],
  person: Filter | null | false,
): Promise<Map<string, number> | null> {
  if (person === false) return null;
  if (!ids.length) return new Map();
  const page = await list(ctx, POSITION, {
    filter: and({ field: "progression", op: "in", value: [...ids] }, person) as Filter,
    limit: 200,
  });
  return new Map(
    page.items.map((r) => [text(r.values.progression) ?? "", num(r.values.level) ?? 1]),
  );
}

/**
 * A session with each progression item made the person's own level (or, read about no one, every
 * level it covers). `asked` is a level the caller names for one item (a set logged at it).
 */
async function resolvedSession(
  ctx: ExtensionContext,
  session: SessionOut,
  person: Filter | null | false,
  asked?: { item: string; level: number },
): Promise<SessionOut> {
  const plan = session.plan as Session | null;
  if (!plan) return session;
  const ids = progressionsIn(plan);
  if (!ids.length) return session;
  const [shapes, levels] = await Promise.all([
    progressionShapes(ctx, ids),
    levelsFor(ctx, ids, person),
  ]);
  const levelOf =
    levels === null && !asked
      ? null
      : (progressionId: string, item: string) =>
          asked && asked.item === item ? asked.level : (levels?.get(progressionId) ?? null);
  return {
    ...session,
    plan: resolveProgressions(plan, shapes, levelOf) as unknown as Record<string, unknown>,
  };
}

/** The progression facts a resolved item carries, by its label. */
function factsOf(plan: unknown, item: string): ProgressionFacts | null {
  for (const block of (plan as Session | null)?.blocks ?? []) {
    for (const i of block.items) {
      if (i.label === item) {
        return ((i as { progression?: unknown }).progression as ProgressionFacts) ?? null;
      }
    }
  }
  return null;
}

const ladderLevelIn = z.object({
  exercise: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .describe("The level's bank exercise: its id, or its exact name (case and punctuation aside)"),
  label: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .optional()
    .describe("Its own name, if not the exercise's"),
  moveOn: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .optional()
    .describe("The standard to move up from it: 3 x 10 s clean"),
});

export const progressionWrite = defineTool({
  description:
    "Make a progression, or change one: a name and its levels in order, 2 to 12, each an " +
    "exercise of the bank (front lever: tuck, advanced tuck, straddle, full). Level 1 is the " +
    "first. Each exercise is named by its bank id or its exact bank name (case, spaces and " +
    "punctuation aside); a name the bank does not have, or has twice, is refused, never " +
    "guessed: add it first with x.programs.exercisesUpsert. With id it changes that progression; " +
    "without, a progression of the same name is changed rather than made twice. A program item " +
    'names it next, through x.programs.programSave. Example: { name: "Front lever", levels: ' +
    '[{ exercise: "Tuck front lever", moveOn: "3 x 10 s" }, { exercise: "Straddle front lever" }] }',
  input: z.object({
    id: id.optional().describe("The progression to change"),
    name: z.string().trim().min(1).max(120),
    description: z.string().max(2000).optional(),
    levels: z.array(ladderLevelIn).min(2).max(12),
  }),
  output: z.object({
    progressionId: z.string(),
    outcome: z.enum(["made", "changed", "unchanged"]),
  }),
  risk: "write",
  permission: BANK,
  async handler(input, ctx) {
    const bank = await bankOf(ctx);
    const byName = new Map<string, BankExercise[]>();
    for (const e of bank) byName.set(norm(e.name), [...(byName.get(norm(e.name)) ?? []), e]);
    const problems: string[] = [];
    const levels = input.levels.map((l, i) => {
      const hit = bank.find((e) => e.id === l.exercise);
      const named = byName.get(norm(l.exercise)) ?? [];
      const found = hit ?? (named.length === 1 ? named[0] : undefined);
      if (!found) {
        problems.push(
          named.length > 1
            ? `level ${i + 1}: ${named.length} exercises are called "${l.exercise}": name it by its id`
            : `level ${i + 1}: no exercise in the bank is called "${l.exercise}"`,
        );
      }
      return {
        exercise: found?.id ?? l.exercise,
        ...(l.label ? { label: l.label } : {}),
        ...(l.moveOn ? { moveOn: l.moveOn } : {}),
      };
    });
    if (problems.length) {
      throw new OpsCallError("invalid_input", problems.join("; "), { problems });
    }
    const values = {
      name: input.name,
      description: input.description ?? null,
      ladder: { levels },
    };
    let existing: RecordShape | undefined;
    if (input.id) existing = await get(ctx, PROGRESSION, input.id);
    else {
      const all = await list(ctx, PROGRESSION, { limit: 200 });
      const same = all.items.filter((r) => norm(text(r.values.name) ?? "") === norm(input.name));
      if (same.length > 1) {
        throw new OpsCallError(
          "invalid_input",
          `${same.length} progressions are called "${input.name}": give its id`,
        );
      }
      existing = same[0];
    }
    if (!existing) {
      const made = await ctx.ops.call<RecordShape>("record.create", {
        object: PROGRESSION,
        values,
      });
      return { progressionId: made.id, outcome: "made" as const };
    }
    const unchanged =
      text(existing.values.name) === values.name &&
      (text(existing.values.description) ?? null) === values.description &&
      canonical(existing.values.ladder) === canonical(values.ladder);
    if (unchanged) return { progressionId: existing.id, outcome: "unchanged" as const };
    await ctx.ops.call("record.update", { object: PROGRESSION, id: existing.id, values });
    return { progressionId: existing.id, outcome: "changed" as const };
  },
});

const positionOut = z.object({
  progressionId: z.string(),
  progressionName: z.string().nullable(),
  level: z.number(),
  levels: z.number().describe("How many levels the progression has"),
  exerciseId: z.string().nullable().describe("The bank exercise at this level"),
  changedByName: z.string().nullable(),
  changedAt: z.string().nullable(),
});
const moveOut = z.object({
  id: z.string(),
  progressionId: z.string().nullable(),
  from: z.number().nullable(),
  to: z.number().nullable(),
  byName: z.string().nullable(),
  byRole: z.string().nullable(),
  reason: z.string().nullable(),
  note: z.string().nullable(),
  at: z.string().nullable(),
});

const moveOf = (r: RecordShape): z.infer<typeof moveOut> => ({
  id: r.id,
  progressionId: text(r.values.progression),
  from: num(r.values.from),
  to: num(r.values.to),
  byName: text(r.values.byName),
  byRole: text(r.values.byRole),
  reason: text(r.values.reason),
  note: text(r.values.note),
  at: text(r.values.at),
});

/** One person's position on a progression, with the ladder; null when they have none. */
async function positionAt(
  ctx: ExtensionContext,
  progressionId: string,
  person: Filter | null,
): Promise<{ progression: RecordShape; ladder: Ladder["levels"]; position: RecordShape | null }> {
  const progression = await get(ctx, PROGRESSION, progressionId);
  const page = await list(ctx, POSITION, {
    filter: and({ field: "progression", op: "eq", value: progressionId }, person) as Filter,
    limit: 1,
  });
  return { progression, ladder: ladderOf(progression), position: page.items[0] ?? null };
}

/**
 * Sets a person's level and writes the move that says so: the position made or changed (one per
 * person and progression, declared unique), as the caller (a member's own, or staff for anyone).
 */
async function writeLevel(
  ctx: ExtensionContext,
  at: {
    progression: RecordShape;
    position: RecordShape | null;
    personId: string | null;
    to: number;
    reason: "set" | "up" | "down";
    note?: string | undefined;
  },
): Promise<z.infer<typeof positionOut>> {
  const customer = isCustomer(ctx);
  const staff = ctx.caller?.kind === "staff" ? ctx.caller : null;
  const now = new Date().toISOString();
  const name = text(at.progression.values.name) ?? "";
  const from = at.position ? num(at.position.values.level) : null;
  const ladder = ladderOf(at.progression);
  const values = {
    label: `${name}: level ${at.to}`,
    level: at.to,
    changedAt: now,
    changedByName: customer ? null : (staff?.name ?? null),
    ...(staff ? { changedBy: staff.userId } : {}),
  };
  const make = { ...values, progression: at.progression.id };
  if (at.position) {
    await ctx.ops.call(customer ? "my.update" : "record.update", {
      object: POSITION,
      id: at.position.id,
      values,
    });
  } else if (customer) {
    await ctx.ops.call("my.create", { object: POSITION, values: make });
  } else {
    await ctx.ops.call("record.create", {
      object: POSITION,
      values: { ...make, person: at.personId },
    });
  }
  const move = {
    label: `${name}: ${from ?? "-"} to ${at.to}`,
    progression: at.progression.id,
    from,
    to: at.to,
    byRole: customer ? "member" : "coach",
    byName: customer ? null : (staff?.name ?? null),
    ...(staff ? { byUser: staff.userId } : {}),
    reason: at.reason,
    note: at.note ?? null,
    at: now,
  };
  await ctx.ops.call(customer ? "my.create" : "record.create", {
    object: MOVE,
    values: customer ? move : { ...move, person: at.personId },
  });
  return {
    progressionId: at.progression.id,
    progressionName: name,
    level: at.to,
    levels: ladder.length,
    exerciseId: ladder[at.to - 1]?.exercise ?? null,
    changedByName: values.changedByName,
    changedAt: now,
  };
}

export const levelSet = defineTool({
  description:
    "Set a person's level on a progression, their starting level included: a coach's to set, " +
    "at any level of it. Writes a move (who, from, to) the coaches see. Returns the position.",
  input: z.object({
    personId: id,
    progressionId: id,
    level: z.number().int().min(1).max(12).describe("The level, 1 the progression's first"),
    note: z.string().max(300).optional(),
  }),
  output: positionOut,
  risk: "write",
  permission: COACH,
  async handler(input, ctx) {
    const person = { field: "person", op: "eq", value: input.personId };
    const at = await positionAt(ctx, input.progressionId, person);
    if (input.level > at.ladder.length) {
      throw new OpsCallError(
        "invalid_input",
        `This progression has ${at.ladder.length} levels: choose 1 to ${at.ladder.length}`,
      );
    }
    return writeLevel(ctx, {
      progression: at.progression,
      position: at.position,
      personId: input.personId,
      to: input.level,
      reason: "set",
      note: input.note,
    });
  },
});

export const levelMove = defineTool({
  description:
    "Move a person up one level on a progression, or down one. A member moves only their own: up " +
    "one, or back down one to undo their own last move up. A coach moves anyone's up or down one " +
    "(x.programs.levelSet sets any level). The starting level is the coach's to set: with none " +
    "set, nobody moves it. Writes a move the coaches see. Returns the position.",
  input: z.object({
    progressionId: id,
    direction: z.enum(["up", "down"]),
    personId: personInput,
  }),
  output: positionOut,
  risk: "write",
  audiences: ["staff", "customer"],
  permission: COACH,
  customerFields: {
    [POSITION]: ["label", "progression", "level", "changedByName", "changedAt"],
    [MOVE]: ["label", "progression", "from", "to", "byName", "byRole", "reason", "note", "at"],
  },
  async handler(input, ctx) {
    const person = personFilter(ctx, input.personId);
    const at = await positionAt(ctx, input.progressionId, person);
    if (!at.position) {
      throw new OpsCallError(
        "invalid_input",
        isCustomer(ctx)
          ? "Your coach sets your starting level first"
          : "No level set yet: set the starting level (x.programs.levelSet)",
      );
    }
    const level = num(at.position.values.level) ?? 1;
    const to = input.direction === "up" ? level + 1 : level - 1;
    if (to < 1 || to > at.ladder.length) {
      throw new OpsCallError(
        "invalid_input",
        input.direction === "up" ? "Already at the last level" : "Already at the first level",
      );
    }
    if (isCustomer(ctx) && input.direction === "down") {
      // A member's move down only undoes their own last move up.
      const last = await list(ctx, MOVE, {
        filter: { field: "progression", op: "eq", value: input.progressionId },
        sort: { field: "at", direction: "desc" },
        limit: 1,
      });
      const m = last.items[0]?.values;
      if (!m || m.byRole !== "member" || m.reason !== "up" || num(m.to) !== level) {
        throw new OpsCallError(
          "forbidden",
          "You can move back down only to undo your own last move up: ask your coach",
        );
      }
    }
    return writeLevel(ctx, {
      progression: at.progression,
      position: at.position,
      personId: input.personId ?? null,
      to,
      reason: input.direction,
    });
  },
});

export const levels = defineTool({
  description:
    "A person's levels on their progressions, each with its history of moves, newest first. A " +
    "member reads their own; staff name the person. Read-only.",
  input: z.object({ personId: personInput, progressionId: id.optional() }),
  output: z.object({
    positions: z.array(positionOut.extend({ moves: z.array(moveOut) })),
  }),
  risk: "read",
  audiences: ["staff", "customer"],
  permission: COACH,
  async handler(input, ctx) {
    const person = personFilter(ctx, input.personId);
    const only = input.progressionId
      ? { field: "progression", op: "eq", value: input.progressionId }
      : null;
    const positions = await all(
      ctx,
      POSITION,
      and(only, person),
      { field: "changedAt", direction: "desc" },
      200,
    );
    const ids = [...new Set(positions.items.map((p) => text(p.values.progression) ?? ""))];
    const [shapes, moves] = await Promise.all([
      progressionShapes(ctx, ids),
      ids.length
        ? all(
            ctx,
            MOVE,
            and({ field: "progression", op: "in", value: ids }, person),
            { field: "at", direction: "desc" },
            400,
          )
        : Promise.resolve({ items: [] as RecordShape[], capped: false }),
    ]);
    return {
      positions: positions.items.map((p) => {
        const progressionId = text(p.values.progression) ?? "";
        const shape = shapes.get(progressionId);
        const level = num(p.values.level) ?? 1;
        return {
          progressionId,
          progressionName: shape?.name ?? null,
          level,
          levels: shape?.levels.length ?? 0,
          exerciseId: shape?.levels[level - 1]?.exercise ?? null,
          changedByName: text(p.values.changedByName),
          changedAt: text(p.values.changedAt),
          moves: moves.items.filter((m) => m.values.progression === progressionId).map(moveOf),
        };
      }),
    };
  },
});

export const levelCounts = defineTool({
  description:
    "For a program item that names a progression: where its people are. A class program: how " +
    "many of the people of its class types (those who logged a set on one of their latest 400 " +
    "sessions) are at each level, and how many have no level set. An online program: the same " +
    "for the people it is assigned to. A person's program: each person it is assigned to or " +
    "was written for, with their level and when they reached it. A class program counts the " +
    "class it was written for too. Staff only. Read-only.",
  input: z.object({ programId: id, progressionId: id }),
  output: z.object({
    kind: z.enum(["class", "online", "personal"]),
    progression: z.object({
      id: z.string(),
      name: z.string(),
      levels: z.array(z.object({ level: z.number(), exerciseId: z.string() })),
    }),
    counts: z
      .array(z.object({ level: z.number(), people: z.number() }))
      .describe("A class program: people at each level (levels with none included)"),
    notSet: z.number().describe("A class program: its people with no level set"),
    people: z
      .array(
        z.object({
          personId: z.string(),
          name: z.string().nullable(),
          level: z.number().nullable(),
          since: z.string().nullable().describe("When they reached it"),
        }),
      )
      .describe("A person's program: each person it is assigned to"),
  }),
  risk: "read",
  permission: COACH,
  async handler(input, ctx) {
    const program = await get(ctx, PROGRAM, input.programId);
    const progression = await get(ctx, PROGRESSION, input.progressionId);
    const ladder = ladderOf(progression);
    const shape = {
      id: progression.id,
      name: text(progression.values.name) ?? "",
      levels: ladder.map((l, i) => ({ level: i + 1, exerciseId: l.exercise })),
    };
    const assignments = await all(
      ctx,
      ASSIGNMENT,
      and(
        { field: "program", op: "eq", value: input.programId },
        { field: "state", op: "eq", value: "active" },
      ),
      { field: "startDate", direction: "desc" },
      200,
    );
    const positionsOf = async (people: string[]) =>
      people.length
        ? (
            await all(
              ctx,
              POSITION,
              and(
                { field: "progression", op: "eq", value: input.progressionId },
                { field: "person", op: "in", value: people },
              ),
              { field: "level", direction: "asc" },
              2000,
            )
          ).items
        : [];
    if (text(program.values.kind) === "class") {
      // The class types it is assigned to, and the one it was written for (ADR 0448, amended
      // 2026-12-12): a draft's class has people before the draft is assigned.
      const classTypes = [
        ...new Set(
          [
            ...assignments.items.map((a) => text(a.values.classType)),
            text(program.values.classType),
          ].filter(Boolean),
        ),
      ] as string[];
      const sessions = classTypes.length
        ? await all(
            ctx,
            SESSION,
            and(
              { field: "kind", op: "eq", value: "class" },
              { field: "classType", op: "in", value: classTypes },
            ),
            { field: "date", direction: "desc" },
            400,
          )
        : { items: [] as RecordShape[] };
      const sessionIds = sessions.items.map((s) => s.id);
      const sets = sessionIds.length
        ? await all(
            ctx,
            LOG,
            { field: "session", op: "in", value: sessionIds },
            { field: "date", direction: "desc" },
            SETS_READ_MAX,
          )
        : { items: [] as RecordShape[] };
      const people = [
        ...new Set(sets.items.map((l) => text(l.values.person)).filter(Boolean)),
      ] as string[];
      const positions = await positionsOf(people);
      return {
        kind: "class" as const,
        progression: shape,
        counts: shape.levels.map(({ level }) => ({
          level,
          people: positions.filter((p) => num(p.values.level) === level).length,
        })),
        notSet: people.length - positions.length,
        people: [],
      };
    }
    // Each person it is assigned to, and the one it was written for.
    const people = [
      ...new Set(
        [
          ...assignments.items.map((a) => text(a.values.person)),
          text(program.values.person),
        ].filter(Boolean),
      ),
    ] as string[];
    const positions = await positionsOf(people);
    // An online program (stage 93 step 19, decision 35): "Members at this level", as a class's.
    if (text(program.values.kind) === "course") {
      return {
        kind: "online" as const,
        progression: shape,
        counts: shape.levels.map(({ level }) => ({
          level,
          people: positions.filter((p) => num(p.values.level) === level).length,
        })),
        notSet: people.length - positions.length,
        people: [],
      };
    }
    const out = [];
    for (const personId of people) {
      const p = positions.find((x) => x.values.person === personId);
      const who = await ctx.ops
        .call<{ displayName?: string | null }>("person.get", { id: personId })
        .catch(() => null);
      out.push({
        personId,
        name: who?.displayName ?? null,
        level: p ? num(p.values.level) : null,
        since: p ? text(p.values.changedAt) : null,
      });
    }
    return { kind: "personal" as const, progression: shape, counts: [], notSet: 0, people: out };
  },
});

// --- Online programs and reuse (stage 93 step 19) ----------------------------------------------

export const levelPick = defineTool({
  description:
    "Pick a starting level on a progression, from its levels' videos and standards (read with " +
    "x.programs.levels and the bank): once, only on a progression an online program assigned to " +
    "the person names, and only where that program has each person pick. A level already set is " +
    "moved with x.programs.levelMove. Writes a move. Returns the position.",
  input: z.object({
    progressionId: id,
    level: z.number().int().min(1).max(12),
    personId: personInput,
  }),
  output: positionOut,
  risk: "write",
  audiences: ["staff", "customer"],
  permission: COACH,
  customerFields: {
    [POSITION]: ["label", "progression", "level", "changedByName", "changedAt"],
    [MOVE]: ["label", "progression", "from", "to", "byName", "byRole", "reason", "note", "at"],
  },
  async handler(input, ctx) {
    const person = personFilter(ctx, input.personId);
    const at = await positionAt(ctx, input.progressionId, person);
    if (at.position) {
      throw new OpsCallError(
        "invalid_input",
        "A starting level is already set: move it a level at a time",
      );
    }
    if (input.level > at.ladder.length) {
      throw new OpsCallError(
        "invalid_input",
        `This progression has ${at.ladder.length} levels: choose 1 to ${at.ladder.length}`,
      );
    }
    // The person's active online programs that have them pick, and whose sessions name it.
    const assignments = await list(ctx, ASSIGNMENT, {
      filter: and(
        { field: "numbered", op: "eq", value: true },
        { field: "startLevel", op: "eq", value: "pick" },
        { field: "state", op: "eq", value: "active" },
        person,
      ) as Filter,
      sort: { field: "startDate", direction: "desc" },
      limit: 20,
    });
    let named = false;
    for (const a of assignments.items) {
      const sessions = await all(
        ctx,
        SESSION,
        and({ field: "assignment", op: "eq", value: a.id }, person),
        { field: "number", direction: "asc" },
        400,
      );
      if (
        sessions.items.some((r) =>
          progressionsIn((r.values.plan ?? { blocks: [] }) as Session).includes(
            input.progressionId,
          ),
        )
      ) {
        named = true;
        break;
      }
    }
    if (!named) {
      throw new OpsCallError(
        "forbidden",
        "Your starting level on this progression is your coach's to set",
      );
    }
    return writeLevel(ctx, {
      progression: at.progression,
      position: null,
      personId: input.personId ?? null,
      to: input.level,
      reason: "set",
    });
  },
});

export const programCopy = defineTool({
  description:
    "Start a program from another (decision 39): a working copy of it, with its layout and " +
    "set-up, that names the program it was copied from. With library, the copy is put in the " +
    "program library under its title. Returns the copy, never published: a person publishes it.",
  input: z.object({
    programId: id.describe("The program to start from"),
    title: z.string().trim().min(1).max(200).optional().describe("Left out: the same title"),
    library: z.boolean().default(false).describe("Put the copy in the program library"),
  }),
  output: z.object({ programId: z.string(), title: z.string(), copiedFrom: z.string() }),
  risk: "write",
  async handler(input, ctx) {
    const source = await ctx.ops.call<RecordShape>("record.get", {
      object: PROGRAM,
      id: input.programId,
    });
    const v = source.values;
    const title = input.title ?? text(v.title) ?? "Program";
    const made = await ctx.ops.call<RecordShape>("record.create", {
      object: PROGRAM,
      values: {
        title,
        kind: v.kind,
        theme: v.theme ?? null,
        guidance: v.guidance ?? null,
        layout: v.layout,
        ...(v.sessionsPerWeek != null ? { sessionsPerWeek: v.sessionsPerWeek } : {}),
        ...(v.where != null ? { where: v.where } : {}),
        ...(v.startLevel != null ? { startLevel: v.startLevel } : {}),
        copiedFrom: input.programId,
        library: input.library,
      },
    });
    return { programId: made.id, title, copiedFrom: input.programId };
  },
});
