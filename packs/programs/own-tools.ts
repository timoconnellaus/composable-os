// A member's own workouts (stage 143): what they read for their Training tab, and saving, keeping
// and deleting a workout. The phone holds the whole workout and says what it is now
// (`ownSave`): with no signal it goes on working, and when it joins up one call puts the session
// and its sets right, however many times or in what order the saves arrive. Who reads one is the
// host's rule (`customer.private`, ADR 2030); that members may make them at all is the gym's
// setting, checked here on the host.
import { defineTool, type ExtensionContext, OpsCallError, z } from "@composable-os/sdk";
import type { Session } from "./layout.ts";
import {
  type GoalNumber,
  goalProgress,
  itemLabel,
  itemsOf,
  kept,
  type LoggedOwnSet,
  MEASURES,
  type Measure,
  measureOf,
  OWN_EXERCISES_MAX,
  OWN_SETS_MAX,
  planOf,
  withGoal,
} from "./own.ts";
import { dateInZone } from "./timetable.ts";
import {
  all,
  and,
  date,
  type Filter,
  gymToday,
  gymZone,
  id,
  list,
  num,
  type RecordShape,
  text,
} from "./tools.ts";

const EXERCISE = "programs.exercise";
const SESSION = "programs.session";
const LOG = "programs.log";
const WORKOUT = "programs.workout";
const GOAL = "programs.goal";

/** Sets read for the bests and the last times; the newest first, so an older one is what is cut. */
const SETS_MAX = 2000;
/** Finished workouts offered to do again. */
const AGAIN_MAX = 20;

// --- What goes in and out -------------------------------------------------------------------------

const key = z
  .string()
  .min(8)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/, "Letters, digits, - and _")
  .describe("Made on the phone and kept by it: a save sent twice makes one record");
const changedAt = z
  .number()
  .int()
  .min(0)
  .max(8_640_000_000_000_000)
  .describe(
    "The phone's clock when it was last changed, in milliseconds: an older save is ignored",
  );
const measure = z.enum(MEASURES);
const setIn = z.object({
  reps: z.number().int().min(0).max(999).optional(),
  seconds: z.number().int().min(0).max(7200).optional(),
  load: z.number().min(0).max(1000).multipleOf(0.25).optional().describe("Kilograms"),
  metres: z.number().int().min(0).max(100_000).optional(),
  done: z.boolean().optional().describe("Ticked: it is logged"),
});
const itemIn = z.object({
  exerciseId: id.optional().describe("An exercise of the bank, or one of the member's own"),
  own: z
    .object({ key, name: z.string().trim().min(1).max(80), measure })
    .optional()
    .describe("An exercise the gym doesn't have: made the member's own the first time it is saved"),
  sets: z.array(setIn).min(1).max(OWN_SETS_MAX),
});
const exercisesIn = z.array(itemIn).max(OWN_EXERCISES_MAX);
const name = z.string().trim().min(1).max(80);

const setOut = z.object({
  reps: z.number().optional(),
  seconds: z.number().optional(),
  load: z.number().optional(),
  metres: z.number().optional(),
  done: z.boolean().optional(),
});
const itemOut = z.object({
  exercise: z.string(),
  name: z.string().nullable(),
  measure,
  sets: z.array(setOut),
});
const workoutOut = z.object({
  id: z.string(),
  key: z.string().nullable(),
  changedAt: z.number().nullable(),
  name: z.string().nullable(),
  exercises: z.array(itemOut),
});
const sessionOut = workoutOut.extend({
  date: z.string().nullable(),
  state: z.enum(["planned", "started", "done"]),
  startedAt: z.string().nullable(),
  minutes: z.number().nullable(),
  workoutKey: z.string().nullable(),
});
const goalOut = z.object({
  perWeek: z.number(),
  thisWeek: z.number().describe("Workouts finished this week, Monday to Sunday"),
  weeksInARow: z.number().describe("Weeks in a row the goal was met, up to this week or last"),
});

