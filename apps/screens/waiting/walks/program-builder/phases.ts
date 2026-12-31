// A program's phases in order, each a run of weeks. A phase's first week is written; one after it repeats that week until it is made different.
import { copyOfWeek, newWorkout, type Week } from "./blocks.ts";

export type Colour = "sky" | "emerald" | "violet" | "amber" | "rose" | "teal";
export const COLOURS: { id: Colour; name: string }[] = [
  { id: "sky", name: "Blue" },
  { id: "emerald", name: "Green" },
  { id: "violet", name: "Violet" },
  { id: "amber", name: "Amber" },
  { id: "rose", name: "Red" },
  { id: "teal", name: "Teal" },
];

/** One of the gym's own, for every program. */
export interface PhaseLabel {
  id: string;
  name: string;
  colour: Colour;
}

export interface ProgramWeek {
  id: string;
  /** What was written for it. Without that, it repeats its phase's first week. */
  own?: Week | undefined;
}

export interface Phase {
  id: string;
  label?: string | undefined;
  weeks: ProgramWeek[];
}

export type ChangePhases = (change: (phases: Phase[]) => Phase[]) => void;

export const MOST_WEEKS = 12;

/** One week, with where it stands and what is done in it. */
export interface PlacedWeek {
  id: string;
  phase: Phase;
  number: number;
  week: Week;
  /** The number and id of the week it repeats. */
  repeats?: { id: string; number: number } | undefined;
  /** The numbers of the weeks that repeat it. */
  repeatedIn: number[];
}

export function weeksOf(phases: Phase[]): PlacedWeek[] {
  let before = 0;
  return phases.flatMap((phase) => {
    const from = before + 1;
    before += phase.weeks.length;
    const [first] = phase.weeks;
    if (!first?.own) return [];
    const { id, own } = first;
    return phase.weeks.map((w, i) => ({
      id: w.id,
      phase,
      number: from + i,
      week: w.own ?? own,
      repeats: w.own ? undefined : { id, number: from },
      repeatedIn: i === 0 ? phase.weeks.flatMap((o, n) => (o.own ? [] : [from + n])) : [],
    }));
  });
}

/** "week 4", "weeks 2 and 4", "weeks 2 to 4". */
export function weeksText(numbers: number[]): string {
  const [first = 0] = numbers;
  const last = numbers.at(-1) ?? 0;
  if (numbers.length === 1) return `week ${first}`;
  if (numbers.length > 2 && last - first === numbers.length - 1) return `weeks ${first} to ${last}`;
  return `weeks ${new Intl.ListFormat("en", { type: "conjunction" }).format(numbers.map(String)).replace(", and", " and")}`;
}

const repeat = (): ProgramWeek => ({ id: crypto.randomUUID() });

export const newPhase = (): Phase => ({
  id: crypto.randomUUID(),
  weeks: [{ ...repeat(), own: newWorkout() }],
});

export const copyOfPhase = (phase: Phase): Phase => ({
  ...phase,
  id: crypto.randomUUID(),
  weeks: phase.weeks.map((w) => ({ ...repeat(), own: w.own && copyOfWeek(w.own) })),
});

const changed = (phases: Phase[], id: string, change: (phase: Phase) => Phase) =>
  phases.map((p) => (p.id === id ? change(p) : p));

export const withLabel = (phases: Phase[], id: string, label: string | undefined) =>
  changed(phases, id, (p) => ({ ...p, label }));

/** Longer with repeats of its first week, or shorter from its end. */
export const withLength = (phases: Phase[], id: string, length: number) =>
  changed(phases, id, (p) => ({
    ...p,
    weeks: Array.from({ length }, (_, i) => p.weeks[i] ?? repeat()),
  }));

export const withWeeksAt = (phases: Phase[], id: string, at: number, weeks: ProgramWeek[]) =>
  changed(phases, id, (p) => ({ ...p, weeks: p.weeks.toSpliced(at, 0, ...weeks) }));

/** Before the phase that stands at `before` now. */
export function movePhase(phases: Phase[], id: string, before: number): Phase[] {
  const at = phases.findIndex((p) => p.id === id);
  const moving = phases[at];
  return moving
    ? phases.toSpliced(at, 1).toSpliced(before > at ? before - 1 : before, 0, moving)
    : phases;
}

export const withWeek = (phases: Phase[], id: string, change: (week: ProgramWeek) => ProgramWeek) =>
  phases.map((p) => ({ ...p, weeks: p.weeks.map((w) => (w.id === id ? change(w) : w)) }));

/** Without this week. What repeated it keeps what it was, and an empty phase goes. */
export const withoutWeek = (phases: Phase[], id: string) =>
  phases
    .map((p) => {
      const [first, second, ...others] = p.weeks;
      return first?.id === id
        ? { ...p, weeks: second ? [{ ...second, own: second.own ?? first.own }, ...others] : [] }
        : { ...p, weeks: p.weeks.filter((w) => w.id !== id) };
    })
    .filter((p) => p.weeks.length > 0);

/** Its label, or its place without one. */
export const phaseName = (phases: Phase[], phase: Phase, labels: PhaseLabel[]) =>
  labels.find((l) => l.id === phase.label)?.name ?? `Phase ${phases.indexOf(phase) + 1}`;
