// Tests, results of whole workouts, body scans and goals (stage 172): the sums and the words the
// pack's tools and its screens share. Pure: no reads, no React.
import type { DocumentSchema } from "@composable-os/sdk";
import type { Block, BlockFormat, Item, Session } from "./layout.ts";
import { addDays, mondayOf } from "./timetable.ts";

// --- What a result is measured in -----------------------------------------------------------------

/** How a test is measured. A whole workout's result is a `time` or `rounds`. */
export const RESULT_MEASURES = ["weight", "reps", "time", "distance", "rounds", "score"] as const;
export type ResultMeasure = (typeof RESULT_MEASURES)[number];
export type Better = "higher" | "lower";

export const RESULT_MEASURE_OPTIONS = [
  { value: "weight", label: "Weight (kg)" },
  { value: "reps", label: "Reps" },
  { value: "time", label: "Time" },
  { value: "distance", label: "Distance (m)" },
  { value: "rounds", label: "Rounds and reps" },
  { value: "score", label: "A score" },
];

/** The reps one round counts for in a kept value, so more rounds always beat more reps. */
const ROUND = 1000;
/** Rounds and reps as one number that sorts, and back. */
export const roundsValue = (rounds: number, reps: number) => rounds * ROUND + reps;
export const roundsOf = (value: number) => ({
  rounds: Math.floor(value / ROUND),
  reps: Math.round(value % ROUND),
});

/** The largest value of each measure: a kilo, a rep, a second, a metre, 999 rounds, a score. */
const LARGEST: Record<ResultMeasure, number> = {
  weight: 1000,
  reps: 9999,
  time: 86_400,
  distance: 1_000_000,
  rounds: 999 * ROUND + 999,
  score: 1_000_000,
};

/** What is wrong with a value of a measure, in the words a person reads; null when nothing is. */
export function valueProblem(measure: ResultMeasure, value: number): string | null {
  if (!Number.isFinite(value) || value < 0 || value > LARGEST[measure]) return "Check the number";
  if (measure === "time" && value === 0) return "Add a time";
  if (measure === "weight" && value * 4 !== Math.round(value * 4)) {
    return "Give the weight to the nearest 0.25 kg";
  }
  const whole = measure === "reps" || measure === "rounds" || measure === "distance";
  return whole && !Number.isInteger(value) ? "Give a whole number" : null;
}

const plain = (n: number) => String(Math.round(n * 100) / 100);

/** 522 → 8:42; 3725 → 1:02:05; 41.5 → 0:41.5. */
export function clock(seconds: number): string {
  const tenths = Math.round(seconds * 10);
  const whole = Math.floor(tenths / 10);
  const rest = tenths % 10 ? `.${tenths % 10}` : "";
  const two = (n: number) => String(n).padStart(2, "0");
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const tail = `${two(whole % 60)}${rest}`;
  return hours ? `${hours}:${two(minutes)}:${tail}` : `${minutes}:${tail}`;
}

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** A result as a person reads it: 8:42, 7 rounds + 12 reps, 102.5 kg. */
export function resultText(measure: ResultMeasure, value: number): string {
  if (measure === "time") return clock(value);
  if (measure === "weight") return `${plain(value)} kg`;
  if (measure === "reps") return count(value, "rep");
  if (measure === "distance") return `${plain(value)} m`;
  if (measure === "score") return plain(value);
  const { rounds, reps } = roundsOf(value);
  return reps ? `${count(rounds, "round")} + ${count(reps, "rep")}` : count(rounds, "round");
}

/** Whether `a` beats `b`. */
export const beats = (better: Better, a: number, b: number) => (better === "lower" ? a < b : a > b);

/** The best of some results; the first to reach it, when a later one equals it. */
export function bestOfResults<T extends { value: number }>(
  better: Better,
  results: readonly T[],
): T | null {
  return results.reduce<T | null>(
    (top, r) => (top === null || beats(better, r.value, top.value) ? r : top),
    null,
  );
}

/** The Monday of the week a test is due again, from the day it was last done. */
export const nextTestWeek = (last: string, everyWeeks: number) =>
  mondayOf(addDays(last, everyWeeks * 7));

// --- The result of a whole workout ------------------------------------------------------------------

/** What each kind of block that has one result is scored in; any other kind has none. */
const SCORED: Partial<Record<BlockFormat["kind"], "time" | "rounds">> = {
  forTime: "time",
  amrap: "rounds",
};

export interface WorkoutScore {
  measure: "time" | "rounds";
  /** Names the work itself, so the same workout on another day finds this one's result. */
  key: string;
}

/** A short, steady name for some text (FNV-1a, twice over): not a secret, only a match. */
function fingerprint(source: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < source.length; i++) {
    const c = source.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return `${a.toString(36)}${b.toString(36)}`;
}

/** An item's work alone: which exercises and what sets, no label, name or note. */
function workOf(item: Item): unknown {
  if (item.kind === "progression") return [item.progression, item.from, item.to];
  const work = (item.exercises ?? []).map((p) => [p.exercise, p.sets, p.eachSide ?? false]);
  if (item.kind === "all") return work;
  return [
    work,
    item.levels.map((l) => [
      l.level,
      (l.mode === "one" ? [l.exercise] : l.exercises).map((p) => [p.exercise, p.sets]),
    ]),
  ];
}

/**
 * How a session's workout is scored: by its last block done for time or for as many rounds as
 * possible, the one a class ends on. Null when it has none (straight sets have no one result).
 */