type ItemIn = z.infer<typeof itemIn>;
type OwnSession = z.infer<typeof sessionOut>;

// --- Reads the tools share ------------------------------------------------------------------------

interface OwnSettings {
  workouts: boolean;
  exercises: boolean;
  goal: number;
}
async function settingsOf(ctx: ExtensionContext): Promise<OwnSettings> {
  const { values } = await ctx.ops.call<{ values: Record<string, unknown> }>(
    "extensionSettings.mine",
    {},
  );
  return {
    workouts: values.ownWorkouts !== false,
    exercises: values.ownExercises !== false,
    goal: num(values.weeklyGoal) ?? 3,
  };
}

/** The one record of an object with this key, which a member reads only of their own. */
async function byKey(
  ctx: ExtensionContext,
  object: string,
  ownKey: string,
): Promise<RecordShape | null> {
  const page = await list(ctx, object, {
    filter: { field: "ownKey", op: "eq", value: ownKey },
    limit: 1,
  });
  return page.items[0] ?? null;
}

/** The exercises named, by id: their names and what a set of each records. */
async function exercisesBy(
  ctx: ExtensionContext,
  ids: readonly string[],
): Promise<Map<string, { name: string | null; measure: Measure }>> {
  const out = new Map<string, { name: string | null; measure: Measure }>();
  const wanted = [...new Set(ids)];
  for (let at = 0; at < wanted.length; at += 200) {
    const page = await list(ctx, EXERCISE, {
      filter: { field: "id", op: "in", value: wanted.slice(at, at + 200) },
      limit: 200,
    });
    for (const e of page.items)
      out.set(e.id, { name: text(e.values.name), measure: measureOf(e.values.measure) });
  }
  return out;
}

const loggedOwn = (r: RecordShape): LoggedOwnSet => ({
  exercise: text(r.values.exercise),
  setNumber: num(r.values.setNumber),
  reps: num(r.values.actualReps),
  seconds: num(r.values.actualSeconds),
  load: num(r.values.actualLoad),
  metres: num(r.values.actualDistance),
});

const stateOf = (r: RecordShape): OwnSession["state"] =>
  r.values.state === "done" ? "done" : text(r.values.startedAt) ? "started" : "planned";

/** Sessions of the member's own, with the sets logged on them. */
async function readSessions(
  ctx: ExtensionContext,
  records: readonly RecordShape[],
): Promise<OwnSession[]> {
  if (!records.length) return [];
  const logs = await all(
    ctx,
    LOG,
    { field: "session", op: "in", value: records.map((r) => r.id) },
    { field: "setNumber", direction: "asc" },
    records.length * OWN_EXERCISES_MAX * OWN_SETS_MAX,
  );
  const items = records.map((r) =>
    itemsOf(
      r.values.plan as Session | null,
      logs.items.filter((l) => l.values.session === r.id).map(loggedOwn),
    ),
  );
  const known = await exercisesBy(
    ctx,
    items.flatMap((list) => list.map((i) => i.exercise)),
  );
  return records.map((r, at) => ({
    id: r.id,
    key: text(r.values.ownKey),
    changedAt: num(r.values.changedAt),
    name: text(r.values.name),
    date: text(r.values.date),
    state: stateOf(r),
    startedAt: text(r.values.startedAt),
    minutes: num(r.values.minutes),
    workoutKey: text(r.values.workoutKey),
    exercises: (items[at] ?? []).map((i) => ({
      ...i,
      name: known.get(i.exercise)?.name ?? null,
      measure: known.get(i.exercise)?.measure ?? "weight_reps",
    })),
  }));
}

const OWN: Filter = { field: "source", op: "eq", value: "own" };
/** Theirs, whoever planned it: a class type's sessions are read by every member. */
const THEIRS: Filter = {
  or: [
    { field: "kind", op: "eq", value: "personal" },
    { field: "source", op: "eq", value: "import" },
  ],
};

