// The Programs tools. They become operations x.programs.<tool>, run in the sandbox, and reach
// the host only through ctx.ops. None of them holds a rule: what a layout may hold, who may read
// a session or write a log, which moves a session may make and that a move is made once are all
// the host's (the document schema, the customer and signed-in scopes, `states` and `from`). A
// tool composes those, and works out what is asked of it (a session's dates, a set's target from
// its plan, bests over a person's sets).
//
// Called by a customer, a tool runs as that customer (ADR 0414): its calls are my.* and see only
// what the seam shows them. Called by staff, it uses record.* and names the person.
import {
  defineTool,
  type ExtensionContext,
  OpsCallError,
  redactDocument,
  z,
} from "@composable-os/sdk";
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
  type Block,
  classProblems,
  datedByDay,
  type Ladder,
  type LadderLevel,
  type Layout,
  ladderExercises,
  ladderLevel,
  ladderMode,
  MAX_SESSIONS_PER_WEEK,
  MAX_WEEKS,
  type Prescription,
  type ProgressionFacts,
  type ProgressionItem,
  type ProgressionShape,
  phaseRunOf,
  prescriptions,
  progressionsIn,
  resolveProgressions,
  SESSION_PLAN_SCHEMA,
  type Session,
  type SetTarget,
  setReps,
  setSeconds,
  type WarmupContent,
  type Week,
  weeksAsRun,
} from "./layout.ts";
import {
  alreadyIn,
  exercisesOf,
  LIBRARY_KINDS,
  type LibraryContent,
  type LibraryShape,
  lettered,
  MAX_LIBRARY_BLOCKS,
  matchRank,
  nameTaken,
  sameWritten,
  withoutMark,
} from "./library.ts";
import { onlineStart, type PersonDates, type StartSettings, startSettingsOf } from "./online.ts";
import { dataOf, layoutOf, PROGRAM_DATA, type ProgramData } from "./program-data.ts";
import { exerciseCount, percentKg, plateStepOf, RESULT_MEASURES } from "./results.ts";
import {
  currentOf,
  dateInZone,
  mondayOf,
  numberedLayout,
  overlapsOf,
  runsOn,
  type SeriesShape,
  seriesNumbers,
  seriesRuns,
  sessionLabel,
  sessionNumberOf,
  timeInZone,
  turnNumbers,
  turnNumbersOf,
  turnNumbersText,
  WEEKDAYS,
  weekOfProgram,
  weeksInTurn,
} from "./timetable.ts";
import { BODY_AREAS, defaultMeasure, TRAINING_TYPES } from "./training.ts";

const EXERCISE = "programs.exercise";
/**
 * The gym's bank: never a member's own exercise (stage 143), which their coach may read but nobody
 * builds a program from, counts or changes.
 */
export const BANK_ONLY: Filter = { field: "source", op: "is_null" };
const PROGRAM = "programs.program";
const ASSIGNMENT = "programs.assignment";
const SESSION = "programs.session";
const LOG = "programs.log";
const SERIES = "bookings.series";
const CLASS = "bookings.class";
const WARMUP = "programs.warmup";
const PHASE = "programs.phase";
const LIBRARY = "programs.libraryitem";
/** Programs' own field on Bookings' series: the session number it runs (stage 93 step 20). */
const SESSION_NUMBER = "programs.sessionNumber";
/**
 * The coach role's tools (ADR 0889): a client's training, read and logged for them. Any member of
 * staff calls them as before; the coach role holds them for the People it looks after only.
 */
export const COACH = "programs:coach";

/** Sessions written in one call: record.createMany's cap (ADR 0448). */
const SESSIONS_PER_BATCH = 50;
/** The most sets a history or progress reads (pages of 200). */
const SETS_READ_MAX = 2000;

export interface RecordShape {
  id: string;
  title?: string | null;
  values: Record<string, unknown>;
}
export interface ListShape {
  items: RecordShape[];
  nextCursor?: string | null;
}
export type Filter = Record<string, unknown>;

// Exported for the pack's other tool files (client-tools.ts, stage 101).
export const id = z.string().min(1).max(64);
export const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "A date: YYYY-MM-DD");
export const text = (value: unknown): string | null =>
  value === null || value === undefined ? null : String(value);
export const num = (value: unknown): number | null =>
  typeof value === "number" ? value : value == null ? null : Number(value);

export const isCustomer = (ctx: ExtensionContext) => ctx.caller?.kind === "customer";

