// The sheet's reading of a program (the program builder as redrawn 2026-12-12, and the new
// program page): what a block's header says, a session's tabs, where one person stands on an
// exercise as the host answered it (`x.programs.standing`), a week strip's phases, and the
// layout a new program starts with. Plain data a block draws; no markup and no rules. A new
// program's layout is checked by the host's schema when it is saved, as every layout is.
import { formatDay, monthName, plural } from "@composable-os/client";
import { EXERCISE_OPTIONS } from "../exercise-options.ts";
import type { Block, Layout, Session, SetTarget } from "../layout.ts";
import { t } from "../messages/en.ts";
import { dayName, inRounds, restText, roundsWords } from "./builder.ts";

/** The line beside a block's name: its rounds as written, or how many exercises it holds. */
export function blockNote(block: Block): string {
  if (inRounds(block)) return roundsWords(block);
  return plural(block.items.length, "exercise");
}

/** A session's tab: a class's is its day, one person's is its number in the week. */
export function sessionTab(session: Session, index: number, forClass: boolean): string {
  return forClass && session.day
    ? dayName(session.day)
    : t("gym.programs.sessionN", { n: index + 1 });
}

/** The days a week's sessions fall on, as a line: `Mon, Wed and Fri`. */
export function daysLine(sessions: readonly Session[]): string {
  const days = [
    ...new Set(sessions.map((s) => s.day).filter((d): d is number => d !== undefined)),
  ].sort((a, b) => a - b);
  const names = days.map((day) => dayName(day, true));
  if (names.length < 2) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** The equipment an exercise names, in the bank's words: `Barbell`, `Rings and bar`. */
export function equipmentLine(equipment: unknown): string {
  if (!Array.isArray(equipment)) return "";
  const labels = equipment.map(
    (value) =>
      EXERCISE_OPTIONS.equipment.find((option) => option.value === value)?.label ?? String(value),
  );
  return labels.join(", ");
}

/** A person's initials for the mark beside their name: `SL`. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (
    (words[0]?.[0] ?? "") + (words.length > 1 ? (words.at(-1)?.[0] ?? "") : "")
  ).toUpperCase();
}

// --- Where a person stands -------------------------------------------------------------------------

/** One exercise's standing, as `x.programs.standing` answers it. */
export interface Standing {
  exerciseId: string;
  measure: "oneRepMax" | "reps" | "seconds" | null;
  latest: StandingDay | null;
  change: { by: number; since: string } | null;
  trend: number[];
  history: StandingDay[];
  loads: { percent: number; kg: number }[];
}
export interface StandingDay {
  date: string;
  value: number;
  reps: number | null;
  load: number | null;
  seconds: number | null;
  tested: boolean;
  best: boolean;
}

const kilos = (kg: number) => t("gym.programs.loadKg", { load: kg });
const shortDay = (date: string) => formatDay(date, { year: false });

/** A figure in its measure's unit: `80 kg`, `12 reps`, `0:06`. */
function figureOf(measure: Standing["measure"], value: number): string {
  if (measure === "oneRepMax") return kilos(value);
  if (measure === "reps") return plural(value, "rep");
  return restText(value);
}

/** What the cell beside an exercise says: the figure, its day, and how far it has moved. */
export function standingWords(s: Standing): {
  figure: string;
  when: string;
  change?: string;
  tail?: string;
} | null {
  if (!s.latest || !s.measure) return null;
  const figure =
    s.measure === "oneRepMax"
      ? t("gym.programs.oneRepMaxIs", { kg: kilos(s.latest.value) })
      : figureOf(s.measure, s.latest.value);
  const day = shortDay(s.latest.date);
  if (s.change && s.change.by !== 0) {
    const by = figureOf(s.measure, Math.abs(s.change.by));
    return {
      figure,
      when: `${day} ·`,
      change: `${s.change.by > 0 ? "↑" : "↓"} ${by}`,
      tail: t("gym.programs.sinceMonth", {
        month: monthName(Number(s.change.since.slice(5, 7)), { short: true }),
      }),
    };
  }
  return s.latest.best && s.history.length > 1
    ? { figure, when: `${day} ·`, tail: t("gym.programs.bestSet") }
    : { figure, when: day };
}

/** What the history's heading says the figures are: `Bench press, 1RM`. */
export function standingTitle(name: string, s: Standing): string {
  const what =
    s.measure === "oneRepMax"
      ? t("gym.programs.oneRepMax")
      : s.measure === "reps"
        ? t("gym.programs.mostReps")
        : t("gym.programs.longest");
  return `${name}, ${what}`;
}

/** The history's rows, newest first: the day, the set the figure comes from, the figure. */
export function standingRows(
  s: Standing,
): { id: string; date: string; what: string; value: string; best: boolean }[] {
  return s.history.map((day) => {
    const estimated = s.measure === "oneRepMax" && !day.tested;
    const what =
      s.measure === "oneRepMax"
        ? day.tested
          ? t("gym.programs.tested")
          : `${day.reps ?? 1} × ${kilos(day.load ?? 0)}`
        : s.measure === "reps"
          ? t("gym.programs.mostInASet")
          : t("gym.programs.longestInASet");
    return {
      id: day.date,
      date: shortDay(day.date),
      what,
      value: estimated ? `≈ ${day.value}` : figureOf(s.measure, day.value),
      best: day.best,
    };
  });
}

/** The kilograms a set's percentage comes to for the person, or none without a one-rep max. */
export function kgOfPercent(s: Standing | undefined, percent: number | undefined): string {
  if (!s || !percent) return "";
  const found = s.loads.find((load) => load.percent === percent);
  return found ? String(found.kg) : "";
}

/** The percentages a prescription's sets name, to ask the host for as kilograms. */
export function percentsOf(sets: readonly SetTarget[]): number[] {
  return [...new Set(sets.map((set) => set.percent).filter((p): p is number => Boolean(p)))];
}

// --- A week strip's phases -------------------------------------------------------------------------

/** One phase of a week strip: its name, and its weeks (numbered from 1). */
export interface PhaseSpanData {
  id: string;
  name: string;
  /** Which of the five phase colours it takes, 1 to 5. */
  phase: 1 | 2 | 3 | 4 | 5;
  weeks: number[];
  /** `weeks 1–3`, or `4` for one week. */
  range: string;
}

/** The phases a new program starts with, in order, as a gym names them. */
export const PHASES = [
  "gym.programs.phase.base",
  "gym.programs.phase.easeOff",
  "gym.programs.phase.build",
  "gym.programs.phase.peak",
  "gym.programs.phase.test",
] as const;

/**
 * The phase of each week of a new program of `weeks` weeks: a base, an easy week, a build, a
 * peak and a test, the base and the build sharing what is left. Fewer than five weeks have no
 * phases to name.
 */
export function startingPhases(weeks: number): string[] {
  if (weeks < 5) return Array.from({ length: weeks }, () => "");
  const spare = weeks - 3;
  const base = Math.ceil(spare / 2);
  return Array.from({ length: weeks }, (_, w) => {
    if (w < base) return t(PHASES[0]);
    if (w === base) return t(PHASES[1]);
    if (w < weeks - 2) return t(PHASES[2]);
    return t(w === weeks - 2 ? PHASES[3] : PHASES[4]);
  });
}

/** Week labels as a strip's phases: weeks next to each other with one label are one phase. */
export function phaseSpans(labels: readonly string[]): PhaseSpanData[] {
  const spans: PhaseSpanData[] = [];
  labels.forEach((label, w) => {
    const last = spans.at(-1);
    if (last && last.name === label) last.weeks.push(w + 1);
    else
      spans.push({
        id: `phase-${w}`,
        name: label,
        phase: ((spans.length % 5) + 1) as PhaseSpanData["phase"],
        weeks: [w + 1],
        range: "",
      });
  });
  for (const span of spans) {
    const [first, last] = [span.weeks[0], span.weeks.at(-1)];
    span.range = first === last ? String(first) : `${first}–${last}`;
  }
  return spans;
}

/** A phase's boundary moved one week: the week at `week` (from 0) joins the phase before or after. */
export function movePhase(
  labels: readonly string[],
  week: number,
  to: "before" | "after",
): string[] {
  const next = [...labels];
  const from = to === "before" ? labels[week - 1] : labels[week + 1];
  if (from !== undefined) next[week] = from;
  return next;
}

// --- A new program's layout ------------------------------------------------------------------------

/** How a copy is made harder than the program it starts from. */
export interface HarderRule {
  id: string;
  label: string;
  /** Added to every set's percentage of a one-rep max. */
  percent: number;
  /** Seconds added to every hold. */
  hold: number;
  /** Reps added to every set of reps that has no load or percentage. */
  reps: number;
}

export function harderRules(): HarderRule[] {
  return [
    { id: "same", label: t("gym.programs.harder.same"), percent: 0, hold: 0, reps: 0 },
    { id: "small", label: t("gym.programs.harder.small"), percent: 2.5, hold: 5, reps: 0 },
    { id: "large", label: t("gym.programs.harder.large"), percent: 5, hold: 10, reps: 0 },
    { id: "reps", label: t("gym.programs.harder.reps"), percent: 0, hold: 0, reps: 1 },
  ];
}

const within = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
/** A copy of plain data (a layout is JSON). */
const copyOf = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function harderSet(set: SetTarget, rule: HarderRule): SetTarget {
  const next = { ...set };
  if (next.percent && rule.percent) next.percent = within(next.percent + rule.percent, 30, 110);
  if (next.kind === "hold" && rule.hold) next.seconds = within(next.seconds + rule.hold, 1, 600);
  if (next.kind === "reps" && rule.reps && !next.percent && !next.load) {
    next.reps = within(next.reps + rule.reps, 1, 999);
    if (next.repsMax) next.repsMax = within(next.repsMax + rule.reps, 1, 999);
  }
  return next;
}

/** Every set of a layout made harder by a rule, wherever it is; the layout given is not changed. */
export function madeHarder<T>(part: T, rule: HarderRule): T {
  if (rule.id === "same") return part;
  if (Array.isArray(part)) return part.map((value) => madeHarder(value, rule)) as T;
  if (!part || typeof part !== "object") return part;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(part)) {
    out[key] =
      key === "sets" && Array.isArray(value)
        ? value.map((set) => harderSet(set as SetTarget, rule))
        : madeHarder(value, rule);
  }
  return out as T;
}