/**
 * The day of every workout a member finished: a session of a program on the day they marked it, an
 * own workout on its own day, and a class they logged sets in (nobody marks a class done).
 */
async function finishedDays(ctx: ExtensionContext, zone: string): Promise<string[]> {
  const [sessions, logs] = await Promise.all([
    all(ctx, SESSION, THEIRS, { field: "date", direction: "desc" }, 1000),
    all(ctx, LOG, undefined, { field: "date", direction: "desc" }, SETS_MAX),
  ]);
  const days: string[] = [];
  const known = new Set<string>();
  for (const s of sessions.items) {
    known.add(s.id);
    if (s.values.state !== "done") continue;
    const at = text(s.values.completedAt);
    const day = text(s.values.source) || !at ? text(s.values.date) : dateInZone(new Date(at), zone);
    if (day) days.push(day);
  }
  const classes = new Set<string>();
  for (const l of logs.items) {
    const session = text(l.values.session);
    const day = text(l.values.date);
    // Past the oldest of their own sessions read, a set could be of one not read: left out.
    if (!session || !day || known.has(session) || text(l.values.assignment) === null) continue;
    if (sessions.capped && day <= (text(sessions.items.at(-1)?.values.date) ?? "")) continue;
    classes.add(`${session}|${day}`);
  }
  for (const c of classes) days.push(c.slice(c.indexOf("|") + 1));
  return days;
}

async function goalRecord(ctx: ExtensionContext): Promise<RecordShape | null> {
  return (await list(ctx, GOAL, { limit: 1 })).items[0] ?? null;
}
const numbersOf = (record: RecordShape | null): GoalNumber[] =>
  (record?.values.numbers as { all?: GoalNumber[] } | null | undefined)?.all ?? [];

async function goalOf(ctx: ExtensionContext, settings: OwnSettings, today: string) {
  const [record, days] = await Promise.all([
    goalRecord(ctx),
    finishedDays(ctx, await gymZone(ctx)),
  ]);
  return goalProgress(days, today, numbersOf(record), settings.goal);
}

// --- Reads ----------------------------------------------------------------------------------------

