// A program as data, for the operations that make, change and read one (`x.programs.programSave`,
// `x.programs.programGet`; ADR 0448, amended 2026-12-09). Programs are data: an agent reads a
// coach's document and saves the program through these operations over MCP; the product has no
// text form of a program. The shape is the layout's (`layout.ts`) in the words a coach's document
// uses, with each exercise named by its bank id or its exact bank name, and a level's exercises one
// list whatever its mode. The layout schema stays the rule: what is saved is checked against it.
import { validateDocument, z } from "@composable-os/sdk";
import { type BankExercise, norm } from "./draft.ts";
import {
  type Block,
  classProblems,
  type Item,
  LAYOUT_SCHEMA,
  type Layout,
  type Level,
  levelExercises,
  type Note,
  type Prescription,
  type Session,
  type SetTarget,
  weekProblems,
} from "./layout.ts";

const load = z
  .number()
  .min(0)
  .max(1000)
  .multipleOf(0.25)
  .optional()
  .describe("Kilograms added to the body (a vest, a belt, a bar), in quarters");
const rest = z.number().int().min(0).max(1800).optional().describe("Seconds of rest after the set");
const percent = z
  .number()
  .min(30)
  .max(110)
  .multipleOf(0.5)
  .optional()
  .describe("% of best: the load as a percentage of the person's one-rep max, 70");
const rpe = z
  .number()
  .min(1)
  .max(10)
  .multipleOf(0.5)
  .optional()
  .describe("How hard it should feel, RPE 1 to 10 in halves");

const SET = z
  .discriminatedUnion("kind", [
    z.object({
      kind: z.literal("reps"),
      reps: z.number().int().min(1).max(999).describe("Reps, or the bottom of a range"),
      repsMax: z
        .number()
        .int()
        .min(1)
        .max(999)
        .optional()
        .describe("The top of a range: 8-12 reps is reps 8, repsMax 12"),
      load,
      percent,
      rpe,
      tempo: z
        .string()
        .regex(/^[0-9X]{4}$/, "Four characters from 0-9 and X: 32X1")
        .optional()
        .describe(
          "Tempo as written, four characters: lowering, pause, lifting, pause, X for explosive (32X1)",
        ),
      rest,
    }),
    z.object({
      kind: z.literal("time"),
      seconds: z
        .number()
        .int()
        .min(1)
        .max(7200)
        .describe("Seconds of work: 30 sec is 30, 2 min is 120"),
      load,
      percent,
      rpe,
      rest,
    }),
    z.object({
      kind: z.literal("hold"),
      seconds: z.number().int().min(1).max(600).describe("Seconds each hold"),
      holds: z
        .number()
        .int()
        .min(2)
        .max(10)
        .optional()
        .describe(
          "Holds in the set when more than one: 4 reps with a 6 sec hold is seconds 6, holds 4",
        ),
      load,
      percent,
      rpe,
      rest,
    }),
    z.object({
      kind: z.literal("distance"),
      metres: z.number().int().min(1).max(100_000).describe("Metres: a 30 m carry is 30"),
      load,
      rpe,
      rest,
    }),
    z.object({
      kind: z.literal("max"),
      of: z.enum(["reps", "time"]).describe("As many reps as they can, or as long as they can"),
      load,
      percent,
      rpe,
      rest,
    }),
  ])
  .describe(
    "One set's target: reps (an exercise counted in reps), time (worked for seconds), hold (a static hold), distance (metres) or max (as many as they can). A class program carries no load: use percent or rpe",
  );

