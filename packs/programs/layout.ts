// The layout of a program (stage 41, "The layout document"): one document, checked by the host
// against this schema on every write by every actor (ADR 0445). The same schema serves a class
// program with levels and a client program with typed sets: there is one layout.
//
//   program → weeks → sessions (numbered by their place in the week, an optional name, a focus,
//             a warm-up) → blocks (a letter, a kind with its settings, rounds as written, notes)
//           → items (a label such as A1)
//
// Stage 93 steps 20 and 21 (ADRs 1290 and 1300): a session is numbered 1, 2, 3 by its place in its
// week and has no weekday; `day` is kept only so versions from before read, and a class program
// saved now carries none (`classProblems`). The program's phases are the gym's (`programs.phase`),
// each over a run of weeks; a week after a phase's first may repeat it (`repeat`), carrying no
// sessions of its own. A block may have a kind with its settings (`format`). A card may count reps,
// time, a hold, a distance or as many as a person can (`max`), with % of best, RPE and tempo per
// set, each side, one amount a round in a rounds block, a note members see and a coach's note no
// member or screen reads (`coachNote`, private: the host strips it at the visibility seam).
//
// An item is for everyone (`kind: "all"`: one or more bank exercises done together) or has
// levels (`kind: "levels"`: up to twelve, possibly sparse, each one exercise, several done
// together, or alternatives), and an item with levels may also have exercises for everyone
// beside them (a hold everyone does after the level they took). Each exercise is a bank exercise
// (a ref the host checks is a live `programs.exercise`) with typed sets (reps, time or a hold,
// with load in kilograms or as a percentage of the person's one-rep max, tempo and rest), a
// free-text note in the coach's words, and optionally its target as
// the coach writes it (20-30 sec, knees soft), shown as written. An item may have
// a name (Squat to lunge); a block its rounds and its loading as the coach writes them. A note
// on a session, block, item or level is for coaches only unless marked `members: true`; the host
// removes the others from what a member reads.
//
// An item may instead name a progression (`kind: "progression"`, stage 93 step 2, ADR 1270): its
// ordered levels are a `programs.progression`'s, each one to five bank exercises, together or as
// alternatives, as a typed level is. The item says which levels the week covers (`from`..`to`) and
// the sets for each level (an exercise of it may have its own); each person does their own level.
// The session reads turn it into the person's own exercises (`resolveProgressions`).
//
// A generated session carries its own slice of the layout (SESSION_PLAN_SCHEMA): the session
// node and the definitions it uses, so a session is read in one record and keeps the version it
// was made from.
import type {
  DocumentNode,
  DocumentObjectNode,
  DocumentRuleSpec,
  DocumentSchema,
  DocumentUnionNode,
} from "@composable-os/sdk";

const LOAD = {
  type: "number",
  min: 0,
  max: 1000,
  step: 0.25,
  optional: true,
  description: "Kilograms, added to the body",
} as const;
const PERCENT = {
  type: "number",
  min: 30,
  max: 110,
  step: 0.5,
  optional: true,
  description:
    "The load as a percentage of the person's one-rep max on the exercise, instead of or beside " +
    "the kilograms: 70",
} as const;
const TEMPO = {
  type: "text",
  min: 4,
  max: 4,
  chars: "0123456789X",
  optional: true,
  description: "Four characters, down-pause-up-pause: 32X1",
} as const;
const RPE = {
  type: "number",
  min: 1,
  max: 10,
  step: 0.5,
  optional: true,
  description: "How hard the set should feel, 1 to 10 in halves (RPE)",
} as const;
const REST = {
  type: "number",
  min: 0,
  max: 1800,
  integer: true,
  optional: true,
  description: "Seconds of rest after the set",
} as const;

/** One set's target: reps, a time, or holds. */
const SET: DocumentUnionNode = {
  type: "union",
  tag: "kind",
  description: "One set's target",
  variants: {
    reps: {
      type: "object",
      fields: {
        reps: { type: "number", min: 1, max: 999, integer: true },
        repsMax: {
          type: "number",
          min: 1,
          max: 999,
          integer: true,
          optional: true,
          description: "The top of a range: 8 to 12",
        },
        load: LOAD,
        percent: PERCENT,
        rpe: RPE,
        tempo: TEMPO,
        rest: REST,
      },
    },
    time: {
      type: "object",
      fields: {
        seconds: { type: "number", min: 1, max: 7200, integer: true },
        load: LOAD,
        percent: PERCENT,
        rpe: RPE,
        rest: REST,
      },
    },
    hold: {
      type: "object",
      fields: {
        seconds: { type: "number", min: 1, max: 600, integer: true, description: "Each hold" },
        holds: {
          type: "number",
          min: 2,
          max: 10,
          integer: true,
          optional: true,
          description: "Holds in the set (one when left out)",
        },
        load: LOAD,
        percent: PERCENT,
        rpe: RPE,
        rest: REST,
      },
    },
    // Stage 93 step 21 (ADR 1300): a distance (a carry, a run), and as many as a person can.
    distance: {
      type: "object",
      fields: {
        metres: { type: "number", min: 1, max: 100_000, integer: true },
        load: LOAD,
        rpe: RPE,
        rest: REST,
      },
    },
    max: {
      type: "object",
      description: "As many as the person can: reps, or as long as they can",
      fields: {
        of: { type: "choice", options: ["reps", "time"] },
        load: LOAD,
        percent: PERCENT,
        rpe: RPE,
        rest: REST,
      },
    },
  },
};