export const ownTraining = defineTool({
  description:
    "For the signed-in member: their own workouts. Whether the gym lets members make them and add " +
    "exercises of their own, their weekly goal (this week and the weeks in a row they met it, " +
    "counting every finished session, their own or not), the workouts they keep to do again, one " +
    "they have started or set up for today or later, and the ones they finished, newest first. " +
    "Each with its exercises and sets, so a phone starts one with no signal. Read-only.",
  input: z.object({}),
  output: z.object({
    today: z.string(),
    allowed: z.boolean().describe("The gym lets members make their own workouts"),
    ownExercises: z.boolean().describe("The gym lets them add an exercise it doesn't have"),
    goal: goalOut,
    workouts: z.array(
      workoutOut.extend({ lastDone: z.string().nullable().describe("The day last done") }),
    ),
    open: z.array(sessionOut).describe("Started and not finished, or set for today or later"),
    done: z.array(sessionOut).describe("Finished, newest first: at most 20"),
  }),
  risk: "read",
  audiences: ["customer"],
  async handler(_input, ctx) {
    const today = await gymToday(ctx);
    const settings = await settingsOf(ctx);
    const [goal, saved, planned, done] = await Promise.all([
      goalOf(ctx, settings, today),
      all(ctx, WORKOUT, undefined, { field: "changedAt", direction: "desc" }, 200),
      list(ctx, SESSION, {
        filter: and(
          OWN,
          { field: "state", op: "eq", value: "planned" },
          {
            or: [
              { field: "date", op: "gte", value: today },
              { field: "startedAt", op: "is_not_null" },
            ],
          },
        ) as Filter,
        sort: { field: "date", direction: "asc" },
        limit: 50,
      }),
      list(ctx, SESSION, {
        filter: and(OWN, { field: "state", op: "eq", value: "done" }) as Filter,
        sort: { field: "date", direction: "desc" },
        limit: AGAIN_MAX,
      }),
    ]);
    const plans = saved.items.map((w) => itemsOf(w.values.plan as Session | null));
    const known = await exercisesBy(
      ctx,
      plans.flatMap((items) => items.map((i) => i.exercise)),
    );
    const last = async (workoutKey: string | null) => {
      if (!workoutKey) return null;
      const page = await list(ctx, SESSION, {
        filter: and(
          OWN,
          { field: "state", op: "eq", value: "done" },
          { field: "workoutKey", op: "eq", value: workoutKey },
        ) as Filter,
        sort: { field: "date", direction: "desc" },
        limit: 1,
      });
      return text(page.items[0]?.values.date);
    };
    const recent = new Map<string, string | null>();
    for (const s of done.items) {
      const from = text(s.values.workoutKey);
      if (from && !recent.has(from)) recent.set(from, text(s.values.date));
    }
    const workouts = [];
    for (const [i, w] of saved.items.entries()) {
      const ownKey = text(w.values.ownKey);
      const seen = ownKey ? recent.get(ownKey) : null;
      workouts.push({
        id: w.id,
        key: ownKey,
        changedAt: num(w.values.changedAt),
        name: text(w.values.name),
        exercises: (plans[i] ?? []).map((e) => ({
          ...e,
          name: known.get(e.exercise)?.name ?? null,
          measure: known.get(e.exercise)?.measure ?? ("weight_reps" as const),
        })),
        // Not among the latest: asked for by itself, for the few that need it.
        lastDone: seen ?? (done.items.length < AGAIN_MAX || i >= 20 ? null : await last(ownKey)),
      });
    }
    const [open, finished] = await Promise.all([
      readSessions(ctx, planned.items),
      readSessions(ctx, done.items),
    ]);
    return {
      today,
      allowed: settings.workouts,
      ownExercises: settings.exercises,
      goal,
      workouts,
      open,
      done: finished,
    };
  },
});

export const ownBank = defineTool({
  description:
    "For the signed-in member: every exercise they can put in a workout, the gym's bank and their " +
    "own, by name; and for each one they have logged, the sets of the last time they did it, that " +
    "day, and their best before today's workout (heaviest, most reps, longest, furthest). What " +
    "the picker and the workout screen read, kept on the phone. Read-only.",
  input: z.object({
    exceptKey: key.optional().describe("Leave out the sets of this workout: the one under way"),
  }),
  output: z.object({
    exercises: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        measure,
        own: z.boolean(),
        lastDay: z.string().nullable(),
        last: z.array(setOut),
        best: z
          .object({
            load: z.number().nullable(),
            reps: z.number().nullable(),
            seconds: z.number().nullable(),
            metres: z.number().nullable(),
          })
          .nullable(),
      }),
    ),
  }),
  risk: "read",
  audiences: ["customer"],
  async handler(input, ctx) {
    const now = input.exceptKey ? await byKey(ctx, SESSION, input.exceptKey) : null;
    const [bank, logs] = await Promise.all([
      all(ctx, EXERCISE, undefined, { field: "name", direction: "asc" }, 5000),
      all(ctx, LOG, undefined, { field: "date", direction: "desc" }, SETS_MAX),
    ]);
    const byExercise = new Map<string, RecordShape[]>();
    for (const set of logs.items) {
      const exercise = text(set.values.exercise);
      if (!exercise || (now && set.values.session === now.id)) continue;
      const sets = byExercise.get(exercise) ?? [];
      sets.push(set);
      byExercise.set(exercise, sets);
    }
    return {
      exercises: bank.items.map((e) => {
        const sets = byExercise.get(e.id) ?? [];
        const latest = sets[0];
        const most = (field: string) => {
          const values = sets
            .map((s) => num(s.values[field]))
            .filter((n): n is number => n !== null);
          return values.length ? Math.max(...values) : null;
        };
        return {
          id: e.id,
          name: text(e.values.name) ?? "",
          measure: measureOf(e.values.measure),
          own: e.values.source === "own",
          lastDay: text(latest?.values.date),
          last: sets
            .filter(
              (s) =>
                s.values.session === latest?.values.session &&
                s.values.date === latest?.values.date,
            )
            .map(loggedOwn)
            .sort((a, b) => (a.setNumber ?? 0) - (b.setNumber ?? 0))
            .map((s) => ({
              ...(s.reps !== null ? { reps: s.reps } : {}),
              ...(s.seconds !== null ? { seconds: s.seconds } : {}),
              ...(s.load !== null ? { load: s.load } : {}),
              ...(s.metres !== null ? { metres: s.metres } : {}),
            })),
          best: sets.length
            ? {
                load: most("actualLoad"),
                reps: most("actualReps"),
                seconds: most("actualSeconds"),
                metres: most("actualDistance"),
              }
            : null,
        };
      }),
    };
  },
});

