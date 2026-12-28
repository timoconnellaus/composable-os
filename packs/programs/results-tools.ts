// Tests, whole-workout results, body scans and goals (stage 172). Tests and results are ordinary
// records, read as a logged set is. A body scan and a goal are private (`customer.private`, ADRs
// 2030 and 2320): the person's own and their coach's now, by the host's rule, never by one here.
//
// A coach's writes of the private ones are tools of their own (`client…`), called by a person only
// (`humanOnly`): no AI writes one, and none waits where somebody else would read it to approve it.
import { defineTool, type ExtensionContext, OpsCallError, z } from "@composable-os/sdk";
import type { Session } from "./layout.ts";
import {
  type Better,
  beats,
  bestOfResults,
  exerciseCount,
  goalPercent,
  nextTestWeek,
  RESULT_MEASURES,
  type ResultMeasure,
  resultText,
  roundsValue,
  SCAN_NUMBERS_MAX,
  type ScanNumber,
  valueProblem,
  workoutScore,
} from "./results.ts";
import {
  all,
  and,
  COACH,
  classDateOf,
  date,
  type Filter,
  get,
  gymToday,
  id,
  isCustomer,
  list,
  num,
  personFilter,
  type RecordShape,
  sessionOf,
  sessionPerson,
  text,
} from "./tools.ts";

const TEST = "programs.test";
const RESULT = "programs.result";
const SCAN = "programs.scan";
const BODY_NUMBER = "programs.bodynumber";
const TARGET = "programs.target";
const SESSION = "programs.session";
const EXERCISE = "programs.exercise";
const LOG = "programs.log";

/** The most of a person's results, scans and sets one read works over. */
const RESULTS_MAX = 1000;
const SCANS_MAX = 200;
const SETS_MAX = 2000;

const personInput = id.optional().describe("Staff: the person. A member is always themselves.");
const clientInput = id.describe("The person, someone you coach now");
const key = z
  .string()
  .min(8)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/, "Letters, digits, - and _")
  .describe("Made by the screen and kept by it: a save sent twice makes one record");
const measure = z.enum(RESULT_MEASURES);
const done = z.object({ ok: z.literal(true) });

const invalid = (message: string, details?: Record<string, unknown>) =>
  new OpsCallError("invalid_input", message, details);

const staffCaller = (ctx: ExtensionContext) => (ctx.caller?.kind === "staff" ? ctx.caller : null);
const ops = (ctx: ExtensionContext) =>
  isCustomer(ctx)
    ? { create: "my.create", update: "my.update", remove: "my.delete" }
    : { create: "record.create", update: "record.update", remove: "record.delete" };
const isConflict = (error: unknown) => error instanceof OpsCallError && error.code === "conflict";

/** The day a result or a scan is for: the one given, never one still to come. */
async function dayOf(ctx: ExtensionContext, given: string | undefined): Promise<string> {
  const today = await gymToday(ctx);
  if (given && given > today) throw invalid("Pick today or a day before it", { today });
  return given ?? today;
}

async function settingsOf(ctx: ExtensionContext) {
  const { values } = await ctx.ops.call<{ values: Record<string, unknown> }>(
    "extensionSettings.mine",
    {},
  );
  return { scans: values.bodyScans === true, memberScans: values.memberScans === true };
}

// --- Tests and results ------------------------------------------------------------------------------

const testOut = z.object({
  id: z.string(),
  name: z.string(),
  measure,
  better: z.enum(["higher", "lower"]),
  againEvery: z.number().nullable().describe("Weeks until it is done again"),
  coachesOnly: z.boolean().describe("Only a coach adds its results"),
});
type Test = z.infer<typeof testOut>;

function testOf(record: RecordShape): Test {
  const v = record.values;
  return {
    id: record.id,
    name: text(v.name) ?? "",
    measure: (text(v.measure) ?? "score") as ResultMeasure,
    better: v.better === "lower" ? "lower" : "higher",
    againEvery: num(v.againEvery),
    coachesOnly: v.coachesOnly === true,
  };
}

const resultOut = z.object({
  id: z.string(),
  date: z.string(),
  measure,
  value: z
    .number()
    .describe("Kilograms, reps, seconds or metres; rounds and reps as rounds × 1000 + reps"),
  text: z.string().describe("As a person reads it: 8:42"),
  weightUsed: z.string().nullable(),
  scaling: z.enum(["written", "changed"]).nullable(),
  note: z.string().nullable(),
  recordedAs: z.string().nullable(),
  recordedByName: z.string().nullable(),
});
type Result = z.infer<typeof resultOut>;

