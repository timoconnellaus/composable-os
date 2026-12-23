// The sample data of the class program builder's frames (design/apps/gym.figcraft, Programs page,
// "Class builder"): Handstands, a class program of eight weeks in Base, Deload, Build and Test
// with three numbered sessions, as the frames draw it. Each state is the host's answers and where
// the frame has the builder open (ClassBuilderShown), its own bar with Undo included.
import type {
  Block,
  Item,
  Layout,
  Prescription,
  ProgramsOperations,
  RecordOut,
  Session,
  SetTarget,
} from "@composable-os/pack-programs/client";
import type { Answers } from "../../src/fake.ts";
import type { ClassBuilderScreenProps } from "./class-builder.tsx";

type In<K extends keyof ProgramsOperations> = ProgramsOperations[K]["input"];

const PROGRAM_ID = "prg_handstands";

// --- The bank -------------------------------------------------------------------------------------

const BANK: [id: string, name: string, type: string, area: string, measure: string][] = [
  ["ex_tuck", "Tuck press", "strength", "push", "reps"],
  ["ex_straddleneg", "Straddle press negative", "strength", "push", "reps"],
  ["ex_straddle", "Straddle press", "skill", "push", "reps"],
  ["ex_press", "Press to handstand", "skill", "push", "reps"],
  ["ex_lift", "Compression lift", "strength", "core", "reps"],
  ["ex_c2w", "Chest-to-wall kick-up", "skill", "push", "time"],
  ["ex_heel", "Heel pulls", "skill", "push", "time"],
  ["ex_free", "Freestanding hold", "skill", "push", "hold"],
  ["ex_hollow", "Hollow body rock", "strength", "core", "reps"],
  ["ex_wristpu", "Wrist push-ups", "strength", "push", "reps"],
  ["ex_kickup", "Kick-up practice", "skill", "push", "time"],
  ["ex_toe", "Toe pulls", "skill", "push", "time"],
  ["ex_pikeneg", "Pike press negatives", "strength", "push", "reps"],
  ["ex_pancake", "Pancake stretch", "mobility", "legs", "time"],
  ["ex_wallwalk", "Wall walks", "strength", "push", "reps"],
  ["ex_maxhold", "Max freestanding hold", "skill", "push", "time"],
  ["ex_pikepu", "Pike push-up", "strength", "push", "reps"],
  ["ex_pikecomp", "Pike compression", "mobility", "core", "reps"],
  ["ex_ringdip", "Ring dip", "strength", "push", "reps"],
  ["ex_muneg", "Muscle-up negative", "strength", "pull", "reps"],
  ["ex_wristcircle", "Wrist circles", "mobility", "push", "time"],
  ["ex_catcow", "Cat cow", "mobility", "core", "reps"],
  ["ex_scap", "Scap push-ups", "strength", "push", "reps"],
  ["ex_hollowhold", "Hollow hold", "strength", "core", "time"],
  ["ex_wallplank", "Wall plank", "strength", "push", "time"],
  ["ex_bl1", "Tuck back lever", "strength", "pull", "time"],
  ["ex_bl2", "Advanced tuck back lever", "strength", "pull", "time"],
  ["ex_bl3", "One-leg back lever", "strength", "pull", "time"],
  ["ex_bl4", "Straddle back lever", "strength", "pull", "time"],
  ["ex_bl5", "Back lever", "strength", "pull", "time"],
];
const exercises: RecordOut[] = BANK.map(([id, name, type, area, measure]) => ({
  object: "programs.exercise",
  id,
  title: name,
  values: { name, type, area: [area], measure },
})).sort((a, b) => String(a.title).localeCompare(String(b.title)));

/** The bank as `record.list` reads it: by a name that contains what is typed, or by ids. */
function bankList(input: In<"record.list">): RecordOut[] {
  const filter = input.filter as { field?: string; op?: string; value?: unknown } | undefined;
  if (filter?.field === "id" && Array.isArray(filter.value)) {
    const ids = filter.value as string[];
    return exercises.filter((e) => ids.includes(e.id));
  }
  if (filter?.field === "name" && typeof filter.value === "string") {
    const q = filter.value.toLowerCase();
    return exercises.filter((e) => String(e.values.name).toLowerCase().includes(q));
  }
  return exercises;
}