/** A bank exercise with its sets and the coach's words for it. */
const PRESCRIPTION: DocumentObjectNode = {
  type: "object",
  fields: {
    exercise: { type: "ref", to: "programs.exercise" },
    sets: { type: "array", min: 1, max: 12, of: { type: "use", def: "set" } },
    note: {
      type: "text",
      max: 300,
      optional: true,
      description: "The coach's wording beside the numbers, which members see: knees soft",
    },
    eachSide: { type: "boolean", optional: true, description: "Done on each side: 8 each side" },
    byRound: {
      type: "boolean",
      optional: true,
      description:
        "In a rounds block, changed by round: one set a round (R1, R2, R3). Left out, its one set is done every round",
    },
    coachNote: {
      type: "object",
      optional: true,
      private: true,
      description: "For coaches only: never read by a member or shown on a screen",
      fields: { text: { type: "text", min: 1, max: 600, multiline: true } },
    },
    rx: {
      type: "text",
      max: 160,
      optional: true,
      description:
        "The prescription as the coach writes it, shown as written on the wall and to members: " +
        "20-30 sec (knees soft), 4 reps with a 6 sec hold each rep. The sets " +
        "stay the numbers a set is logged against. Empty: no target shown here (a level that is " +
        "only a choice of set-up, the movement's own target applying).",
    },
  },
};

const NOTE: DocumentObjectNode = {
  type: "object",
  description: "For coaches only unless marked as shown to members",
  fields: {
    text: { type: "text", min: 1, max: 800, multiline: true },
    members: { type: "boolean", optional: true, description: "Shown to members" },
  },
  private: { unless: "members" },
};

const NOTES: DocumentNode = {
  type: "array",
  max: 10,
  optional: true,
  of: { type: "use", def: "note" },
};

const EXERCISES = (min: number) =>
  ({
    type: "array",
    min,
    max: 5,
    of: { type: "use", def: "prescription" },
  }) as const;

/** The most levels a progression has, in the library or typed into a program: a copy always fits. */
export const MAX_PROGRESSION_LEVELS = 12;

const LEVEL_NUMBER = {
  type: "number",
  min: 1,
  max: MAX_PROGRESSION_LEVELS,
  integer: true,
} as const;

const LEVEL: DocumentUnionNode = {
  type: "union",
  tag: "mode",
  description: "One exercise, several done together, or alternatives",
  variants: {
    one: {
      type: "object",
      fields: {
        level: LEVEL_NUMBER,
        exercise: { type: "use", def: "prescription" },
        notes: NOTES,
      },
    },
    together: {
      type: "object",
      fields: {
        level: LEVEL_NUMBER,
        exercises: EXERCISES(2),
        notes: NOTES,
      },
    },
    alternatives: {
      type: "object",
      fields: {
        level: LEVEL_NUMBER,
        exercises: EXERCISES(2),
        notes: NOTES,
      },
    },
  },
};

/** One level of a progression item: the sets a person at that level does. */
const PROGRESSION_LEVEL: DocumentObjectNode = {
  type: "object",
  fields: {
    level: { ...LEVEL_NUMBER, description: "The progression's level, 1 its first" },
    sets: { type: "array", min: 1, max: 12, of: { type: "use", def: "set" } },
    rx: {
      type: "text",
      max: 160,
      optional: true,
      description: "The target as the coach writes it, shown as written: 3 x 10 s clean",
    },
    note: {
      type: "text",
      max: 300,
      optional: true,
      description: "The coach's wording beside the numbers",
    },
    eachSide: PRESCRIPTION.fields.eachSide as DocumentNode,
    byRound: PRESCRIPTION.fields.byRound as DocumentNode,
    coachNote: PRESCRIPTION.fields.coachNote as DocumentNode,
    exercises: {
      ...EXERCISES(1),
      optional: true,
      unique: "exercise",
      description:
        "Exercises of the level with sets of their own. One not listed does the level's sets",
    },
    notes: NOTES,
  },
};

const PROGRESSION_ITEM: DocumentObjectNode = {
  type: "object",
  description:
    "A progression's levels, each person doing their own: the levels the week covers and the sets for each",
  fields: {
    label: { type: "text", min: 1, max: 6 },
    name: {
      type: "text",
      max: 80,
      optional: true,
      description: "The movement's name, shown above it; left out, the progression's",
    },
    progression: { type: "ref", to: "programs.progression" },
    from: { ...LEVEL_NUMBER, description: "The first level the week covers" },
    to: { ...LEVEL_NUMBER, description: "The last level the week covers" },
    levels: {
      type: "array",
      min: 1,
      max: MAX_PROGRESSION_LEVELS,
      unique: "level",
      description:
        "The sets for each level. A person at a level with none does the nearest level below's (else the first's)",
      of: { type: "use", def: "progressionLevel" },
    },
    notes: NOTES,
  },
};