function resultOf(record: RecordShape): Result {
  const v = record.values;
  const kind = (text(v.measure) ?? "score") as ResultMeasure;
  const value = num(v.value) ?? 0;
  return {
    id: record.id,
    date: text(v.date) ?? "",
    measure: kind,
    value,
    text: resultText(kind, value),
    weightUsed: text(v.weightUsed),
    scaling: v.scaling === "written" || v.scaling === "changed" ? v.scaling : null,
    note: text(v.note),
    recordedAs: text(v.recordedAs),
    recordedByName: text(v.recordedByName),
  };
}

const testWithResults = testOut.extend({
  mayAdd: z.boolean(),
  best: resultOut.nullable(),
  latest: resultOut.nullable(),
  next: z.string().nullable().describe("The Monday of the week it is due again"),
  results: z.array(resultOut).describe("Oldest first"),
});

export const tests = defineTool({
  description:
    "The gym's tests with a person's results in each: their best (the lowest where lower is " +
    "better, such as a time), their latest, every result oldest first, and the week it is due " +
    "again. And `workouts`: whole workouts they have a result for (a time, or rounds and reps), " +
    "the latest first. A member reads their own; staff name the person. Read-only.",
  input: z.object({ personId: personInput }),
  output: z.object({
    tests: z.array(testWithResults),
    workouts: z.array(
      z.object({
        key: z.string(),
        name: z.string(),
        best: resultOut,
        latest: resultOut,
        results: z.array(resultOut),
      }),
    ),
    capped: z.boolean(),
  }),
  risk: "read",
  audiences: ["staff", "customer"],
  permission: COACH,
  async handler(input, ctx) {
    const person = personFilter(ctx, input.personId);
    const [found, results] = await Promise.all([
      all(ctx, TEST, undefined, { field: "name", direction: "asc" }, 200),
      all(ctx, RESULT, and(person), { field: "date", direction: "desc" }, RESULTS_MAX),
    ]);
    const oldestFirst = [...results.items].reverse();
    const byWorkout = new Map<string, RecordShape[]>();
    for (const r of oldestFirst) {
      const workout = text(r.values.workoutKey);
      if (workout) byWorkout.set(workout, [...(byWorkout.get(workout) ?? []), r]);
    }
    return {
      tests: found.items.map(testOf).map((test) => {
        // A result from when the test was measured another way is not compared with these.
        const mine = oldestFirst
          .filter((r) => r.values.test === test.id && r.values.measure === test.measure)
          .map(resultOf);
        const latest = mine.at(-1) ?? null;
        return {
          ...test,
          mayAdd: !isCustomer(ctx) || !test.coachesOnly,
          best: bestOfResults(test.better, mine),
          latest,
          next: latest && test.againEvery ? nextTestWeek(latest.date, test.againEvery) : null,
          results: mine,
        };
      }),
      workouts: [...byWorkout.entries()]
        .map(([workout, records]) => {
          const mine = records.map(resultOf);
          const latest = mine.at(-1) as Result;
          return {
            key: workout,
            name: text(records.at(-1)?.values.workoutName) ?? "Workout",
            best: bestOfResults(latest.measure === "time" ? "lower" : "higher", mine) ?? latest,
            latest,
            results: mine,
          };
        })
        .sort((a, b) => b.latest.date.localeCompare(a.latest.date)),
      capped: results.capped,
    };
  },
});

/** The result with this key, which a member reads only of their own. */
async function resultBy(
  ctx: ExtensionContext,
  resultKey: string,
  person: string | null,
): Promise<RecordShape | null> {
  const page = await list(ctx, RESULT, {
    filter: and(
      { field: "resultKey", op: "eq", value: resultKey },
      person ? { field: "person", op: "eq", value: person } : null,
    ) as Filter,
    limit: 1,
  });
  return page.items[0] ?? null;
}

/** What a session's workout is scored in, or a refusal saying it has no one result. */
function scoreOf(record: RecordShape) {
  return record.values.source === "own" ? null : workoutScore(record.values.plan as Session | null);
}

/** The words of a session a result keeps: its name, or its class's. */
const workoutName = (record: RecordShape) =>
  text(record.values.name) ?? text(record.values.classTypeName) ?? "Workout";