// --- Writes ---------------------------------------------------------------------------------------

/** Refuses a new workout, or a new kept one, where the gym has turned them off. */
function assertAllowed(settings: OwnSettings): void {
  if (settings.workouts) return;
  throw new OpsCallError(
    "forbidden",
    "Your gym has turned off making your own workouts. The ones you have are still here.",
    { rule: "own_workouts_off" },
  );
}

const sameName = (a: string | null, b: string) =>
  (a ?? "").trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The exercises a save names, each once, by id: the bank's and the member's own as they are, a new
 * one of their own made now. One they already have under the name is used, not made twice.
 */
async function resolveItems(
  ctx: ExtensionContext,
  settings: OwnSettings,
  items: readonly ItemIn[],
): Promise<{
  items: { exercise: string; sets: ItemIn["sets"] }[];
  measures: Map<string, Measure>;
  names: Map<string, string | null>;
}> {
  const fresh = items.flatMap((i) => (i.own && !i.exerciseId ? [i.own] : []));
  const mine = fresh.length
    ? (await all(ctx, EXERCISE, OWN, { field: "name", direction: "asc" }, 1000)).items
    : [];
  const made = new Map<string, string>();
  for (const own of fresh) {
    if (made.has(own.key)) continue;
    const have = mine.find(
      (e) => e.values.ownKey === own.key || sameName(text(e.values.name), own.name),
    );
    if (have) {
      made.set(own.key, have.id);
      continue;
    }
    if (!settings.exercises) {
      throw new OpsCallError(
        "forbidden",
        // Without its name: the audit row keeps a refusal's words, and staff read that (ADR 2030).
        "Your gym doesn't let members add exercises. Take out the one you added and pick one from the list.",
        { rule: "own_exercises_off" },
      );
    }
    const record = await create(ctx, EXERCISE, own.key, {
      name: own.name,
      measure: own.measure,
      source: "own",
      ownKey: own.key,
    });
    mine.push(record);
    made.set(own.key, record.id);
  }
  const resolved = items.map((i) => {
    const exercise = i.exerciseId ?? (i.own ? made.get(i.own.key) : undefined);
    if (!exercise)
      throw new OpsCallError("invalid_input", "Name each exercise", { rule: "no_exercise" });
    return { exercise, sets: i.sets };
  });
  const known = await exercisesBy(
    ctx,
    resolved.map((i) => i.exercise),
  );
  const seen = new Set<string>();
  const out: { exercise: string; sets: ItemIn["sets"] }[] = [];
  for (const item of resolved) {
    const exercise = known.get(item.exercise);
    if (!exercise) {
      throw new OpsCallError(
        "invalid_input",
        "One of these exercises is no longer in the gym's list. Take it out and save again.",
        { rule: "exercise_gone", exerciseId: item.exercise },
      );
    }
    // The same exercise twice (one they typed that they already had): one exercise, its first sets.
    if (seen.has(item.exercise)) continue;
    seen.add(item.exercise);
    out.push({ exercise: item.exercise, sets: item.sets.map((s) => kept(s, exercise.measure)) });
  }
  return {
    items: out,
    measures: new Map([...known].map(([k, v]) => [k, v.measure])),
    names: new Map([...known].map(([k, v]) => [k, v.name])),
  };
}