const ITEM: DocumentUnionNode = {
  type: "union",
  tag: "kind",
  variants: {
    all: {
      type: "object",
      description: "For everyone: one exercise, or several done together",
      fields: {
        label: { type: "text", min: 1, max: 6 },
        name: {
          type: "text",
          max: 80,
          optional: true,
          description: "The movement's name, shown above it: Squat to lunge",
        },
        exercises: EXERCISES(1),
        notes: NOTES,
      },
    },
    levels: {
      type: "object",
      description:
        "Up to twelve levels, possibly sparse (only 1 and 5), and optionally exercises for everyone",
      fields: {
        label: { type: "text", min: 1, max: 6 },
        name: {
          type: "text",
          max: 80,
          optional: true,
          description: "The movement's name, shown above it: Squat to lunge",
        },
        exercises: {
          ...EXERCISES(1),
          optional: true,
          description: "Done by everyone, whatever level they take",
        },
        levels: {
          type: "array",
          min: 1,
          max: MAX_PROGRESSION_LEVELS,
          unique: "level",
          of: { type: "use", def: "level" },
        },
        notes: NOTES,
      },
    },
    progression: PROGRESSION_ITEM,
  },
};

const MINUTES = (description: string) =>
  ({ type: "number", min: 1, max: 180, integer: true, description }) as const;
const SECONDS = (description: string, min = 1) =>
  ({ type: "number", min, max: 1800, integer: true, description }) as const;

/** The kinds of block (stage 93 step 21, ADR 1300), each with its settings. */
export const BLOCK_KINDS = [
  "rounds",
  "everyMinute",
  "amrap",
  "intervals",
  "forTime",
  "practice",
  "ladder",
  "deathBy",
] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];

const FORMAT: DocumentUnionNode = {
  type: "union",
  tag: "kind",
  optional: true,
  description: "The kind of block and its settings",
  variants: {
    rounds: {
      type: "object",
      fields: {
        rounds: { type: "number", min: 1, max: 50, integer: true },
        rest: { ...SECONDS("Seconds of rest after each round", 0), optional: true },
      },
    },
    everyMinute: {
      type: "object",
      description: "Every N minutes on the minute (EMOM, or every 2 or 3 minutes)",
      fields: {
        every: { type: "number", min: 1, max: 10, integer: true, description: "Minutes" },
        minutes: MINUTES("Minutes in all"),
      },
    },
    amrap: {
      type: "object",
      description: "As many rounds as possible in the time",
      fields: { minutes: MINUTES("Minutes") },
    },
    intervals: {
      type: "object",
      description: "Work and rest, round after round (Tabata: 8 of 20 s on and 10 s off)",
      fields: {
        rounds: { type: "number", min: 1, max: 100, integer: true },
        work: SECONDS("Seconds of work"),
        rest: SECONDS("Seconds of rest", 0),
      },
    },
    forTime: {
      type: "object",
      description: "Done as fast as possible, with an optional cap",
      fields: { cap: { ...MINUTES("The cap in minutes"), optional: true } },
    },
    practice: {
      type: "object",
      description: "Time to practise a skill",
      fields: { minutes: MINUTES("Minutes") },
    },
    ladder: {
      type: "object",
      description: "Reps that climb (or fall) by a step each round: 1 to 10",
      fields: {
        from: { type: "number", min: 1, max: 100, integer: true },
        to: { type: "number", min: 1, max: 100, integer: true },
        step: { type: "number", min: 1, max: 50, integer: true },
      },
    },
    deathBy: {
      type: "object",
      description: "One more rep each minute until the person cannot finish the minute's reps",
      fields: {
        from: {
          type: "number",
          min: 1,
          max: 50,
          integer: true,
          optional: true,
          description: "Reps in the first minute (one when left out)",
        },
      },
    },
  },
};

const BLOCK: DocumentObjectNode = {
  type: "object",
  fields: {
    label: { type: "text", min: 1, max: 4, description: "A, B, …" },
    format: FORMAT,
    name: {
      type: "text",
      max: 60,
      optional: true,
      description: "What the block is, beside its letter: Strength, Skill, Core circuit",
    },
    library: {
      type: "text",
      max: 40,
      optional: true,
      description:
        "Set by the builder on a block added from the library or saved to it: a mark of how " +
        "it was written then, so a block changed since says so. Never written by hand",
    },
    rounds: { type: "number", min: 1, max: 50, integer: true, optional: true },
    roundsText: {
      type: "text",
      max: 160,
      optional: true,
      description:
        "The rounds as the coach writes them, shown as written: About 3-5 rounds, 2-4 rounds " +
        "if time allows. `rounds` stays the number a set is counted against.",
    },
    loading: {
      type: "text",
      max: 600,
      multiline: true,
      optional: true,
      description:
        "How the load or reps change across the rounds, shown to everyone: Wave loading: " +
        "Round 1 = 10 reps, Round 2 = 6 reps, Round 3 = 4 reps",
    },
    // A block may stand empty while it is being written (stage 100): one added by its name alone
    // gets its exercises next.
    items: { type: "array", max: 12, unique: "label", of: { type: "use", def: "item" } },
    notes: NOTES,
  },
};