/** A page of records: the caller's own (and shared) for a customer, any for staff. */
export function list(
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

export function get(ctx: ExtensionContext, object: string, recordId: string): Promise<RecordShape> {
  return ctx.ops.call<RecordShape>(isCustomer(ctx) ? "my.get" : "record.get", {
    object,
    id: recordId,
  });
}

/** Every page, up to `cap` records. */
export async function all(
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
export function personFilter(ctx: ExtensionContext, personId: string | undefined): Filter | null {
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

/**
 * Today in the gym's time zone: the organisation's (`settings.timezone`), as the host's own rules
 * read it, for every caller (staff, a coach's role, a member, a screen). What a class's queue
 * counts its weeks from: in Sydney a Monday morning is still Sunday in UTC, and a week taken for
 * last week's would rewrite sessions classes have just run. An organisation that never chose a
 * zone counts in UTC, as the host does.
 */
export async function gymToday(ctx: ExtensionContext): Promise<string> {
  return dateInZone(new Date(), await gymZone(ctx));
}

/** The gym's time zone (`settings.timezone`). */
export async function gymZone(ctx: ExtensionContext): Promise<string> {
  return (await ctx.ops.call<{ timezone: string }>("settings.timezone", {})).timezone;
}

/**
 * The weekly class a dated class (`bookings.class`) was made by, or null for a one-off or one
 * whose link the caller does not read (a member reads it of a class they booked). Refused when
 * the class is not of `classTypeId`.
 */
async function seriesOfClass(
  ctx: ExtensionContext,
  classId: string,
  classTypeId: string,
): Promise<string | null> {
  const found = await get(ctx, CLASS, classId);
  if (text(found.values.classType) !== classTypeId) {
    throw new OpsCallError("invalid_input", "That class is not of this class type", { classId });
  }
  return text(found.values.series);
}

/**
 * The weekly classes of a member's classes of a class type on `day` (the gym's): the classes
 * they booked, whose weekly class their booking lets them read (issue #909). A class they only
 * see on the timetable names none.
 */
async function memberSeriesOn(
  ctx: ExtensionContext,
  classTypeId: string,
  day: string,
): Promise<string[]> {
  const zone = await gymZone(ctx);
  const page = await list(ctx, CLASS, {
    filter: and(
      { field: "classType", op: "eq", value: classTypeId },
      { field: "startsAt", op: "gte", value: `${addDays(day, -1)}T00:00:00.000Z` },
      { field: "startsAt", op: "lt", value: `${addDays(day, 2)}T00:00:00.000Z` },
    ),
    sort: { field: "startsAt", direction: "asc" },
    limit: 100,
  });
  const ids = page.items
    .filter((c) => {
      const starts = text(c.values.startsAt);
      // A member reads a cancelled class too (stage 154), and it runs no session.
      return (
        text(c.values.state) !== "cancelled" &&
        starts !== null &&
        dateInZone(new Date(starts), zone) === day
      );
    })
    .map((c) => text(c.values.series))
    .filter((id): id is string => Boolean(id));
  return [...new Set(ids)];
}

/**
 * A member's weekly classes by id, each with the session number it runs: its identity and that
 * number are all a member reads of one (Bookings' signedIn, Programs' readWith). One they cannot
 * read (an ended weekly class) is left out.
 */
async function memberSeries(ctx: ExtensionContext, ids: readonly string[]): Promise<SeriesShape[]> {
  const found: SeriesShape[] = [];
  for (const id of ids) {
    try {
      const record = await get(ctx, SERIES, id);
      found.push({
        id: record.id,
        title: null,
        classType: null,
        weekdays: [],
        time: null,
        firstDate: null,
        lastDate: null,
        state: null,
        sessionNumber: num(record.values[SESSION_NUMBER]),
      });
    } catch (error) {
      if (error instanceof OpsCallError && error.code === "not_found") continue;
      throw error;
    }
  }
  return found;
}

/**
 * Refuses a class program's layout that holds a weekday or a load (ADRs 1290 and 1300, issue
 * #907), naming each: what `programSave` refuses, for the pack's other writes of one. The host
 * refuses them too, on every write (the layout's rules, ADR 1340); this says so before a tool's
 * first write, so a tool of several writes never leaves half its work done.
 */
function refuseClassFaults(layout: Layout, title: string | null): void {
  const problems = classProblems(layout);
  if (!problems.length) return;
  throw new OpsCallError(
    "invalid_input",
    `${title ?? "This program"} is a class program with ${problems.length === 1 ? "a weekday or a load" : "weekdays or loads"}: number its sessions and use % of best or RPE`,
    { problems: problems.map((p) => `${p.path}: ${p.message}`) },
  );
}

export const and = (...filters: (Filter | null | undefined)[]): Filter | undefined => {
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

// --- Class programs and the timetable (stage 93 step 20, ADR 1290) -------------------------------

/** A weekly class as the timetable functions read it. */
function seriesOf(record: RecordShape): SeriesShape {
  const v = record.values;
  return {
    id: record.id,
    title: text(v.title) ?? record.title ?? null,
    classType: text(v.classType),
    weekdays: Array.isArray(v.weekdays) ? v.weekdays.map(String) : [],
    time: text(v.time),
    firstDate: text(v.firstDate),
    lastDate: text(v.lastDate),
    state: text(v.state),
    sessionNumber: num(v[SESSION_NUMBER]),
  };
}

/** A class type's weekly classes (staff and screens only: a member does not read the timetable's lines). */
async function seriesFor(ctx: ExtensionContext, classTypeId: string): Promise<SeriesShape[]> {
  if (isCustomer(ctx)) return [];
  const page = await all(
    ctx,
    SERIES,
    { field: "classType", op: "eq", value: classTypeId },
    { field: "time", direction: "asc" },
    200,
  );
  return page.items.map(seriesOf);
}

/**
 * A class program's weeks as a class type's classes run them. "Next session every class" (ADR 1680)
 * deals its list of sessions across the class slots the timetable has that day; any other
 * program runs its weeks as written.
 */
async function classRun(
  ctx: ExtensionContext,
  values: Record<string, unknown>,
  classTypeId: string,
  /** The numbers a queue entry was dealt over when it was queued; none: the timetable's now. */
  kept?: string | null,
): Promise<{ run: Week[]; numbers: string | null }> {
  const layout = values.layout as Layout;
  if (values.inTurn !== true || values.sameSession === true)
    return { run: weeksAsRun(layout), numbers: null };
  const numbers = turnNumbersOf(kept) ?? turnNumbers(await seriesFor(ctx, classTypeId));
  return { run: weeksInTurn(layout, numbers), numbers: turnNumbersText(numbers) };
}

/** A class type's queue: its class programs that run by session number, newest start first. */
async function queueOf(ctx: ExtensionContext, classTypeId: string): Promise<RecordShape[]> {
  const page = await list(ctx, ASSIGNMENT, {
    filter: and(
      { field: "kind", op: "eq", value: "class" },
      { field: "classType", op: "eq", value: classTypeId },
      { field: "weekly", op: "eq", value: true },
    ),
    sort: { field: "startDate", direction: "desc" },
    limit: 100,
  });
  return page.items;
}

const queued = (r: RecordShape) => ({
  id: r.id,
  startDate: text(r.values.startDate) ?? "",
  endDate: text(r.values.endDate),
  state: text(r.values.state),
  record: r,
});

/** The saved warm-ups the sessions name, by id. */
export async function savedWarmups(
  ctx: ExtensionContext,
  sessions: readonly Session[],
): Promise<Map<string, WarmupContent>> {
  const ids = [...new Set(sessions.map((s) => s.warmup?.saved).filter((x): x is string => !!x))];
  if (!ids.length) return new Map();
  const page = await list(ctx, WARMUP, {
    filter: { field: "id", op: "in", value: ids },
    limit: 200,
  });
  return new Map(page.items.map((r) => [r.id, (r.values.content ?? {}) as WarmupContent]));
}

/** A session with its saved warm-up's words and exercises copied in, as a session made keeps them. */
export function withWarmup(session: Session, saved: ReadonlyMap<string, WarmupContent>): Session {
  const id = session.warmup?.saved;
  const content = id ? saved.get(id) : undefined;
  if (!id || !content) return session;
  return {
    ...session,
    warmup: {
      saved: id,
      ...(content.text ? { text: content.text } : {}),
      ...(content.exercises?.length ? { exercises: content.exercises } : {}),
    },
  };
}

// --- Assign --------------------------------------------------------------------------------------

export const assign = defineTool({
  description:
    "Give a published program to a person or to a class type from a start date: pins the " +
    "program's current published version and makes one session per session of its layout, " +
    "numbered 1, 2, 3 in order (week w's session on day d is dated start + 7(w-1) + (d-1)). " +
    "A class program numbered by session (no weekdays, ADR 1290) joins its class type's queue " +
    "from the start week (a Monday): each week's sessions are made once, numbered 1, 2, 3 in the " +
    "week, and each weekly class runs the number its timetable line names. No two programs of a " +
    "class type share a week: one that would is refused, unless cutShort ends the one running " +
    "the week before this starts. " +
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
      cutShort: z
        .boolean()
        .optional()
        .describe(
          "A class type's queue: end the program running then the week before this one starts",
        ),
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
    weekly: z
      .boolean()
      .describe("In the class type's queue, its classes running sessions by number"),
    shortened: z
      .object({ assignmentId: z.string(), endDate: z.string() })
      .nullable()
      .describe("The queued program cutShort ended early, and its new last day"),
    waiting: z
      .enum(["finish", "own", "gym"])
      .nullable()
      .optional()
      .describe(
        "An online program that starts from a date this person does not have yet (the other " +
          "program not finished, no date of that name kept for them): no sessions are made " +
          "until x.programs.onlineStartWaiting finds the date",
      ),
  }),
  // Many sessions in one call.
  risk: "bulk-write",
  // Staff, and a coach through the role (stage 79 step 12): their own clients only, the role's
  // limit on assignments (a new one must be about someone they look after).
  permission: "programs:assign",
  async handler(given, ctx) {
    // An online program's start is worked out below, from the day given.
    let input = given;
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
    const kind = input.personId ? "personal" : "class";
    // "Next session every class" (ADR 1680): a class type's weeks are dealt from the list of sessions.
    const turn =
      kind === "class" &&
      !datedByDay(layout) &&
      version.values.inTurn === true &&
      version.values.sameSession !== true;
    const dealt = turn ? await classRun(ctx, version.values, input.classTypeId as string) : null;
    const runWeeks = dealt?.run ?? weeksAsRun(layout);
    const weeks = turn ? Math.max(1, runWeeks.length) : layout.weeks.length;
    let endDate = addDays(input.startDate, weeks * 7 - 1);
    // A class program numbered by session joins its class type's queue (ADR 1290); one written
    // with weekdays (a version from before the move) is still dated by them.
    const weekly = kind === "class" && !datedByDay(layout);
    // An online program (stage 93 step 19): one person's, done in order from the day they join.
    const online = text(version.values.kind) === "course";
    // "Same session every day" (stage 100): a week of the queue has session 1 only.
    const same = weekly && version.values.sameSession === true;
    if (online && !input.personId) {
      throw new OpsCallError(
        "invalid_input",
        "An online program is given to a person, from the day they join, never to a class type",
      );
    }
    if (weekly && mondayOf(input.startDate) !== input.startDate) {
      throw new OpsCallError(
        "invalid_input",
        "A class program starts on a Monday, the first day of its first week",
        { startDate: input.startDate, monday: mondayOf(input.startDate) },
      );
    }
    const perWeek =
      num(version.values.sessionsPerWeek) ??
      Math.max(1, Math.min(7, layout.weeks[0]?.sessions.length ?? 1));
    const startLevel = online ? (text(version.values.startLevel) ?? "pick") : null;
    if (startLevel === "test") {
      throw new OpsCallError("invalid_input", TEST_START_PROBLEM.message);
    }
    // An online program starts when it says (stage 101, ADR 1360): the day they get it (the date
    // given), one date for everyone, or so long before or after a date of theirs. Someone who
    // joins part-way begins at the week everyone is on (`fromWeek`).
    let fromWeek = 1;
    if (online) {
      const settings = startSettingsOf(program.values);
      const start =
        settings.starts === "join"
          ? { startDate: input.startDate, fromWeek: 1 }
          : onlineStart(
              settings,
              await personDates(ctx, input.personId as string, input.startDate, settings),
              runWeeks.length,
            );
      if ("waiting" in start) {
        // Given again while they wait: the entry that waits already is the answer, not a second.
        const waits = await ctx.ops.call<ListShape>("record.list", {
          object: ASSIGNMENT,
          filter: {
            and: [
              { field: "program", op: "eq", value: input.programId },
              { field: "person", op: "eq", value: input.personId as string },
              { field: "state", op: "in", value: ["waiting", "starting"] },
            ],
          },
          limit: 1,
        });
        if (waits.items[0]) {
          return {
            assignmentId: waits.items[0].id,
            programVersion: num(waits.items[0].values.programVersion) ?? version.version,
            sessions: 0,
            startDate: text(waits.items[0].values.startDate) ?? input.startDate,
            endDate: text(waits.items[0].values.startDate) ?? input.startDate,
            weekly: false,
            shortened: null,
            waiting: start.waiting,
          };
        }
        const held = await ctx.ops.call<RecordShape>("record.create", {
          object: ASSIGNMENT,
          values: {
            title: text(version.values.title) ?? program.title ?? "Program",
            program: input.programId,
            programVersion: version.version,
            kind,
            person: input.personId,
            startDate: input.startDate,
            numbered: true,
            startLevel,
            // What it waits for, so the person can be told (and set a date of their own).
            waitingOn: start.waiting,
            waitingName:
              start.waiting === "own"
                ? (settings.rule?.own ?? null)
                : start.waiting === "finish" && settings.rule?.program
                  ? await titleOf(ctx, settings.rule.program)
                  : null,
          },
        });
        await ctx.ops.call("record.update", {
          object: ASSIGNMENT,
          id: held.id,
          from: "generating",
          values: { state: "waiting" },
        });
        return {
          assignmentId: held.id,
          programVersion: version.version,
          sessions: 0,
          startDate: input.startDate,
          endDate: input.startDate,
          weekly: false,
          shortened: null,
          waiting: start.waiting,
        };
      }
      input = { ...input, startDate: start.startDate };
      fromWeek = start.fromWeek;
      const total = runWeeks.reduce((n, w) => n + w.sessions.length, 0);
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
          { field: "state", op: "in", value: ["generating", "active"] },
        ],
      },
      limit: 1,
    });
    // The same program, person, start and version given already: that one is the answer. Two
    // calls at about the same moment (a date kept, the automation that follows it, the last two
    // sessions marked together) give it once.
    const givenAlready = (record: RecordShape) => ({
      assignmentId: record.id,
      programVersion: version.version,
      sessions: num(record.values.sessionCount) ?? 0,
      startDate: input.startDate,
      endDate: text(record.values.endDate) ?? endDate,
      weekly,
      shortened: null,
    });
    if (earlier.items[0] && text(earlier.items[0].values.state) === "active") {
      return givenAlready(earlier.items[0]);
    }
    // The class type's queue: no two programs share a week (decision 43).
    let shortened: { assignmentId: string; endDate: string } | null = null;
    if (weekly && !earlier.items[0]) {
      const queue = (await queueOf(ctx, input.classTypeId as string)).map(queued);
      const clashes = overlapsOf(queue, input.startDate, endDate);
      const later = clashes.find((q) => q.startDate >= input.startDate);
      const running = clashes.find((q) => q.startDate < input.startDate);
      const clash = later ?? (input.cutShort ? null : running);
      if (clash) {
        const title = text(clash.record.values.title);
        throw new OpsCallError(
          "invalid_input",
          clash === later
            ? `${title ?? "Another program"} is queued from ${clash.startDate}: two programs of a class type never share a week`
            : `${title ?? "Another program"} runs until ${clash.endDate ?? "it ends"}: two programs of a class type never share a week. Start after it, or end it the week before (cutShort)`,
          {
            assignmentId: clash.id,
            title,
            startDate: clash.startDate,
            endDate: clash.endDate,
          },
        );
      }
      if (running) {
        shortened = { assignmentId: running.id, endDate: addDays(input.startDate, -1) };
        await ctx.ops.call("record.update", {
          object: ASSIGNMENT,
          id: running.id,
          values: { endDate: shortened.endDate },
        });
      }
    }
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
            ...(weekly ? { weekly: true } : {}),
            ...(same ? { sameSession: true } : {}),
            ...(turn ? { inTurn: true, turnNumbers: dealt?.numbers ?? null } : {}),
            ...(ctx.caller?.kind === "staff"
              ? { assignedBy: ctx.caller.userId, assignedByName: ctx.caller.name }
              : {}),
          },
        })
      ).id;
    // Made at the same moment by another call (neither saw the other's when it looked): the one
    // with the lower id goes on, and this one is cancelled before it has a session.
    if (!earlier.items[0] && input.personId) {
      const twins = await ctx.ops.call<ListShape>("record.list", {
        object: ASSIGNMENT,
        filter: {
          and: [
            { field: "program", op: "eq", value: input.programId },
            { field: "person", op: "eq", value: input.personId },
            { field: "startDate", op: "eq", value: input.startDate },
            { field: "programVersion", op: "eq", value: version.version },
            { field: "state", op: "in", value: ["generating", "active"] },
          ],
        },
        limit: 10,
      });
      const first = twins.items.reduce<RecordShape | null>(
        (lowest, t) => (!lowest || t.id < lowest.id ? t : lowest),
        null,
      );
      if (first && first.id !== assignmentId) {
        await ctx.ops.call("record.update", {
          object: ASSIGNMENT,
          id: assignmentId,
          from: "generating",
          values: { state: "cancelled" },
        });
        return givenAlready(first);
      }
    }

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
    const saved = await savedWarmups(
      ctx,
      runWeeks.flatMap((w) => w.sessions),
    );
    const wanted: Record<string, unknown>[] = [];
    let number = 0;
    runWeeks.forEach((week, w) => {
      const inWeek = same ? Math.min(1, week.sessions.length) : week.sessions.length;
      week.sessions.slice(0, inWeek).forEach((written, position) => {
        number += 1;
        const key = `${assignmentId}:${w + 1}:${position}`;
        if (made.has(key)) return;
        // Joined part-way (an online program on one date): the weeks gone by are not theirs.
        if (w + 1 < fromWeek) return;
        const session = withWarmup(written, saved);
        // A queued class program's session: dated by its week's Monday, run on any day of it.
        const dated = weekly
          ? addDays(input.startDate, w * 7)
          : online
            ? // Online: a suggested day, the sessions spread evenly over each week from the start.
              addDays(input.startDate, Math.floor(((number - 1) * 7) / perWeek))
            : addDays(
                input.startDate,
                w * 7 + (session.day ?? Math.floor((position * 7) / inWeek) + 1) - 1,
              );
        wanted.push({
          name: weekly
            ? sessionLabel({
                classTypeName: forWhom,
                number: position + 1,
                name: session.name,
                sessionsInWeek: inWeek,
              })
            : (session.name ?? `Session ${number}`),
          assignment: assignmentId,
          program: input.programId,
          programVersion: version.version,
          kind,
          [who.field]: who.value,
          date: dated,
          week: w + 1,
          number: weekly ? position + 1 : number,
          ...(weekly ? { weekly: true } : {}),
          ...(session.day ? { day: session.day } : {}),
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
      weekly,
      shortened,
    };
  },
});

/** The dates of a person an online program's start may count from (stage 101). */
export async function personDates(
  ctx: ExtensionContext,
  personId: string,
  today: string,
  settings: StartSettings,
): Promise<PersonDates> {
  const rule = settings.rule;
  const dates: PersonDates = { today };
  if (!rule) return dates;
  if (rule.from === "gym") {
    const person = await ctx.ops.call<{ createdAt?: string | null }>("person.get", {
      id: personId,
    });
    dates.joined = person.createdAt
      ? dateInZone(new Date(person.createdAt), await gymZone(ctx))
      : null;
  }
  if (rule.from === "own" && rule.own) {
    const kept = await list(ctx, "programs.keydate", {
      filter: and(
        { field: "person", op: "eq", value: personId },
        { field: "name", op: "eq", value: rule.own },
      ) as Filter,
      limit: 1,
    });
    dates.own = text(kept.items[0]?.values.date);
  }
  if (rule.from === "finish" && rule.program) {
    // Finished: an assignment of it with no session left to do, on the day the last was marked.
    const theirs = await list(ctx, ASSIGNMENT, {
      filter: and(
        { field: "person", op: "eq", value: personId },
        { field: "program", op: "eq", value: rule.program },
        { field: "state", op: "in", value: ["active", "ended"] },
      ) as Filter,
      sort: { field: "startDate", direction: "desc" },
      limit: 5,
    });
    const zone = await gymZone(ctx);
    for (const assignment of theirs.items) {
      const sessions = await all(
        ctx,
        SESSION,
        { field: "assignment", op: "eq", value: assignment.id },
        { field: "date", direction: "asc" },
        2_000,
      );
      if (!sessions.items.length) continue;
      if (sessions.items.some((s) => (text(s.values.state) ?? "planned") === "planned")) continue;
      const marked = sessions.items
        .map((s) => text(s.values.completedAt))
        .filter((at): at is string => Boolean(at))
        .sort()
        .at(-1);
      dates.finished = marked ? dateInZone(new Date(marked), zone) : today;
      break;
    }
  }
  return dates;
}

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
  loads: z
    .array(z.object({ percent: z.number(), kg: z.number() }))
    .optional()
    .describe(
      "Each percentage the session's sets name, in kilograms of the person's best one-rep max " +
        "before it, to the nearest weight the gym's plates make; left out with no best to work from",
    ),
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
    metres: z.number().nullable().optional().describe("A set of a workout of their own"),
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
    .describe(
      "Session 1, 2, 3 of its assignment, in order (stage 93 step 19); of its week when weekly",
    ),
  weekly: z
    .boolean()
    .optional()
    .describe(
      "A queued class program's session (stage 93 step 20): run on any day of its week; its sets are logged with the class's date",
    ),
  day: z.number().nullable(),
  kind: z.string().nullable(),
  classType: z.string().nullable(),
  assignment: z.string().nullable(),
  programVersion: z.number().nullable(),
  programTitle: z.string().nullable(),
  classTypeName: z.string().nullable(),
  focus: z.string().nullable(),
  state: z.string().nullable(),
  own: z.boolean().optional().describe("The person's own workout: no program and no coach set it"),
  ownKey: z.string().nullable().optional(),
  plan: z
    .record(z.string(), z.unknown())
    .nullable()
    .describe("The session of the layout: blocks, items, levels and typed sets"),
});
type SessionOut = z.infer<typeof sessionOut>;

export function sessionOf(record: RecordShape): SessionOut {
  const v = record.values;
  return {
    id: record.id,
    name: text(v.name),
    date: text(v.date),
    week: num(v.week),
    number: num(v.number),
    weekly: v.weekly === true,
    day: num(v.day),
    kind: text(v.kind),
    classType: text(v.classType),
    assignment: text(v.assignment),
    programVersion: num(v.programVersion),
    programTitle: text(v.programTitle),
    classTypeName: text(v.classTypeName),
    focus: text(v.focus),
    state: text(v.state),
    ...(v.source === "own" ? { own: true, ownKey: text(v.ownKey) } : {}),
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
    actual: {
      reps: num(v.actualReps),
      seconds: num(v.actualSeconds),
      load: num(v.actualLoad),
      ...(num(v.actualDistance) !== null ? { metres: num(v.actualDistance) } : {}),
    },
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
  const percents = percentsIn(plan);
  const loads =
    person === false
      ? new Map<string, PercentLoads>()
      : await percentLoads(ctx, person, percents, session);
  return ids.map((exerciseId) => {
    const found = bank.items.find((e) => e.id === exerciseId);
    const kilos = loads.get(exerciseId);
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
      ...(kilos ? { loads: kilos } : {}),
    };
  });
}