/** Makes a record under a phone's key; two saves at once make one, and both answer with it. */
async function create(
  ctx: ExtensionContext,
  object: string,
  ownKey: string,
  values: Record<string, unknown>,
): Promise<RecordShape> {
  try {
    return await ctx.ops.call<RecordShape>("my.create", { object, values });
  } catch (error) {
    if (!(error instanceof OpsCallError) || error.code !== "conflict") throw error;
    const found = await byKey(ctx, object, ownKey);
    if (!found) throw error;
    return found;
  }
}

/** An own session by its key, refusing one of a program: a member never rewrites those here. */
async function ownSession(ctx: ExtensionContext, ownKey: string): Promise<RecordShape | null> {
  const record = await byKey(ctx, SESSION, ownKey);
  return record?.values.source === "own" ? record : null;
}

const LOG_VALUES = [
  "item",
  "label",
  "date",
  "actualReps",
  "actualSeconds",
  "actualLoad",
  "actualDistance",
] as const;

export const ownSave = defineTool({
  description:
    "For the signed-in member: save a workout of their own, whole, as it is now: its name, day, " +
    "exercises in order with their sets, which sets are done, and whether it is set up for later " +
    "(planned), under way (started) or finished (done). The first save under a key makes it, each " +
    "later one changes it to match: a set ticked is logged, one no longer ticked is taken back. " +
    "Sending it twice, or an older save late, changes nothing. An exercise the gym doesn't have " +
    "is made the member's own when the gym allows it. No program and no coach is needed. Only " +
    "the member and the coach they are with now can read it. Returns the session's id.",
  input: z.object({
    key,
    changedAt,
    name,
    date: date.describe("The day it is done, or set for"),
    state: z.enum(["planned", "started", "done"]),
    startedAt: z.iso.datetime().optional(),
    minutes: z.number().int().min(0).max(1440).optional().describe("How long it took"),
    workoutKey: key.optional().describe("The saved workout it was made from"),
    exercises: exercisesIn,
  }),
  output: z.object({
    id: z.string(),
    saved: z.boolean().describe("False: a newer save was already there, and stays"),
    exercises: z
      .array(z.string())
      .describe("The exercises' ids in order, new ones of the member's own included"),
  }),
  risk: "write",
  audiences: ["customer"],
  redact: ["name", "exercises"],
  customerFields: {
    [EXERCISE]: ["name", "measure", "source", "ownKey"],
    [SESSION]: [
      "name",
      "kind",
      "date",
      "plan",
      "state",
      "completedAt",
      "source",
      "ownKey",
      "changedAt",
      "startedAt",
      "minutes",
      "workoutKey",
    ],
    [LOG]: [
      "label",
      "session",
      "exercise",
      "exerciseName",
      "item",
      "setNumber",
      "date",
      "recordedAs",
      "setKey",
      "source",
    ],
  },
  async handler(input, ctx) {
    const settings = await settingsOf(ctx);
    const before = await ownSession(ctx, input.key);
    // One already begun is finished, whatever the gym has changed since.
    if (!before) assertAllowed(settings);
    if (before && (num(before.values.changedAt) ?? 0) >= input.changedAt) {
      const items = itemsOf(before.values.plan as Session | null);
      return { id: before.id, saved: false, exercises: items.map((i) => i.exercise) };
    }
    if (input.state === "done" && !input.exercises.some((e) => e.sets.some((s) => s.done))) {
      throw new OpsCallError("invalid_input", "Tick a set you did before you finish.", {
        rule: "nothing_done",
      });
    }
    const { items, measures, names } = await resolveItems(ctx, settings, input.exercises);
    const values: Record<string, unknown> = {
      name: input.name,
      date: input.date,
      plan: planOf(input.name, items, measures),
      changedAt: input.changedAt,
      startedAt: input.startedAt ?? null,
      minutes: input.minutes ?? null,
      workoutKey: input.workoutKey ?? null,
    };
    const session =
      before ??
      (await create(ctx, SESSION, input.key, {
        ...values,
        // Not saved until its sets are: a call cut off here is finished by the next one.
        changedAt: 0,
        kind: "personal",
        source: "own",
        ownKey: input.key,
      }));

    // Its sets: logged as ticked, changed where the numbers did, taken back where un-ticked.
    const logged = await all(
      ctx,
      LOG,
      { field: "session", op: "eq", value: session.id },
      { field: "setNumber", direction: "asc" },
      OWN_EXERCISES_MAX * OWN_SETS_MAX * 2,
    );
    const at = (exercise: unknown, setNumber: unknown) => `${exercise}/${setNumber}`;
    const have = new Map(
      logged.items.map((l) => [at(l.values.exercise, num(l.values.setNumber)), l]),
    );
    for (const [i, item] of items.entries()) {
      const label = itemLabel(i);
      for (const [s, set] of item.sets.entries()) {
        if (!set.done) continue;
        const setNumber = s + 1;
        const row: Record<string, unknown> = {
          item: label,
          label: `${label} set ${setNumber}`,
          date: input.date,
          actualReps: set.reps ?? null,
          actualSeconds: set.seconds ?? null,
          actualLoad: set.load ?? null,
          actualDistance: set.metres ?? null,
        };
        const place = at(item.exercise, setNumber);
        const found = have.get(place);
        have.delete(place);
        if (found) {
          const changed = LOG_VALUES.filter((f) => (found.values[f] ?? null) !== row[f]);
          if (changed.length) {
            await ctx.ops.call("my.update", {
              object: LOG,
              id: found.id,
              values: Object.fromEntries(changed.map((f) => [f, row[f]])),
            });
          }
          continue;
        }
        const setKey = `${session.id}/${place}`;
        try {
          await ctx.ops.call("my.create", {
            object: LOG,
            values: {
              ...row,
              session: session.id,
              exercise: item.exercise,
              exerciseName: names.get(item.exercise) ?? null,
              setNumber,
              recordedAs: "self",
              source: "own",
              setKey,
            },
          });
        } catch (error) {
          // The same save twice at once: the other one has logged this set.
          if (!(error instanceof OpsCallError) || error.code !== "conflict") throw error;
        }
      }
    }
    for (const gone of have.values()) {
      await ctx.ops.call("my.delete", { object: LOG, id: gone.id });
    }

    // The session last, so `changedAt` is never ahead of what was logged. Finished stays finished.
    const was = text(session.values.state) ?? "planned";
    const finishing = input.state === "done" && was !== "done";
    const write = (move: boolean) =>
      ctx.ops.call("my.update", {
        object: SESSION,
        id: session.id,
        values: {
          ...values,
          ...(move ? { state: "done", completedAt: new Date().toISOString() } : {}),
        },
        ...(move ? { from: was } : {}),
      });
    try {
      await write(finishing);
    } catch (error) {
      if (!finishing || !(error instanceof OpsCallError) || error.code !== "conflict") throw error;
      // Two saves finished it at once: the other one moved it, and this one's words go on it.
      const now = await ownSession(ctx, input.key);
      if (now?.values.state !== "done") throw error;
      if ((num(now.values.changedAt) ?? 0) < input.changedAt) await write(false);
    }
    return { id: session.id, saved: true, exercises: items.map((i) => i.exercise) };
  },
});