/** A session of a week: what a generated session carries as its plan. */
const SESSION: DocumentObjectNode = {
  type: "object",
  description: "Session 1, 2, 3 of its week, by its place in the week",
  fields: {
    name: {
      type: "text",
      min: 1,
      max: 60,
      optional: true,
      description: "Its name, shown after its number: Press day",
    },
    focus: { type: "text", max: 200, optional: true, description: "What the session is about" },
    day: {
      type: "number",
      min: 1,
      max: 7,
      integer: true,
      optional: true,
      description:
        "Day of its week, 1 to 7, in versions from before sessions were numbered (ADR 1290): " +
        "such a version's sessions are dated from the start date with it. A class program saved " +
        "now has none; a client program may still date its sessions with it",
    },
    warmup: {
      type: "object",
      optional: true,
      description: "Done before block A, with no letter: written here, or a saved warm-up",
      fields: {
        saved: {
          type: "ref",
          to: "programs.warmup",
          optional: true,
          description:
            "A saved warm-up, reused by reference: its words and exercises are read from it",
        },
        text: { type: "text", max: 1200, multiline: true, optional: true },
        exercises: {
          type: "array",
          max: 15,
          optional: true,
          of: { type: "use", def: "prescription" },
        },
      },
    },
    blocks: { type: "array", max: 10, unique: "label", of: { type: "use", def: "block" } },
    notes: NOTES,
  },
};

const DEFS: Record<string, DocumentNode> = {
  set: SET,
  prescription: PRESCRIPTION,
  note: NOTE,
  level: LEVEL,
  item: ITEM,
  block: BLOCK,
  progressionLevel: PROGRESSION_LEVEL,
};

/** The most weeks a program has, and sessions a week: 52 × 14 sessions at most per assignment. */
export const MAX_WEEKS = 52;
export const MAX_SESSIONS_PER_WEEK = 14;

/** A program's layout: its weeks of sessions. */
export const LAYOUT_SCHEMA: DocumentSchema = {
  defs: { ...DEFS, session: SESSION },
  root: {
    type: "object",
    fields: {
      weeks: {
        type: "array",
        min: 1,
        max: MAX_WEEKS,
        of: {
          type: "object",
          fields: {
            label: { type: "text", max: 60, optional: true },
            repeat: {
              type: "boolean",
              optional: true,
              description:
                "Repeats the first week of its phase, carrying no sessions of its own. Made " +
                "different, it is a copy of that week",
            },
            sessions: {
              type: "array",
              max: MAX_SESSIONS_PER_WEEK,
              of: { type: "use", def: "session" },
            },
          },
        },
      },
      phases: {
        type: "array",
        max: MAX_WEEKS,
        optional: true,
        description:
          "The program's phases in order, each one of the gym's phases over a run of weeks " +
          "(1 is the first week), never overlapping",
        of: {
          type: "object",
          fields: {
            // A phase a working copy names is not deleted (ADR 1340): `phaseDelete` replaces it.
            phase: { type: "ref", to: "programs.phase", refuseDelete: true },
            from: { type: "number", min: 1, max: MAX_WEEKS, integer: true },
            to: { type: "number", min: 1, max: MAX_WEEKS, integer: true },
          },
        },
      },
      notes: NOTES,
    },
  },
};

/**
 * What the host itself refuses in a program's layout (ADR 1340), for every caller: a class
 * program's weekday and load on every write (what `classProblems` says, issue #907), and an empty
 * block at publish (what `emptyBlocks` finds; a block may stand empty while it is written).
 */
export const LAYOUT_RULES: readonly DocumentRuleSpec[] = [
  {
    key: "classNoWeekday",
    at: "session",
    absent: "day",
    when: { field: "kind", in: ["class"] },
    on: "write",
    message: "A class program's sessions are numbered 1, 2, 3, with no weekday",
  },
  {
    key: "classNoLoad",
    at: "set",
    absent: "load",
    when: { field: "kind", in: ["class"] },
    on: "write",
    message: "A class program carries no weights: use % of best or RPE",
  },
  {
    key: "noEmptyBlock",
    at: "block",
    notEmpty: "items",
    on: "publish",
    message: "A block holds at least one exercise before it is published",
  },
];

/** A saved warm-up's content (`programs.warmup.content`): its words and exercises. */
export const WARMUP_SCHEMA: DocumentSchema = {
  defs: { set: SET, prescription: PRESCRIPTION },
  root: {
    type: "object",
    fields: {
      text: { type: "text", max: 1200, multiline: true, optional: true },
      exercises: {
        type: "array",
        max: 15,
        optional: true,
        of: { type: "use", def: "prescription" },
      },
    },
  },
};