type PercentLoads = { percent: number; kg: number }[];

/** The percentages of a best a session's sets name, by exercise. */
function percentsIn(plan: Session): Map<string, number[]> {
  const out = new Map<string, number[]>();
  const written = [
    ...(plan.warmup?.exercises ?? []),
    ...prescriptions(plan).map((p) => p.prescription),
  ];
  for (const { exercise, sets } of written) {
    const named = sets.flatMap((set) => ("percent" in set && set.percent ? [set.percent] : []));
    if (named.length) out.set(exercise, [...new Set([...(out.get(exercise) ?? []), ...named])]);
  }
  return out;
}

/**
 * Percentages of a person's best in kilograms, by exercise: of their best one-rep max of the last
 * three months (`oneRepMaxOf`), or of any time when they logged none since, so an old best never
 * sets too heavy a weight while there is a newer one. Rounded to the weight the gym's plates make
 * (`plateStep`). The one answer the coach's builder and the person's session both show. `before`
 * leaves out that session's own sets and any after it, so its weights hold still while it is done.
 */
async function percentLoads(
  ctx: ExtensionContext,
  person: Filter | null,
  percents: ReadonlyMap<string, readonly number[]>,
  before?: { id: string; date: string | null },
): Promise<Map<string, PercentLoads>> {
  const out = new Map<string, PercentLoads>();
  if (!percents.size) return out;
  const [sets, settings] = await Promise.all([
    all(
      ctx,
      LOG,
      and(
        { field: "exercise", op: "in", value: [...percents.keys()] },
        { field: "actualLoad", op: "gt", value: 0 },
        // Past twelve reps a set says nothing of a one-rep max.
        { field: "actualReps", op: "gte", value: 1 },
        { field: "actualReps", op: "lte", value: 12 },
        before ? { field: "session", op: "neq", value: before.id } : null,
        before?.date ? { field: "date", op: "lte", value: before.date } : null,
        person,
      ),
      // Heaviest first, so what a very long history cuts is its light sets.
      { field: "actualLoad", direction: "desc" },
      SETS_READ_MAX,
    ),
    ctx.ops.call<{ values: Record<string, unknown> }>("extensionSettings.mine", {}),
  ]);
  const from = addDays(before?.date ?? (await gymToday(ctx)), -STANDING_DAYS);
  const lately = new Map<string, number>();
  const ever = new Map<string, number>();
  for (const { values } of sets.items) {
    const exercise = text(values.exercise);
    const max = oneRepMaxOf(num(values.actualLoad) ?? 0, num(values.actualReps) ?? 0);
    if (!exercise || max === null) continue;
    ever.set(exercise, Math.max(max, ever.get(exercise) ?? 0));
    if ((text(values.date) ?? "") >= from) {
      lately.set(exercise, Math.max(max, lately.get(exercise) ?? 0));
    }
  }
  const step = plateStepOf(settings.values.plateStep);
  for (const [exercise, named] of percents) {
    const max = lately.get(exercise) ?? ever.get(exercise);
    if (max === undefined) continue;
    out.set(
      exercise,
      named.map((percent) => ({ percent, kg: percentKg(max, percent, step) })),
    );
  }
  return out;
}

const personInput = id.optional().describe("Staff: the person. A member is always themselves.");

/**
 * A person's sessions of a day, with their online programs' (stage 93 step 19, decisions 33 and
 * 38): an online program's sessions are done in order on any day, so its session for today is the
 * next one not yet done, with any marked done that day, never one by its suggested date.
 */