const PRESCRIPTION = z.object({
  exercise: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .describe(
      "The bank exercise: its id, or its exact name in the bank (case and punctuation aside). " +
        "A name the bank does not have is a problem, never guessed: add the exercise to the bank " +
        "first (record.create on programs.exercise) or use the bank's name for it",
    ),
  sets: z
    .array(SET)
    .min(1)
    .max(12)
    .describe(
      "One entry per set. An exercise in a block of 4 rounds has four sets: 4 rounds of 8 reps " +
        'is four of {"kind":"reps","reps":8}',
    ),
  note: z
    .string()
    .trim()
    .min(1)
    .max(300)
    .optional()
    .describe(
      "The coach's words beside the numbers, kept as written and shown to members: knees soft, a video link",
    ),
  rx: z
    .string()
    .trim()
    .max(160)
    .optional()
    .describe(
      "The target in the coach's own words, shown as written on the gym's TV and to members " +
        "in place of the sets read out: 20-30 sec, 4 reps with a 6 sec hold each rep, 45 sec " +
        "easy then 4 x 6 sec hard. Give it whenever the document says more than the sets " +
        "can (a range of seconds, one rep held longer, parts in a row, 2+1); the sets stay " +
        "the nearest numbers. Empty text: no target shown (a level that is only a choice of set-up)",
    ),
  eachSide: z.boolean().optional().describe("Done on each side: 8 each side"),
  byRound: z
    .boolean()
    .optional()
    .describe("In a rounds block: one set a round (R1, R2, R3); left out, one set done each round"),
  coachNote: z
    .string()
    .trim()
    .min(1)
    .max(600)
    .optional()
    .describe("For coaches only: never shown to a member or on the TV"),
});

const NOTE = z.object({
  text: z.string().trim().min(1).max(800),
  members: z
    .boolean()
    .optional()
    .describe(
      "true: shown to members (in the app and on the gym's TV). Left out: for coaches only, never shown to a member or on the TV",
    ),
});
const NOTES = z.array(NOTE).max(10).optional().describe("At most ten notes");

const LEVEL = z.object({
  level: z
    .number()
    .int()
    .min(1)
    .max(12)
    .describe("The level's number as the coach wrote it, 1 to 12; levels may skip (1, 3 and 5)"),
  exercises: z
    .array(PRESCRIPTION)
    .min(1)
    .max(5)
    .describe("The level's exercise; or two to five, done together or as alternatives (mode)"),
  mode: z
    .enum(["together", "alternatives"])
    .optional()
    .describe(
      "For two to five exercises: together (all of them, one after another; the default) or " +
        'alternatives (written "or" or "|": the member does one of them)',
    ),
  notes: NOTES,
});

const PROGRESSION = z
  .object({
    progression: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .describe(
        "The progression: its id, or its exact name (case and punctuation aside). Make it first " +
          "with x.programs.progressionWrite; a name not found is a problem, never guessed",
      ),
    from: z.number().int().min(1).max(12).describe("The first level this week covers"),
    to: z.number().int().min(1).max(12).describe("The last level this week covers"),
    levels: z
      .array(
        z.object({
          level: z.number().int().min(1).max(12).describe("The progression's level, 1 its first"),
          sets: z.array(SET).min(1).max(12).describe("The sets a person at this level does"),
          rx: PRESCRIPTION.shape.rx,
          note: PRESCRIPTION.shape.note,
          eachSide: PRESCRIPTION.shape.eachSide,
          byRound: PRESCRIPTION.shape.byRound,
          coachNote: PRESCRIPTION.shape.coachNote,
          exercises: z
            .array(PRESCRIPTION)
            .min(1)
            .max(5)
            .optional()
            .describe(
              "Only for a level of several exercises that do not all do the same: those with " +
                "sets of their own. One left out does the level's sets",
            ),
          notes: NOTES,
        }),
      )
      .min(1)
      .max(12)
      .describe(
        "The sets for each level. A person at a level with none does the nearest level below's",
      ),
  })
  .describe(
    "A progression's levels instead of exercises: each person does their own level's exercise, or " +
      "exercises (which ones, and whether all or one of them, is the progression's to say)",
  );