/**
 * A library item's content (`programs.libraryitem.content`, stage 100): `{ blocks }`, one block or
 * a whole session's, written as a program's are.
 */
export const LIBRARY_SCHEMA: DocumentSchema = {
  defs: DEFS,
  root: {
    type: "object",
    fields: {
      blocks: { type: "array", max: 10, unique: "label", of: { type: "use", def: "block" } },
    },
  },
};

/**
 * A progression's levels (`programs.progression.ladder`): `{ levels }`, 2 to 12 in order. Level n
 * is `levels[n - 1]`: its bank exercise, and with `more` up to four others, done together with it
 * or as alternatives to it.
 */
export const PROGRESSION_LEVELS_SCHEMA: DocumentSchema = {
  defs: {},
  root: {
    type: "object",
    fields: {
      levels: {
        type: "array",
        min: 2,
        max: MAX_PROGRESSION_LEVELS,
        of: {
          type: "object",
          fields: {
            exercise: { type: "ref", to: "programs.exercise" },
            more: {
              type: "object",
              optional: true,
              description: "The level's other exercises, and whether a person does all or one",
              fields: {
                mode: { type: "choice", options: ["together", "alternatives"] },
                exercises: {
                  type: "array",
                  min: 1,
                  max: 4,
                  of: { type: "ref", to: "programs.exercise" },
                },
              },
            },
            label: {
              type: "text",
              max: 60,
              optional: true,
              description: "The level's own name, when it is not the exercise's: Advanced tuck",
            },
            moveOn: {
              type: "text",
              max: 200,
              optional: true,
              description: "The coach's standard to move up: 3 x 10 s clean",
            },
          },
        },
      },
    },
  },
};

/** How a level's exercises are done: its only one, all of them, or one of them. */
export type LevelMode = Level["mode"];
/** One level of a progression as stored: its first exercise, and any others in `more`. */
export interface LadderLevel {
  exercise: string;
  more?: { mode: Exclude<LevelMode, "one">; exercises: string[] };
  label?: string;
  moveOn?: string;
}
/** A progression's ladder as stored. */
export interface Ladder {
  levels: LadderLevel[];
}

/** Every exercise of a progression's level, its first first, each once. */
export function ladderExercises(level: Pick<LadderLevel, "exercise" | "more">): string[] {
  return [...new Set([level.exercise, ...(level.more?.exercises ?? [])])];
}

/** How a progression's level is done. */
export function ladderMode(level: Pick<LadderLevel, "exercise" | "more">): LevelMode {
  return level.more && ladderExercises(level).length > 1 ? level.more.mode : "one";
}

/** A progression's level from its exercises, as stored: one exercise has no `more`. */
export function ladderLevel(exercises: readonly string[], mode: LevelMode): LadderLevel {
  const [exercise = "", ...others] = exercises;
  return others.length
    ? { exercise, more: { mode: mode === "one" ? "together" : mode, exercises: others } }
    : { exercise };
}

/** One generated session's plan: a session of the layout, as the version had it. */
export const SESSION_PLAN_SCHEMA: DocumentSchema = { defs: DEFS, root: SESSION };

// --- The layout's shape, for the pack's tools -------------------------------------------------

/** What a set adds beside its count: load, % of best, RPE and rest (each optional). */
export interface SetExtras {
  load?: number;
  /** The load as a percentage of the person's one-rep max ("% of best"). */
  percent?: number;
  /** How hard it should feel, 1 to 10 in halves. */
  rpe?: number;
  rest?: number;
}
export type SetTarget =
  | ({ kind: "reps"; reps: number; repsMax?: number; tempo?: string } & SetExtras)
  | ({ kind: "time"; seconds: number } & SetExtras)
  | ({ kind: "hold"; seconds: number; holds?: number } & SetExtras)
  | ({ kind: "distance"; metres: number } & SetExtras)
  | ({ kind: "max"; of: "reps" | "time" } & SetExtras);

/** The reps a set asks for, when it counts reps (a range's bottom); null for anything else. */
export function setReps(set: SetTarget): number | null {
  return set.kind === "reps" ? set.reps : null;
}
/** The seconds a set asks for, when it is timed or a hold; null for anything else. */
export function setSeconds(set: SetTarget): number | null {
  return set.kind === "time" || set.kind === "hold" ? set.seconds : null;
}

export interface Prescription {
  exercise: string;
  sets: SetTarget[];
  /** The coach's words beside the numbers, which members see. */
  note?: string;
  /** The prescription as written, shown as written. */
  rx?: string;
  /** Done on each side. */
  eachSide?: boolean;
  /** In a rounds block: one set a round (R1, R2, R3). */
  byRound?: boolean;
  /** For coaches only; the host strips it from what a member reads. */
  coachNote?: { text: string };
}
export interface Note {
  text: string;
  members?: boolean;
}
export type Level =
  | { mode: "one"; level: number; exercise: Prescription; notes?: Note[] }
  | {
      mode: "together" | "alternatives";
      level: number;
      exercises: Prescription[];
      notes?: Note[];
    };
