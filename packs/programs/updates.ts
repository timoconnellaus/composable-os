// Weekly updates (stage 176): a coach's few questions each week, the day they are due, and how
// many a client has missed in a row. Pure: the tools (updates-tools.ts) and what happens by itself
// (updates-automations.ts) read and write the records, and the screens read the same rules through
// the pack's client. Nothing here judges an answer: no score, and nothing is looked for in it.
import type { DocumentSchema } from "@composable-os/sdk";
import { addDays, dateInZone, mondayOf, timeInZone, type Weekday, weekdayOf } from "./timetable.ts";

/** What an answer is: 1 to 5, a number, yes or no, words, a photo, or a number of the body. */
export const QUESTION_KINDS = ["rating", "number", "yesno", "words", "photo", "body"] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];

export interface Question {
  /** Stays with the question while its words are changed. */
  id: string;
  kind: QuestionKind;
  words: string;
  /** 1 to 5: what 1 and 5 mean, in the coach's words. */
  low?: string;
  high?: string;
  /** A number's unit: `hours`, `kg`. */
  unit?: string;
}

/** One question with what was answered, whole: a later change to the questions never alters it. */
export interface Answer extends Question {
  number?: number;
  yes?: boolean;
  text?: string;
}

export const QUESTIONS_MAX = 10;
/** A daily one is done in half a minute, or not at all. */
export const DAILY_QUESTIONS_MAX = 3;
export const QUESTION_WORDS_MAX = 120;
export const ANSWER_WORDS_MAX = 2000;
export const REPLY_MAX = 2000;
/** What a message to a client who has missed a few holds: it is said in an alert (ADR 0590). */
export const NOTE_MAX = 300;

/** The ready set a new one starts with: the coach changes them. */
export const READY_QUESTIONS: readonly Question[] = [
  { id: "training", kind: "rating", words: "How did training go?", low: "Tough", high: "Great" },
  { id: "sleep", kind: "rating", words: "How did you sleep?", low: "Badly", high: "Well" },
  { id: "sore", kind: "words", words: "Anything sore?" },
  { id: "need", kind: "words", words: "What do you need from me?" },
];

const questionFields = {
  id: { type: "text", min: 1, max: 40 },
  kind: { type: "choice", options: QUESTION_KINDS },
  words: { type: "text", min: 1, max: QUESTION_WORDS_MAX },
  low: { type: "text", max: 30, optional: true },
  high: { type: "text", max: 30, optional: true },
  unit: { type: "text", max: 12, optional: true },
} as const;

export const QUESTIONS_SCHEMA: DocumentSchema = {
  root: {
    type: "object",
    fields: {
      all: {
        type: "array",
        min: 1,
        max: QUESTIONS_MAX,
        unique: "id",
        of: { type: "object", fields: questionFields },
      },
    },
  },
};

export const ANSWERS_SCHEMA: DocumentSchema = {
  root: {
    type: "object",
    fields: {
      all: {
        type: "array",
        max: QUESTIONS_MAX,
        unique: "id",
        of: {
          type: "object",
          description: "A question as it was asked, and what was answered.",
          fields: {
            ...questionFields,
            number: { type: "number", min: -100_000, max: 100_000, optional: true },
            yes: { type: "boolean", optional: true },
            text: { type: "text", max: ANSWER_WORDS_MAX, multiline: true, optional: true },
          },
        },
      },
    },
  },
};

/** What is wrong with a set of questions, in words for the coach; null when nothing is. */
export function questionsProblem(questions: readonly Question[], every: Every): string | null {
  if (!questions.length) return "Ask at least one question";
  if (every === "day" && questions.length > DAILY_QUESTIONS_MAX)
    return `A daily update asks at most ${DAILY_QUESTIONS_MAX} questions`;
  if (questions.length > QUESTIONS_MAX) return `Ask at most ${QUESTIONS_MAX} questions`;
  if (questions.filter((q) => q.kind === "photo").length > 1) return "Ask for one photo at most";
  if (new Set(questions.map((q) => q.id)).size !== questions.length)
    return "Two of the questions are the same one";
  return null;
}

/** What a client typed for one question. */
export interface Given {
  id: string;
  number?: number | undefined;
  yes?: boolean | undefined;
  text?: string | undefined;
}

/**
 * The answers as they are kept: every question asked, each with its own kind of answer and no
 * other. One left empty is kept with none. Null for a number a question does not take.
 */