export const resultSave = defineTool({
  description:
    "Save a person's result: of one of the gym's tests (testId), or of a whole session's " +
    "workout done for time or for rounds (sessionId; on a class session staff name the " +
    "person). Give `value` in the measure's unit (kilograms, reps, seconds, metres, a score), " +
    "or rounds and reps. One result a test a day and one a session: saving again changes it. " +
    "A member saves their own, and not in a test only coaches add to. A result of the past is " +
    "dated. Returns it.",
  input: z.object({
    testId: id.optional(),
    sessionId: id.optional(),
    personId: personInput,
    date: date.optional().describe("The day it was done; left out, today or the session's day"),
    value: z.number().min(0).max(1_000_000).optional(),
    rounds: z.number().int().min(0).max(999).optional(),
    reps: z.number().int().min(0).max(999).optional().describe("Reps past the last whole round"),
    weightUsed: z.string().trim().max(60).optional().describe("As they say it: 43 kg"),
    scaling: z.enum(["written", "changed"]).optional().describe("Done as written, or changed"),
    note: z.string().trim().max(500).optional(),
  }),
  output: resultOut,
  risk: "write",
  audiences: ["staff", "customer"],
  permission: COACH,
  customerFields: {
    [RESULT]: [
      "label",
      "test",
      "session",
      "workoutKey",
      "workoutName",
      "measure",
      "value",
      "weightUsed",
      "scaling",
      "date",
      "note",
      "recordedAs",
      // Only ever cleared: a result the member changes is theirs, not the coach's any more.
      "recordedBy",
      "recordedByName",
      "resultKey",
    ],
  },
  async handler(input, ctx) {
    if (Boolean(input.testId) === Boolean(input.sessionId)) {
      throw invalid("Name a test or a session, one of them");
    }
    let kind: ResultMeasure;
    let name: string;
    let day: string;
    let person: string | null;
    let about: Record<string, unknown>;
    if (input.testId) {
      const test = testOf(await get(ctx, TEST, input.testId));
      if (isCustomer(ctx) && test.coachesOnly) {
        throw new OpsCallError("forbidden", `Your coach adds your result for ${test.name}`);
      }
      personFilter(ctx, input.personId);
      person = isCustomer(ctx) ? null : (input.personId as string);
      day = await dayOf(ctx, input.date);
      kind = test.measure;
      name = test.name;
      about = { test: test.id, resultKey: `${test.id}@${day}` };
    } else {
      // A session the caller may not read is not found, as for logging on it.
      const record = await get(ctx, SESSION, input.sessionId as string);
      person = sessionPerson(ctx, record, input.personId);
      if (!isCustomer(ctx) && !person) throw invalid("A class session: name the person (personId)");
      const score = scoreOf(record);
      if (!score) throw invalid("This session has no part done for time or for rounds");
      const session = sessionOf(record);
      const today = await gymToday(ctx);
      day = classDateOf(session, input.date, today) ?? today;
      // One done early is dated the day it was done.
      if (day > today) day = today;
      kind = score.measure;
      name = workoutName(record);
      about = {
        session: record.id,
        workoutKey: score.key,
        workoutName: name,
        resultKey: `${record.id}@${session.weekly ? day : ""}`,
      };
    }
    const value =
      kind === "rounds" && input.rounds !== undefined
        ? roundsValue(input.rounds, input.reps ?? 0)
        : kind === "reps"
          ? (input.value ?? input.reps)
          : input.value;
    if (value === undefined) {
      throw invalid(kind === "rounds" ? "Say how many rounds" : "Give the result (value)");
    }
    const problem = valueProblem(kind, value);
    if (problem) throw invalid(problem);
    const caller = staffCaller(ctx);
    const values = {
      label: `${name}: ${resultText(kind, value)}`,
      ...about,
      measure: kind,
      value,
      weightUsed: input.weightUsed || null,
      scaling: input.scaling ?? null,
      date: day,
      note: input.note || null,
      recordedAs: caller ? "staff" : "self",
      recordedBy: caller?.userId ?? null,
      recordedByName: caller?.name ?? null,
    };
    const call = ops(ctx);
    const again = async () => {
      const before = await resultBy(ctx, String(about.resultKey), person);
      if (!before) return null;
      return resultOf(
        await ctx.ops.call<RecordShape>(call.update, { object: RESULT, id: before.id, values }),
      );
    };
    const changed = await again();
    if (changed) return changed;
    try {
      return resultOf(
        await ctx.ops.call<RecordShape>(call.create, {
          object: RESULT,
          values: { ...values, ...(person ? { person } : {}) },
        }),
      );
    } catch (error) {
      // Two saves at once: the database kept the first, and this one changes it.
      const kept = isConflict(error) ? await again() : null;
      if (!kept) throw error;
      return kept;
    }
  },
});

