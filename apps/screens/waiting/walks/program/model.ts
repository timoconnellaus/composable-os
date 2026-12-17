// What the program mock-up holds, in memory (the owner's interview, 2026-12-18). A class has one
// program at a time and the next waits with its start date. A program is stretches of weeks, and in
// each a session for every day the class is on: the days are the class's, never the program's.
// A session is blocks of exercises. What is added from the library or another program is this
// program's own from then on.
import {
  addDays,
  type ClassDay,
  DAYS,
  type Gym,
  type GymClass,
  LONG,
  newId,
  type WeeklyTime,
} from "../model.ts";

export interface Exercise {
  id: string;
  name: string;
  sets: string;
  /** Easiest first, each with its own sets: everyone in the class does the one they are on. */
  levels?: { id: string; name: string; sets: string }[];
}
export interface Part {
  id: string;
  name: string;
  /** How it is done: "4 rounds". Empty for straight sets. */
  how: string;
  exercises: Exercise[];
}
export interface Phase {
  name: string;
  weeks: number;
  /** A session for each of the schedule's, by its key. */
  sessions: Record<string, Part[]>;
}
/** Who a program is for and when its sessions are. All the builder is told about either: a class
 *  gives its own days, and a client or an online program would give theirs (later). */
export interface Schedule {
  /** "Barbell basics". */
  name: string;
  sessions: { key: string; name: string; short: string }[];
}
export const scheduleOfClass = (cls: GymClass): Schedule => ({
  name: cls.name,
  sessions: cls.days.map((d) => ({
    key: d.key,
    name: LONG[d.day] ?? "",
    short: DAYS[d.day] ?? "",
  })),
});
export interface Program {
  id: string;
  cls: string;
  name: string;
  from: string;
  phases: Phase[];
}
/** A block or a whole session in the library, which every coach of the gym sees. */
export interface Saved {
  id: string;
  kind: "block" | "session";
  name: string;
  by: string;
  parts: Part[];
}

export const PHASES: Record<string, string> = {
  Base: "#0ea5e9",
  Build: "#f59e0b",
  Deload: "#10b981",
  Test: "#ec4899",
};

const ex = (text: string): Exercise => {
  const [name = "", sets = ""] = text.split(": ");
  return { id: newId(), name, sets };
};
/** "Pull-up: 4 × 6", or with levels "Pull-up > Ring row: 4 × 8 > Pull-up: 4 × 6". */
const part = (name: string, how: string, ...exercises: string[]): Part => ({
  id: newId(),
  name,
  how,
  exercises: exercises.map((text) => {
    const [first = "", ...levels] = text.split(" > ");
    return levels.length ? { ...ex(first), levels: levels.map(ex) } : ex(first);
  }),
});
/** Every line of a block that has sets: an exercise, or each of its levels. */
export const linesOf = (p: Part) =>
  p.exercises.flatMap((e): { name: string; sets: string }[] => e.levels ?? [e]);

export const fresh = (parts: Part[]): Part[] =>
  parts.map((p) => ({
    ...p,
    id: newId(),
    exercises: p.exercises.map((e) => ({
      ...e,
      id: newId(),
      ...(e.levels ? { levels: e.levels.map((l) => ({ ...l, id: newId() })) } : {}),
    })),
  }));
export const weeksOf = (p: Program) => p.phases.reduce((n, x) => n + x.weeks, 0);
/** The Monday after its last week. */
export const endOfProgram = (p: Program) => addDays(p.from, 7 * weeksOf(p));
export const countOf = (parts: Part[]) => parts.reduce((n, p) => n + p.exercises.length, 0);

const namesOf = (parts: Part[]) =>
  parts
    .flatMap((p) => linesOf(p).map((e) => e.name.trim().toLowerCase()))
    .filter(Boolean)
    .sort()
    .join("|");
/** One in the library with the same exercises, whatever its name and sets. */
export const sameIn = (library: Saved[], kind: Saved["kind"], parts: Part[]) =>
  library.find((s) => s.kind === kind && namesOf(parts) && namesOf(s.parts) === namesOf(parts));

/** The exercises whose sets differ between two of the same. */
export function setsApart(here: Part[], there: Part[]) {
  const other = new Map(
    there.flatMap((p) => linesOf(p).map((e) => [e.name.trim().toLowerCase(), e.sets] as const)),
  );
  return here
    .flatMap(linesOf)
    .map((e) => ({
      name: e.name,
      here: e.sets,
      there: other.get(e.name.trim().toLowerCase()) ?? "",
    }))
    .filter((e) => e.here !== e.there);
}