/** A program's title, or null when it is gone. */
async function titleOf(ctx: ExtensionContext, programId: string): Promise<string | null> {
  try {
    const program = await ctx.ops.call<RecordShape>("record.get", {
      object: PROGRAM,
      id: programId,
    });
    return text(program.values.title) ?? program.title ?? null;
  } catch (error) {
    if (error instanceof OpsCallError && error.code === "not_found") return null;
    throw error;
  }
}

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
      // One that starts on a later day is not today's yet (stage 101).
      { field: "startDate", op: "lte", value: day },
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
    "A person's own sessions on a date (default today, the gym's day); for " +
    "an online program, done in order on any day, its next session not yet done and any done " +
    "that day. A workout of their own is not here (ownTraining). Each with its plan (blocks, items, levels and typed targets), the bank exercises it uses " +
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
    const day = input.date ?? (await gymToday(ctx));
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
    // A workout of the member's own is not one a coach set: `ownTraining` has those.
    const set = page.items.filter((r) => r.values.source !== "own");
    for (const record of await withNumbered(ctx, set, person, day)) {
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
  input: z.object({
    sessionId: id,
    personId: personInput,
    date: date
      .optional()
      .describe("A queued class session (weekly): the class's date, whose sets are read"),
  }),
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
    const read = sessionOf(record);
    const on = read.weekly && input.date ? classDateOf(read, input.date, input.date) : null;
    const session = await resolvedSession(ctx, on ? { ...read, date: on } : read, person);
    const logged = await all(
      ctx,
      LOG,
      and(
        { field: "session", op: "eq", value: input.sessionId },
        on ? { field: "date", op: "eq", value: on } : null,
        person || null,
      ),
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
export function sessionPerson(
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

const classSessionOut = sessionOut.extend({
  exercises: z.array(exerciseOut),
  label: z
    .string()
    .describe("How a person reads it: Handstands 1 · Press day, or Bodyweight for one a week"),
  series: z
    .array(z.string())
    .describe(
      "The weekly classes (bookings.series) that run it that day; empty when not known (a member, or a session dated by weekday)",
    ),
});

/** A class type's name, for the words a person reads. */
async function classTypeName(ctx: ExtensionContext, classTypeId: string): Promise<string | null> {
  try {
    return text((await get(ctx, "bookings.classtype", classTypeId)).title);
  } catch (error) {
    if (error instanceof OpsCallError && error.code === "not_found") return null;
    throw error;
  }
}

/**
 * The sessions a class type's classes run on a date, from its queue (stage 93 step 20): the week
 * of the current program the date is in, and of it the numbers the weekly classes running that day
 * name (one weekly class, when `seriesId` or `classId` is given). For a member, who reads a weekly
 * class's identity and session number alone, the sessions of the classes they booked that day
 * (issue #909). Null when no queued program runs that day.
 */
async function queuedOn(
  ctx: ExtensionContext,
  classTypeId: string,
  day: string,
  pick: { seriesId?: string | undefined; classId?: string | undefined } = {},
): Promise<{
  assignment: RecordShape;
  week: number;
  sessions: { record: RecordShape; series: string[] }[];
  missing: { seriesId: string; title: string | null; number: number }[];
  inWeek: number;
} | null> {
  // The weekly class asked for: named, or the one that made the dated class named (a class of
  // another class type is refused whether or not a program runs).
  const fromClass = pick.classId ? await seriesOfClass(ctx, pick.classId, classTypeId) : null;
  const wanted = pick.seriesId ?? fromClass ?? undefined;
  const current = currentOf((await queueOf(ctx, classTypeId)).map(queued), day);
  if (!current) return null;
  const week = weekOfProgram(current.startDate, day) as number;
  const page = await list(ctx, SESSION, {
    filter: and(
      { field: "assignment", op: "eq", value: current.id },
      { field: "week", op: "eq", value: week },
    ),
    sort: { field: "number", direction: "asc" },
    limit: 20,
  });
  const inWeek = page.items.length;
  let series: SeriesShape[];
  if (isCustomer(ctx)) {
    // A member reads a weekly class's identity and session number alone (issue #909): the ones
    // named, or those of the classes they booked that day. None named or booked answers none.
    const ids = wanted ? [wanted] : pick.classId ? [] : await memberSeriesOn(ctx, classTypeId, day);
    series = await memberSeries(ctx, ids);
  } else {
    series = (await seriesFor(ctx, classTypeId)).filter((s) =>
      wanted ? s.id === wanted : runsOn(s, day),
    );
    if (wanted && !series.length) {
      throw new OpsCallError("not_found", "This class type has no such weekly class", {
        seriesId: wanted,
      });
    }
  }
  const runs = seriesRuns(series, inWeek, current.record.values.sameSession === true);
  const sessions = page.items
    .map((record) => {
      const n = num(record.values.number) ?? 0;
      return {
        record,
        series: runs.filter((r) => r.runs && r.number === n).map((r) => r.series.id),
      };
    })
    .filter((s) => s.series.length > 0);
  return {
    assignment: current.record,
    week,
    sessions,
    missing: runs
      .filter((r) => !r.runs)
      .map((r) => ({ seriesId: r.series.id, title: r.series.title, number: r.number })),
    inWeek,
  };
}

export const classToday = defineTool({
  description:
    "A class type's sessions on a date (default today, the gym's day), with their plans: every level of " +
    "every item, typed targets, and the bank exercises. What a coach runs a class from and a " +
    "member reads before it. A class program in the class type's queue (stage 93 step 20) " +
    "answers from the week of the program running that day: the session each weekly class " +
    "running that day names (seriesId or classId: that one class's), with the classes whose " +
    "number the week lacks in `missing`. A member gets the session of each class they booked " +
    "that day (or of the class or weekly class named), read from its weekly class's session " +
    "number, and none for a class they did not book. Each session's `date` is the date asked. " +
    "Notes for coaches only are left out for members. Read-only.",
  input: z.object({
    classTypeId: id,
    date: date.optional(),
    seriesId: id.optional().describe("One weekly class (bookings.series): the session it runs"),
    classId: id
      .optional()
      .describe("One dated class (bookings.class): the session its weekly class runs that day"),
  }),
  output: z.object({
    date: z.string(),
    sessions: z.array(classSessionOut),
    missing: z
      .array(z.object({ seriesId: z.string(), title: z.string().nullable(), number: z.number() }))
      .describe(
        "Weekly classes that day whose session number the week does not have: they run none",
      ),
  }),
  risk: "read",
  audiences: ["staff", "customer"],
  async handler(input, ctx) {
    const day = input.date ?? (await gymToday(ctx));
    // A member's own last numbers and levels on a class's exercises are theirs; a coach's call
    // is about no one, so a progression item shows every level it covers.
    const person = isCustomer(ctx) ? null : false;
    const queuedToday = await queuedOn(ctx, input.classTypeId, day, {
      seriesId: input.seriesId,
      classId: input.classId,
    });
    if (queuedToday) {
      const typeName = await classTypeName(ctx, input.classTypeId);
      const sessions = [];
      for (const { record, series } of queuedToday.sessions) {
        const session = await resolvedSession(ctx, { ...sessionOf(record), date: day }, person);
        const plan = session.plan as Session | null;
        sessions.push({
          ...session,
          exercises: await exercisesFor(ctx, session, person),
          label: sessionLabel({
            classTypeName: typeName ?? session.classTypeName,
            number: session.number ?? 1,
            name: plan?.name,
            sessionsInWeek: queuedToday.inWeek,
          }),
          series,
        });
      }
      return { date: day, sessions, missing: queuedToday.missing };
    }
    // A class program dated by weekday (a version from before the move): its dated sessions.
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
      if (record.values.weekly === true) continue;
      const session = await resolvedSession(ctx, sessionOf(record), person);
      sessions.push({
        ...session,
        exercises: await exercisesFor(ctx, session, person),
        label: session.name ?? session.classTypeName ?? "",
        series: [],
      });
    }
    return { date: day, sessions, missing: [] };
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
const setKeyOf = (
  sessionId: string,
  item: string,
  exercise: string,
  setNumber: number,
  // A queued class session runs on several days of its week: each day's class is its own set.
  on?: string,
) => `${sessionId}${on ? `@${on}` : ""}/${item}/${exercise}/${setNumber}`;

/**
 * The date a set on a session is logged with: its own date; for a queued class session, the
 * class's date (given, else today), which must be in the session's week.
 */
export function classDateOf(
  session: SessionOut,
  given: string | undefined,
  today: string,
): string | null {
  if (!session.weekly) return session.date;
  const on = given ?? today;
  const from = session.date ?? on;
  if (on < from || on > addDays(from, 6)) {
    throw new OpsCallError(
      "invalid_input",
      `This session runs in the week of ${from}: give the class's date in that week`,
      { from, to: addDays(from, 6) },
    );
  }
  return on;
}

/** The live rows of one set: the caller's own for a member, the named person's for staff. */
async function setRows(
  ctx: ExtensionContext,
  set: { sessionId: string; item: string; exercise: string; setNumber: number; on?: string },
  person: string | null,
): Promise<RecordShape[]> {
  const page = await list(ctx, LOG, {
    filter: and(
      { field: "session", op: "eq", value: set.sessionId },
      set.on ? { field: "date", op: "eq", value: set.on } : null,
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
    level: z.number().int().min(1).max(12).optional(),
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
    date: date
      .optional()
      .describe(
        "A queued class session (weekly): the class's date, in the session's week (default today)",
      ),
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
    const on = classDateOf(
      session,
      input.date,
      input.date ?? (session.weekly ? await gymToday(ctx) : ""),
    );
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
      date: on,
      targetReps: target ? setReps(target) : null,
      targetSeconds: target ? setSeconds(target) : null,
      targetLoad: target?.load ?? null,
      actualReps: input.actual.reps ?? null,
      actualSeconds: input.actual.seconds ?? null,
      actualLoad: input.actual.load ?? null,
      rpe: input.rpe ?? null,
      note: input.note ?? null,
      recordedAs: isCustomer(ctx) ? "self" : "staff",
      setKey: setKeyOf(
        input.sessionId,
        input.item,
        prescription.exercise,
        input.setNumber,
        session.weekly ? (on ?? undefined) : undefined,
      ),
    };
    const set = {
      sessionId: input.sessionId,
      item: input.item,
      exercise: prescription.exercise,
      setNumber: input.setNumber,
      ...(session.weekly && on ? { on } : {}),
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
    "row goes to the Trash, where staff can restore it. A queued class session runs on several " +
    "days of its week, each day's class its own set: only one day's is taken back (the date " +
    "given, else the latest day the set was logged), and another day's is kept. For staff the " +
    "Trash is an " +
    "extension's delete, so the org's approval policy may hold it for a person: `waiting` " +
    "counts those. Returns how many rows were taken back.",
  input: z.object({
    sessionId: id,
    item: z.string().min(1).max(6),
    exerciseId: id,
    setNumber: z.number().int().min(1).max(30),
    personId: personInput,
    date: date
      .optional()
      .describe(
        "A queued class session (weekly): the class's date; left out, the latest day it was logged",
      ),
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
    const found = await setRows(
      ctx,
      {
        sessionId: input.sessionId,
        item: input.item,
        exercise: input.exerciseId,
        setNumber: input.setNumber,
      },
      person,
    );
    // A queued class session's set is one day's class's (as `logAdd` keys it), never every day's:
    // the day given, else the latest day it was logged.
    const days = found.map((r) => text(r.values.date) ?? "").sort();
    const on = record.values.weekly === true ? (input.date ?? days.at(-1)) : undefined;
    const rows = on === undefined ? found : found.filter((r) => text(r.values.date) === on);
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
  metres: z.number().nullable().optional().describe("Furthest in one set, when one had a distance"),
});

/** Bests over sets: the heaviest, the most reps, the longest. */
function bestOf(sets: RecordShape[]): z.infer<typeof best> {
  const max = (field: string) => {
    const values = sets.map((s) => num(s.values[field])).filter((n): n is number => n !== null);
    return values.length ? Math.max(...values) : null;
  };
  const metres = max("actualDistance");
  return {
    load: max("actualLoad"),
    reps: max("actualReps"),
    seconds: max("actualSeconds"),
    ...(metres !== null ? { metres } : {}),
  };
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

/**
 * Every bank exercise a layout names, wherever it is (a warm-up, an item, a level). With
 * `ladders`, a progression item names the exercises of the levels it covers.
 */
function exercisesNamed(
  layout: unknown,
  ladders?: ReadonlyMap<string, Ladder["levels"]>,
  into = new Set<string>(),
): Set<string> {
  if (Array.isArray(layout)) for (const v of layout) exercisesNamed(v, ladders, into);
  else if (layout && typeof layout === "object") {
    const item = layout as Partial<ProgressionItem>;
    if (ladders && item.kind === "progression") {
      const covered = (ladders.get(item.progression ?? "") ?? []).slice(
        (item.from ?? 1) - 1,
        item.to,
      );
      for (const e of covered.flatMap(ladderExercises)) into.add(e);
      return into;
    }
    for (const [k, v] of Object.entries(layout)) {
      if (k === "exercise" && typeof v === "string") into.add(v);
      else exercisesNamed(v, ladders, into);
    }
  }
  return into;
}

export const bankUsage = defineTool({
  description:
    "How many programs use each bank exercise: the working copy of every program this person " +
    "may read, counted once a program however often it names the exercise, on its own or in a " +
    "level it covers of a progression. Give exerciseIds for " +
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
    const named = programs.items.flatMap((p) =>
      ((p.values.layout as Layout | null)?.weeks ?? []).flatMap((w) =>
        w.sessions.flatMap(progressionsIn),
      ),
    );
    const ladders = new Map(
      named.length
        ? (
            await all(ctx, PROGRESSION, undefined, { field: "name", direction: "asc" }, 2000)
          ).items.map((r) => [r.id, ladderOf(r)])
        : [],
    );
    const counts = new Map<string, number>();
    for (const p of programs.items)
      for (const e of exercisesNamed(p.values.layout, ladders))
        counts.set(e, (counts.get(e) ?? 0) + 1);
    const ids = input.exerciseIds ?? [...counts.keys()].sort();
    return {
      usage: ids.map((exerciseId) => ({ exerciseId, programs: counts.get(exerciseId) ?? 0 })),
      capped: programs.capped,
    };
  },
});

/**
 * What a person has trained, counted from their logged sets: a session is one session on one day
 * (a weekly class is a new one each week), and a week runs Monday to Sunday. The weeks in a row
 * end at this week, or at last week while this week has nothing logged yet. A set's date is the
 * one `logAdd` gave it: a planned session's own date, so one done late counts in its planned week.
 */
export function tallyOf(
  sets: { session: string | null; date: string | null }[],
  today: string,
): { thisWeek: number; weeksInARow: number; sessions: number } {
  const thisMonday = mondayOf(today);
  const seen = new Set<string>();
  const weeks = new Set<string>();
  let thisWeek = 0;
  for (const set of sets) {
    if (!set.date) continue;
    const key = `${set.session ?? ""}|${set.date}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const monday = mondayOf(set.date);
    weeks.add(monday);
    if (monday === thisMonday) thisWeek += 1;
  }
  let week = weeks.has(thisMonday) ? thisMonday : addDays(thisMonday, -7);
  let weeksInARow = 0;
  while (weeks.has(week)) {
    weeksInARow += 1;
    week = addDays(week, -7);
  }
  return { thisWeek, weeksInARow, sessions: seen.size };
}

export const progress = defineTool({
  description:
    "A person's training at a glance: for each exercise they logged, how many sets, the first " +
    "and last date, and their bests; for each of their assignments, sessions planned, done " +
    "and skipped; the workouts of their own they finished; and `tally`, the sessions they trained this week (Monday to Sunday, in the " +
    "business's time zone), the weeks in a row they trained, and their sessions in all. " +
    "A session counts on the date its sets carry: a planned session's own date, a weekly " +
    "class's day. " +
    "Optionally only one assignment (the tally is always all their training). A member reads " +
    "their own; staff name the person. Worked out over at most 2,000 sets (`capped`). Read-only.",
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
        counts: z
          .enum(RESULT_MEASURES)
          .optional()
          .describe("What a goal on it counts: its heaviest weight, most reps, longest time"),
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
    own: z.number().optional().describe("Workouts of their own they finished"),
    tally: z.object({
      thisWeek: z.number().describe("Sessions trained this week, Monday to Sunday"),
      weeksInARow: z
        .number()
        .describe("Weeks in a row with a session, up to this week or last week"),
      sessions: z.number().describe("Sessions trained in all"),
      capped: z
        .boolean()
        .describe(
          "Counted over the latest 2,000 sets only: the weeks in a row and the total may be low",
        ),
    }),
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
    // The tally is all the person's training. The read above serves it unless it was narrowed to
    // one assignment or cut short; then the latest sets are read, so this week is always right.
    const trained =
      only || sets.capped
        ? await all(ctx, LOG, and(person), { field: "date", direction: "desc" }, SETS_READ_MAX)
        : sets;
    const tally = tallyOf(
      trained.items.map((set) => ({
        session: text(set.values.session),
        date: text(set.values.date),
      })),
      await gymToday(ctx),
    );
    const byExercise = new Map<string, RecordShape[]>();
    for (const set of sets.items) {
      const exercise = text(set.values.exercise);
      if (exercise) byExercise.set(exercise, [...(byExercise.get(exercise) ?? []), set]);
    }
    const ids = [...byExercise.keys()];
    const names = new Map<string, string | null>();
    const measures = new Map<string, unknown>();
    for (let start = 0; start < ids.length; start += 200) {
      const page = await list(ctx, EXERCISE, {
        filter: { field: "id", op: "in", value: ids.slice(start, start + 200) },
        limit: 200,
      });
      for (const e of page.items) {
        names.set(e.id, text(e.values.name));
        measures.set(e.id, e.values.measure);
      }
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
    const own = input.assignmentId
      ? 0
      : (
          await all(
            ctx,
            SESSION,
            and(
              person,
              { field: "source", op: "eq", value: "own" },
              { field: "state", op: "eq", value: "done" },
            ),
            { field: "date", direction: "desc" },
            1000,
          )
        ).items.length;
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
          counts: exerciseCount(measures.get(exerciseId)).measure,
        };
      }),
      assignments: summaries,
      own,
      tally: { ...tally, capped: trained.capped },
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
    "an exercise to get each as kilograms of the person's best one-rep max of those 90 days (of " +
    "any time when they logged none in them), to the nearest weight the gym's plates make, as " +
    "their session shows it. " +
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
    const from = addDays(await gymToday(ctx), -STANDING_DAYS);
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
    const loads = await percentLoads(
      ctx,
      { field: "person", op: "eq", value: input.personId },
      new Map(
        input.exercises.flatMap((e) => (e.percents?.length ? [[e.exerciseId, e.percents]] : [])),
      ),
    );
    return {
      person: who,
      from,
      exercises: input.exercises.map((e) => ({
        exerciseId: e.exerciseId,
        ...standingOf(byExercise.get(e.exerciseId) ?? []),
        loads: loads.get(e.exerciseId) ?? [],
      })),
      capped: sets.capped,
    };
  },
});

type StandingDay = z.infer<typeof standingDay>;

/** One exercise's standing from a person's sets of it, oldest first. */
function standingOf(sets: RecordShape[]) {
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
    return { measure: null, latest: null, change: null, trend: [], history: [] };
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
  };
}

// --- Drafting, saving and reading a program ------------------------------------------------------------

/** The bank, as a draft and a saved program find exercises in it. */
async function bankOf(ctx: ExtensionContext): Promise<BankExercise[]> {
  const rows = await all(ctx, EXERCISE, BANK_ONLY, { field: "name", direction: "asc" }, 2000);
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
    // A class program's sessions are numbered, with no weekday (ADR 1290).
    const layout = draftLayout(plan, chosen, { numbered: input.kind === "class" });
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
    "kind (class, client or course), guidance, its phases (the gym's, by name, over runs of " +
    "weeks; a later week of a phase may repeat its first) and weeks of sessions, numbered by " +
    "their order (an optional name, a focus, a warm-up or a saved one; a client program may give " +
    "a day 1 to 7, a class program never), blocks (A, B, … with a kind and its settings, or " +
    "rounds as a number and as words such as 'About 3-5 rounds') and items (labels as written, " +
    "A1, B3). An item has exercises for everyone, up to twelve levels (a level is one exercise, or " +
    "two to five done together or as alternatives), both, or a progression. Each exercise is a " +
    "bank exercise by id or exact name, with one entry per set (reps with a range, time, holds, " +
    "a distance or max; % of best, RPE, tempo, rest; load in kilograms, never on a class " +
    "program), each side, its target in the coach's own words when the sets cannot say it (rx: " +
    "20-30 sec, 4 reps with a 6 sec hold each rep; shown as written), its note (members see it) " +
    "and a coach's note (they never do). Notes " +
    "are for coaches only unless marked members: true. A name the bank lacks is a problem, never " +
    "guessed. With programId it replaces that program; with key it makes one program per key, " +
    "changed while it holds what was last saved under it, unchanged when the same, and a " +
    "conflict when edited since. dryRun checks and writes nothing. Always a working copy, which " +
    "a person publishes. Read it back with x.programs.programGet.",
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
    // The gym's phases and saved warm-ups, which a program names by id or name (stage 93 step 21).
    const [phaseRows, warmupRows] = await Promise.all([
      list(ctx, PHASE, { limit: 200 }),
      list(ctx, WARMUP, { limit: 200 }),
    ]);
    const nameOf = (r: RecordShape) => ({ id: r.id, name: text(r.values.name) ?? "" });
    const { layout, problems } = layoutOf(input.program, bank, progressions, {
      phases: phaseRows.items.map(nameOf),
      warmups: warmupRows.items.map(nameOf),
    });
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
    const used = exercisesNamed(layout.weeks);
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
  rx: z.string().describe("The target, tidied for the wall: 20–30 sec · knees soft"),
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
  rounds: z.string().nullable().describe("The rounds as the coach wrote them: About 3-5 rounds"),
  roundsNote: z.string().nullable().describe("What follows the rounds: if time allows"),
  loading: z
    .object({
      title: z.string(),
      rounds: z.array(z.object({ round: z.number(), count: z.string(), unit: z.string() })),
      note: z.string(),
    })
    .nullable()
    .describe("Loading across rounds, when written as Round 1 = 10 reps, …"),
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
    "then each block) and the page showing. A class type running its queue's program (stage 93 " +
    "step 20) shows the session the weekly class names (seriesId), or else the first session its " +
    "classes run that day. Only notes written for everyone; a coach's notes never. Called by a " +
    "screen showing it, with exactly these arguments.",
  input: z.object({
    date: date
      .optional()
      .describe("The business's date (the screen's today); left out, the gym's day"),
    classTypeId: id.optional().describe("The class type; left out, the screen's list of them"),
    seriesId: id.optional().describe("The weekly class (bookings.series) on now: its session"),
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
        label: z.string().describe("Handstands 1 · Press day; Bodyweight for one a week"),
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
    const on = input.date ?? (await gymToday(ctx));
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
    const dated = day.items.filter((r) => r.values.weekly !== true).map(sessionOf);
    const types = new Map<string, string>();
    for (const s of dated) {
      if (s.classType && !types.has(s.classType)) {
        types.set(s.classType, s.classTypeName ?? s.name ?? "Class");
      }
    }
    // Class types running a queued program that day, with a weekly class on it.
    const live = await list(ctx, ASSIGNMENT, {
      filter: and(
        { field: "kind", op: "eq", value: "class" },
        { field: "weekly", op: "eq", value: true },
        { field: "state", op: "eq", value: "active" },
        { field: "startDate", op: "lte", value: on },
        { field: "endDate", op: "gte", value: on },
      ),
      sort: { field: "startDate", direction: "desc" },
      limit: 100,
    });
    const queuedTypes = new Set<string>();
    for (const a of live.items) {
      const type = text(a.values.classType);
      if (!type || queuedTypes.has(type)) continue;
      const found = await queuedOn(ctx, type, on);
      if (!found?.sessions.length) continue;
      queuedTypes.add(type);
      const record = found.sessions[0]?.record;
      types.set(type, text(record?.values.classTypeName) ?? text(record?.values.name) ?? "Class");
    }
    const classTypes = [...types].map(([id, name]) => ({ id, name }));
    classTypes.sort((a, b) => a.name.localeCompare(b.name));
    if (!input.classTypeId) return { date: on, classTypes, session: null, page: 0 };
    let found: SessionOut | undefined;
    let label = "";
    if (queuedTypes.has(input.classTypeId)) {
      const q = await queuedOn(ctx, input.classTypeId, on, { seriesId: input.seriesId });
      const first = q?.sessions[0];
      if (q && first) {
        found = { ...sessionOf(first.record), date: on };
        label = sessionLabel({
          classTypeName: found.classTypeName,
          number: found.number ?? 1,
          name: (found.plan as Session | null)?.name,
          sessionsInWeek: q.inWeek,
        });
      }
    } else {
      found = dated.find((s) => s.classType === input.classTypeId);
      label = found?.name ?? found?.classTypeName ?? "";
    }
    if (!found) return { date: on, classTypes, session: null, page: 0 };
    // On the wall, as no one in particular reads it: the seam's own redaction removes every part
    // the layout marks private (a coach's note on a card, a note not shown to members), then a
    // progression item is every level it covers.
    const open = {
      ...found,
      plan: redactDocument(SESSION_PLAN_SCHEMA, found.plan) as Record<string, unknown> | null,
    };
    const plan = (await resolvedSession(ctx, open, false)).plan as Session | null;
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
        label,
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
    const rows = await all(ctx, EXERCISE, BANK_ONLY, { field: "name", direction: "asc" }, 5000);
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

const ladderExerciseIn = z.string().trim().min(1).max(200);
const ladderLevelIn = z.object({
  exercise: ladderExerciseIn
    .optional()
    .describe("The level's bank exercise: its id, or its exact name (case and punctuation aside)"),
  exercises: z
    .array(ladderExerciseIn)
    .min(1)
    .max(5)
    .optional()
    .describe(
      "Instead of exercise: one to five exercises, done together or as alternatives (mode)",
    ),
  mode: z
    .enum(["together", "alternatives"])
    .optional()
    .describe(
      "For two to five exercises: together (all of them, one after another; the default) or " +
        "alternatives (the member does one of them)",
    ),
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
    "exercise of the bank (front lever: tuck, advanced tuck, straddle, full), or two to five " +
    "(exercises, with mode: together or alternatives). It is one level whichever a member does. " +
    "Level 1 is the first. The levels given replace the ones it had. Each exercise is named by " +
    "its bank id or its exact bank name (case, spaces and punctuation aside); a name the bank " +
    "does not have, or has twice, is refused, never guessed: add it first with " +
    "x.programs.exercisesUpsert. With id it changes that progression; " +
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
      const at = `level ${i + 1}`;
      const given = l.exercises ?? (l.exercise ? [l.exercise] : []);
      if (!given.length || (l.exercises && l.exercise))
        problems.push(`${at}: give exercise, or exercises, and not both`);
      const ids = given.map((exercise) => {
        const hit = bank.find((e) => e.id === exercise);
        const named = byName.get(norm(exercise)) ?? [];
        const found = hit ?? (named.length === 1 ? named[0] : undefined);
        if (!found) {
          problems.push(
            named.length > 1
              ? `${at}: ${named.length} exercises are called "${exercise}": name it by its id`
              : `${at}: no exercise in the bank is called "${exercise}"`,
          );
        }
        return found?.id ?? exercise;
      });
      for (const twice of new Set(ids.filter((x, n) => ids.indexOf(x) !== n))) {
        const name = bank.find((e) => e.id === twice)?.name ?? twice;
        problems.push(`${at}: "${name}" is there twice`);
      }
      return {
        ...ladderLevel(ids, l.mode ?? "together"),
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

const LEVEL_MODE = z
  .enum(["one", "together", "alternatives"])
  .describe("How a level is done: its one exercise, all of them together, or one of them");

/** What a level has a person do, for the reads that say where they are. */
const levelDone = (level: LadderLevel | undefined) => ({
  exerciseId: level?.exercise ?? null,
  exerciseIds: level ? ladderExercises(level) : [],
  mode: level ? ladderMode(level) : ("one" as const),
});

const positionOut = z.object({
  progressionId: z.string(),
  progressionName: z.string().nullable(),
  level: z.number(),
  levels: z.number().describe("How many levels the progression has"),
  exerciseId: z.string().nullable().describe("The bank exercise at this level, or its first"),
  exerciseIds: z.array(z.string()).describe("Every exercise at this level"),
  mode: LEVEL_MODE,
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
    ...levelDone(ladder[at.to - 1]),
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
          ...levelDone(shape?.levels[level - 1]),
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
      levels: z.array(
        z.object({
          level: z.number(),
          exerciseId: z.string().describe("Its exercise, or its first"),
          exerciseIds: z.array(z.string()),
          mode: LEVEL_MODE,
        }),
      ),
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
      levels: ladder.map((l, i) => ({ level: i + 1, ...levelDone(l), exerciseId: l.exercise })),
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
    "program library under its title. A class program with a weekday or a load is refused. " +
    "Returns the copy, never published: a person publishes it.",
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
    if (text(v.kind) === "class" && v.layout) refuseClassFaults(v.layout as Layout, title);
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

// --- A class type's queue and the timetable (stage 93 step 20, ADR 1290) -------------------------

const queueEntry = z.object({
  assignmentId: z.string(),
  programId: z.string().nullable(),
  title: z.string().nullable(),
  programVersion: z.number().nullable(),
  startDate: z.string(),
  endDate: z.string().nullable(),
  weeks: z.number().nullable().describe("Weeks it runs, from its start date to its end"),
  state: z.string().nullable(),
});
const queueEntryOf = (r: RecordShape): z.infer<typeof queueEntry> => {
  const start = text(r.values.startDate) ?? "";
  const end = text(r.values.endDate);
  return {
    assignmentId: r.id,
    programId: text(r.values.program),
    title: text(r.values.title),
    programVersion: num(r.values.programVersion),
    startDate: start,
    endDate: end,
    weeks: end ? Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000 / 7) : null,
    state: text(r.values.state),
  };
};

export const classQueue = defineTool({
  description:
    "A class type's programs (stage 93 step 20): its queue of class programs, each from a start " +
    "week (the current one first, then those to come), the program running on the date and its " +
    "week, and each weekly class of the timetable with the session number it runs, saying which " +
    "run no session because the week has no such number. With nothing running, `current` is " +
    "null: the classes run without a program. Set a weekly class's number with record.update on " +
    `bookings.series, field ${SESSION_NUMBER} (empty runs 1). Read-only.`,
  input: z.object({
    classTypeId: id,
    date: date
      .optional()
      .describe("The day the current program is read for; default today, the gym's day"),
  }),
  output: z.object({
    date: z.string(),
    classTypeName: z.string().nullable(),
    current: queueEntry.nullable(),
    week: z.number().nullable().describe("The current program's week on the date, 1 the first"),
    sessionsInWeek: z.number().describe("Sessions the current week has, numbered 1 to this"),
    queue: z.array(queueEntry).describe("Running or to come, by start date"),
    series: z.array(
      z.object({
        seriesId: z.string(),
        title: z.string().nullable(),
        weekdays: z.array(z.string()),
        time: z.string().nullable(),
        number: z.number().describe("The session it runs (1 when it names none)"),
        named: z.boolean().describe("Its number is set, not the default 1"),
        runs: z.boolean().describe("The current week has that session"),
      }),
    ),
    missing: z
      .array(z.object({ seriesId: z.string(), title: z.string().nullable(), number: z.number() }))
      .describe("Weekly classes whose number the current week lacks: they run no session"),
  }),
  risk: "read",
  async handler(input, ctx) {
    const day = input.date ?? (await gymToday(ctx));
    const records = await queueOf(ctx, input.classTypeId);
    const shaped = records.map(queued);
    const current = currentOf(shaped, day);
    const week = current ? weekOfProgram(current.startDate, day) : null;
    let sessionsInWeek = 0;
    if (current && week) {
      const page = await list(ctx, SESSION, {
        filter: and(
          { field: "assignment", op: "eq", value: current.id },
          { field: "week", op: "eq", value: week },
        ),
        sort: { field: "number", direction: "asc" },
        limit: 20,
      });
      sessionsInWeek = page.items.length;
    }
    const series = (await seriesFor(ctx, input.classTypeId)).filter((s) => s.state !== "ended");
    const runs = seriesRuns(series, sessionsInWeek, current?.record.values.sameSession === true);
    return {
      date: day,
      classTypeName: await classTypeName(ctx, input.classTypeId),
      current: current ? queueEntryOf(current.record) : null,
      week,
      sessionsInWeek,
      queue: shaped
        .filter(
          (q) =>
            (q.state === "active" || q.state === "generating") && (!q.endDate || q.endDate >= day),
        )
        .sort((a, b) => a.startDate.localeCompare(b.startDate))
        .map((q) => queueEntryOf(q.record)),
      series: runs.map((r) => ({
        seriesId: r.series.id,
        title: r.series.title,
        weekdays: [...r.series.weekdays],
        time: r.series.time,
        number: r.number,
        named: r.series.sessionNumber !== null,
        runs: current ? r.runs : false,
      })),
      missing: current
        ? runs
            .filter((r) => !r.runs)
            .map((r) => ({ seriesId: r.series.id, title: r.series.title, number: r.number }))
        : [],
    };
  },
});

const movedSeries = z.object({
  seriesId: z.string(),
  title: z.string().nullable(),
  weekdays: z.array(z.string()),
  from: z.number().nullable().describe("The number it names now (empty runs 1)"),
  to: z.number().nullable().describe("The number it should run; null: a person settles it"),
  problem: z.string().nullable(),
});

export const classMove = defineTool({
  description:
    "The one-off move of live class programs to numbered sessions (stage 93 decision 45, ADR " +
    "1290). For each class program still written with weekdays: its working copy's weeks have " +
    "their sessions numbered in weekday order (Tuesday 1, Thursday 2, Saturday 3) and their " +
    "weekdays dropped, and each weekly class of its class type is set to the number its " +
    "weekdays' session became. A dry run by default: it says what it would do, writes nothing, " +
    "and names what a person settles (a weekly class on days that became different numbers, a " +
    "week numbered differently from week 1, kilograms a class program no longer carries). Run " +
    "with dryRun false to write it; then a person checks the working copy, publishes it, and " +
    "queues it for the class type (x.programs.assign). Running it again changes nothing.",
  input: z.object({
    programId: id.optional().describe("One program; left out, every class program"),
    dryRun: z.boolean().default(true).describe("Say what would happen; write nothing (default)"),
  }),
  output: z.object({
    dryRun: z.boolean(),
    programs: z.array(
      z.object({
        programId: z.string(),
        title: z.string().nullable(),
        classTypeId: z.string().nullable(),
        moved: z
          .boolean()
          .describe("Numbered by this run (false on a dry run, or when it already was)"),
        alreadyNumbered: z.boolean(),
        numbers: z
          .array(z.object({ weekday: z.string(), number: z.number() }))
          .describe("Week 1's weekdays and the numbers they became"),
        weeksNumberedDifferently: z.array(z.number()),
        series: z.array(movedSeries),
        toCheck: z.array(z.string()).describe("What a person checks before publishing"),
      }),
    ),
  }),
  risk: "bulk-write",
  humanOnly: true,
  async handler(input, ctx) {
    const programs = input.programId
      ? [await ctx.ops.call<RecordShape>("record.get", { object: PROGRAM, id: input.programId })]
      : (
          await all(
            ctx,
            PROGRAM,
            { field: "kind", op: "eq", value: "class" },
            { field: "title", direction: "asc" },
            1000,
          )
        ).items;
    const out = [];
    for (const program of programs) {
      if (text(program.values.kind) !== "class") {
        throw new OpsCallError("invalid_input", "Only a class program is moved", {
          programId: program.id,
        });
      }
      const layout = (program.values.layout ?? { weeks: [] }) as Layout;
      const classTypeId = text(program.values.classType);
      const series = classTypeId
        ? (await seriesFor(ctx, classTypeId)).filter((s) => s.state !== "ended")
        : [];
      if (!datedByDay(layout)) {
        out.push({
          programId: program.id,
          title: text(program.values.title),
          classTypeId,
          moved: false,
          alreadyNumbered: true,
          numbers: [],
          weeksNumberedDifferently: [],
          series: [],
          toCheck: [],
        });
        continue;
      }
      const moved = numberedLayout(layout);
      const settled = seriesNumbers(series, moved.numbers);
      const toCheck = [
        ...classProblems(moved.layout).map((p) => `${p.path}: ${p.message}`),
        ...(moved.differs.length
          ? [`Weeks ${moved.differs.join(", ")} number their weekdays differently from week 1`]
          : []),
        ...(classTypeId ? [] : ["It names no class type: its weekly classes are not set"]),
        ...settled
          .filter((x) => x.problem)
          .map((x) => `${x.series.title ?? x.series.id}: ${x.problem}`),
      ];
      if (!input.dryRun) {
        await ctx.ops.call("record.update", {
          object: PROGRAM,
          id: program.id,
          values: { layout: moved.layout },
        });
        for (const x of settled) {
          if (x.number === null || x.number === x.series.sessionNumber) continue;
          // Empty runs 1: a class already running 1 is left empty.
          if (x.number === 1 && x.series.sessionNumber === null) continue;
          await ctx.ops.call("record.update", {
            object: SERIES,
            id: x.series.id,
            values: { [SESSION_NUMBER]: x.number },
          });
        }
      }
      out.push({
        programId: program.id,
        title: text(program.values.title),
        classTypeId,
        moved: !input.dryRun,
        alreadyNumbered: false,
        numbers: WEEKDAYS.filter((d) => moved.numbers.has(d)).map((d) => ({
          weekday: d,
          number: moved.numbers.get(d) as number,
        })),
        weeksNumberedDifferently: moved.differs,
        series: settled.map((x) => ({
          seriesId: x.series.id,
          title: x.series.title,
          weekdays: [...x.series.weekdays],
          from: x.series.sessionNumber,
          to: x.number,
          problem: x.problem,
        })),
        toCheck,
      });
    }
    return { dryRun: input.dryRun, programs: out };
  },
});

// --- The gym's phases (stage 93 step 21, ADR 1300) --------------------------------------------------

/** Every program's working copy, for what uses a phase. */
async function programsUsing(ctx: ExtensionContext, phaseId: string): Promise<RecordShape[]> {
  const programs = await all(ctx, PROGRAM, undefined, { field: "title", direction: "asc" }, 5000);
  return programs.items.filter((p) =>
    ((p.values.layout as Layout | null)?.phases ?? []).some((r) => r.phase === phaseId),
  );
}

export const phaseList = defineTool({
  description:
    "The gym's phases (Base, Build, Peak, Deload, Test and its own), each with its name, colour, " +
    "what it is for and how many programs' working copies use it. Change one with record.update " +
    "on programs.phase (it changes in every program), add one with record.create, and delete one " +
    "with x.programs.phaseDelete. Read-only.",
  input: z.object({}),
  output: z.object({
    phases: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        colour: z.string().nullable(),
        purpose: z.string().nullable(),
        programs: z.number().describe("Programs whose working copy uses it"),
      }),
    ),
  }),
  risk: "read",
  async handler(_input, ctx) {
    const phases = await all(ctx, PHASE, undefined, { field: "order", direction: "asc" }, 200);
    const programs = await all(ctx, PROGRAM, undefined, { field: "title", direction: "asc" }, 5000);
    const uses = new Map<string, number>();
    for (const p of programs.items) {
      const ids = new Set(((p.values.layout as Layout | null)?.phases ?? []).map((r) => r.phase));
      for (const id of ids) uses.set(id, (uses.get(id) ?? 0) + 1);
    }
    return {
      phases: phases.items.map((r) => ({
        id: r.id,
        name: text(r.values.name) ?? "",
        colour: text(r.values.colour),
        purpose: text(r.values.purpose),
        programs: uses.get(r.id) ?? 0,
      })),
    };
  },
});

export const phaseDelete = defineTool({
  description:
    "Make ready to delete one of the gym's phases (decision 47). One that programs use needs " +
    "the phase that replaces it (replacementId): every working copy using it then names the " +
    "replacement. It deletes nothing itself: delete the phase it names (deletePhaseId) with " +
    "record.delete on programs.phase, which puts it in the Trash; the host refuses that delete " +
    "while a program's working copy, or a published version still in use, names it. Refused " +
    "before it writes anything, naming the programs, when a published version in use names " +
    "it (reason `published`: programs to change and publish again, `publishAgain`, and " +
    "programs whose classes or people still run an older version, `running`), and when it is " +
    "in use and no replacement is given. The phase keeps its replacement: restoring an old " +
    "version that names it names the replacement.",
  input: z.object({
    phaseId: id,
    replacementId: id.optional().describe("The phase that takes its place in every program"),
  }),
  output: z.object({
    deletePhaseId: z
      .string()
      .describe("The phase to delete now, with record.delete: no working copy names it"),
    programs: z.array(z.object({ programId: z.string(), title: z.string().nullable() })),
    replacementId: z.string().nullable(),
  }),
  // The tool deletes nothing (issue #908): the host holds a tool's delete for a person's approval,
  // so the screen's delete would wait while the screen said it was done. The person's own call
  // deletes the phase (`useDeletePhase`). Still destructive: it rewrites programs' working copies.
  risk: "destructive",
  async handler(input, ctx) {
    if (input.replacementId === input.phaseId) {
      throw new OpsCallError("invalid_input", "A phase cannot replace itself");
    }
    await ctx.ops.call<RecordShape>("record.get", { object: PHASE, id: input.phaseId });
    // A published version still in use holds the phase too (ADR 1340 amended 2026-12-22): the
    // delete would be refused after the working copies were rewritten, so it is refused first.
    const held = await ctx.ops.call<{
      usedBy: { id: string; title: string | null; where: string[] }[];
    }>("record.usedBy", { object: PHASE, id: input.phaseId });
    const named = (where: string) =>
      held.usedBy
        .filter((u) => u.where.includes(where))
        .map((u) => ({ programId: u.id, title: u.title }));
    const publishAgain = named("current");
    const running = named("running").filter(
      (r) => !publishAgain.some((p) => p.programId === r.programId),
    );
    if (publishAgain.length || running.length) {
      const titles = (list: { title: string | null }[]) =>
        list.map((p) => p.title ?? "a program").join(", ");
      throw new OpsCallError(
        "invalid_input",
        [
          publishAgain.length
            ? `Published programs use this phase: ${titles(publishAgain)}. Change the phase in each and publish it again, then delete it.`
            : "",
          running.length
            ? `Classes or people still run an earlier version of ${titles(running)}: delete the phase when it ends.`
            : "",
        ]
          .filter(Boolean)
          .join(" "),
        { reason: "published", publishAgain, running },
      );
    }
    const using = await programsUsing(ctx, input.phaseId);
    const inWorkingCopies = using.map((p) => ({ programId: p.id, title: text(p.values.title) }));
    if (using.length && !input.replacementId) {
      throw new OpsCallError(
        "invalid_input",
        `${using.length === 1 ? "A program uses" : `${using.length} programs use`} this phase: name the phase that replaces it`,
        { programs: inWorkingCopies },
      );
    }
    if (input.replacementId) {
      await ctx.ops.call<RecordShape>("record.get", { object: PHASE, id: input.replacementId });
      // Kept on the phase in the Trash (ADR 1340): a restored version that names it names this.
      await ctx.ops.call("record.update", {
        object: PHASE,
        id: input.phaseId,
        values: { replacedBy: input.replacementId },
      });
    }
    for (const program of using) {
      const layout = program.values.layout as Layout;
      await ctx.ops.call("record.update", {
        object: PROGRAM,
        id: program.id,
        values: {
          layout: {
            ...layout,
            phases: (layout.phases ?? []).map((r) =>
              r.phase === input.phaseId ? { ...r, phase: input.replacementId as string } : r,
            ),
          },
        },
      });
    }
    return {
      deletePhaseId: input.phaseId,
      programs: inWorkingCopies,
      replacementId: input.replacementId ?? null,
    };
  },
});

// --- The library: blocks and sessions saved once, added to any program (stage 100) ---------------

const libraryKind = z.enum(LIBRARY_KINDS);
const blocksData = z.array(z.record(z.string(), z.unknown()));
const libraryItemOut = z.object({
  id: z.string(),
  kind: libraryKind,
  name: z.string(),
  blocks: blocksData.describe("Its blocks, written as a program's"),
  savedByName: z.string().nullable(),
});
type LibraryItemOut = z.infer<typeof libraryItemOut>;
type LibraryRead = LibraryShape & { savedByName: string | null };

function libraryItemOf(record: RecordShape): LibraryRead {
  const kind = text(record.values.kind);
  return {
    id: record.id,
    kind: kind === "session" ? "session" : "block",
    name: text(record.values.name) ?? record.title ?? "",
    blocks: ((record.values.content as LibraryContent | null)?.blocks ?? []) as Block[],
    savedByName: text(record.values.savedByName),
  };
}
const libraryOut = (item: LibraryRead): LibraryItemOut => ({
  ...item,
  blocks: item.blocks as unknown as Record<string, unknown>[],
});

/** The gym's library, by name. */
async function libraryOf(ctx: ExtensionContext): Promise<LibraryRead[]> {
  const page = await all(ctx, LIBRARY, undefined, { field: "name", direction: "asc" }, 1000);
  return page.items.map(libraryItemOf);
}

const savedBy = (ctx: ExtensionContext) =>
  ctx.caller?.kind === "staff" ? { savedBy: ctx.caller.userId, savedByName: ctx.caller.name } : {};

export const librarySave = defineTool({
  description:
    "Save a block or a whole session of a program to the gym's library, to add to any program " +
    "later. With no answer, when the library already has one of that kind with the same name " +
    "(or, failing that, the same exercises), nothing is saved and it is returned as `same` with " +
    "`identical` saying whether it is written the same: the caller then uses that one (adds its " +
    'blocks to the program; no call needed), updates it (answer "update" with its itemId: its ' +
    'blocks are replaced, its name kept), or saves beside it (answer "new", under a name the ' +
    "library does not have; a taken name is returned as `nameTaken`). Changing the library " +
    "changes no program: what was added from it is that program's own. Kilograms are kept as " +
    'written. Example: { kind: "block", name: "Core finisher", blocks: [{ label: "A", ' +
    "items: [...] }] }",
  input: z
    .object({
      kind: libraryKind,
      name: z.string().trim().min(1).max(120),
      blocks: blocksData
        .min(1)
        .max(MAX_LIBRARY_BLOCKS)
        .describe("One block for a block; a session's blocks for a session"),
      answer: z
        .enum(["update", "new"])
        .optional()
        .describe("What to do when the library already has it; left out, it is asked"),
      itemId: id.optional().describe('The library item to update (answer "update")'),
    })
    .refine((v) => v.kind === "session" || v.blocks.length === 1, {
      message: "A library block is one block",
    })
    .refine((v) => (v.answer === "update") === Boolean(v.itemId), {
      message: 'Name the item to update (itemId) with answer "update", and only then',
    }),
  output: z.object({
    outcome: z.enum(["saved", "updated", "same", "nameTaken"]),
    item: libraryItemOut.nullable().describe("The item saved or updated"),
    same: libraryItemOut.nullable().describe("The library's item it already is"),
    identical: z.boolean().describe("`same` is written the same, set for set"),
  }),
  risk: "write",
  async handler(input, ctx) {
    // The library keeps no mark of itself.
    const blocks = lettered(withoutMark(input.blocks as unknown as Block[]));
    const library = await libraryOf(ctx);
    if (input.answer === "update") {
      const target = library.find((item) => item.id === input.itemId);
      if (!target || target.kind !== input.kind) {
        throw new OpsCallError("not_found", `The library has no such ${input.kind}`, {
          itemId: input.itemId,
        });
      }
      const updated = await ctx.ops.call<RecordShape>("record.update", {
        object: LIBRARY,
        id: target.id,
        values: { content: { blocks }, ...savedBy(ctx) },
      });
      return {
        outcome: "updated" as const,
        item: libraryOut(libraryItemOf(updated)),
        same: null,
        identical: false,
      };
    }
    const same = alreadyIn(library, input.kind, input.name, blocks);
    if (same && input.answer !== "new") {
      return {
        outcome: "same" as const,
        item: null,
        same: libraryOut(same),
        identical: sameWritten(same.blocks, blocks),
      };
    }
    if (nameTaken(library, input.kind, input.name)) {
      const taken = library.find(
        (item) =>
          item.kind === input.kind && item.name.trim().toLowerCase() === input.name.toLowerCase(),
      );
      return {
        outcome: "nameTaken" as const,
        item: null,
        same: taken ? libraryOut(taken) : null,
        identical: false,
      };
    }
    const created = await ctx.ops.call<RecordShape>("record.create", {
      object: LIBRARY,
      values: { name: input.name, kind: input.kind, content: { blocks }, ...savedBy(ctx) },
    });
    return {
      outcome: "saved" as const,
      item: libraryOut(libraryItemOf(created)),
      same: null,
      identical: false,
    };
  },
});

const foundOut = z.object({
  id: z.string().describe("Unique in the answer"),
  type: z.enum(["block", "session", "exercise"]),
  from: z
    .enum(["library", "program", "bank"])
    .describe("The library, a session written in a program, or the exercise bank"),
  own: z.boolean().describe("A session of the program asked about"),
  name: z.string(),
  about: z
    .string()
    .nullable()
    .describe("A library item's exercises; whose program a session is from; null otherwise"),
  blocks: blocksData.describe("What adding it puts in the session; none for an exercise"),
  exercise: z
    .object({ id: z.string(), name: z.string(), measure: z.string().nullable() })
    .nullable()
    .describe("The bank exercise, for an exercise"),
});
type Found = z.infer<typeof foundOut>;

/** The sessions written in a program, each with its blocks: one per written week and session. */
function writtenSessions(
  layout: Layout,
  phaseName: (phaseId: string) => string | null,
): { week: number; number: number; name: string | null; where: string | null; blocks: Block[] }[] {
  const written = layout.weeks.map((week, w) => ({ week, w })).filter(({ week }) => !week.repeat);
  return written.flatMap(({ week, w }) =>
    week.sessions.flatMap((session, s) => {
      if (!session.blocks.length) return [];
      const run = phaseRunOf(layout, w + 1);
      const where =
        written.length < 2
          ? null
          : run && run.from === w + 1
            ? (phaseName(run.phase) ?? `Week ${w + 1}`)
            : `Week ${w + 1}`;
      const name = session.name?.trim() || (week.sessions.length > 1 ? `Session ${s + 1}` : null);
      return [{ week: w + 1, number: s + 1, name, where, blocks: session.blocks }];
    }),
  );
}

const listed = (names: readonly string[], most = 4) =>
  names.length > most ? `${names.slice(0, most).join(", ")}…` : names.join(", ");

export const libraryFind = defineTool({
  description:
    "What can be added to a session of a program, found by what is typed: the library's blocks " +
    "and sessions, the sessions written in programs (those of the program asked about first " +
    "among what matches as well, its open session left out), and the bank's exercises. Matches a name that starts with the " +
    "words, then a name (or, for a session, whose program it is) that has them, then one with " +
    "such a block or exercise inside. With nothing typed: everything but the exercises. Each " +
    "comes with the blocks adding it would put in; the caller adds them to its working copy, " +
    "where they are that program's own. Read-only.",
  input: z.object({
    query: z.string().max(80).default(""),
    programId: id.optional().describe("The program being written: its other sessions come first"),
    week: z.number().int().min(1).max(52).optional().describe("The open session's written week"),
    session: z.number().int().min(1).max(14).optional().describe("The open session's number"),
    limit: z.number().int().min(1).max(100).default(40),
  }),
  output: z.object({ results: z.array(foundOut) }),
  risk: "read",
  async handler(input, ctx) {
    const query = input.query.trim();
    // A fixed number of reads, whatever the number of classes and programs: the program being
    // written is read by its id (the list of programs stops at 200, by title), and the classes'
    // names come in one list.
    const [library, bank, phases, programs, own, classTypes] = await Promise.all([
      libraryOf(ctx),
      bankOf(ctx),
      all(ctx, PHASE, undefined, { field: "order", direction: "asc" }, 200),
      all(ctx, PROGRAM, undefined, { field: "title", direction: "asc" }, 200),
      input.programId
        ? get(ctx, PROGRAM, input.programId).catch((error) => {
            if (error instanceof OpsCallError && error.code === "not_found") return null;
            throw error;
          })
        : null,
      all(ctx, "bookings.classtype", undefined, { field: "name", direction: "asc" }, 200),
    ]);
    const exerciseName = new Map(bank.map((e) => [e.id, e.name]));
    const phaseNames = new Map(phases.items.map((p) => [p.id, text(p.values.name)]));
    const phaseName = (phaseId: string) => phaseNames.get(phaseId) ?? null;
    const namesIn = (blocks: readonly Block[]) =>
      exercisesOf(blocks).flatMap((e) => exerciseName.get(e) ?? []);
    const insideOf = (blocks: readonly Block[]) => [
      ...blocks.flatMap((b) => (b.name ? [b.name] : [])),
      ...namesIn(blocks),
    ];
    const kind = own ? text(own.values.kind) : null;
    const classNames = new Map(classTypes.items.map((c) => [c.id, text(c.title)]));
    // A gym with more classes than one list holds: the rest the programs name are read by id, in
    // one more read (review 2, finding 8).
    const unnamed = [
      ...new Set(
        programs.items
          .map((p) => text(p.values.classType))
          .filter((id): id is string => Boolean(id) && !classNames.has(id as string)),
      ),
    ];
    if (classTypes.capped && unnamed.length) {
      const more = await all(
        ctx,
        "bookings.classtype",
        { field: "id", op: "in", value: unnamed },
        { field: "name", direction: "asc" },
        unnamed.length,
      );
      for (const c of more.items) classNames.set(c.id, text(c.title));
    }

    const ranked: { found: Found; rank: number; order: number }[] = [];
    const push = (found: Found, inside: readonly string[], order: number) => {
      const rank = matchRank(query, { name: found.name, about: found.about, inside });
      if (rank < 3) ranked.push({ found, rank, order });
    };
    // This program's other sessions, first.
    if (own) {
      const layout = (own.values.layout ?? { weeks: [] }) as Layout;
      for (const s of writtenSessions(layout, phaseName)) {
        if (s.week === input.week && s.number === input.session) continue;
        push(
          {
            id: `own:${s.week}:${s.number}`,
            type: "session",
            from: "program",
            own: true,
            name: [s.where, s.name ?? `Session ${s.number}`].filter(Boolean).join(", "),
            about: null,
            blocks: s.blocks as unknown as Record<string, unknown>[],
            exercise: null,
          },
          insideOf(s.blocks),
          0,
        );
      }
    }
    for (const item of library) {
      push(
        {
          id: `library:${item.id}`,
          type: item.kind,
          from: "library",
          own: false,
          name: item.name,
          about: listed(namesIn(item.blocks)) || null,
          blocks: item.blocks as unknown as Record<string, unknown>[],
          exercise: null,
        },
        insideOf(item.blocks),
        item.kind === "block" ? 1 : 2,
      );
    }
    for (const program of programs.items) {
      if (program.id === input.programId) continue;
      if (kind && text(program.values.kind) !== kind) continue;
      const title = text(program.values.title) ?? program.title ?? "Program";
      const classId = text(program.values.classType);
      const layout = (program.values.layout ?? { weeks: [] }) as Layout;
      for (const s of writtenSessions(layout, phaseName)) {
        push(
          {
            id: `program:${program.id}:${s.week}:${s.number}`,
            type: "session",
            from: "program",
            own: false,
            name: [title, s.where, s.name].filter(Boolean).join(", "),
            about: classId ? (classNames.get(classId) ?? null) : null,
            blocks: s.blocks as unknown as Record<string, unknown>[],
            exercise: null,
          },
          insideOf(s.blocks),
          3,
        );
      }
    }
    if (query) {
      for (const e of bank) {
        const rank = matchRank(query, { name: e.name });
        if (rank < 2) {
          ranked.push({
            found: {
              id: `exercise:${e.id}`,
              type: "exercise",
              from: "bank",
              own: false,
              name: e.name,
              about: null,
              blocks: [],
              exercise: { id: e.id, name: e.name, measure: e.measure ?? null },
            },
            rank,
            order: 4,
          });
        }
      }
    }
    // This program's sessions lead; then the best match, a library block before a session before
    // another program's session before an exercise.
    ranked.sort(
      (a, b) => a.rank - b.rank || Number(b.found.own) - Number(a.found.own) || a.order - b.order,
    );
    return { results: ranked.slice(0, input.limit).map((r) => r.found) };
  },
});

// --- A class's next program (stage 100) ----------------------------------------------------------

const liveQueued = (q: { state: string | null }) =>
  q.state === "active" || q.state === "generating";

/**
 * The sessions of a queued class program, written from a published version from `fromWeek` on
 * (1 the first): each week's sessions made, or rewritten where they stand, and those the version
 * no longer has removed. Weeks before `fromWeek` are left as they were run. With "Same session
 * every day" a week has session 1 only.
 */
/**
 * The sessions of an entry that the version no longer has, in weeks from `fromWeek` on: what
 * `fillWeekly` names as stale, read again for an entry already on the version.
 */
async function staleOf(
  ctx: ExtensionContext,
  assignmentId: string,
  version: { values: Record<string, unknown> },
  run: readonly Week[],
  weeks: number,
  fromWeek: number,
): Promise<string[]> {
  const same = version.values.sameSession === true;
  const wanted = new Set<string>();
  for (const [w, week] of run.slice(0, weeks).entries()) {
    const sessions = same ? week.sessions.slice(0, 1) : week.sessions;
    for (const position of sessions.keys()) wanted.add(`${assignmentId}:${w + 1}:${position}`);
  }
  const existing = await all(
    ctx,
    SESSION,
    { field: "assignment", op: "eq", value: assignmentId },
    { field: "date", direction: "asc" },
    10_000,
  );
  return existing.items
    .filter((s) => !wanted.has(text(s.values.key) ?? s.id) && (num(s.values.week) ?? 0) >= fromWeek)
    .map((s) => s.id);
}

async function fillWeekly(
  ctx: ExtensionContext,
  assignment: {
    id: string;
    programId: string;
    classTypeId: string;
    classTypeName: string | null;
    startDate: string;
  },
  version: { version: number; values: Record<string, unknown> },
  run: readonly Week[],
  weeks: number,
  fromWeek: number,
  /**
   * Sessions in turn, dealt again (ADR 1680, decision 7): the sessions of `week` with these
   * numbers have had their class, and with any session a member has logged a set in they stay as
   * they were run, whatever the new deal gives their place.
   */
  ran?: { week: number; numbers: ReadonlySet<number> },
): Promise<{ count: number; stale: string[] }> {
  const same = version.values.sameSession === true;
  const programTitle = text(version.values.title) ?? "Program";
  const runWeeks = run.slice(0, weeks);
  const existing = new Map(
    (
      await all(
        ctx,
        SESSION,
        { field: "assignment", op: "eq", value: assignment.id },
        { field: "date", direction: "asc" },
        10_000,
      )
    ).items.map((s) => [text(s.values.key) ?? s.id, s]),
  );
  const saved = await savedWarmups(
    ctx,
    runWeeks.flatMap((w) => w.sessions),
  );
  const wanted = new Set<string>();
  const creates: Record<string, unknown>[] = [];
  const stale: string[] = [];
  let kept = 0;
  const done = new Set<string>();
  if (ran) {
    const toCome = [...existing.values()].filter((s) => (num(s.values.week) ?? 0) >= fromWeek);
    for (const s of toCome) {
      if (num(s.values.week) === ran.week && ran.numbers.has(num(s.values.number) ?? 0))
        done.add(s.id);
    }
    const logged = toCome.length
      ? await all(
          ctx,
          LOG,
          { field: "session", op: "in", value: toCome.map((s) => s.id) },
          { field: "date", direction: "desc" },
          SETS_READ_MAX,
        )
      : { items: [] as RecordShape[] };
    for (const l of logged.items) {
      const id = text(l.values.session);
      if (id) done.add(id);
    }
  }
  for (const [w, week] of runWeeks.entries()) {
    const sessions = same ? week.sessions.slice(0, 1) : week.sessions;
    for (const [position, written] of sessions.entries()) {
      const key = `${assignment.id}:${w + 1}:${position}`;
      wanted.add(key);
      if (w + 1 < fromWeek) continue;
      const session = withWarmup(written, saved);
      const values = {
        name: sessionLabel({
          classTypeName: assignment.classTypeName,
          number: position + 1,
          name: session.name,
          sessionsInWeek: sessions.length,
        }),
        programVersion: version.version,
        focus: session.focus ?? null,
        plan: session,
        programTitle,
      };
      const there = existing.get(key);
      if (there) {
        if (done.has(there.id)) continue;
        await ctx.ops.call("record.update", { object: SESSION, id: there.id, values });
      } else {
        creates.push({
          ...values,
          assignment: assignment.id,
          program: assignment.programId,
          kind: "class",
          classType: assignment.classTypeId,
          date: addDays(assignment.startDate, w * 7),
          week: w + 1,
          number: position + 1,
          weekly: true,
          position,
          key,
          ...(assignment.classTypeName ? { classTypeName: assignment.classTypeName } : {}),
        });
      }
    }
  }
  for (const [key, record] of existing) {
    if (wanted.has(key)) {
      kept += 1;
      continue;
    }
    // A week already run keeps its sessions, whatever the new version holds.
    if ((num(record.values.week) ?? 0) < fromWeek) {
      kept += 1;
      continue;
    }
    // Run or logged already: it stays, though the new deal has no place for it.
    if (done.has(record.id)) {
      kept += 1;
      continue;
    }
    // A week to come that the new version no longer has: named for whoever asked to delete. A
    // tool deletes nothing itself (the host holds a tool's delete for a person's approval).
    stale.push(record.id);
  }
  for (let start = 0; start < creates.length; start += SESSIONS_PER_BATCH) {
    await ctx.ops.call("record.createMany", {
      object: SESSION,
      records: creates.slice(start, start + SESSIONS_PER_BATCH),
    });
  }
  return { count: kept + creates.length, stale };
}

/**
 * The session numbers whose class has already been held in a week of a queue entry: a live weekly
 * class naming the number ran on a day of that week before `today`, or today at a time that has
 * come (a class with no time counts from the morning). A program published again at midday so
 * leaves the morning's class as it was run.
 */
async function ranThisWeek(
  ctx: ExtensionContext,
  classTypeId: string,
  start: string,
  week: number,
  today: string,
): Promise<Set<number>> {
  const monday = addDays(start, (week - 1) * 7);
  const now = timeInZone(new Date(), await gymZone(ctx));
  const ran = new Set<number>();
  for (const s of await seriesFor(ctx, classTypeId)) {
    for (let d = 0; d < 7; d += 1) {
      const date = addDays(monday, d);
      const held = date < today || (date === today && (s.time ?? "") <= now);
      if (held && runsOn(s, date)) ran.add(sessionNumberOf(s));
    }
  }
  return ran;
}

/** A program's published version, or null when it has never been published. */
async function publishedOf(
  ctx: ExtensionContext,
  programId: string,
): Promise<{ version: number; values: Record<string, unknown> } | null> {
  try {
    return await ctx.ops.call("record.version", { object: PROGRAM, id: programId });
  } catch (error) {
    if (error instanceof OpsCallError && error.code === "not_found") return null;
    throw error;
  }
}

/** Whole weeks from a Monday to the day before another. */
const weeksBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000 / 7);

export const classNext = defineTool({
  description:
    "Add a class's next program to its queue from a start week (a Monday): a new program with " +
    "the name given (title; 8 weeks unless weeks says otherwise, in the gym's first phase, with " +
    "as many sessions a week as the class's last program), or one already written (programId: " +
    "used as it is when it is this class's own and in no queue, otherwise a copy made for this " +
    "class of its published version (of its working copy when it was never published), which does not follow its original; " +
    "refused when it has a weekday or a load). A class has one program at a time: one that " +
    "starts the same week is refused, and so is one that starts before this week; one still running that week is ended the week before only " +
    "with cutShort; and the new one ends the day before a later one starts. A program not yet " +
    "published waits in the queue with no sessions, and its classes run none, until it is " +
    "published and x.programs.classRefresh is called. Returns what x.programs.classUnqueue " +
    "needs to take it back.",
  input: z
    .object({
      classTypeId: id,
      startDate: date,
      programId: id.optional().describe("A class program already written"),
      title: z.string().trim().min(1).max(200).optional().describe("A new program's name"),
      weeks: z.number().int().min(1).max(MAX_WEEKS).default(8).describe("A new program's length"),
      cutShort: z
        .boolean()
        .optional()
        .describe("End the program running then the week before this one starts"),
    })
    .refine((v) => Boolean(v.programId) !== Boolean(v.title), {
      message: "Name a program already written (programId) or a new one (title), not both",
    }),
  output: z.object({
    assignmentId: z.string(),
    programId: z.string(),
    title: z.string(),
    startDate: z.string(),
    endDate: z.string(),
    weeks: z.number(),
    published: z.boolean().describe("It has a published version, and its sessions are made"),
    sessions: z.number(),
    madeProgram: z.boolean().describe("The program was made by this call: new, or a copy"),
    shortened: z
      .object({ assignmentId: z.string(), title: z.string().nullable(), endDate: z.string() })
      .extend({ was: z.string().nullable().describe("Its last day before") })
      .nullable()
      .describe("The program cutShort ended early"),
  }),
  risk: "bulk-write",
  permission: "programs:assign",
  async handler(input, ctx) {
    if (mondayOf(input.startDate) !== input.startDate) {
      throw new OpsCallError(
        "invalid_input",
        "A class program starts on a Monday, the first day of its first week",
        { startDate: input.startDate, monday: mondayOf(input.startDate) },
      );
    }
    const className = await classTypeName(ctx, input.classTypeId);
    if (className === null) {
      throw new OpsCallError("not_found", "No such class", { classTypeId: input.classTypeId });
    }
    // Never a week already gone: its classes have run, and a program that has started is not
    // taken back. This week, already begun, is the earliest.
    const thisWeek = mondayOf(await gymToday(ctx));
    if (input.startDate < thisWeek) {
      throw new OpsCallError(
        "invalid_input",
        "A program cannot start before this week: choose this week or a later one",
        { startDate: input.startDate, earliest: thisWeek },
      );
    }
    const queue = (await queueOf(ctx, input.classTypeId)).map(queued).filter(liveQueued);
    const sameStart = queue.find((q) => q.startDate === input.startDate);
    if (sameStart) {
      throw new OpsCallError(
        "invalid_input",
        `${text(sameStart.record.values.title) ?? "Another program"} starts then: choose another date`,
        { assignmentId: sameStart.id, startDate: sameStart.startDate },
      );
    }
    const running = queue
      .filter(
        (q) => q.startDate < input.startDate && (q.endDate ?? "9999-12-31") >= input.startDate,
      )
      .sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
    if (running && !input.cutShort) {
      throw new OpsCallError(
        "invalid_input",
        `${text(running.record.values.title) ?? "Another program"} runs until ${running.endDate ?? "it ends"}: start after it, or end it the week before (cutShort)`,
        { assignmentId: running.id, startDate: running.startDate, endDate: running.endDate },
      );
    }
    const after = queue
      .filter((q) => q.startDate > input.startDate)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];

    // The program: one already written, a copy of it for this class, or a new one.
    let programId: string;
    let title: string;
    let madeProgram = false;
    let written: Layout;
    if (input.programId) {
      const source = await ctx.ops.call<RecordShape>("record.get", {
        object: PROGRAM,
        id: input.programId,
      });
      if (text(source.values.kind) !== "class") {
        throw new OpsCallError("invalid_input", "Only a class program is queued for a class", {
          programId: input.programId,
        });
      }
      title = text(source.values.title) ?? source.title ?? "Program";
      written = (source.values.layout ?? { weeks: [{ sessions: [] }] }) as Layout;
      refuseClassFaults(written, title);
      const itsQueues = await list(ctx, ASSIGNMENT, {
        filter: and(
          { field: "program", op: "eq", value: source.id },
          { field: "state", op: "in", value: ["generating", "active"] },
        ),
        limit: 1,
      });
      const own = text(source.values.classType) === input.classTypeId && !itsQueues.items.length;
      if (own) {
        programId = source.id;
      } else {
        // The copy is of what the source's classes run, its published version: changes still
        // being written in its working copy are not the program, and do not travel with it. One
        // never published has only its working copy.
        const v = (await publishedOf(ctx, source.id))?.values ?? source.values;
        written = (v.layout ?? written) as Layout;
        // Its title too is the version's, not a change still being written (review 2, finding 8).
        title = text(v.title) ?? title;
        refuseClassFaults(written, title);
        const copy = await ctx.ops.call<RecordShape>("record.create", {
          object: PROGRAM,
          values: {
            title,
            kind: "class",
            classType: input.classTypeId,
            theme: v.theme ?? null,
            guidance: v.guidance ?? null,
            layout: written,
            ...(v.sameSession === true ? { sameSession: true } : {}),
            ...(v.inTurn === true ? { inTurn: true } : {}),
            copiedFrom: source.id,
          },
        });
        programId = copy.id;
        madeProgram = true;
      }
    } else {
      title = input.title as string;
      // As many sessions a week as the class's last program, so its classes each find theirs.
      const last = [...queue].sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
      let perWeek = 1;
      if (last) {
        const lastProgram = text(last.record.values.program);
        if (lastProgram) {
          const record = await ctx.ops.call<RecordShape>("record.get", {
            object: PROGRAM,
            id: lastProgram,
          });
          const first = ((record.values.layout ?? null) as Layout | null)?.weeks[0];
          perWeek = Math.max(1, Math.min(MAX_SESSIONS_PER_WEEK, first?.sessions.length ?? 1));
        }
      }
      const phases = await list(ctx, PHASE, {
        sort: { field: "order", direction: "asc" },
        limit: 1,
      });
      const phase = phases.items[0]?.id;
      const blank = () => ({ sessions: Array.from({ length: perWeek }, () => ({ blocks: [] })) });
      written = {
        weeks: Array.from({ length: input.weeks }, (_, w) =>
          phase && w > 0 ? { repeat: true, sessions: [] } : blank(),
        ),
        ...(phase ? { phases: [{ phase, from: 1, to: input.weeks }] } : {}),
      };
      const made = await ctx.ops.call<RecordShape>("record.create", {
        object: PROGRAM,
        values: { title, kind: "class", classType: input.classTypeId, layout: written },
      });
      programId = made.id;
      madeProgram = true;
    }

    const version = madeProgram ? null : await publishedOf(ctx, programId);
    const dealt = version ? await classRun(ctx, version.values, input.classTypeId) : null;
    const run = dealt?.run ?? [];
    const length = version ? Math.max(1, run.length) : written.weeks.length;
    const room = after ? weeksBetween(input.startDate, after.startDate) : length;
    const weeks = Math.max(1, Math.min(length, room));
    const endDate = addDays(input.startDate, weeks * 7 - 1);

    let shortened: {
      assignmentId: string;
      title: string | null;
      endDate: string;
      was: string | null;
    } | null = null;
    if (running) {
      shortened = {
        assignmentId: running.id,
        title: text(running.record.values.title),
        endDate: addDays(input.startDate, -1),
        was: running.endDate,
      };
      await ctx.ops.call("record.update", {
        object: ASSIGNMENT,
        id: running.id,
        values: { endDate: shortened.endDate },
      });
    }
    const assignment = await ctx.ops.call<RecordShape>("record.create", {
      object: ASSIGNMENT,
      values: {
        title: `${title} for ${className}`,
        program: programId,
        ...(version ? { programVersion: version.version } : {}),
        kind: "class",
        classType: input.classTypeId,
        startDate: input.startDate,
        endDate,
        weekly: true,
        ...(version?.values.sameSession === true ? { sameSession: true } : {}),
        ...(dealt?.numbers ? { inTurn: true, turnNumbers: dealt.numbers } : {}),
        ...(ctx.caller?.kind === "staff"
          ? { assignedBy: ctx.caller.userId, assignedByName: ctx.caller.name }
          : {}),
      },
    });
    const sessions = version
      ? (
          await fillWeekly(
            ctx,
            {
              id: assignment.id,
              programId,
              classTypeId: input.classTypeId,
              classTypeName: className,
              startDate: input.startDate,
            },
            version,
            run,
            weeks,
            1,
          )
        ).count
      : 0;
    await ctx.ops.call("record.update", {
      object: ASSIGNMENT,
      id: assignment.id,
      from: "generating",
      values: { state: "active", sessionCount: sessions },
    });
    return {
      assignmentId: assignment.id,
      programId,
      title,
      startDate: input.startDate,
      endDate,
      weeks,
      published: Boolean(version),
      sessions,
      madeProgram,
      shortened,
    };
  },
});

export const classRefresh = defineTool({
  description:
    "Bring a class program's place in its class's queue up to its published version: called " +
    "after publishing it. For each queue entry of the program that is running or to come, the " +
    "sessions of this week and the weeks after are rewritten from the published version (made " +
    "where there were none), the weeks already run are left as they were, and its last day " +
    "follows the program's length, never past the day before the next program starts. An entry " +
    "already on that version is not rewritten. Returns each entry it brought up to date, and the " +
    "sessions of weeks to come that the new version no longer has (staleSessionIds), also for " +
    "an entry already on it, so a call again finishes deletes that failed: it deletes nothing " +
    "itself, so delete each with record.delete.",
  input: z.object({
    programId: id,
  }),
  output: z.object({
    programVersion: z.number().nullable().describe("The published version; null when none"),
    refreshed: z.array(
      z.object({
        assignmentId: z.string(),
        classTypeId: z.string().nullable(),
        fromWeek: z.number().describe("The first week rewritten"),
        sessions: z.number(),
        endDate: z.string(),
      }),
    ),
    staleSessionIds: z
      .array(z.string())
      .describe("Sessions of weeks to come the new version no longer has: delete each"),
  }),
  risk: "bulk-write",
  permission: "programs:assign",
  async handler(input, ctx) {
    const version = await publishedOf(ctx, input.programId);
    if (!version) return { programVersion: null, refreshed: [], staleSessionIds: [] };
    const day = await gymToday(ctx);
    const entries = await list(ctx, ASSIGNMENT, {
      filter: and(
        { field: "program", op: "eq", value: input.programId },
        { field: "weekly", op: "eq", value: true },
        { field: "state", op: "in", value: ["generating", "active"] },
      ),
      sort: { field: "startDate", direction: "asc" },
      limit: 50,
    });
    const refreshed = [];
    const staleSessionIds: string[] = [];
    for (const entry of entries.items) {
      const start = text(entry.values.startDate) ?? "";
      const classTypeId = text(entry.values.classType);
      const ends = text(entry.values.endDate);
      if (!classTypeId || (ends && ends < day)) continue;
      // An entry already in turn keeps the numbers it was dealt over (ADR 1680, decision 6): the
      // timetable changed since moves no week, no end date and no session already run.
      const dealt = await classRun(
        ctx,
        version.values,
        classTypeId,
        text(entry.values.turnNumbers),
      );
      const run = dealt.run;
      const length = Math.max(1, run.length);
      const after = (await queueOf(ctx, classTypeId))
        .map(queued)
        .filter((q) => liveQueued(q) && q.startDate > start)
        .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
      const room = after ? weeksBetween(start, after.startDate) : length;
      const weeks = Math.max(1, Math.min(length, room));
      const endDate = addDays(start, weeks * 7 - 1);
      const fromWeek = Math.max(1, weekOfProgram(start, day) ?? 1);
      // Already on the version (an earlier call rewrote it): nothing is rewritten, but sessions of
      // weeks to come it no longer has are named again, so a delete that failed is finished on
      // the next call (Try again after Publish, review 2 finding 3).
      if (num(entry.values.programVersion) === version.version) {
        staleSessionIds.push(...(await staleOf(ctx, entry.id, version, run, weeks, fromWeek)));
        continue;
      }
      const className = await classTypeName(ctx, classTypeId);
      const filled = await fillWeekly(
        ctx,
        {
          id: entry.id,
          programId: input.programId,
          classTypeId,
          classTypeName: className,
          startDate: start,
        },
        version,
        run,
        weeks,
        fromWeek,
        dealt.numbers === null
          ? undefined
          : { week: fromWeek, numbers: await ranThisWeek(ctx, classTypeId, start, fromWeek, day) },
      );
      const sessions = filled.count;
      staleSessionIds.push(...filled.stale);
      const programTitle = text(version.values.title) ?? "Program";
      await ctx.ops.call("record.update", {
        object: ASSIGNMENT,
        id: entry.id,
        values: {
          title: `${programTitle}${className ? ` for ${className}` : ""}`,
          programVersion: version.version,
          endDate,
          sessionCount: sessions,
          sameSession: version.values.sameSession === true,
          inTurn: dealt.numbers !== null,
          turnNumbers: dealt.numbers,
        },
      });
      refreshed.push({ assignmentId: entry.id, classTypeId, fromWeek, sessions, endDate });
    }
    return { programVersion: version.version, refreshed, staleSessionIds };
  },
});

export const classUnqueue = defineTool({
  description:
    "Take a program that has not started out of its class's queue: the way back from " +
    "x.programs.classNext. Its queue entry is cancelled, so no class runs its sessions. With " +
    "restore, the program that was cut short for it gets its last day back. It deletes nothing " +
    "itself: it answers with the sessions to delete (staleSessionIds) and, with removeProgram, " +
    "the program when it has never been published and is in no other queue " +
    "(removableProgramId); delete each with record.delete. Refused once its first week has begun, unless it was never published " +
    "(it has made no sessions): a program that has started is ended, not taken back.",
  input: z.object({
    assignmentId: id,
    restore: z
      .object({ assignmentId: id, endDate: date })
      .optional()
      .describe("The program cut short for it, and the last day it had"),
    removeProgram: z.boolean().default(false),
  }),
  output: z.object({
    removed: z.boolean(),
    staleSessionIds: z
      .array(z.string())
      .describe("Its sessions, which no class runs any more: delete each"),
    removableProgramId: z
      .string()
      .nullable()
      .describe("The program, when removeProgram was asked and nothing else uses it: delete it"),
    restored: z.boolean(),
  }),
  risk: "write",
  permission: "programs:assign",
  async handler(input, ctx) {
    const entry = await ctx.ops.call<RecordShape>("record.get", {
      object: ASSIGNMENT,
      id: input.assignmentId,
    });
    const day = await gymToday(ctx);
    const start = text(entry.values.startDate) ?? "";
    if (entry.values.weekly !== true || !liveQueued({ state: text(entry.values.state) })) {
      throw new OpsCallError("invalid_input", "This is not a program waiting in a class's queue", {
        assignmentId: input.assignmentId,
      });
    }
    // One that was never published has made no session: nothing of it has run, whatever its week.
    if (start <= day && num(entry.values.programVersion) !== null) {
      throw new OpsCallError(
        "invalid_input",
        "This program has started: a program that has started is ended, not taken back",
        { startDate: start },
      );
    }
    const sessions = await all(
      ctx,
      SESSION,
      { field: "assignment", op: "eq", value: entry.id },
      { field: "date", direction: "asc" },
      10_000,
    );
    await ctx.ops.call("record.update", {
      object: ASSIGNMENT,
      id: entry.id,
      values: { state: "cancelled" },
    });
    let restored = false;
    if (input.restore) {
      const other = await ctx.ops.call<RecordShape>("record.get", {
        object: ASSIGNMENT,
        id: input.restore.assignmentId,
      });
      // Only the one that ended the day before this started, and never past where it would
      // meet another program.
      const sameClass = text(other.values.classType) === text(entry.values.classType);
      const cut = text(other.values.endDate) === addDays(start, -1);
      const queue = sameClass
        ? (await queueOf(ctx, text(entry.values.classType) ?? "")).map(queued).filter(liveQueued)
        : [];
      const clash = overlapsOf(
        queue.filter((q) => q.id !== other.id),
        text(other.values.startDate) ?? "",
        input.restore.endDate,
      );
      if (sameClass && cut && !clash.length) {
        await ctx.ops.call("record.update", {
          object: ASSIGNMENT,
          id: other.id,
          values: { endDate: input.restore.endDate },
        });
        restored = true;
      }
    }
    let removableProgramId: string | null = null;
    const programId = text(entry.values.program);
    if (input.removeProgram && programId) {
      const others = await list(ctx, ASSIGNMENT, {
        filter: and(
          { field: "program", op: "eq", value: programId },
          { field: "state", op: "in", value: ["generating", "active", "ended"] },
        ),
        limit: 1,
      });
      if (!others.items.length && !(await publishedOf(ctx, programId))) {
        removableProgramId = programId;
      }
    }
    return {
      removed: true,
      staleSessionIds: sessions.items.map((s) => s.id),
      removableProgramId,
      restored,
    };
  },
});