export const ownDelete = defineTool({
  description:
    "For the signed-in member: delete a workout of their own, finished or not, with the sets " +
    "logged on it. It leaves their history, their bests and their weekly goal. Never a session " +
    "of a program. One that is not there changes nothing. It cannot be undone by the gym's " +
    "staff, who do not read it.",
  input: z.object({ key }),
  output: z.object({ deleted: z.boolean() }),
  risk: "write",
  audiences: ["customer"],
  async handler(input, ctx) {
    const session = await ownSession(ctx, input.key);
    if (!session) return { deleted: false };
    const logged = await all(
      ctx,
      LOG,
      { field: "session", op: "eq", value: session.id },
      { field: "setNumber", direction: "asc" },
      OWN_EXERCISES_MAX * OWN_SETS_MAX * 2,
    );
    for (const l of logged.items) await ctx.ops.call("my.delete", { object: LOG, id: l.id });
    await ctx.ops.call("my.delete", { object: SESSION, id: session.id });
    return { deleted: true };
  },
});

export const workoutSave = defineTool({
  description:
    "For the signed-in member: keep a workout to do again, or change one they keep: its name and " +
    "its exercises with their sets. Under a key, so saving it twice keeps one, and an older save " +
    "arriving late changes nothing. Theirs alone. Returns its id.",
  input: z.object({ key, changedAt, name, exercises: exercisesIn.min(1) }),
  output: z.object({ id: z.string(), saved: z.boolean() }),
  risk: "write",
  audiences: ["customer"],
  redact: ["name", "exercises"],
  customerFields: {
    [EXERCISE]: ["name", "measure", "source", "ownKey"],
    [WORKOUT]: ["ownKey"],
  },
  async handler(input, ctx) {
    const settings = await settingsOf(ctx);
    const before = await byKey(ctx, WORKOUT, input.key);
    if (!before) assertAllowed(settings);
    if (before && (num(before.values.changedAt) ?? 0) >= input.changedAt)
      return { id: before.id, saved: false };
    const { items, measures } = await resolveItems(ctx, settings, input.exercises);
    const values = {
      name: input.name,
      plan: planOf(input.name, items, measures),
      changedAt: input.changedAt,
    };
    const record =
      before ?? (await create(ctx, WORKOUT, input.key, { ...values, ownKey: input.key }));
    if (before) await ctx.ops.call("my.update", { object: WORKOUT, id: record.id, values });
    return { id: record.id, saved: true };
  },
});