const ITEM = z
  .object({
    label: z
      .string()
      .trim()
      .min(1)
      .max(6)
      .describe("Its label as written (A1, B3, B4: numbers may skip); unique in its block"),
    exercises: z
      .array(PRESCRIPTION)
      .min(1)
      .max(5)
      .optional()
      .describe(
        "For everyone: one exercise, or two to five done together. Beside levels: what " +
          "everyone does whatever level they take",
      ),
    levels: z
      .array(LEVEL)
      .min(1)
      .max(12)
      .optional()
      .describe("Up to twelve levels, each its own number; a member takes one"),
    progression: PROGRESSION.optional(),
    name: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .optional()
      .describe("The movement's name, shown above it"),
    notes: NOTES,
  })
  .describe(
    "One item of a block: exercises for everyone, levels, or both (at least one); or a progression alone",
  );

const minutes = z.number().int().min(1).max(180);
const FORMAT = z
  .discriminatedUnion("kind", [
    z.object({
      kind: z.literal("rounds"),
      rounds: z.number().int().min(1).max(50),
      rest: z.number().int().min(0).max(1800).optional().describe("Seconds after each round"),
    }),
    z.object({
      kind: z.literal("everyMinute"),
      every: z.number().int().min(1).max(10).describe("Every N minutes: 1 is EMOM"),
      minutes: minutes.describe("Minutes in all"),
    }),
    z.object({ kind: z.literal("amrap"), minutes }),
    z.object({
      kind: z.literal("intervals"),
      rounds: z.number().int().min(1).max(100),
      work: z.number().int().min(1).max(1800).describe("Seconds of work"),
      rest: z.number().int().min(0).max(1800).describe("Seconds of rest"),
    }),
    z.object({ kind: z.literal("forTime"), cap: minutes.optional().describe("Cap in minutes") }),
    z.object({ kind: z.literal("practice"), minutes }),
    z.object({
      kind: z.literal("ladder"),
      from: z.number().int().min(1).max(100),
      to: z.number().int().min(1).max(100),
      step: z.number().int().min(1).max(50),
    }),
    z.object({
      kind: z.literal("deathBy"),
      from: z.number().int().min(1).max(50).optional().describe("Reps in the first minute"),
    }),
  ])
  .describe(
    "The kind of block and its settings: rounds, everyMinute (EMOM), amrap, intervals (work and rest, Tabata), forTime (optional cap), practice, ladder or deathBy",
  );

const BLOCK = z.object({
  label: z.string().trim().min(1).max(4).describe("A, B, …; unique in its session"),
  format: FORMAT.optional(),
  rounds: z
    .number()
    .int()
    .min(1)
    .max(50)
    .optional()
    .describe("The number of rounds when the coach gives one number"),
  name: z
    .string()
    .max(60)
    .optional()
    .describe("What the block is, beside its letter: Strength, Skill, Core circuit"),
  roundsText: z
    .string()
    .trim()
    .min(1)
    .max(160)
    .optional()
    .describe(
      "The rounds as written when they are more than a number (About 3-5 rounds, EMOM 10 min); shown to members",
    ),
  loading: z
    .string()
    .trim()
    .min(1)
    .max(600)
    .optional()
    .describe(
      "How the load or reps change across the rounds, shown to everyone: Wave loading: Round 1 = 10 reps, Round 2 = 6 reps, Round 3 = 4 reps",
    ),
  items: z.array(ITEM).min(1).max(12),
  notes: NOTES,
});

const SESSION = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .optional()
    .describe(
      "Its name, after its number: Press day, Pull day. Sessions are numbered by their order in the week",
    ),
  day: z
    .number()
    .int()
    .min(1)
    .max(7)
    .optional()
    .describe(
      "A client program only: day of its week, Monday 1 to Sunday 7, which dates the session from the start date. A class program has none: each weekly class runs a session by number",
    ),
  focus: z.string().trim().min(1).max(200).optional().describe("What the session is about"),
  warmup: z
    .object({
      saved: z
        .string()
        .trim()
        .min(1)
        .max(200)
        .optional()
        .describe(
          "A saved warm-up, by its id or exact name: reused as it is, no words or exercises here",
        ),
      text: z
        .string()
        .trim()
        .min(1)
        .max(1200)
        .optional()
        .describe("The warm-up's words as written"),
      exercises: z
        .array(PRESCRIPTION)
        .max(15)
        .optional()
        .describe("Bank exercises of the warm-up, with their sets"),
    })
    .optional(),
  blocks: z.array(BLOCK).max(10),
  notes: NOTES,
});