export const resultRemove = defineTool({
  description:
    "Take back a result of a test or a workout: to the Trash, where staff can restore it. A " +
    "member takes back their own, but not in a test only coaches add to; staff take back a " +
    "person's. For staff the approval policy may hold it " +
    "for a person: `waiting` says so.",
  input: z.object({ resultId: id }),
  output: z.object({ removed: z.boolean(), waiting: z.boolean() }),
  risk: "write",
  audiences: ["staff", "customer"],
  permission: COACH,
  async handler(input, ctx) {
    if (isCustomer(ctx)) {
      const of = text((await get(ctx, RESULT, input.resultId)).values.test);
      const test = of
        ? (await list(ctx, TEST, { filter: { field: "id", op: "eq", value: of }, limit: 1 }))
            .items[0]
        : null;
      if (test && testOf(test).coachesOnly) {
        const { name } = testOf(test);
        throw new OpsCallError("forbidden", `Only your coach can delete your result for ${name}`);
      }
    }
    try {
      await ctx.ops.call(ops(ctx).remove, { object: RESULT, id: input.resultId });
      return { removed: true, waiting: false };
    } catch (error) {
      if (!(error instanceof OpsCallError) || error.code !== "pending_approval") throw error;
      return { removed: false, waiting: true };
    }
  },
});

export const workoutResult = defineTool({
  description:
    "Whether a session's workout has one result (its last part done for time or for as many " +
    "rounds as possible), the person's result on it, and `last`: theirs the last time they did " +
    "the same workout, on any session. A member reads their own; staff name the person on a " +
    "class session. Read-only.",
  input: z.object({
    sessionId: id,
    personId: personInput,
    date: date.optional().describe("A queued class session (weekly): the class's date"),
  }),
  output: z.object({
    measure: z.enum(["time", "rounds"]).nullable().describe("Null when it has no one result"),
    result: resultOut.nullable(),
    last: resultOut.nullable(),
  }),
  risk: "read",
  audiences: ["staff", "customer"],
  permission: COACH,
  async handler(input, ctx) {
    const record = await get(ctx, SESSION, input.sessionId);
    const person = sessionPerson(ctx, record, input.personId);
    const score = scoreOf(record);
    if (!score) return { measure: null, result: null, last: null };
    if (!isCustomer(ctx) && !person) return { measure: score.measure, result: null, last: null };
    const session = sessionOf(record);
    const day = session.weekly ? classDateOf(session, input.date, await gymToday(ctx)) : null;
    const own = `${record.id}@${day ?? ""}`;
    const until = day ?? session.date;
    const page = await list(ctx, RESULT, {
      filter: and(
        { field: "workoutKey", op: "eq", value: score.key },
        until ? { field: "date", op: "lte", value: until } : null,
        person ? { field: "person", op: "eq", value: person } : null,
      ) as Filter,
      sort: { field: "date", direction: "desc" },
      limit: 20,
    });
    const mine = await resultBy(ctx, own, person);
    const last = page.items.find((r) => r.values.resultKey !== own);
    return {
      measure: score.measure,
      result: mine ? resultOf(mine) : null,
      last: last ? resultOf(last) : null,
    };
  },
});

// --- Body scans -------------------------------------------------------------------------------------

const bodyNumber = z.object({ id: z.string(), name: z.string(), unit: z.string().nullable() });
const scanOut = z.object({
  id: z.string(),
  date: z.string(),
  numbers: z.array(
    z.object({ id: z.string(), name: z.string(), unit: z.string().optional(), value: z.number() }),
  ),
  file: z.string().nullable().describe("The file kept with it, opened with photo.open"),
  addedAs: z.string().nullable(),
  addedByName: z.string().nullable(),
});

/** The numbers the gym uses, in its order. */
async function numbersUsed(ctx: ExtensionContext) {
  const page = await all(
    ctx,
    BODY_NUMBER,
    { field: "used", op: "eq", value: true },
    { field: "order", direction: "asc" },
    SCAN_NUMBERS_MAX,
  );
  return page.items.map((r) => ({
    id: r.id,
    name: text(r.values.name) ?? "",
    unit: text(r.values.unit) || null,
  }));
}