export function answersOf(
  questions: readonly Question[],
  given: readonly Given[],
): Answer[] | null {
  const by = new Map(given.map((g) => [g.id, g]));
  const out: Answer[] = [];
  for (const q of questions) {
    const g = by.get(q.id);
    const answer: Answer = { ...q };
    if (q.kind === "words") {
      const words = g?.text?.trim();
      if (words) answer.text = words;
    } else if (q.kind === "yesno") {
      if (g?.yes !== undefined) answer.yes = g.yes;
    } else if (q.kind !== "photo" && g?.number !== undefined) {
      const { number } = g;
      if (q.kind === "rating" && !(Number.isInteger(number) && number >= 1 && number <= 5))
        return null;
      answer.number = number;
    }
    out.push(answer);
  }
  return out;
}

/** An answer in a few words: `4 of 5`, `7.5 hours`, `Yes`. Null when it was left empty. */
export function answerWords(answer: Answer): string | null {
  if (answer.kind === "words") return answer.text ?? null;
  if (answer.kind === "yesno") return answer.yes === undefined ? null : answer.yes ? "Yes" : "No";
  if (answer.number === undefined) return null;
  if (answer.kind === "rating") return `${answer.number} of 5`;
  return answer.unit ? `${answer.number} ${answer.unit}` : String(answer.number);
}

// --- When it is due -------------------------------------------------------------------------------

export const EVERY = ["day", "week", "fortnight", "month"] as const;
export type Every = (typeof EVERY)[number];

/** When a client's updates are due: how often, on which day, by which hour of the gym's day. */
export interface Rhythm {
  every: Every;
  /** The day of the week; a daily one has none that matters. */
  day: Weekday;
  /** 9 to 22. */
  hour: number;
  /** The date it was set from: which weeks an every-2-weeks one falls on. */
  from: string;
}

/** The hour of the gym's day a client is told, and the card appears. */
export const OPENS_HOUR = 8;
export const DUE_HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22] as const;

/** 18 as `6:00 pm`. */
export const hourWords = (hour: number): string =>
  `${hour % 12 === 0 ? 12 : hour % 12}:00 ${hour < 12 ? "am" : "pm"}`;

/** Whether an update is due on `date`. Monthly: the first such weekday of the month. */
export function dueOn(rhythm: Rhythm, date: string): boolean {
  if (date < rhythm.from) return false;
  if (rhythm.every === "day") return true;
  if (weekdayOf(date) !== rhythm.day) return false;
  if (rhythm.every === "week") return true;
  if (rhythm.every === "month") return Number(date.slice(8)) <= 7;
  const weeks = (Date.parse(mondayOf(date)) - Date.parse(mondayOf(rhythm.from))) / (7 * 86_400_000);
  // The first one due on or after `from` counts as the first of them.
  const first = rhythm.from <= addDays(mondayOf(rhythm.from), dayIndex(rhythm.day)) ? 0 : 1;
  return Math.round(weeks) % 2 === first;
}
const DAYS: readonly Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const dayIndex = (day: Weekday) => DAYS.indexOf(day);

/** The first date on or after `date` an update is due. */
export function nextDue(rhythm: Rhythm, date: string): string {
  let at = date < rhythm.from ? rhythm.from : date;
  for (let i = 0; i < 62 && !dueOn(rhythm, at); i++) at = addDays(at, 1);
  return at;
}

/** The instant the clock of `zone` reads `hour`:00 on `date` (the later one never: the first). */
export function instantAt(date: string, hour: number, zone: string): Date {
  const wanted = Date.parse(`${date}T${String(hour).padStart(2, "0")}:00:00Z`);
  // What the zone's clock reads at a moment, as if it were UTC.
  const reads = (at: number) =>
    Date.parse(`${dateInZone(new Date(at), zone)}T${timeInZone(new Date(at), zone)}:00Z`);
  let at = wanted;
  // Twice: the second puts right a guess on the other side of a clock change.
  for (let i = 0; i < 2; i++) at -= reads(at) - wanted;
  return new Date(at);
}

/** The hour the clock of `zone` reads at an instant. */
export const hourInZone = (instant: string, zone: string): number =>
  Number(timeInZone(new Date(instant), zone).slice(0, 2));

// --- Missed in a row ------------------------------------------------------------------------------

export type DueState = "waiting" | "sent" | "missed" | "excused";

/**
 * How many a client has missed in a row, from the newest back: one excused, or not due yet, is not
 * counted and does not end the run; one they sent, late or not, does.
 */
export function missedInARow(states: readonly DueState[]): number {
  let run = 0;
  for (const state of states) {
    if (state === "sent") return run;
    if (state === "missed") run += 1;
  }
  return run;
}

/** What an update is called by how often it is asked. */
export const updateName = (every: Every): string =>
  every === "day"
    ? "Daily update"
    : every === "week"
      ? "Weekly update"
      : every === "month"
        ? "Monthly update"
        : "Update";