const progressions: RecordOut[] = [
  {
    object: "programs.progression",
    id: "prog_backlever",
    values: {
      name: "Back lever",
      ladder: {
        levels: ["ex_bl1", "ex_bl2", "ex_bl3", "ex_bl4", "ex_bl5"].map((exercise) => ({
          exercise,
        })),
      },
    },
  },
  {
    object: "programs.progression",
    id: "prog_press",
    values: {
      name: "Press to handstand",
      ladder: {
        levels: ["ex_tuck", "ex_straddleneg", "ex_straddle", "ex_press"].map((exercise) => ({
          exercise,
        })),
      },
    },
  },
];

const warmup: RecordOut = {
  object: "programs.warmup",
  id: "wu_handstand",
  values: {
    name: "Warm-up",
    content: {
      exercises: [
        { exercise: "ex_wristcircle", sets: [{ kind: "time", seconds: 30 }] },
        { exercise: "ex_catcow", sets: [{ kind: "reps", reps: 8 }] },
        { exercise: "ex_scap", sets: [{ kind: "reps", reps: 10 }] },
        { exercise: "ex_hollowhold", sets: [{ kind: "time", seconds: 20 }] },
        { exercise: "ex_wallplank", sets: [{ kind: "time", seconds: 30 }] },
      ],
    },
  },
};

// --- The program ----------------------------------------------------------------------------------

const times = (n: number, set: SetTarget): SetTarget[] => Array.from({ length: n }, () => set);
const reps = (n: number, count: number, rest?: number): SetTarget[] =>
  times(n, { kind: "reps", reps: count, ...(rest ? { rest } : {}) });
const timed = (n: number, seconds: number, rest?: number): SetTarget[] =>
  times(n, { kind: "time", seconds, ...(rest ? { rest } : {}) });
const card = (label: string, p: Prescription): Item => ({ kind: "all", label, exercises: [p] });

/** Press to handstand, the library's: levels 1 to 4, a round of `count`, two minutes' rest. */
const pressToHandstand = (label: string, count = 3): Item => ({
  kind: "progression",
  label,
  progression: "prog_press",
  from: 1,
  to: 4,
  levels: Array.from({ length: 4 }, (_, i) => ({ level: i + 1, sets: reps(4, count, 120) })),
});

/** Wall-free hold, the program's own progression: three levels of `sets` holds. */
const wallFreeHold = (last = 30, first = 20, sets = 10): Item => ({
  kind: "levels",
  label: "B1",
  name: "Wall-free hold",
  levels: [
    { mode: "one", level: 1, exercise: { exercise: "ex_c2w", sets: timed(sets, first) } },
    { mode: "one", level: 2, exercise: { exercise: "ex_heel", sets: timed(sets, first) } },
    { mode: "one", level: 3, exercise: { exercise: "ex_free", sets: timed(sets, last) } },
  ],
});

function pressDay(options: { lift?: number; warmup?: boolean } = {}): Session {
  return {
    name: "Press day",
    ...(options.warmup ? { warmup: { saved: "wu_handstand" } } : {}),
    blocks: [
      {
        label: "A",
        name: "Press",
        format: { kind: "rounds", rounds: 4 },
        items: [
          pressToHandstand("A1"),
          card("A2", { exercise: "ex_lift", sets: reps(4, options.lift ?? 8, 60) }),
        ],
      },
      {
        label: "B",
        name: "Balance",
        format: { kind: "everyMinute", every: 1, minutes: 10 },
        items: [wallFreeHold()],
      },
    ],
  };
}

function balanceDay(options: { warmup?: boolean } = {}): Session {
  return {
    name: "Balance day",
    ...(options.warmup ? { warmup: { saved: "wu_handstand" } } : {}),
    blocks: [
      {
        label: "A",
        name: "Line",
        format: { kind: "rounds", rounds: 3 },
        items: [
          card("A1", { exercise: "ex_hollow", sets: reps(3, 10) }),
          card("A2", { exercise: "ex_wristpu", sets: reps(3, 10, 60) }),
        ],
      },
      {
        label: "B",
        name: "Balance",
        format: { kind: "everyMinute", every: 1, minutes: 8 },
        items: [card("B1", { exercise: "ex_kickup", sets: timed(1, 30) })],
      },
    ],
  };
}

const pressDay2: Session = {
  name: "Press day 2",
  blocks: [
    {
      label: "A",
      name: "Press",
      items: [card("A1", { exercise: "ex_pikeneg", sets: reps(3, 5) })],
    },
    {
      label: "B",
      name: "Shape",
      items: [card("B1", { exercise: "ex_pancake", sets: timed(3, 60) })],
    },
  ],
};