export const scans = defineTool({
  description:
    "A person's body scans, oldest first: each with its day, its numbers, who added it and the " +
    "file kept with it. `state` is on; off while the gym has not turned body scans on; child " +
    "for someone under 18; closed for staff who do not coach the person now. Only the person " +
    "and the coach they are with now ever read one: an assistant or an automation gets none. " +
    "`numbers` are the ones the gym uses. Read-only.",
  input: z.object({ personId: personInput }),
  output: z.object({
    state: z.enum(["on", "off", "child", "closed"]),
    mayAdd: z.boolean(),
    numbers: z.array(bodyNumber),
    scans: z.array(scanOut),
  }),
  risk: "read",
  audiences: ["staff", "customer"],
  permission: COACH,
  async handler(input, ctx) {
    const person = personFilter(ctx, input.personId);
    const settings = await settingsOf(ctx);
    const adult = await ctx.ops
      .call<{ may: boolean }>("record.adultMayKeep", {
        object: SCAN,
        ...(input.personId ? { personId: input.personId } : {}),
      })
      .catch((error: unknown) => {
        // Staff who do not look after them.
        if (error instanceof OpsCallError && error.code === "not_found") return null;
        throw error;
      });
    const none = { mayAdd: false, numbers: [], scans: [] };
    if (!adult) return { state: "closed" as const, ...none };
    const [numbers, found] = await Promise.all([
      numbersUsed(ctx),
      all(ctx, SCAN, and(person), { field: "date", direction: "desc" }, SCANS_MAX),
    ]);
    const state = !settings.scans ? "off" : adult.may ? "on" : "child";
    return {
      state: state as "on" | "off" | "child",
      mayAdd: state === "on" && numbers.length > 0 && (!isCustomer(ctx) || settings.memberScans),
      numbers,
      // Theirs to open and delete, even once the gym has turned scans off.
      scans: found.items.reverse().map((r) => ({
        id: r.id,
        date: text(r.values.date) ?? "",
        numbers: (r.values.numbers as { all?: ScanNumber[] } | null)?.all ?? [],
        file: text(r.values.file),
        addedAs: text(r.values.addedAs),
        addedByName: text(r.values.addedByName),
      })),
    };
  },
});

const scanInput = {
  key,
  date: date.optional().describe("The day of the scan; left out, today"),
  numbers: z
    .array(z.object({ id, value: z.number().min(0).max(100_000) }))
    .min(1)
    .max(SCAN_NUMBERS_MAX)
    .describe("Each number read off the scan, by the id `scans` gives it"),
  file: id.optional().describe("A picture or PDF of it, uploaded with photo.upload"),
};
const SCAN_REDACT = ["personId", "date", "numbers", "file"];

async function addScan(
  ctx: ExtensionContext,
  input: {
    key: string;
    date?: string | undefined;
    numbers: { id: string; value: number }[];
    file?: string | undefined;
  },
  person: string | null,
): Promise<{ ok: true }> {
  const settings = await settingsOf(ctx);
  if (!settings.scans) throw invalid("Body scans are turned off");
  if (!person && !settings.memberScans) {
    throw new OpsCallError("forbidden", "Your coach adds your body scans");
  }
  const used = await numbersUsed(ctx);
  const read = new Map(input.numbers.map((n) => [n.id, n.value]));
  if ([...read.keys()].some((n) => !used.some((u) => u.id === n))) {
    throw invalid("One of these numbers is not used here any more. Open the form again");
  }
  const day = await dayOf(ctx, input.date);
  const caller = staffCaller(ctx);
  const numbers = used.flatMap((n) => {
    const value = read.get(n.id);
    return value === undefined
      ? []
      : [{ id: n.id, name: n.name, ...(n.unit ? { unit: n.unit } : {}), value }];
  });
  try {
    await ctx.ops.call(ops(ctx).create, {
      object: SCAN,
      values: {
        label: "Body scan",
        date: day,
        numbers: { all: numbers },
        ...(input.file ? { file: input.file } : {}),
        addedAs: caller ? "staff" : "self",
        ...(caller ? { addedByName: caller.name } : {}),
        scanKey: input.key,
        ...(person ? { person } : {}),
      },
    });
  } catch (error) {
    // The same save sent twice: the first one made it.
    if (!isConflict(error)) throw error;
  }
  return { ok: true };
}

const scanAddWords =
  "the numbers read off it by a person, for the ones the gym uses, and optionally a picture or " +
  "PDF of it. Seen only by the person and the coach they are with now. Refused while the gym " +
  "has body scans off, and for anyone under 18.";

export const scanAdd = defineTool({
  description: `A member adds a body scan of their own, where the gym lets members: ${scanAddWords}`,
  input: z.object(scanInput),
  output: done,
  risk: "write",
  audiences: ["customer"],
  redact: ["date", "numbers", "file"],
  customerFields: {
    [SCAN]: ["label", "date", "numbers", "file", "addedAs", "scanKey"],
  },
  handler: (input, ctx) => addScan(ctx, input, null),
});