export const workoutDelete = defineTool({
  description:
    "For the signed-in member: stop keeping a workout to do again. The times they did it stay in " +
    "their history. One that is not there changes nothing.",
  input: z.object({ key }),
  output: z.object({ deleted: z.boolean() }),
  risk: "write",
  audiences: ["customer"],
  async handler(input, ctx) {
    const record = await byKey(ctx, WORKOUT, input.key);
    if (!record) return { deleted: false };
    await ctx.ops.call("my.delete", { object: WORKOUT, id: record.id });
    return { deleted: true };
  },
});

export const goalSet = defineTool({
  description:
    "For the signed-in member: how many workouts a week they go for, 1 to 7, from this week on. " +
    "Weeks they already met on the number they had stay met. Returns this week against it and " +
    "the weeks in a row.",
  input: z.object({ perWeek: z.number().int().min(1).max(7) }),
  output: goalOut,
  risk: "write",
  audiences: ["customer"],
  customerFields: { [GOAL]: ["label"] },
  async handler(input, ctx) {
    const today = await gymToday(ctx);
    const settings = await settingsOf(ctx);
    const write = async (): Promise<void> => {
      const record = await goalRecord(ctx);
      const numbers = withGoal(numbersOf(record), input.perWeek, today, settings.goal);
      const values = { perWeek: input.perWeek, numbers: { all: numbers } };
      if (record) await ctx.ops.call("my.update", { object: GOAL, id: record.id, values });
      else
        await ctx.ops.call("my.create", {
          object: GOAL,
          values: { label: "Weekly goal", ...values },
        });
    };
    try {
      await write();
    } catch (error) {
      // Picked twice at once: the first made the record, and this one changes it.
      if (!(error instanceof OpsCallError) || error.code !== "conflict") throw error;
      await write();
    }
    return goalOf(ctx, settings, today);
  },
});
