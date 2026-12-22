// When a person starts an online program (stage 101, ADR 1360). Pure: the tools read the dates and
// write the sessions, and the Online screen words the same rule through the pack's client.
//
// A program starts on each person's first day (the day they get it), on one date for everyone, or
// a number of days or weeks before or after a date: when they joined the gym, when they got the
// program, when they finished another program, or a date kept for them (a competition).
import type { DocumentSchema } from "@composable-os/sdk";
import { displayRx, setsLine } from "./display.ts";
import { type Block, type Layout, phaseRunOf, weeksAsRun } from "./layout.ts";
import { exercisesOf, itemPrescriptions } from "./library.ts";
import { addDays } from "./timetable.ts";

/** A program's start rule as it is saved (`programs.program.startRule`). */
export const START_RULE_SCHEMA: DocumentSchema = {
  root: {
    type: "object",
    fields: {
      n: { type: "number", min: 1, max: 520, integer: true },
      unit: { type: "choice", options: ["days", "weeks"] },
      side: { type: "choice", options: ["before", "after"] },
      from: { type: "choice", options: ["gym", "got", "finish", "own"] },
      program: { type: "ref", to: "programs.program", optional: true },
      own: { type: "text", max: 60, optional: true },
      late: { type: "choice", options: ["fit", "first"], optional: true },
    },
  },
};

export type OnlineStarts = "join" | "date" | "rule";

export interface StartRule {
  n: number;
  unit: "days" | "weeks";
  /** Before is only for a date still to come: one kept for the person. */
  side: "before" | "after";
  from: "gym" | "got" | "finish" | "own";
  /** `finish`: the other program. */
  program?: string | undefined;
  /** `own`: which of the dates kept for a person (`Competition`). */
  own?: string | undefined;
  /**
   * Counting back from a date with fewer weeks left than the program has: `fit` starts at the
   * week that still ends on time, `first` starts at week 1 today.
   */
  late?: "fit" | "first" | undefined;
}

export interface StartSettings {
  starts: OnlineStarts;
  /** `date`: the day everyone starts. */
  date?: string | null | undefined;
  rule?: StartRule | null | undefined;
}

/** A rule as it was saved, made whole: what a program with none starts by. */
export function startRuleOf(value: unknown): StartRule {
  const v = (value && typeof value === "object" ? value : {}) as Partial<StartRule>;
  const from = (["gym", "got", "finish", "own"] as const).find((f) => f === v.from) ?? "got";
  return {
    n: Math.max(1, Math.min(520, Math.round(Number(v.n) || 1))),
    unit: v.unit === "days" ? "days" : "weeks",
    // Only a date still to come can be counted back from.
    side: from === "own" && v.side === "before" ? "before" : "after",
    from,
    ...(typeof v.program === "string" && v.program ? { program: v.program } : {}),
    ...(typeof v.own === "string" && v.own.trim() ? { own: v.own.trim() } : {}),
    late: v.late === "first" ? "first" : "fit",
  };
}

export function startSettingsOf(values: Record<string, unknown>): StartSettings {
  const starts = values.starts === "date" || values.starts === "rule" ? values.starts : "join";
  return {
    starts,
    date: typeof values.startsOn === "string" ? values.startsOn : null,
    rule: starts === "rule" ? startRuleOf(values.startRule) : null,
  };
}

/** The dates of a person a rule may count from; null where there is none yet. */
export interface PersonDates {
  /** The gym's day today: the day they got the program. */
  today: string;
  /** The day they joined the gym. */
  joined?: string | null | undefined;
  /** The day they finished the rule's other program. */
  finished?: string | null | undefined;
  /** The rule's date kept for them. */
  own?: string | null | undefined;
}

export type OnlineStart =
  /** Week 1 falls on `startDate`; they begin at `fromWeek` (1 unless they join part-way). */
  | { startDate: string; fromWeek: number }
  /** Not yet: the date the rule counts from is not known. */
  | { waiting: "finish" | "own" | "gym" };

const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/**
 * When a person starts a program of `weeks` weeks.
 *
 * - On a date for everyone: someone who gets it after that date joins at the week everyone is on;
 *   once it is over, they start it from week 1.
 * - After a date of theirs: the day so long after it, or today when that day has gone.
 * - Before a date of theirs: the day so long before it. With that day gone, the week that still
 *   ends on time (`fit`), or week 1 today (`first`).
 */
export function onlineStart(
  settings: StartSettings,
  dates: PersonDates,
  weeks: number,
): OnlineStart {
  const { today } = dates;
  const length = Math.max(1, weeks);
  /** Week 1 was on `start`, already gone: the week of it today is in, or week 1 today past its end. */
  const partWay = (start: string): OnlineStart => {
    const week = Math.floor(daysBetween(start, today) / 7) + 1;
    return week > length ? { startDate: today, fromWeek: 1 } : { startDate: start, fromWeek: week };
  };
  if (settings.starts === "date" && settings.date) {
    return settings.date >= today
      ? { startDate: settings.date, fromWeek: 1 }
      : partWay(settings.date);
  }
  if (settings.starts !== "rule" || !settings.rule) return { startDate: today, fromWeek: 1 };
  const rule = startRuleOf(settings.rule);
  const anchor =
    rule.from === "got"
      ? today
      : rule.from === "gym"
        ? dates.joined
        : rule.from === "finish"
          ? dates.finished
          : dates.own;
  if (!anchor) return { waiting: rule.from === "got" ? "gym" : rule.from };
  const span = rule.n * (rule.unit === "weeks" ? 7 : 1);
  if (rule.side === "after") {
    const start = addDays(anchor, span);
    // The day has gone for someone who joined long ago: today.
    return start > today ? { startDate: start, fromWeek: 1 } : { startDate: today, fromWeek: 1 };
  }
  const start = addDays(anchor, -span);
  if (start >= today) return { startDate: start, fromWeek: 1 };
  return rule.late === "first" ? { startDate: today, fromWeek: 1 } : partWay(start);
}

