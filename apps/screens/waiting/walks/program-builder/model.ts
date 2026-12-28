// An exercise in a program, as the business requirements describe it: its type, its sets and the
// fields each set has.
export type ExerciseType = "weight-reps" | "reps" | "time";
export type SetType = "normal" | "warm-up" | "drop";
export type Field = "kg" | "percent" | "reps" | "time" | "rpe" | "tempo" | "rest";

/** What a set asks for. A field left out of it is left to whoever trains. */
export type ProgramSet = { id: number; type: SetType } & Partial<Record<Field, string>>;

export interface ProgramExercise {
  name: string;
  type: ExerciseType;
  /** The fields somebody added. Each keeps its numbers while it is off. */
  added: Field[];
  sets: ProgramSet[];
}

/** Across the card, always in this order. */
const ORDER: Field[] = ["kg", "percent", "reps", "time", "rpe", "tempo", "rest"];

export const TYPES: Record<ExerciseType, { name: string; always: Field[]; extra: Field[] }> = {
  "weight-reps": {
    name: "Weight and reps",
    always: ["kg", "reps"],
    extra: ["percent", "rpe", "tempo", "rest"],
  },
  reps: { name: "Reps", always: ["reps"], extra: ["kg", "rpe", "tempo", "rest"] },
  time: { name: "Time", always: ["time"], extra: ["kg", "rpe", "rest"] },
};

export const FIELDS: Record<Field, { head: string; name: string; example: string; hint: string }> =
  {
    kg: { head: "kg", name: "Weight", example: "60", hint: "Type a weight, like 60 or 20–30" },
    percent: {
      head: "% 1RM",
      name: "% of 1RM",
      example: "75",
      hint: "Type a percentage, like 75 or 70–80",
    },
    reps: { head: "Reps", name: "Reps", example: "8", hint: "Type reps, like 8, 8–12 or max" },
    time: { head: "Time", name: "Time", example: "0:30", hint: "Type a time, like 0:30" },
    rpe: { head: "RPE", name: "RPE", example: "8", hint: "Type 1 to 10, like 8 or 7–8" },
    tempo: {
      head: "Tempo",
      name: "Tempo",
      example: "3010",
      hint: "Type all four counts",
    },
    rest: { head: "Rest", name: "Rest", example: "1:30", hint: "Type a time, like 1:30" },
  };

/** A tempo's four counts, in seconds, always in this order. Only the way up can be an X. */
export const TEMPO_COUNTS = [
  { id: "down", name: "Down" },
  { id: "bottom", name: "Pause" },
  { id: "up", name: "Up" },
  { id: "top", name: "Pause" },
];

/** Whether a character can stand at this place in a tempo. */
export const fitsTempo = (char: string, at: number): boolean =>
  /\d/.test(char) || (TEMPO_COUNTS[at]?.id === "up" && char.toLowerCase() === "x");

/** What already can't be right in a tempo being typed. One that is only unfinished is fine. */
export function tempoProblem(typed: string): string | undefined {
  const chars = [...typed.trim()];
  if (chars.some((c) => !/[\dx]/i.test(c))) return "Only numbers, or X for Up";
  if (chars.length > TEMPO_COUNTS.length) return "Only four counts";
  return chars.every(fitsTempo) ? undefined : "Only Up can be X";
}

export const MAX_SETS = 20;

export const fieldsOf = (x: ProgramExercise): Field[] =>
  ORDER.filter(
    (f) =>
      TYPES[x.type].always.includes(f) || (TYPES[x.type].extra.includes(f) && x.added.includes(f)),
  );

/** Every set asks for the same, in the fields that show. */
export const allSame = (x: ProgramExercise): boolean =>
  x.sets.every(
    (s) => s.type === "normal" && fieldsOf(x).every((f) => (s[f] ?? "") === (x.sets[0]?.[f] ?? "")),
  );

/** 1, 2, 3 for the normal sets; W and D for the others. */
export function setLabels(sets: ProgramSet[]): string[] {
  let n = 0;
  return sets.map((s) => (s.type === "warm-up" ? "W" : s.type === "drop" ? "D" : String(++n)));
}

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** `1:30`, `90` (seconds) or `2 min`, as a clock; null when it is none of them. */
function readTime(text: string): string | null {
  const parts = text.match(/^(\d{1,3}):([0-5]\d)$/);
  if (parts) return clock(Number(parts[1]) * 60 + Number(parts[2]));
  const one = text.match(/^(\d{1,4})\s*(s|secs?|seconds?|m|mins?|minutes?)?$/);
  if (!one || Number(one[1]) === 0) return null;
  return clock(Number(one[1]) * (one[2]?.startsWith("m") ? 60 : 1));
}

/** One number, or two as a range, each inside the limits. */
function readNumber(text: string, least: number, most: number, step: number): string | null {
  const parts = text.split(/\s*(?:-|–|to)\s*/);
  if (parts.length > 2 || parts.some((p) => !/^\d+(\.\d+)?$/.test(p))) return null;
  const numbers = parts.map(Number).sort((a, b) => a - b);
  if (numbers.some((n) => n < least || n > most || (n / step) % 1 !== 0)) return null;
  return [...new Set(numbers)].join("–");
}

/** What was typed in a field, as it is kept; null when it can't be read. */
export function readField(field: Field, typed: string): string | null {
  const text = typed.trim().toLowerCase();
  if (text === "") return "";
  switch (field) {
    case "kg":
      return readNumber(text.replace(/\s*kg$/, ""), 0, 500, 0.25);
    case "percent":
      return readNumber(text.replace(/\s*%$/, ""), 1, 120, 1);
    case "reps":
      return text === "max" ? "max" : readNumber(text.replace(/\s*reps?$/, ""), 1, 999, 1);
    case "rpe":
      return readNumber(text, 1, 10, 0.5);
    case "tempo":
      return /^\d\d[\dx]\d$/.test(text) ? text.toUpperCase() : null;
    case "time":
    case "rest":
      return readTime(text);
  }
}

/** The number of sets, changed: the new ones are like the last. */
export function withCount(sets: ProgramSet[], count: number): ProgramSet[] {
  const last = sets.at(-1);
  if (!last || count <= sets.length) return sets.slice(0, count);
  const next = Math.max(...sets.map((s) => s.id)) + 1;
  return [
    ...sets,
    ...Array.from({ length: count - sets.length }, (_, i) => ({ ...last, id: next + i })),
  ];
}

export const BACK_SQUAT: ProgramExercise = {
  name: "Back squat",
  type: "weight-reps",
  added: [],
  sets: [1, 2, 3].map((id) => ({ id, type: "normal", kg: "60", reps: "8", time: "0:30" })),
};