/** A whole program as data: what `programSave` takes and `programGet` returns. */
export const PROGRAM_DATA = z.object({
  title: z.string().trim().min(1).max(200),
  kind: z
    .enum(["class", "client", "course", "online"])
    .describe(
      "class: run in a class type's classes (a person assigns it to the class type); client: one " +
        "person's own; online (stored and read back as course): done by each person on their " +
        "own from the day they join, sold as a course",
    ),
  theme: z.string().trim().min(1).max(200).optional(),
  sessionsPerWeek: z
    .number()
    .int()
    .min(1)
    .max(7)
    .optional()
    .describe("Online: sessions a week, which spreads the suggested days"),
  where: z.enum(["home", "gym"]).optional().describe("Online: where it is done"),
  startLevel: z
    .enum(["pick", "test", "first"])
    .optional()
    .describe(
      "Online: how a person's starting level on a progression is set: each picks, a test on " +
        "day 1 (refused until assessments are built), or everyone at level 1",
    ),
  guidance: z
    .string()
    .trim()
    .min(1)
    .max(5000)
    .optional()
    .describe("Guidance for coaches on running it; never shown to members"),
  weeks: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(60).optional().describe("Week 1, Deload week"),
        repeat: z
          .boolean()
          .optional()
          .describe("Repeats the first week of its phase: no sessions of its own"),
        sessions: z.array(SESSION).max(14),
      }),
    )
    .min(1)
    .max(52)
    .describe(
      "Its weeks in order, each with its sessions; a program of one repeating week is one week",
    ),
  phases: z
    .array(
      z.object({
        phase: z
          .string()
          .trim()
          .min(1)
          .max(200)
          .describe("One of the gym's phases, by its id or exact name: Base, Build, Deload"),
        from: z.number().int().min(1).max(52).describe("Its first week, 1 the program's first"),
        to: z.number().int().min(1).max(52).describe("Its last week"),
      }),
    )
    .max(52)
    .optional()
    .describe("The program's phases in order, never sharing a week"),
  notes: NOTES,
});
export type ProgramData = z.infer<typeof PROGRAM_DATA>;

/** Something in a program that cannot be saved, where it is, and why. */
export interface ProgramProblem {
  path: string;
  message: string;
}

/** A record named by its id or its exact name. */
interface Named {
  id: string;
  name: string;
}

/** A record's id from its id or exact name, or why it cannot be found. */
function findNamed(
  list: readonly Named[],
  given: string,
  what: string,
): string | { problem: string } {
  const byId = list.find((x) => x.id === given);
  if (byId) return byId.id;
  const hits = list.filter((x) => norm(x.name) === norm(given));
  if (hits.length === 1) return (hits[0] as Named).id;
  return {
    problem: hits.length
      ? `${hits.length} ${what}s are called "${given}": name it by its id`
      : `no ${what} is called "${given}"`,
  };
}

/** The bank by id and by name as matched. */
function bankLookup(bank: readonly BankExercise[]) {
  const byId = new Map(bank.map((e) => [e.id, e]));
  const byName = new Map<string, BankExercise[]>();
  for (const e of bank) {
    const key = norm(e.name);
    byName.set(key, [...(byName.get(key) ?? []), e]);
  }
  return (exercise: string): BankExercise | string => {
    const byIdHit = byId.get(exercise);
    if (byIdHit) return byIdHit;
    const named = byName.get(norm(exercise)) ?? [];
    if (named.length === 1) return named[0] as BankExercise;
    if (named.length > 1) {
      return `${named.length} exercises in the bank are called "${exercise}": name it by its id`;
    }
    return `no exercise in the bank is called "${exercise}": add it to the bank first, or use the bank's name for it`;
  };
}