/** One level of a progression item: its sets, and those of its exercises that have their own. */
export interface ProgressionLevel extends Omit<Prescription, "exercise"> {
  level: number;
  exercises?: Prescription[];
  notes?: Note[];
}
/** An item naming a progression: each person does their own level (stage 93 step 2). */
export interface ProgressionItem {
  kind: "progression";
  label: string;
  name?: string;
  progression: string;
  from: number;
  to: number;
  levels: ProgressionLevel[];
  notes?: Note[];
}
export type Item =
  | { kind: "all"; label: string; name?: string; exercises: Prescription[]; notes?: Note[] }
  | ProgressionItem
  | {
      kind: "levels";
      label: string;
      name?: string;
      /** Done by everyone beside the levels. */
      exercises?: Prescription[];
      levels: Level[];
      notes?: Note[];
    };
/** A block's kind and its settings (stage 93 step 21). */
export type BlockFormat =
  | { kind: "rounds"; rounds: number; rest?: number }
  | { kind: "everyMinute"; every: number; minutes: number }
  | { kind: "amrap"; minutes: number }
  | { kind: "intervals"; rounds: number; work: number; rest: number }
  | { kind: "forTime"; cap?: number }
  | { kind: "practice"; minutes: number }
  | { kind: "ladder"; from: number; to: number; step: number }
  | { kind: "deathBy"; from?: number };
export interface Block {
  label: string;
  /** Its kind and settings; left out, a plain block (or one written with `rounds`). */
  format?: BlockFormat;
  /** What the block is, beside its letter: Strength. */
  name?: string;
  /** On a block that came from the library: how it was written then (`writtenMark`). */
  library?: string;
  rounds?: number;
  roundsText?: string;
  loading?: string;
  items: Item[];
  notes?: Note[];
}
export interface Warmup {
  /** A saved warm-up (`programs.warmup`), reused by reference. */
  saved?: string;
  text?: string;
  exercises?: Prescription[];
}
export interface Session {
  /** Its name, after its number: Press day. */
  name?: string;
  focus?: string;
  /** A weekday, in versions from before sessions were numbered (ADR 1290). */
  day?: number;
  warmup?: Warmup;
  blocks: Block[];
  notes?: Note[];
}
export interface Week {
  label?: string;
  /** Repeats the first week of its phase; carries no sessions of its own. */
  repeat?: boolean;
  sessions: Session[];
}
/** A run of weeks in one of the gym's phases: weeks `from`..`to`, 1 the first. */
export interface PhaseRun {
  phase: string;
  from: number;
  to: number;
}
export interface Layout {
  weeks: Week[];
  phases?: PhaseRun[];
  notes?: Note[];
}

/** A saved warm-up's content. */
export interface WarmupContent {
  text?: string;
  exercises?: Prescription[];
}

// --- Weeks, phases and numbered sessions (stage 93 steps 20 and 21, ADRs 1290 and 1300) ----------

/** Something a layout holds that its kind of program may not, where it is and why. */
export interface LayoutProblem {
  path: string;
  message: string;
}

/** Whether a layout still dates its sessions by weekday: a version from before ADR 1290. */
export function datedByDay(layout: Layout): boolean {
  return layout.weeks.some((w) => w.sessions.some((s) => typeof s.day === "number"));
}

/** The phase run a week (1 the first) is in, or undefined. */
export function phaseRunOf(layout: Layout, week: number): PhaseRun | undefined {
  return (layout.phases ?? []).find((p) => p.from <= week && week <= p.to);
}

/**
 * The index of the written week a week runs (both from 0): its own, or for a week that repeats,
 * the first week of its phase.
 */
export function sourceWeek(layout: Layout, week: number): number {
  const w = layout.weeks[week];
  if (!w?.repeat) return week;
  const run = phaseRunOf(layout, week + 1);
  return run ? run.from - 1 : week;
}

/** Every week as it runs: a repeating week with its phase's first week's sessions. */
export function weeksAsRun(layout: Layout): Week[] {
  return layout.weeks.map((w, i) => {
    if (!w.repeat) return w;
    const from = layout.weeks[sourceWeek(layout, i)];
    return { ...(w.label ? { label: w.label } : {}), sessions: from?.sessions ?? [] };
  });
}

/**
 * What the weeks and phases hold that no program may: phases that overlap, run backwards or past
 * the last week, and a repeating week outside a phase, first in its phase, or with sessions.
 */
export function weekProblems(layout: Layout): LayoutProblem[] {
  const problems: LayoutProblem[] = [];
  const weeks = layout.weeks.length;
  const phases = [...(layout.phases ?? [])];
  phases.forEach((p, i) => {
    const at = `phases.${i}`;
    if (p.from > p.to) problems.push({ path: at, message: "A phase ends before it starts" });
    if (p.to > weeks)
      problems.push({ path: at, message: `A phase runs past the last week (week ${weeks})` });
    const before = phases[i - 1];
    if (before && p.from <= before.to)
      problems.push({ path: at, message: "Two phases cannot share a week" });
  });
  layout.weeks.forEach((w, i) => {
    if (!w.repeat) return;
    const run = phaseRunOf(layout, i + 1);
    const at = `weeks.${i}`;
    if (!run) problems.push({ path: at, message: "A repeating week is in a phase" });
    else if (run.from === i + 1)
      problems.push({ path: at, message: "A phase's first week is written, not repeated" });
    if (w.sessions.length)
      problems.push({
        path: `${at}.sessions`,
        message: "A repeating week has no sessions of its own",
      });
  });
  return problems;
}