const flow = (name: string): Session => ({
  name,
  blocks: [
    {
      label: "A",
      name: "Flow",
      items: [card("A1", { exercise: "ex_wallwalk", sets: reps(3, 5) })],
    },
  ],
});

const testDay: Session = {
  name: "Press day",
  blocks: [
    {
      label: "A",
      name: "Test",
      items: [card("A1", { exercise: "ex_maxhold", sets: [{ kind: "max", of: "time" }] })],
    },
  ],
};

const PHASES = [
  { phase: "phs_base", from: 1, to: 4 },
  { phase: "phs_deload", from: 5, to: 5 },
  { phase: "phs_build", from: 6, to: 7 },
  { phase: "phs_test", from: 8, to: 8 },
];

/**
 * Handstands: week 1 written and 2 to 4 repeating it (Base), week 5 (Deload), week 6 written and
 * 7 repeating it (Build), week 8 (Test). `first` is week 1's sessions.
 */
function handstands(
  options: { first?: Session[]; warmup?: boolean; build?: Session[]; deload?: Session[] } = {},
): Layout {
  const repeat = { repeat: true, sessions: [] };
  return {
    phases: PHASES,
    weeks: [
      {
        sessions: options.first ?? [
          pressDay({ warmup: options.warmup }),
          balanceDay({ warmup: options.warmup }),
          pressDay2,
        ],
      },
      repeat,
      repeat,
      repeat,
      { sessions: options.deload ?? [flow("Press day"), flow("Balance day"), flow("Press day 2")] },
      {
        sessions: options.build ?? [
          pressDay({ lift: 10, warmup: options.warmup }),
          balanceDay({ warmup: options.warmup }),
          pressDay2,
        ],
      },
      repeat,
      { sessions: [testDay, flow("Balance day"), flow("Press day 2")] },
    ],
  };
}

// --- The host's answers ---------------------------------------------------------------------------

const PHASE_LIST = [
  { id: "phs_base", name: "Base", colour: "sky", purpose: "Volume at an easy level", programs: 4 },
  {
    id: "phs_build",
    name: "Build",
    colour: "amber",
    purpose: "More sets, longer holds",
    programs: 3,
  },
  { id: "phs_peak", name: "Peak", colour: "violet", purpose: null, programs: 1 },
  { id: "phs_deload", name: "Deload", colour: "emerald", purpose: null, programs: 2 },
  { id: "phs_test", name: "Test", colour: "rose", purpose: null, programs: 3 },
  { id: "phs_skill", name: "Skill", colour: "teal", purpose: null, programs: 1 },
];

const VERSIONS = [
  { version: 4, publishedAt: "2026-12-02T09:10:00Z", publishedBy: "Kai Mercer" },
  { version: 3, publishedAt: "2026-11-18T09:10:00Z", publishedBy: "Kai Mercer" },
  { version: 2, publishedAt: "2026-11-04T09:10:00Z", publishedBy: "Tess Walker" },
].map((v, i) => ({ ...v, current: i === 0, note: null, bytes: 18_400 }));