const notesOf = (notes: z.infer<typeof NOTES>): { notes?: Note[] } =>
  notes?.length
    ? { notes: notes.map((n) => ({ text: n.text, ...(n.members ? { members: true } : {}) })) }
    : {};

const clean = <T extends object>(value: T): T =>
  Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;

/**
 * A program's data as the layout the host keeps, with every exercise found in the bank, and the
 * problems that keep it from being saved: an exercise the bank does not have (never guessed), an
 * item with nothing in it, and whatever the layout schema refuses, each with where it is.
 */
export function layoutOf(
  data: ProgramData,
  bank: readonly BankExercise[],
  progressions: readonly { id: string; name: string }[] = [],
  named: { phases?: readonly Named[]; warmups?: readonly Named[] } = {},
): { layout: Layout; problems: ProgramProblem[] } {
  const find = bankLookup(bank);
  const findProgression = (named: string): string | null => {
    const byId = progressions.find((p) => p.id === named);
    if (byId) return byId.id;
    const hits = progressions.filter((p) => norm(p.name) === norm(named));
    return hits.length === 1 ? (hits[0] as { id: string }).id : null;
  };
  const problems: ProgramProblem[] = [];
  const prescribed = (
    p: Omit<z.infer<typeof PRESCRIPTION>, "exercise">,
  ): Omit<Prescription, "exercise"> => ({
    sets: p.sets.map((s) => clean({ ...s }) as SetTarget),
    ...(p.note ? { note: p.note } : {}),
    // Empty is kept: it says no target is shown here.
    ...(p.rx !== undefined ? { rx: p.rx } : {}),
    ...(p.eachSide ? { eachSide: true } : {}),
    ...(p.byRound ? { byRound: true } : {}),
    ...(p.coachNote ? { coachNote: { text: p.coachNote } } : {}),
  });
  const prescription = (p: z.infer<typeof PRESCRIPTION>, path: string): Prescription => {
    const found = find(p.exercise);
    if (typeof found === "string") problems.push({ path: `${path}.exercise`, message: found });
    return { exercise: typeof found === "string" ? p.exercise : found.id, ...prescribed(p) };
  };
  const phases = (data.phases ?? []).map((run, i) => {
    const found = findNamed(named.phases ?? [], run.phase, "phase");
    if (typeof found !== "string")
      problems.push({ path: `phases.${i}.phase`, message: found.problem });
    return { phase: typeof found === "string" ? found : run.phase, from: run.from, to: run.to };
  });
  const layout: Layout = {
    weeks: data.weeks.map((week, w) => ({
      ...(week.label ? { label: week.label } : {}),
      ...(week.repeat ? { repeat: true } : {}),
      sessions: week.sessions.map((session, s): Session => {
        const at = `weeks.${w}.sessions.${s}`;
        let saved: string | undefined;
        if (session.warmup?.saved) {
          const found = findNamed(named.warmups ?? [], session.warmup.saved, "saved warm-up");
          if (typeof found === "string") saved = found;
          else problems.push({ path: `${at}.warmup.saved`, message: found.problem });
        }
        const warmup = session.warmup
          ? clean({
              saved: saved ?? session.warmup.saved,
              text: session.warmup.text,
              exercises: session.warmup.exercises?.length
                ? session.warmup.exercises.map((p, i) =>
                    prescription(p, `${at}.warmup.exercises.${i}`),
                  )
                : undefined,
            })
          : undefined;
        return {
          ...(session.name ? { name: session.name } : {}),
          ...(session.day !== undefined ? { day: session.day } : {}),
          ...(session.focus ? { focus: session.focus } : {}),
          ...(warmup && (warmup.saved || warmup.text || warmup.exercises) ? { warmup } : {}),
          blocks: session.blocks.map((block, b): Block => {
            const bat = `${at}.blocks.${b}`;
            return {
              label: block.label,
              ...(block.format ? { format: clean({ ...block.format }) as Block["format"] } : {}),
              ...(block.name ? { name: block.name } : {}),
              ...(block.rounds ? { rounds: block.rounds } : {}),
              ...(block.roundsText ? { roundsText: block.roundsText } : {}),
              ...(block.loading ? { loading: block.loading } : {}),
              items: block.items.map((item, i): Item => {
                const iat = `${bat}.items.${i}`;
                if (item.progression) {
                  const g = item.progression;
                  const found = findProgression(g.progression);
                  if (!found) {
                    const twice = progressions.filter((x) => norm(x.name) === norm(g.progression));
                    problems.push({
                      path: `${iat}.progression`,
                      message: twice.length
                        ? `${twice.length} progressions are called "${g.progression}": name it by its id`
                        : `no progression is called "${g.progression}": make it first with x.programs.progressionWrite`,
                    });
                  }
                  if (item.exercises?.length || item.levels?.length) {
                    problems.push({
                      path: iat,
                      message: `item ${item.label} names a progression: it has no other exercises or levels`,
                    });
                  }
                  if (g.from > g.to) {
                    problems.push({ path: `${iat}.progression`, message: "from is after to" });
                  }
                  return {
                    kind: "progression",
                    label: item.label,
                    ...(item.name ? { name: item.name } : {}),
                    progression: found ?? g.progression,
                    from: g.from,
                    to: g.to,
                    levels: g.levels
                      .map((l, n) => ({
                        level: l.level,
                        ...prescribed(l),
                        ...(l.exercises
                          ? {
                              exercises: l.exercises.map((p, k) =>
                                prescription(p, `${iat}.levels.${n}.exercises.${k}`),
                              ),
                            }
                          : {}),
                        ...notesOf(l.notes),
                      }))
                      .sort((a, b) => a.level - b.level),
                    ...notesOf(item.notes),
                  };
                }
                const everyone = item.exercises?.map((p, k) =>
                  prescription(p, `${iat}.exercises.${k}`),
                );
                if (!item.levels?.length) {
                  if (!everyone?.length) {
                    problems.push({
                      path: iat,
                      message: `item ${item.label} has no exercises for everyone and no levels`,
                    });
                  }
                  return {
                    kind: "all",
                    label: item.label,
                    ...(item.name ? { name: item.name } : {}),
                    exercises: everyone ?? [],
                    ...notesOf(item.notes),
                  };
                }
                const levels = item.levels
                  .map((level, l): Level => {
                    const list = level.exercises.map((p, k) =>
                      prescription(p, `${iat}.levels.${l}.exercises.${k}`),
                    );
                    const notes = notesOf(level.notes);
                    return list.length === 1
                      ? {
                          mode: "one",
                          level: level.level,
                          exercise: list[0] as Prescription,
                          ...notes,
                        }
                      : {
                          mode: level.mode ?? "together",
                          level: level.level,
                          exercises: list,
                          ...notes,
                        };
                  })
                  .sort((a, b) => a.level - b.level);
                return {
                  kind: "levels",
                  label: item.label,
                  ...(item.name ? { name: item.name } : {}),
                  ...(everyone?.length ? { exercises: everyone } : {}),
                  levels,
                  ...notesOf(item.notes),
                };
              }),
              ...notesOf(block.notes),
            };
          }),
          ...notesOf(session.notes),
        };
      }),
    })),
    ...(phases.length ? { phases } : {}),
    ...notesOf(data.notes),
  };
  for (const p of weekProblems(layout)) problems.push(p);
  if (data.kind === "class") for (const p of classProblems(layout)) problems.push(p);
  const checked = validateDocument(LAYOUT_SCHEMA, layout);
  if (!checked.ok) {
    // An exercise the bank does not have is already said, in words that say what to do.
    const said = new Set(problems.map((p) => p.path));
    for (const issue of checked.issues) {
      const path = issue.path.join(".");
      if (!said.has(path)) problems.push({ path, message: issue.message });
    }
  }
  return { layout, problems };
}