/** A block that holds no exercise, by where it is (weeks and sessions counted from 1). */
export interface EmptyBlock {
  week: number;
  session: number;
  sessionName: string | null;
  block: number;
  label: string;
  name: string | null;
}

/**
 * The blocks of a program that hold no exercise (stage 100): a block may be empty while it is
 * being written (the Add box starts one by its name), and a program with one is not published,
 * so members and the wall never draw an empty block.
 */
export function emptyBlocks(layout: Layout): EmptyBlock[] {
  return layout.weeks.flatMap((week, w) =>
    week.sessions.flatMap((session, s) =>
      session.blocks.flatMap((block, b) =>
        block.items.length === 0
          ? [
              {
                week: w + 1,
                session: s + 1,
                sessionName: session.name?.trim() || null,
                block: b + 1,
                label: block.label,
                name: block.name?.trim() || null,
              },
            ]
          : [],
      ),
    ),
  );
}

/**
 * What a class program may not hold (ADRs 1290 and 1300): a session with a weekday (its classes
 * run sessions by number) and a set with a load in kilograms (what a person lifts is set when they
 * do the session; % of best and RPE stay).
 */
export function classProblems(layout: Layout): LayoutProblem[] {
  const problems: LayoutProblem[] = [];
  const sets = (list: readonly SetTarget[] | undefined, at: string) => {
    (list ?? []).forEach((set, i) => {
      if (set.load !== undefined)
        problems.push({
          path: `${at}.sets.${i}.load`,
          message: "A class program carries no weights: use % of best or RPE",
        });
    });
  };
  layout.weeks.forEach((week, w) => {
    week.sessions.forEach((session, s) => {
      const at = `weeks.${w}.sessions.${s}`;
      if (session.day !== undefined)
        problems.push({
          path: `${at}.day`,
          message: "A class program's sessions are numbered 1, 2, 3, with no weekday",
        });
      (session.warmup?.exercises ?? []).forEach((p, i) => {
        sets(p.sets, `${at}.warmup.exercises.${i}`);
      });
      session.blocks.forEach((block, b) => {
        block.items.forEach((item, i) => {
          const iat = `${at}.blocks.${b}.items.${i}`;
          if (item.kind === "progression") {
            item.levels.forEach((l, k) => {
              sets(l.sets, `${iat}.levels.${k}`);
              (l.exercises ?? []).forEach((p, j) => {
                sets(p.sets, `${iat}.levels.${k}.exercises.${j}`);
              });
            });
            return;
          }
          (item.exercises ?? []).forEach((p, k) => {
            sets(p.sets, `${iat}.exercises.${k}`);
          });
          if (item.kind === "levels")
            item.levels.forEach((l, k) => {
              if (l.mode === "one") sets(l.exercise.sets, `${iat}.levels.${k}.exercise`);
              else
                l.exercises.forEach((p, j) => {
                  sets(p.sets, `${iat}.levels.${k}.exercises.${j}`);
                });
            });
        });
      });
    });
  });
  return problems;
}

/** The exercises of a level, whatever its mode. */
export function levelExercises(level: Level): Prescription[] {
  return level.mode === "one" ? [level.exercise] : level.exercises;
}

/** Every prescription of a session, with the item label and level it is under (null: everyone's). */
export function prescriptions(
  session: Session,
): { item: string; level: number | null; prescription: Prescription }[] {
  const out: { item: string; level: number | null; prescription: Prescription }[] = [];
  for (const block of session.blocks) {
    for (const item of block.items) {
      // A progression's exercise is each person's own: none is in the layout itself.
      if (item.kind === "progression") continue;
      if (item.kind === "all") {
        for (const p of item.exercises)
          out.push({ item: item.label, level: null, prescription: p });
      } else {
        for (const p of item.exercises ?? []) {
          out.push({ item: item.label, level: null, prescription: p });
        }
        for (const level of item.levels) {
          for (const p of levelExercises(level)) {
            out.push({ item: item.label, level: level.level, prescription: p });
          }
        }
      }
    }
  }
  return out;
}

// --- Progressions: each person's own level (stage 93 step 2, ADR 1270) ----------------------------

/** A progression as the session reads need it: its name and its levels, in order. */
export interface ProgressionShape {
  id: string;
  name: string;
  /** Level n is `levels[n - 1]`. */
  levels: LadderLevel[];
}