/** A program made this many weeks long, by its last stretch. */
export function lasting(p: Program, weeks: number): Program {
  let left = Math.max(1, weeks);
  const phases: Phase[] = [];
  for (const [i, x] of p.phases.entries()) {
    if (left <= 0) break;
    const last = i === p.phases.length - 1;
    const n = last ? left : Math.min(left, x.weeks);
    phases.push({ ...x, weeks: n });
    left -= n;
  }
  return { ...p, phases };
}

const days = (...on: number[]): ClassDay[] => on.map((day) => ({ key: `d${day}`, day }));
const time = (cls: string, day: number, starts: string, coach: string): WeeklyTime => ({
  id: newId(),
  cls,
  key: `d${day}`,
  day,
  starts,
  length: "60",
  area: "The floor",
  capacity: "14",
  from: "2026-09-07",
  booked: 9,
  coach,
});

const CLASSES: GymClass[] = [
  { id: "barbell", name: "Barbell basics", stream: "strength", days: days(0, 2, 4), blocks: [] },
  { id: "kettlebell", name: "Kettlebells", stream: "strength", days: days(1, 3), blocks: [] },
  { id: "stretch", name: "Deep stretch", stream: "mobility", days: days(1), blocks: [] },
  { id: "engine", name: "Saturday sweat", stream: "fitness", days: days(5), blocks: [] },
];
const GYM: Gym = {
  streams: [
    { id: "strength", name: "Strength", colour: "purple", icon: "weight" },
    { id: "mobility", name: "Mobility", colour: "teal", icon: "waves" },
    { id: "fitness", name: "Fitness", colour: "orange", icon: "flame" },
  ],
  classes: CLASSES,
  times: [
    time("barbell", 0, "06:00", "Tess Walker"),
    time("barbell", 2, "06:00", "Tess Walker"),
    time("barbell", 4, "06:00", "Sam Ortiz"),
    time("kettlebell", 1, "17:30", "Sam Ortiz"),
    time("kettlebell", 3, "17:30", "Sam Ortiz"),
    time("stretch", 1, "09:30", "Rosa Delgado"),
    time("engine", 5, "08:00", "Sam Ortiz"),
  ],
  copies: [],
};

/** The plan's gym: each class's programs as its bars. */
export const gymOf = (programs: Program[]): Gym => ({
  ...GYM,
  classes: CLASSES.map((c) => ({
    ...c,
    blocks: programs
      .filter((p) => p.cls === c.id)
      .sort((a, b) => a.from.localeCompare(b.from))
      .map((p) => ({
        id: p.id,
        name: p.name,
        from: p.from,
        weeks: weeksOf(p),
        work: Object.fromEntries(
          c.days
            .filter((d) => p.phases.some((x) => countOf(x.sessions[d.key] ?? [])))
            .map((d) => [d.key, { cols: ["a"], cells: { "1|a": { name: "Written", sets: "" } } }]),
        ),
      })),
  })),
});

const warmUp = () =>
  part("Hip warm-up", "2 rounds", "Cossack squat: 8 each side", "Glute bridge: 12");
const pull = () =>
  part(
    "Pull strength",
    "4 rounds",
    "Deadlift: 4 × 5",
    "Pull-up > Ring row: 4 × 8 > Band pull-up: 4 × 6 > Pull-up: 4 × 6",
  );