/** A program's layout as data again, each exercise by its id: what `programSave` takes back. */
export function dataOf(
  values: {
    title: string;
    kind: ProgramData["kind"];
    theme?: string | null;
    guidance?: string | null;
    sessionsPerWeek?: number | null;
    where?: string | null;
    startLevel?: string | null;
  },
  layout: Layout,
): ProgramData {
  const prescribed = (x: Omit<Prescription, "exercise">) => ({
    sets: x.sets.map((s) => ({ ...s })),
    ...(x.note ? { note: x.note } : {}),
    ...(x.rx !== undefined ? { rx: x.rx } : {}),
    ...(x.eachSide ? { eachSide: true } : {}),
    ...(x.byRound ? { byRound: true } : {}),
    ...(x.coachNote ? { coachNote: x.coachNote.text } : {}),
  });
  const p = (x: Prescription) => ({ exercise: x.exercise, ...prescribed(x) });
  const notes = (n: Note[] | undefined) => (n?.length ? { notes: n.map((x) => ({ ...x })) } : {});
  return {
    title: values.title,
    kind: values.kind,
    ...(values.theme ? { theme: values.theme } : {}),
    ...(values.guidance ? { guidance: values.guidance } : {}),
    ...(values.sessionsPerWeek ? { sessionsPerWeek: values.sessionsPerWeek } : {}),
    ...(values.where === "home" || values.where === "gym" ? { where: values.where } : {}),
    ...(values.startLevel === "pick" ||
    values.startLevel === "test" ||
    values.startLevel === "first"
      ? { startLevel: values.startLevel }
      : {}),
    weeks: layout.weeks.map((w) => ({
      ...(w.label ? { label: w.label } : {}),
      ...(w.repeat ? { repeat: true } : {}),
      sessions: w.sessions.map((s) => ({
        ...(s.name ? { name: s.name } : {}),
        ...(s.day !== undefined ? { day: s.day } : {}),
        ...(s.focus ? { focus: s.focus } : {}),
        ...(s.warmup
          ? {
              warmup: {
                ...(s.warmup.saved ? { saved: s.warmup.saved } : {}),
                ...(s.warmup.text ? { text: s.warmup.text } : {}),
                ...(s.warmup.exercises?.length ? { exercises: s.warmup.exercises.map(p) } : {}),
              },
            }
          : {}),
        blocks: s.blocks.map((b) => ({
          label: b.label,
          ...(b.format ? { format: { ...b.format } } : {}),
          ...(b.rounds ? { rounds: b.rounds } : {}),
          ...(b.name ? { name: b.name } : {}),
          ...(b.roundsText ? { roundsText: b.roundsText } : {}),
          ...(b.loading ? { loading: b.loading } : {}),
          items: b.items.map((i) =>
            i.kind === "progression"
              ? {
                  label: i.label,
                  ...(i.name ? { name: i.name } : {}),
                  progression: {
                    progression: i.progression,
                    from: i.from,
                    to: i.to,
                    levels: i.levels.map((l) => ({
                      level: l.level,
                      ...prescribed(l),
                      ...(l.exercises?.length ? { exercises: l.exercises.map(p) } : {}),
                      ...notes(l.notes),
                    })),
                  },
                  ...notes(i.notes),
                }
              : {
                  label: i.label,
                  ...(i.name ? { name: i.name } : {}),
                  ...(i.exercises?.length ? { exercises: i.exercises.map(p) } : {}),
                  ...(i.kind === "levels"
                    ? {
                        levels: i.levels.map((l) => ({
                          level: l.level,
                          exercises: levelExercises(l).map(p),
                          ...(l.mode === "one" ? {} : { mode: l.mode }),
                          ...notes(l.notes),
                        })),
                      }
                    : {}),
                  ...notes(i.notes),
                },
          ),
          ...notes(b.notes),
        })),
        ...notes(s.notes),
      })),
    })),
    ...(layout.phases?.length ? { phases: layout.phases.map((r) => ({ ...r })) } : {}),
    ...notes(layout.notes),
  };
}