/** Every `program` an object names, wherever it is in a document (a course's outline). */
export function programsNamedIn(document: unknown): string[] {
  const found = new Set<string>();
  const walk = (value: unknown) => {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === "object") {
      for (const [key, inner] of Object.entries(value)) {
        if (key === "program" && typeof inner === "string") found.add(inner);
        else walk(inner);
      }
    }
  };
  walk(document);
  return [...found];
}

// --- The sales page's outline (stage 101) ---------------------------------------------------------

/** A course's outline as the sales page writes it: a section for each week, a lesson a session. */
export interface SalesOutline {
  sections: {
    key: string;
    title: string;
    lessons: {
      kind: "session";
      key: string;
      title: string;
      about?: string;
      /** The session to try before buying: an exercise and its sets to a line. */
      sample?: string;
      preview?: boolean;
      program: string;
      week: number;
      session: number;
    }[];
  }[];
}

/** The key of a session's lesson: its week (1 the first) and its place in it (1 the first). */
export const sessionLessonKey = (week: number, number: number) => `w${week}-s${number}`;

/**
 * The outline of the course that sells a program: its weeks as they run, each session a lesson
 * named as the program names it, with the session's exercises in the line everyone reads. The
 * session to try before buying (`preview`, a lesson's key) is marked a free preview.
 */
export function salesOutline(
  programId: string,
  layout: Layout,
  options: {
    exerciseName: (id: string) => string | null | undefined;
    phaseName?: (id: string) => string | null | undefined;
    weekWord: (n: number) => string;
    sessionWord: (n: number) => string;
    preview?: string | null | undefined;
  },
): SalesOutline {
  return {
    sections: weeksAsRun(layout)
      .map((week, w) => {
        const run = phaseRunOf(layout, w + 1);
        const phase = run ? options.phaseName?.(run.phase) : null;
        return {
          key: `week-${w + 1}`,
          title: [options.weekWord(w + 1), phase].filter(Boolean).join(" · ").slice(0, 200),
          lessons: week.sessions.map((session, n) => {
            const key = sessionLessonKey(w + 1, n + 1);
            const about = exercisesOf(session.blocks ?? [])
              .map((id) => options.exerciseName(id))
              .filter(Boolean)
              .join(", ")
              .slice(0, 400);
            const sample =
              options.preview === key
                ? sessionSample(session.blocks ?? [], options.exerciseName)
                : "";
            return {
              kind: "session" as const,
              key,
              title: (session.name?.trim() || options.sessionWord(n + 1)).slice(0, 200),
              ...(about ? { about } : {}),
              ...(sample ? { sample } : {}),
              ...(options.preview === key ? { preview: true } : {}),
              program: programId,
              week: w + 1,
              session: n,
            };
          }),
        };
      })
      .filter((section) => section.lessons.length),
  };
}

/**
 * A session as someone reads it before buying: each exercise and its sets to a line ("Tuck
 * lever, 3 × 20 s"), in the session's order. A levelled movement is its first level's.
 */
export function sessionSample(
  blocks: readonly Block[],
  exerciseName: (id: string) => string | null | undefined,
): string {
  const lines: string[] = [];
  for (const block of blocks) {
    for (const item of block.items) {
      if (item.kind === "progression") {
        // Each person does their own level of it: named as the coach named it, at its first.
        const sets = setsLine(item.levels[0]?.sets ?? []);
        if (item.name) lines.push([item.name, sets].filter(Boolean).join(", ").slice(0, 160));
        continue;
      }
      const first = itemPrescriptions(item)[0];
      if (!first) continue;
      const name = exerciseName(first.exercise);
      if (!name) continue;
      const sets = first.rx !== undefined ? displayRx(first.rx) : setsLine(first.sets);
      lines.push([name, sets].filter(Boolean).join(", ").slice(0, 160));
    }
  }
  return lines.slice(0, 12).join("\n").slice(0, 2000);
}

/** The lesson marked to try before buying in an outline this page wrote, or null. */
export function previewOf(outline: unknown): string | null {
  const sections = (outline as Partial<SalesOutline> | null)?.sections;
  for (const section of Array.isArray(sections) ? sections : []) {
    for (const lesson of section.lessons ?? []) if (lesson.preview) return lesson.key;
  }
  return null;
}

/** Every bank exercise a program's weeks name, each once, in a steady order. */
export function exerciseIdsOf(layout: Layout): string[] {
  const ids = weeksAsRun(layout).flatMap((w) =>
    w.sessions.flatMap((x) => exercisesOf(x.blocks ?? [])),
  );
  return [...new Set(ids)].sort();
}