export const PROGRAMS: Program[] = [
  {
    id: "strong-start",
    cls: "barbell",
    name: "Strong start",
    from: "2026-12-07",
    phases: [
      {
        name: "Base",
        weeks: 4,
        sessions: {
          d0: [
            part("Squat strength", "4 rounds", "Back squat: 4 × 6", "Box jump: 4 × 3"),
            part("Press and row", "3 rounds", "Bench press: 3 × 8", "Bent-over row: 3 × 10"),
          ],
          d2: [pull(), part("Overhead", "3 rounds", "Push press: 3 × 6", "Farmer carry: 3 × 40 m")],
          d4: [
            part("Front squat", "4 rounds", "Front squat: 4 × 5", "Broad jump: 4 × 3"),
            part(
              "Single leg",
              "3 rounds",
              "Walking lunge: 3 × 10 each side",
              "Copenhagen plank: 3 × 0:20",
            ),
          ],
        },
      },
      {
        name: "Build",
        weeks: 3,
        sessions: {
          d0: [part("Squat strength", "5 rounds", "Back squat: 5 × 4", "Box jump: 5 × 2")],
          d2: [part("Pull strength", "5 rounds", "Deadlift: 5 × 3", "Pull-up: 5 × 5")],
          d4: [part("Front squat", "5 rounds", "Front squat: 5 × 3", "Broad jump: 5 × 2")],
        },
      },
      {
        name: "Test",
        weeks: 1,
        sessions: {
          d0: [part("Squat test", "", "Back squat: 3 rep max")],
          d2: [part("Deadlift test", "", "Deadlift: 3 rep max")],
          d4: [part("Press test", "", "Push press: 3 rep max")],
        },
      },
    ],
  },
  {
    id: "bells",
    cls: "kettlebell",
    name: "Swing and snatch",
    from: "2026-12-14",
    phases: [
      {
        name: "Base",
        weeks: 6,
        sessions: {
          d1: [
            part("Swing practice", "EMOM 10 min", "Two-hand swing: 10", "Goblet squat: 6"),
            part("Loaded carry", "3 rounds", "Suitcase carry: 3 × 30 m", "Rack walk: 3 × 30 m"),
          ],
          d3: [part("Clean and press", "5 rounds", "Clean: 5 × 5", "Strict press: 5 × 5")],
        },
      },
    ],
  },
  {
    id: "open-up",
    cls: "stretch",
    name: "Open up",
    from: "2026-12-07",
    phases: [
      {
        name: "Base",
        weeks: 8,
        sessions: {
          d1: [
            part("Hips", "2 rounds", "Pigeon stretch: 2 × 1:00", "Frog stretch: 2 × 1:00"),
            part("Shoulders", "2 rounds", "Puppy pose: 2 × 1:00", "Thread the needle: 2 × 0:45"),
          ],
        },
      },
    ],
  },
  {
    id: "sweat",
    cls: "engine",
    name: "Row and run",
    from: "2026-12-07",
    phases: [
      {
        name: "Base",
        weeks: 5,
        sessions: {
          d5: [
            part("Row intervals", "5 rounds", "Row: 500 m", "Burpee: 10"),
            part("Run and carry", "AMRAP 20 min", "Run: 400 m", "Sandbag carry: 50 m"),
          ],
        },
      },
    ],
  },
];

export const LIBRARY: Saved[] = [
  {
    id: "core",
    kind: "block",
    name: "Core finisher",
    by: "Sam Ortiz",
    parts: [
      part(
        "Core finisher",
        "3 rounds",
        "Hollow hold: 3 × 0:30",
        "Dead bug: 3 × 10",
        "Side plank: 3 × 0:30 each side",
      ),
    ],
  },
  {
    id: "circuit",
    kind: "block",
    name: "Core circuit",
    by: "Rosa Delgado",
    parts: [part("Core circuit", "4 rounds", "V-up: 4 × 12", "Plank: 4 × 0:40")],
  },
  { id: "hips", kind: "block", name: "Hip warm-up", by: "Rosa Delgado", parts: [warmUp()] },
  {
    id: "jumps",
    kind: "block",
    name: "Heavy squats and jumps",
    by: "Sam Ortiz",
    parts: [part("Heavy squats and jumps", "5 rounds", "Back squat: 5 × 5", "Box jump: 5 × 3")],
  },
  {
    id: "shoulders",
    kind: "block",
    name: "Shoulder warm-up",
    by: "Tess Walker",
    parts: [part("Shoulder warm-up", "2 rounds", "Band pull-apart: 15", "Scap push-up: 10")],
  },
  {
    id: "full",
    kind: "session",
    name: "Full body",
    by: "Tess Walker",
    parts: [
      warmUp(),
      part("Squat and press", "4 rounds", "Goblet squat: 4 × 8", "Push press: 4 × 6"),
      part("Row sprint", "6 rounds", "Row: 250 m"),
    ],
  },
  {
    id: "easy",
    kind: "session",
    name: "Easy week",
    by: "Rosa Delgado",
    parts: [
      part("Light squats", "3 rounds", "Back squat: 3 × 5", "Glute bridge: 3 × 10"),
      part("Stretch", "", "Couch stretch: 2 × 1:00 each side"),
    ],
  },
];

/** The gym's exercises, beside those its programs use. */
export const EXERCISES = [
  "Back squat",
  "Band pull-apart",
  "Bench press",
  "Box jump",
  "Deadlift",
  "Dead hang",
  "Front squat",
  "Glute bridge",
  "Goblet squat",
  "Hip airplane",
  "Hip thrust",
  "Hollow hold",
  "Pull-up",
  "Push press",
  "Split squat",
  "Strict press",
  "Walking lunge",
];

/** A program another can take from, with its schedule. */
export interface Source {
  program: Program;
  schedule: Schedule;
}
export const sourcesOf = (programs: Program[]): Source[] =>
  programs.flatMap((program) => {
    const cls = CLASSES.find((c) => c.id === program.cls);
    return cls ? [{ program, schedule: scheduleOfClass(cls) }] : [];
  });
