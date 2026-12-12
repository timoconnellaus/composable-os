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
// An item may instead name a progression (`kind: "progression"`, stage 93 step 2, ADR 1270): its
// ordered levels are a `programs.progression`'s, each a bank exercise. The item says which levels
// the week covers (`from`..`to`) and the sets for each level; each person does their own level.
// The session reads turn it into the person's own exercise (`resolveProgressions`).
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

/** The most levels a progression has. */
export const MAX_PROGRESSION_LEVELS = 12;

const LEVEL_NUMBER = {
  type: "number",
  min: 1,
  max: MAX_PROGRESSION_LEVELS,
  integer: true,
} as const;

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
    progression: PROGRESSION_ITEM,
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

/**
 * A progression's levels (`programs.progression.ladder`): `{ levels }`, 2 to 12 in order, each a
 * bank exercise. Level n is `levels[n - 1]`.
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

/** A progression's ladder as stored. */
export interface Ladder {
  levels: { exercise: string; label?: string; moveOn?: string }[];
}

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
/** One level of a progression item: its sets. */
export interface ProgressionLevel {
  level: number;
  sets: SetTarget[];
  rx?: string;
  note?: string;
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

/** A progression as the session reads need it: its name and each level's exercise, in order. */
export interface ProgressionShape {
  id: string;
  name: string;
  /** Level n is `levels[n - 1]`. */
  levels: { exercise: string; label?: string }[];
}

/** What a resolved progression item says about it, beside the exercise it became. */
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
  levels: { level: number; exercise: string; label?: string }[];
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

/**
 * A session's plan with each progression item made what one person, or a class, does
 * (stage 93 step 2). For a person (`levelOf` given): an item for everyone with one exercise,
 * the exercise of their level (or the level asked for, or the item's first when none is set),
 * with that level's sets. For a class read about no one (`levelOf` null): an item with levels,
 * one per level the item covers. Either way the item keeps a `progression` field with the facts,
 * so a screen can say the level and the coach can see "level not set". A progression the caller
 * may not read, or that has no such level, leaves the item out.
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
        const facts = (level: number | null, levelSet: boolean): ProgressionFacts => ({
          id: shape.id,
          name: shape.name,
          from: item.from,
          to: item.to,
          level,
          levelSet,
          outOfRange: level !== null && (level < item.from || level > item.to),
          levels,
        });
        const prescriptionAt = (level: number): Prescription | null => {
          const at = shape.levels[level - 1];
          if (!at) return null;
          const entry = progressionEntry(item, level);
          return {
            exercise: at.exercise,
            sets: entry.sets,
            ...(entry.rx ? { rx: entry.rx } : {}),
            ...(entry.note ? { note: entry.note } : {}),
          };
        };
        const name = item.name ?? shape.name;
        if (levelOf) {
          const own = levelOf(item.progression, item.label);
          const level = Math.min(own ?? item.from, shape.levels.length);
          const p = prescriptionAt(level);
          if (!p) return [];
          const out = {
            kind: "all" as const,
            label: item.label,
            name,
            exercises: [p],
            ...(item.notes ? { notes: item.notes } : {}),
            progression: facts(level, own !== null),
          };
          return [out as Item];
        }
        const covered: Level[] = [];
        for (let n = item.from; n <= Math.min(item.to, shape.levels.length); n += 1) {
          const p = prescriptionAt(n);
          if (p) covered.push({ mode: "one", level: n, exercise: p });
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
