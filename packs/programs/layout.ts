// The layout of a program (stage 41, "The layout document"): one document, checked by the host
// against this schema on every write by every actor (ADR 0445). The same schema serves a class
// program with levels and a client program with typed sets: there is one layout.
//
//   program → weeks → sessions (a name, a focus, a day of its week, a warm-up)
//           → blocks (a label, rounds and the rounds as written, notes) → items (a label such as A1)
//
// An item is for everyone (`kind: "all"`: one or more bank exercises done together) or has
// levels (`kind: "levels"`: up to five, possibly sparse, each one exercise, several done
// together, or alternatives), and an item with levels may also have exercises for everyone
// beside them (a hold everyone does after the level they took). Each exercise is a bank exercise
// (a ref the host checks is a live `programs.exercise`) with typed sets (reps, time or a hold,
// with load in kilograms or as a percentage of the person's one-rep max, tempo and rest), a
// free-text note in the coach's words, and optionally its target as
// the coach writes it (8-12 sec, legs as straight as possible), shown as written. An item may have
// a name (L sit to planche); a block its rounds and its loading as the coach writes them. A note
// on a session, block, item or level is for coaches only unless marked `members: true`; the host
// removes the others from what a member reads.
//
// A generated session carries its own slice of the layout (SESSION_PLAN_SCHEMA): the session
// node and the definitions it uses, so a session is read in one record and keeps the version it
// was made from.
import type {
  DocumentNode,
  DocumentObjectNode,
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
      description: "The coach's wording beside the numbers: legs as straight as possible",
    },
    rx: {
      type: "text",
      max: 160,
      optional: true,
      description:
        "The prescription as the coach writes it, shown as written on the wall and to members: " +
        "8-12 sec (legs as straight as possible), 3 reps with a 5 sec hold each rep. The sets " +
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
    max: 3,
    of: { type: "use", def: "prescription" },
  }) as const;

const LEVEL: DocumentUnionNode = {
  type: "union",
  tag: "mode",
  description: "One exercise, several done together, or alternatives",
  variants: {
    one: {
      type: "object",
      fields: {
        level: { type: "number", min: 1, max: 5, integer: true },
        exercise: { type: "use", def: "prescription" },
        notes: NOTES,
      },
    },
    together: {
      type: "object",
      fields: {
        level: { type: "number", min: 1, max: 5, integer: true },
        exercises: EXERCISES(2),
        notes: NOTES,
      },
    },
    alternatives: {
      type: "object",
      fields: {
        level: { type: "number", min: 1, max: 5, integer: true },
        exercises: EXERCISES(2),
        notes: NOTES,
      },
    },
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
          description: "The movement's name, shown above it: L sit to planche",
        },
        exercises: EXERCISES(1),
        notes: NOTES,
      },
    },
    levels: {
      type: "object",
      description:
        "Up to five levels, possibly sparse (only 1 and 5), and optionally exercises for everyone",
      fields: {
        label: { type: "text", min: 1, max: 6 },
        name: {
          type: "text",
          max: 80,
          optional: true,
          description: "The movement's name, shown above it: L sit to planche",
        },
        exercises: {
          ...EXERCISES(1),
          optional: true,
          description: "Done by everyone, whatever level they take",
        },
        levels: {
          type: "array",
          min: 1,
          max: 5,
          unique: "level",
          of: { type: "use", def: "level" },
        },
        notes: NOTES,
      },
    },
  },
};

const BLOCK: DocumentObjectNode = {
  type: "object",
  fields: {
    label: { type: "text", min: 1, max: 4, description: "A, B, …" },
    name: {
      type: "text",
      max: 60,
      optional: true,
      description: "What the block is, beside its letter: Strength, Skill, Core circuit",
    },
    rounds: { type: "number", min: 1, max: 50, integer: true, optional: true },
    roundsText: {
      type: "text",
      max: 160,
      optional: true,
      description:
        "The rounds as the coach writes them, shown as written: Approx 4-7 rounds, 1-3 rounds " +
        "depending on time. `rounds` stays the number a set is counted against.",
    },
    loading: {
      type: "text",
      max: 600,
      multiline: true,
      optional: true,
      description:
        "How the load or reps change across the rounds, shown to everyone: Pyramid loading: " +
        "Round 1 = 8 reps, Round 2 = 5 reps, Round 3 = 3 reps",
    },
    items: { type: "array", min: 1, max: 12, unique: "label", of: { type: "use", def: "item" } },
    notes: NOTES,
  },
};

/** A session of a week: what a generated session carries as its plan. */
const SESSION: DocumentObjectNode = {
  type: "object",
  fields: {
    name: { type: "text", min: 1, max: 60 },
    focus: { type: "text", max: 200, optional: true, description: "What the session is about" },
    day: {
      type: "number",
      min: 1,
      max: 7,
      integer: true,
      description: "Day of its week, 1 to 7: a session is dated from the start date with it",
    },
    warmup: {
      type: "object",
      optional: true,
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
            sessions: {
              type: "array",
              max: MAX_SESSIONS_PER_WEEK,
              of: { type: "use", def: "session" },
            },
          },
        },
      },
      notes: NOTES,
    },
  },
};

/** One generated session's plan: a session of the layout, as the version had it. */
export const SESSION_PLAN_SCHEMA: DocumentSchema = { defs: DEFS, root: SESSION };

// --- The layout's shape, for the pack's tools -------------------------------------------------

export type SetTarget =
  | {
      kind: "reps";
      reps: number;
      repsMax?: number;
      load?: number;
      /** The load as a percentage of the person's one-rep max. */
      percent?: number;
      tempo?: string;
      rest?: number;
    }
  | { kind: "time"; seconds: number; load?: number; percent?: number; rest?: number }
  | {
      kind: "hold";
      seconds: number;
      holds?: number;
      load?: number;
      percent?: number;
      rest?: number;
    };
export interface Prescription {
  exercise: string;
  sets: SetTarget[];
  note?: string;
  /** The prescription as written, shown as written. */
  rx?: string;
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
export type Item =
  | { kind: "all"; label: string; name?: string; exercises: Prescription[]; notes?: Note[] }
  | {
      kind: "levels";
      label: string;
      name?: string;
      /** Done by everyone beside the levels. */
      exercises?: Prescription[];
      levels: Level[];
      notes?: Note[];
    };
export interface Block {
  label: string;
  /** What the block is, beside its letter: Strength. */
  name?: string;
  rounds?: number;
  roundsText?: string;
  loading?: string;
  items: Item[];
  notes?: Note[];
}
export interface Session {
  name: string;
  focus?: string;
  day: number;
  warmup?: { text?: string; exercises?: Prescription[] };
  blocks: Block[];
  notes?: Note[];
}
export interface Layout {
  weeks: { label?: string; sessions: Session[] }[];
  notes?: Note[];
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