function answers(
  layout: Layout,
  options: { title?: string; published?: Layout | null } = {},
): Answers<ProgramsOperations> {
  const title = options.title ?? "Handstands";
  const program: RecordOut = {
    object: "programs.program",
    id: PROGRAM_ID,
    title,
    values: { title, kind: "class", layout },
  };
  const other: RecordOut = {
    object: "programs.program",
    id: "prg_bodyweight",
    title: "Bodyweight, term 1",
    values: { title: "Bodyweight, term 1", kind: "class", layout: handstands() },
  };
  // Published as the working copy is, unless the frame has changes to publish (or none yet).
  const published = options.published === undefined ? layout : options.published;
  const page = (items: RecordOut[]) => ({ items, nextCursor: null });
  return {
    "settings.timezone": { timezone: "Australia/Sydney", chosen: true },
    "record.get": program,
    "record.list": (input) => {
      switch (input.object) {
        case "programs.exercise":
          return page(bankList(input));
        case "programs.progression":
          return page(progressions);
        case "programs.warmup":
          return page([warmup]);
        case "programs.program":
          return page([program, other]);
        case "programs.assignment":
          return page([
            {
              object: "programs.assignment",
              id: "asg_handstands",
              values: {
                program: PROGRAM_ID,
                classType: "ct_handstands",
                startDate: "2026-11-02",
                endDate: "2026-12-21",
              },
            },
          ]);
        case "bookings.classtype":
          return page([
            { object: "bookings.classtype", id: "ct_handstands", values: { name: "Handstands" } },
          ]);
        default:
          return page([]);
      }
    },
    "record.versions": { items: published ? VERSIONS : [] },
    "record.version": {
      ...(VERSIONS[0] as (typeof VERSIONS)[number]),
      values: { title, kind: "class", layout: published ?? { weeks: [] } },
    },
    "access.mine": (input) => ({
      operations: input.operations ?? [],
      ai: true,
      records: (input.records ?? []).map((r) => ({
        object: r.object,
        create: true,
        change: r.ids ?? [],
        publish: r.ids ?? [],
      })),
    }),
    "x.programs.phaseList": { phases: PHASE_LIST },
    // The class's own days: each session reads as the day the class runs it.
    "x.programs.classQueue": {
      date: "2026-11-02",
      classTypeName: "Handstands",
      current: null,
      week: 1,
      sessionsInWeek: 3,
      queue: [],
      series: ["mon", "wed", "fri"].map((day, i) => ({
        seriesId: `ser_${day}`,
        title: null,
        weekdays: [day],
        time: "17:45",
        number: i + 1,
        named: true,
        runs: true,
      })),
      missing: [],
    },
  };
}

// --- The frames -----------------------------------------------------------------------------------

const base = handstands();
const withWarmup = handstands({ warmup: true });
/** What the frames' undo names: the last change made. */
const UNDO = "Compression lift 8 → 10";

const state = (
  layout: Layout,
  shown: ClassBuilderScreenProps["shown"] = {},
  options: Parameters<typeof answers>[1] & { state?: ClassBuilderScreenProps["state"] } = {},
): ClassBuilderScreenProps => ({
  programId: PROGRAM_ID,
  answers: answers(layout, options),
  shown: { undo: UNDO, ...shown },
  ...(options.state ? { state: options.state } : {}),
});

const week6 = { place: { week: 5, session: 0 } };
const sessionsOf = (first: Session[]) => handstands({ first });
const pressA2 = { block: 0, item: 1 };

/**
 * The version members have: week 6's Compression lift was 8 and Wall-free hold's last level 0:20,
 * and there was no session 3.
 */
function lastPublished(warmup = false): Layout {
  const press = pressDay({ warmup });
  const l = handstands({
    first: [press, balanceDay({ warmup })],
    build: [
      { ...press, blocks: [...press.blocks.slice(0, 1), heldAt(20)] },
      balanceDay({ warmup }),
    ],
    deload: [flow("Press day"), flow("Balance day")],
  });
  const test = l.weeks[7];
  if (test) test.sessions = test.sessions.slice(0, 2);
  return l;
}
function heldAt(seconds: number, first = 20, sets = 10): Block {
  return {
    label: "B",
    name: "Balance",
    format: { kind: "everyMinute", every: 1, minutes: 10 },
    items: [wallFreeHold(seconds, first, sets)],
  };
}

/** Press day across the weeks: a round of `press`, `lift` lifts and one hold of `hold` seconds. */
function pressAcross(press: number, lift: number, hold: number): Session {
  return {
    name: "Press day",
    blocks: [
      {
        label: "A",
        name: "Press",
        format: { kind: "rounds", rounds: 4 },
        items: [
          pressToHandstand("A1", press),
          card("A2", { exercise: "ex_lift", sets: reps(4, lift, 60) }),
        ],
      },
      heldAt(hold, hold, 1),
    ],
  };
}