export function workoutScore(plan: Session | null | undefined): WorkoutScore | null {
  const scored = (plan?.blocks ?? []).filter(
    (b): b is Block & { format: BlockFormat } => !!b.format && !!SCORED[b.format.kind],
  );
  const last = scored.at(-1);
  const measure = last && SCORED[last.format.kind];
  if (!last || !measure) return null;
  return { measure, key: fingerprint(JSON.stringify([last.format, last.items.map(workOf)])) };
}

// --- Percentages of a best --------------------------------------------------------------------------

/** What a gym's weights can go up in, in kilograms (the setting's options). */
export const PLATE_STEPS = ["1", "2.5", "5"] as const;
export const DEFAULT_PLATE_STEP = 2.5;
export const plateStepOf = (value: unknown): number =>
  PLATE_STEPS.includes(String(value) as (typeof PLATE_STEPS)[number])
    ? Number(value)
    : DEFAULT_PLATE_STEP;

/** A percentage of a best in kilograms, to the nearest weight the gym's plates make. */
export function percentKg(best: number, percent: number, step: number): number {
  // Worked in hundredths of a percent-kilo, so 70% of 102.5 is 71.75 and never 71.7499.
  const exact = Math.round(best * percent) / 100;
  return Math.round(exact / step) * step;
}

// --- Body numbers -----------------------------------------------------------------------------------

/** The numbers a gym starts with; it ticks which it uses and adds its own. */
export const BODY_NUMBER_SEEDS: Record<string, Record<string, unknown>> = {
  weight: { name: "Weight", unit: "kg", used: true, order: 0 },
  bodyfat: { name: "Body fat", unit: "%", used: true, order: 1 },
  muscle: { name: "Muscle", unit: "kg", used: true, order: 2 },
  waist: { name: "Waist", unit: "cm", used: false, order: 3 },
  visceral: { name: "Visceral fat", used: false, order: 4 },
};
export const SCAN_NUMBERS_MAX = 20;

/** One number of a scan, with its name and unit as they were that day. */
export interface ScanNumber {
  id: string;
  name: string;
  unit?: string;
  value: number;
}
export const SCAN_NUMBERS_SCHEMA: DocumentSchema = {
  root: {
    type: "object",
    fields: {
      all: {
        type: "array",
        min: 1,
        max: SCAN_NUMBERS_MAX,
        unique: "id",
        of: {
          type: "object",
          fields: {
            id: {
              type: "text",
              min: 1,
              max: 64,
              description: "The body number (programs.bodynumber)",
            },
            name: { type: "text", min: 1, max: 60 },
            unit: { type: "text", max: 12, optional: true },
            value: { type: "number", min: 0, max: 100_000 },
          },
        },
      },
    },
  },
};

export interface NumberSeries {
  id: string;
  name: string;
  unit: string | null;
  /** Oldest first. */
  points: { scanId: string; date: string; value: number }[];
}

/** Each number over the scans given (oldest first), in the order given, those with none left out. */
export function seriesOfScans(
  scans: readonly { id: string; date: string; numbers: readonly ScanNumber[] }[],
  order: readonly string[],
): NumberSeries[] {
  const found = new Map<string, NumberSeries>();
  for (const scan of scans) {
    for (const n of scan.numbers) {
      const series = found.get(n.id) ?? { id: n.id, name: n.name, unit: null, points: [] };
      // The name and unit are the latest scan's: a number renamed is still one line.
      series.name = n.name;
      series.unit = n.unit || null;
      series.points.push({ scanId: scan.id, date: scan.date, value: n.value });
      found.set(n.id, series);
    }
  }
  const place = (id: string) => {
    const at = order.indexOf(id);
    return at === -1 ? order.length : at;
  };
  return [...found.values()].sort((a, b) => place(a.id) - place(b.id));
}

/** The first, the middle and the latest of a list, each once: what is laid side by side. */
export function firstMiddleLatest<T>(items: readonly T[]): T[] {
  const picked = [0, Math.floor((items.length - 1) / 2), items.length - 1];
  return [...new Set(picked)].flatMap((i) => {
    const item = items[i];
    return item === undefined ? [] : [item];
  });
}

/** A body number as a person reads it: 71.4 kg, 18.2%. */
export const bodyText = (value: number, unit: string | null | undefined) =>
  unit === "%" ? `${plain(value)}%` : unit ? `${plain(value)} ${unit}` : plain(value);

// --- Goals ------------------------------------------------------------------------------------------

const COUNTS: Record<string, { measure: ResultMeasure; field: string }> = {
  weight_reps: { measure: "weight", field: "actualLoad" },
  reps: { measure: "reps", field: "actualReps" },
  time: { measure: "time", field: "actualSeconds" },
  hold: { measure: "time", field: "actualSeconds" },
  distance: { measure: "distance", field: "actualDistance" },
};
/** What a goal on an exercise counts, from how the bank measures it: always more is better. */
export const exerciseCount = (bankMeasure: unknown) =>
  COUNTS[String(bankMeasure)] ?? (COUNTS.weight_reps as (typeof COUNTS)[string]);

/**
 * How far along a number goal is, from 0 to 100: from where they stood when it was set to the
 * number they want. With nothing to start from it is the share of the number, which only makes
 * sense going up; going down with no start it is 0 until reached.
 */
export function goalPercent(goal: {
  better: Better;
  start: number | null;
  now: number | null;
  target: number;
}): number {
  const { better, start, now, target } = goal;
  if (now === null) return 0;
  if (!beats(better, target, now)) return 100;
  const from = start ?? (better === "higher" ? 0 : null);
  if (from === null || from === target) return 0;
  const share = ((now - from) / (target - from)) * 100;
  // Never 100 before it is reached.
  return Math.max(0, Math.min(99, Math.floor(share)));
}