export const clientScanAdd = defineTool({
  description: `A coach adds a body scan of someone they coach now: ${scanAddWords}`,
  input: z.object({ ...scanInput, personId: clientInput }),
  output: done,
  risk: "write",
  humanOnly: true,
  permission: COACH,
  redact: SCAN_REDACT,
  handler: (input, ctx) => addScan(ctx, input, input.personId),
});

async function remove(ctx: ExtensionContext, object: string, recordId: string) {
  await ctx.ops.call(ops(ctx).remove, { object, id: recordId });
  return { ok: true as const };
}

export const scanRemove = defineTool({
  description:
    "A member deletes one of their body scans, with the file kept with it. It cannot be brought " +
    "back.",
  input: z.object({ scanId: id }),
  output: done,
  risk: "write",
  audiences: ["customer"],
  handler: (input, ctx) => remove(ctx, SCAN, input.scanId),
});

export const clientScanRemove = defineTool({
  description:
    "A coach deletes a body scan of someone they coach now, such as one added by mistake, with " +
    "the file kept with it.",
  input: z.object({ scanId: id }),
  output: done,
  risk: "write",
  humanOnly: true,
  permission: COACH,
  handler: (input, ctx) => remove(ctx, SCAN, input.scanId),
});

// --- Goals ------------------------------------------------------------------------------------------

const goalOut = z.object({
  id: z.string(),
  words: z.string().describe("The goal as it reads: Deadlift 100 kg"),
  kind: z.enum(["words", "number"]),
  by: z.string().nullable(),
  exerciseId: z.string().nullable(),
  testId: z.string().nullable(),
  measure: measure.nullable(),
  target: z.number().nullable(),
  start: z.number().nullable().describe("Their best when it was set"),
  now: z.number().nullable().describe("Their best now"),
  nowText: z.string().nullable(),
  percent: z.number().nullable().describe("How far along, 0 to 100; null for words alone"),
  reachedOn: z.string().nullable(),
  setAs: z.string().nullable(),
  setByName: z.string().nullable(),
  setOn: z.string().nullable(),
});
type Goal = z.infer<typeof goalOut>;

/** Every figure a goal is judged by, oldest first, with which way is better. */
interface Figures {
  name: string;
  measure: ResultMeasure;
  better: Better;
  figures: { date: string; value: number }[];
}

async function exerciseFigures(
  ctx: ExtensionContext,
  person: Filter | null,
  ids: readonly string[],
): Promise<Map<string, Figures>> {
  const out = new Map<string, Figures>();
  if (!ids.length) return out;
  const [bank, sets] = await Promise.all([
    list(ctx, EXERCISE, { filter: { field: "id", op: "in", value: [...ids] }, limit: 200 }),
    all(
      ctx,
      LOG,
      and({ field: "exercise", op: "in", value: [...ids] }, person),
      { field: "date", direction: "desc" },
      SETS_MAX,
    ),
  ]);
  for (const e of bank.items) {
    const { measure: kind, field } = exerciseCount(e.values.measure);
    out.set(e.id, {
      name: text(e.values.name) ?? "",
      measure: kind,
      better: "higher",
      figures: sets.items
        .filter((s) => s.values.exercise === e.id && (num(s.values[field]) ?? 0) > 0)
        // A weight held for no reps is not a lift.
        .filter((s) => kind !== "weight" || (num(s.values.actualReps) ?? 0) > 0)
        .map((s) => ({ date: text(s.values.date) ?? "", value: num(s.values[field]) ?? 0 }))
        .reverse(),
    });
  }
  return out;
}

async function testFigures(
  ctx: ExtensionContext,
  person: Filter | null,
  ids: readonly string[],
): Promise<Map<string, Figures>> {
  const out = new Map<string, Figures>();
  if (!ids.length) return out;
  const [found, results] = await Promise.all([
    list(ctx, TEST, { filter: { field: "id", op: "in", value: [...ids] }, limit: 200 }),
    all(
      ctx,
      RESULT,
      and({ field: "test", op: "in", value: [...ids] }, person),
      { field: "date", direction: "desc" },
      RESULTS_MAX,
    ),
  ]);
  for (const test of found.items.map(testOf)) {
    out.set(test.id, {
      name: test.name,
      measure: test.measure,
      better: test.better,
      figures: results.items
        .filter((r) => r.values.test === test.id && r.values.measure === test.measure)
        .map((r) => ({ date: text(r.values.date) ?? "", value: num(r.values.value) ?? 0 }))
        .reverse(),
    });
  }
  return out;
}

