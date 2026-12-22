// A draft program from a brief (stage 41, step 6): a coach's starting point laid out without the
// builder. Pure functions over the bank: every exercise a draft names is one of the bank's, and the
// host still checks the result against the layout schema and that every ref is a live exercise.
// (The pack once read coaches' shorthand here too; programs are data, made and changed through the
// pack's operations, and the product has no text form of a program: ADR 0448, amended 2026-12-09.)
import {
  type Layout,
  MAX_WEEKS,
  type Prescription,
  type Session,
  type SetTarget,
} from "./layout.ts";

export interface BankExercise {
  id: string;
  name: string;
  measure?: string | null;
  theme?: string | null;
  level?: string | null;
}

/** A name as the bank is matched: lower case, no quotes, words separated by one space. */
export const norm = (name: string) =>
  name
    .toLowerCase()
    .replace(/[’'"“”]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export interface DraftPlan {
  weeks: number;
  sessionsPerWeek: number;
  /** Words the brief is about (themes, body areas, moves): what picks exercises from the bank. */
  focus: string[];
}

/** A brief's numbers and words, read without a model: the fallback and the floor for one. */
export function readBrief(brief: string): DraftPlan {
  const weeks = /(\d+)\s*-?\s*weeks?/i.exec(brief);
  const perWeek =
    /(\d+)\s*(?:sessions?|days?|x)\s*(?:a|per|\/)\s*week/i.exec(brief) ??
    /(\d+)\s*(?:sessions?|days?)\b/i.exec(brief);
  const focus = norm(brief)
    .split(" ")
    .filter((word) => word.length > 3 && !/^\d+$/.test(word) && !STOP.has(word));
  return {
    weeks: clamp(weeks ? Number(weeks[1]) : 4, 1, MAX_WEEKS),
    sessionsPerWeek: clamp(perWeek ? Number(perWeek[1]) : 3, 1, 7),
    focus: [...new Set(focus)],
  };
}

const STOP = new Set([
  "week",
  "weeks",
  "session",
  "sessions",
  "with",
  "that",
  "this",
  "from",
  "into",
  "program",
  "programme",
  "client",
  "class",
  "days",
  "each",
  "some",
  "focus",
  "build",
  "make",
  "about",
  "they",
  "their",
  "them",
  "work",
  "working",
]);

const clamp = (n: number, low: number, high: number) =>
  Math.min(Math.max(Math.round(n), low), high);

/** The bank's exercises the brief is about, best first; the whole bank when none matches. */
export function pickExercises(
  bank: readonly BankExercise[],
  focus: readonly string[],
): BankExercise[] {
  const score = (e: BankExercise) => {
    const words = new Set(norm(`${e.name} ${e.theme ?? ""} ${e.level ?? ""}`).split(" "));
    return focus.filter(
      (f) => words.has(f) || [...words].some((w) => w.startsWith(f) || f.startsWith(w)),
    ).length;
  };
  const scored = bank.map((e) => ({ e, s: score(e) })).filter((x) => x.s > 0);
  scored.sort((a, b) => b.s - a.s || a.e.name.localeCompare(b.e.name));
  return scored.length ? scored.map((x) => x.e) : [...bank];
}

/** A sensible default target for an exercise of `measure`: 3 sets. */
function defaultSets(measure: string | null | undefined): SetTarget[] {
  const one: SetTarget =
    measure === "time"
      ? { kind: "time", seconds: 30, rest: 60 }
      : measure === "hold"
        ? { kind: "hold", seconds: 20, rest: 60 }
        : { kind: "reps", reps: 8, rest: 90 };
  return [one, { ...one }, { ...one }];
}

/**
 * A draft layout: `weeks` weeks of `sessionsPerWeek` sessions on spread-out days, each two blocks
 * of exercises taken in turn from `chosen` (bank exercises only), with three sets each, the same
 * every week: a coach's starting point, not a finished program. `numbered` (a class program):
 * sessions in order with no weekday (ADR 1290).
 */
export function draftLayout(
  plan: DraftPlan,
  chosen: readonly BankExercise[],
  { numbered = false }: { numbered?: boolean } = {},
): Layout {
  const days = [
    [1],
    [1, 4],
    [1, 3, 5],
    [1, 2, 4, 5],
    [1, 2, 3, 4, 5],
    [1, 2, 3, 4, 5, 6],
    [1, 2, 3, 4, 5, 6, 7],
  ][plan.sessionsPerWeek - 1] as number[];
  let next = 0;
  const take = () => {
    const e = chosen[next % chosen.length] as BankExercise;
    next += 1;
    return { exercise: e.id, sets: defaultSets(e.measure) } satisfies Prescription;
  };
  const sessionsOfWeek: Session[] = days.map((day, s) => ({
    name: `Session ${String.fromCharCode(65 + s)}`,
    ...(numbered ? {} : { day }),
    blocks: chosen.length
      ? ["A", "B"].map((label) => ({
          label,
          rounds: 3,
          items: [1, 2].map((k) => ({
            kind: "all" as const,
            label: `${label}${k}`,
            exercises: [take()],
          })),
        }))
      : [],
  }));
  return {
    weeks: Array.from({ length: plan.weeks }, (_, w) => ({
      label: `Week ${w + 1}`,
      sessions: JSON.parse(JSON.stringify(sessionsOfWeek)) as Session[],
    })),
  };
}