/** The days sessions fall on when a person trains `n` times a week: spread over the week. */
export function spreadDays(n: number): number[] {
  const spreads: Record<number, number[]> = {
    1: [1],
    2: [1, 4],
    3: [1, 3, 5],
    4: [1, 2, 4, 5],
    5: [1, 2, 3, 4, 5],
    6: [1, 2, 3, 4, 5, 6],
    7: [1, 2, 3, 4, 5, 6, 7],
  };
  return spreads[within(n, 1, 7)] ?? [1];
}

/**
 * The layout a new program starts with: `weeks` weeks named by their phases, each with a session
 * on each of `days`. Started from another program, each week is that program's week (its last one
 * again when it has fewer), its sessions moved to the days chosen and made harder by the rule;
 * blank, each session is named for its day (a class) or its number (one person) and holds nothing.
 */
export function startingLayout(start: {
  weeks: number;
  phases: readonly string[];
  days: readonly number[];
  forClass: boolean;
  from?: Layout | null;
  rule?: HarderRule;
}): Layout {
  const days = [...start.days].sort((a, b) => a - b);
  const blank = (day: number, index: number): Session => ({
    name: start.forClass ? dayName(day) : t("gym.programs.sessionN", { n: index + 1 }),
    day,
    blocks: [],
  });
  const source = start.from?.weeks.length ? start.from : null;
  const weeks = Array.from({ length: start.weeks }, (_, w) => {
    const label = start.phases[w]?.trim();
    const from = source?.weeks[Math.min(w, source.weeks.length - 1)];
    const sessions = days.map((day, index) => {
      const copied = from?.sessions[index];
      if (!copied) return blank(day, index);
      const session = copyOf(copied);
      session.day = day;
      return start.rule ? madeHarder(session, start.rule) : session;
    });
    return { ...(label ? { label } : {}), sessions };
  });
  return { weeks, ...(source?.notes ? { notes: copyOf(source.notes) } : {}) };
}

/** What a program to start from is, in a line: `8 weeks · 24 sessions`. */
export function programFacts(layout: unknown): string {
  const weeks = (layout as Layout | null)?.weeks ?? [];
  const sessions = weeks.reduce((sum, week) => sum + week.sessions.length, 0);
  return `${plural(weeks.length, "week")} · ${plural(sessions, "session")}`;
}