/** The goals a person has, how far along each is and when each was reached. */
async function readGoals(ctx: ExtensionContext, person: Filter | null): Promise<Goal[]> {
  const page = await all(ctx, TARGET, and(person), { field: "setOn", direction: "desc" }, 200);
  const named = (field: string) => [
    ...new Set(page.items.map((r) => text(r.values[field])).filter((x): x is string => !!x)),
  ];
  const [exercises, measured] = await Promise.all([
    exerciseFigures(ctx, person, named("exercise")),
    testFigures(ctx, person, named("test")),
  ]);
  return page.items.map((r) => {
    const v = r.values;
    const about = exercises.get(text(v.exercise) ?? "") ?? measured.get(text(v.test) ?? "");
    const kind = text(v.measure) as ResultMeasure | null;
    const target = num(v.target);
    const start = num(v.start);
    // A test measured another way since: the goal keeps its words and counts nothing new.
    const figures = about && about.measure === kind ? about.figures : [];
    const better: Better = v.better === "lower" ? "lower" : "higher";
    const now = bestOfResults(better, figures)?.value ?? null;
    const reached =
      target === null ? null : figures.find((f) => !beats(better, target, f.value))?.date;
    return {
      id: r.id,
      words: text(v.words) ?? "",
      kind: target === null ? ("words" as const) : ("number" as const),
      by: text(v.by),
      exerciseId: text(v.exercise),
      testId: text(v.test),
      measure: kind,
      target,
      start,
      now,
      nowText: now !== null && kind ? resultText(kind, now) : null,
      percent: target === null ? null : goalPercent({ better, start, now, target }),
      reachedOn: reached ?? text(v.doneOn),
      setAs: text(v.setAs),
      setByName: text(v.setByName),
      setOn: text(v.setOn),
    };
  });
}

export const targets = defineTool({
  description:
    "A person's goals, the newest first: in words, or a number to reach in an exercise or a " +
    "test, perhaps by a day; for a number, how far along they are and the day they reached it. " +
    "A goal reached stays in the list. A member reads their own; a coach those of someone they " +
    "coach now; an assistant or an automation gets none. Read-only.",
  input: z.object({ personId: personInput }),
  output: z.object({ goals: z.array(goalOut) }),
  risk: "read",
  audiences: ["staff", "customer"],
  permission: COACH,
  async handler(input, ctx) {
    return { goals: await readGoals(ctx, personFilter(ctx, input.personId)) };
  },
});

const targetInput = {
  goalId: id.optional().describe("A goal to change; left out, a new one"),
  key: key.optional().describe("A new goal's: a save sent twice makes one"),
  words: z.string().trim().min(1).max(200).optional().describe("A goal in words"),
  exerciseId: id.optional(),
  testId: id.optional(),
  target: z
    .number()
    .min(0)
    .max(1_000_000)
    .optional()
    .describe("The number to reach, in the exercise's or test's unit, as results are kept"),
  by: date.nullable().optional().describe("The day to reach it by"),
  done: z.boolean().optional().describe("A goal in words: reached, or not after all"),
};
const TARGET_REDACT = ["words", "exerciseId", "testId", "target", "by"];
const TARGET_FIELDS = [
  "words",
  "exercise",
  "test",
  "measure",
  "better",
  "target",
  "start",
  "by",
  "doneOn",
  "setAs",
  "setOn",
  "targetKey",
];

interface TargetIn {
  goalId?: string | undefined;
  key?: string | undefined;
  words?: string | undefined;
  exerciseId?: string | undefined;
  testId?: string | undefined;
  target?: number | undefined;
  by?: string | null | undefined;
  done?: boolean | undefined;
}

/** What a number goal reads as: Deadlift 100 kg, 2 km row in 8:00. */
const goalWords = (about: Figures, target: number) =>
  about.measure === "time" && about.better === "lower"
    ? `${about.name} in ${resultText(about.measure, target)}`
    : `${about.name} ${resultText(about.measure, target)}`;