/** What a resolved progression item says about it, beside the exercises it became. */
export interface ProgressionFacts {
  id: string;
  name: string;
  from: number;
  to: number;
  /** The level shown: the person's, the one asked for, or the item's first when none is set. */
  level: number | null;
  /** The person has a position on it (false: "level not set", for the coach). */
  levelSet: boolean;
  /** The person's level is outside the item's range; they still do their own. */
  outOfRange: boolean;
  /** How the level shown is done, when it has more than one exercise. */
  mode?: Exclude<LevelMode, "one">;
  /** `exercise` is a level's first; the others are in `more`. */
  levels: ({ level: number } & LadderLevel)[];
}

/**
 * Whether a person does one of an item's exercises, not all of them: their own level of a
 * progression, resolved (`resolveProgressions`), whose exercises are alternatives.
 */
export function isOneOf(item: Item): boolean {
  if (item.kind !== "all" || item.exercises.length < 2) return false;
  return (item as { progression?: ProgressionFacts }).progression?.mode === "alternatives";
}

/** Every progression an item of the session names. */
export function progressionsIn(session: Session): string[] {
  const ids = new Set<string>();
  for (const block of session.blocks) {
    for (const item of block.items) if (item.kind === "progression") ids.add(item.progression);
  }
  return [...ids];
}

/** The sets for a level: its own entry, else the nearest level below with one, else the first. */
export function progressionEntry(item: ProgressionItem, level: number): ProgressionLevel {
  const sorted = [...item.levels].sort((a, b) => a.level - b.level);
  const below = sorted.filter((l) => l.level <= level);
  return (below.at(-1) ?? sorted[0]) as ProgressionLevel;
}

/** What an exercise of a progression's level is given: its own sets, or else the level's. */
export function prescribedAt(entry: ProgressionLevel, exercise: string): Prescription {
  const { level: _n, exercises, notes: _notes, ...shared } = entry;
  return exercises?.find((p) => p.exercise === exercise) ?? { exercise, ...shared };
}

/**
 * A session's plan with each progression item made what one person, or a class, does
 * (stage 93 step 2). For a person (`levelOf` given): an item for everyone with the exercises of
 * their level (or the level asked for, or the item's first when none is set) and its sets; when
 * they are alternatives the facts' `mode` says so. For a class read about no one (`levelOf`
 * null): an item with levels, one per level the item covers. Either way the item keeps a
 * `progression` field with the facts, so a screen can say the level and the coach can see "level
 * not set". A progression the caller may not read, or that has no such level, leaves the item out.
 */
export function resolveProgressions(
  session: Session,
  shapes: ReadonlyMap<string, ProgressionShape>,
  levelOf: ((progressionId: string, item: string) => number | null) | null,
): Session {
  if (!progressionsIn(session).length) return session;
  return {
    ...session,
    blocks: session.blocks.map((block) => ({
      ...block,
      items: block.items.flatMap((item): Item[] => {
        if (item.kind !== "progression") return [item];
        const shape = shapes.get(item.progression);
        if (!shape || !shape.levels.length) return [];
        const levels = shape.levels.map((l, i) => ({ level: i + 1, ...l }));
        const facts = (level: number | null, levelSet: boolean): ProgressionFacts => {
          const at = level === null ? undefined : shape.levels[level - 1];
          const mode = at ? ladderMode(at) : "one";
          return {
            id: shape.id,
            name: shape.name,
            from: item.from,
            to: item.to,
            level,
            levelSet,
            outOfRange: level !== null && (level < item.from || level > item.to),
            ...(mode === "one" ? {} : { mode }),
            levels,
          };
        };
        const levelAt = (
          level: number,
        ): { mode: LevelMode; exercises: Prescription[]; notes: Note[] } | null => {
          const at = shape.levels[level - 1];
          if (!at) return null;
          const entry = progressionEntry(item, level);
          return {
            mode: ladderMode(at),
            exercises: ladderExercises(at).map((exercise) => prescribedAt(entry, exercise)),
            notes: entry.notes ?? [],
          };
        };
        const name = item.name ?? shape.name;
        if (levelOf) {
          const own = levelOf(item.progression, item.label);
          const level = Math.min(own ?? item.from, shape.levels.length);
          const does = levelAt(level);
          if (!does) return [];
          const notes = [...(item.notes ?? []), ...does.notes];
          const out = {
            kind: "all" as const,
            label: item.label,
            name,
            exercises: does.exercises,
            ...(item.notes || notes.length ? { notes } : {}),
            progression: facts(level, own !== null),
          };
          return [out as Item];
        }
        const covered: Level[] = [];
        for (let n = item.from; n <= Math.min(item.to, shape.levels.length); n += 1) {
          const at = levelAt(n);
          if (!at) continue;
          const notes = at.notes.length ? { notes: at.notes } : {};
          covered.push(
            at.mode === "one"
              ? { mode: "one", level: n, exercise: at.exercises[0] as Prescription, ...notes }
              : { mode: at.mode, level: n, exercises: at.exercises, ...notes },
          );
        }
        if (!covered.length) return [];
        const out = {
          kind: "levels" as const,
          label: item.label,
          name,
          levels: covered,
          ...(item.notes ? { notes: item.notes } : {}),
          progression: facts(null, false),
        };
        return [out as Item];
      }),
    })),
  };
}