export const fixture = {
  /** Frame 410744 (412016 phone; 446666 and 447115 dark). */
  main: state(base),
  /** Frame 413090 (414195 phone): A2 dragged over session 2, which springs open. */
  reorder: state(base, {
    mode: "reorder",
    drag: {
      dragged: { kind: "card", week: 0, session: 0, at: pressA2, label: "A2 Compression lift" },
      point: { x: 168, y: 345 },
      springing: { kind: "pill", session: 1 },
    },
  }),
  /** Frame 414195: the drag as a phone draws it. */
  reorderPhone: state(base, {
    mode: "reorder",
    drag: {
      dragged: { kind: "card", week: 0, session: 0, at: pressA2, label: "A2 Compression lift" },
      point: { x: 163, y: 368 },
      springing: { kind: "pill", session: 1 },
    },
  }),
  /** Frame 415142 (448102 dark): A2 open, its counted column's menu open. */
  columnMenu: state(base, { columnMenu: "0-1" }),
  /** Frame 416502: A2 open, its ⋯ menu open. */
  cardMenu: state(base, { cardMenu: "0-1" }),
  /** Frame 417893: A2 open on a phone. */
  cardOpenPhone: state(base, {}),
  /** Frame 418960 (420276 phone): + Block open, Intervals' words shown. */
  blockKinds: state(base, { kinds: true, kindTip: "intervals" }),
  blockKindsPhone: state(base, { kinds: true }),
  /** Frame 421423: "pike" typed where A3 will go. */
  adding: state(base, { adding: { block: 0 }, query: "pike" }),
  /** Frame 422730: nothing is called "Ring muscle-up". */
  nothingMatches: state(base, { adding: { block: 0 }, query: "Ring muscle-up" }),
  /** Frame 424008: the picker. */
  picker: state(base, { picker: { block: 0 } }),
  /** Frame 425359: Build's menu, week 6 open. */
  phaseMenu: state(base, { ...week6, phaseMenu: 2 }),
  /** Frame 429497: session 4 added, being named. */
  addingSession: state(sessionsOf([pressDay(), balanceDay(), pressDay2, { blocks: [] }]), {
    place: { week: 0, session: 3 },
    naming: 3,
  }),
  /** Frame 430609: Balance day's menu. */
  sessionMenu: state(base, { place: { week: 0, session: 1 }, pillMenu: 1 }),
  /** Frame 431919: session 3 deleted, its bar with Undo. */
  sessionDeleted: state(sessionsOf([pressDay(), balanceDay()]), {
    undo: "Session 3 removed",
    toast: "Session 3 deleted",
  }),
  /** Frame 433193: the saved warm-up, folded. */
  warmupFolded: state(withWarmup),
  /** Frame 434476: the warm-up open. */
  warmupOpen: state(withWarmup, { warmupOpen: true }),
  /** Frame 435778 (437066 phone; 447419 and 447914 dark): the whole program. */
  whole: state(withWarmup, { mode: "whole" }),
  /** Frame 437066: on a phone, with this week's three changes to publish. */
  wholePhone: state(withWarmup, { mode: "whole" }, { published: lastPublished(true) }),
  /** Frame 437960: Press day across the weeks. */
  across: state(
    handstands({
      first: [pressAcross(3, 8, 20), balanceDay(), pressDay2],
      deload: [pressAcross(2, 6, 15), flow("Balance day"), flow("Press day 2")],
      build: [pressAcross(4, 10, 30), balanceDay(), pressDay2],
    }),
    { mode: "whole", across: 1 },
  ),
  /** Frame 439286: a new program, before its name. */
  newProgram: state(
    { phases: [{ phase: "phs_base", from: 1, to: 1 }], weeks: [{ sessions: [{ blocks: [] }] }] },
    {},
    { title: "Untitled program", published: null },
  ),
  /** Frame 440298: session 3 with nothing in it yet. */
  emptySession: state(sessionsOf([pressDay(), balanceDay(), { blocks: [] }]), {
    place: { week: 0, session: 2 },
  }),
  /** Frame 441413: undo's tooltip names the last change. */
  undoHovered: state(base, { undoTip: true, redo: "Wall-free hold 0:20 → 0:30" }),
  /** Frame 442691: the last change was not saved. */
  notSaved: state(base, {}, { state: "refused" }),
  /** Frame 443965: Publish lists week 6's changes. */
  publish: state(base, { ...week6, publishing: true }, { published: lastPublished() }),
  /** Frame 445321: the versions. */
  versions: state(base, { versions: true }),
  /** Frame 450013: the phase picker for weeks 6 and 7. */
  phasePicker: state(base, { ...week6, picking: { from: 5, to: 6, phase: "phs_build" } }),
  /** Frame 451409: Build in the picker's editor. */
  phaseEditor: state(base, {
    ...week6,
    picking: { from: 5, to: 6, phase: "phs_build" },
    phaseEditing: "phs_build",
  }),
} satisfies Record<string, ClassBuilderScreenProps>;