async function saveTarget(
  ctx: ExtensionContext,
  input: TargetIn,
  person: string | null,
): Promise<{ ok: true }> {
  const today = await gymToday(ctx);
  const whose = person ? { field: "person", op: "eq", value: person } : null;
  const call = ops(ctx);
  const before = input.goalId ? await get(ctx, TARGET, input.goalId) : null;
  if (before && person && before.values.person !== person) {
    throw new OpsCallError("not_found", "They have no such goal");
  }
  const exercise = before ? text(before.values.exercise) : input.exerciseId;
  const test = before ? text(before.values.test) : input.testId;
  if (exercise && test) throw invalid("Name an exercise or a test, one of them");
  if (before && ((input.exerciseId ?? exercise) !== exercise || (input.testId ?? test) !== test)) {
    throw invalid("Set a new goal to aim at something else");
  }
  if (input.by && input.by < today && input.by !== text(before?.values.by)) {
    throw invalid("Pick a day from today on");
  }
  const values: Record<string, unknown> = {};
  if (input.by !== undefined) values.by = input.by;
  if (exercise || test) {
    if (input.done !== undefined) throw invalid("A goal with a number is reached by reaching it");
    if (input.target !== undefined) {
      const about = exercise
        ? (await exerciseFigures(ctx, whose, [exercise])).get(exercise)
        : (await testFigures(ctx, whose, [test as string])).get(test as string);
      if (!about) throw new OpsCallError("not_found", "That exercise or test is not here any more");
      const problem = valueProblem(about.measure, input.target);
      if (problem || (input.target === 0 && about.better === "higher")) {
        throw invalid(problem ?? "Pick a number to reach");
      }
      const now = bestOfResults(about.better, about.figures)?.value ?? null;
      if (now !== null && !beats(about.better, input.target, now)) {
        throw invalid(
          `${isCustomer(ctx) ? "You've" : "They've"} already done ${resultText(about.measure, now)}. ` +
            "Pick a number past it",
        );
      }
      Object.assign(values, {
        words: goalWords(about, input.target),
        target: input.target,
        measure: about.measure,
        better: about.better,
        ...(before ? {} : { start: now }),
      });
    } else if (!before) {
      throw invalid("Pick a number to reach");
    }
  } else {
    if (input.target !== undefined) throw invalid("Pick the exercise or test the number is for");
    if (!before && !input.words) throw invalid("Write the goal");
    if (input.words) values.words = input.words;
    if (input.done !== undefined) values.doneOn = input.done ? today : null;
  }
  if (before) {
    if (Object.keys(values).length) {
      await ctx.ops.call(call.update, { object: TARGET, id: before.id, values });
    }
    return { ok: true };
  }
  if (!input.key) throw invalid("A new goal needs a key");
  const caller = staffCaller(ctx);
  try {
    await ctx.ops.call(call.create, {
      object: TARGET,
      values: {
        ...values,
        ...(exercise ? { exercise } : {}),
        ...(test ? { test } : {}),
        setAs: caller ? "staff" : "self",
        setOn: today,
        ...(caller ? { setByName: caller.name } : {}),
        targetKey: input.key,
        ...(person ? { person } : {}),
      },
    });
  } catch (error) {
    if (!isConflict(error)) throw error;
  }
  return { ok: true };
}

const targetWords =
  "in words, or a number to reach in an exercise (its heaviest weight, most reps, longest time " +
  "or furthest) or in one of the gym's tests, perhaps by a day. Never a body number. Give goalId " +
  "to change one's words, number or day, or to say a goal in words is done.";

export const targetSave = defineTool({
  description: `A member sets or changes a goal of their own: ${targetWords}`,
  input: z.object(targetInput),
  output: done,
  risk: "write",
  audiences: ["customer"],
  redact: TARGET_REDACT,
  customerFields: { [TARGET]: TARGET_FIELDS },
  handler: (input, ctx) => saveTarget(ctx, input, null),
});

export const clientTargetSave = defineTool({
  description: `A coach sets or changes a goal of someone they coach now: ${targetWords}`,
  input: z.object({ ...targetInput, personId: clientInput }),
  output: done,
  risk: "write",
  humanOnly: true,
  permission: COACH,
  redact: ["personId", ...TARGET_REDACT],
  handler: (input, ctx) => saveTarget(ctx, input, input.personId),
});

export const targetRemove = defineTool({
  description: "A member deletes one of their goals.",
  input: z.object({ goalId: id }),
  output: done,
  risk: "write",
  audiences: ["customer"],
  handler: (input, ctx) => remove(ctx, TARGET, input.goalId),
});

export const clientTargetRemove = defineTool({
  description: "A coach deletes a goal of someone they coach now, such as one set by mistake.",
  input: z.object({ goalId: id }),
  output: done,
  risk: "write",
  humanOnly: true,
  permission: COACH,
  handler: (input, ctx) => remove(ctx, TARGET, input.goalId),
});
