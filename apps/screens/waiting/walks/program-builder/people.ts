// Programs for people: whose, from when, and what each person is up to.
import { addDays } from "../model.ts";
import { withoutDays } from "./class-days.ts";
import { blankOn, daysBetween, laterOf, lengthOf } from "./class-plan.ts";
import { newPhase, type Phase, weeksOf } from "./phases.ts";
import type { Plan } from "./publish.ts";
import { TODAY } from "./when.ts";

export interface PersonProgram {
  id: string;
  /** As they see it. None until some of it is published. */
  given?: Plan;
  /** Whose. */
  person: string;
  name: string;
  /** Any day: its weeks run from here. */
  from: string;
  /** How many times a week they train. */
  times: number;
  phases: Phase[];
  /** In order, until somebody chooses days. */
  turns: boolean;
}

export const programsOf = (all: PersonProgram[], person: string) =>
  all.filter((p) => p.person === person).toSorted((a, b) => a.from.localeCompare(b.from));
/** The first and last week, counted from its start, that each week's workouts are done in. */
export type Spans = [first: number, last: number][];
/**
 * In order they do the next workout each time, so what doesn't fit in a week carries over to the
 * next. A week with fewer workouts than they train doesn't bring the one after it forward.
 */
export function spansOf({ phases, times, turns }: PersonProgram): Spans {
  let at = 0;
  let done = 0;
  return weeksOf(phases).map(({ week }, n): Spans[number] => {
    if (!turns) return [n, n];
    if (at < n) [at, done] = [n, 0];
    if (done === times) [at, done] = [at + 1, 0];
    const first = at;
    for (const _ of week.workouts) {
      if (done === times) [at, done] = [at + 1, 0];
      done += 1;
    }
    return [first, at];
  });
}
/** How many weeks it takes. */
export const takes = (p: PersonProgram) => (spansOf(p).at(-1)?.[1] ?? 0) + 1;

/** The day after its last. A program ends early where the next one starts. */
export function stopOf(all: PersonProgram[], p: PersonProgram): string {
  const own = addDays(p.from, 7 * takes(p));
  const next = programsOf(all, p.person).find((x) => x.from > p.from)?.from;
  return next && next < own ? next : own;
}
export const lastDayOf = (all: PersonProgram[], p: PersonProgram) => addDays(stopOf(all, p), -1);
/** The program's week they are up to on a date, from 0: the first with workouts left. */
export function weekAt(p: PersonProgram, date: string): number {
  const now = Math.floor(daysBetween(p.from, date) / 7);
  const at = spansOf(p).findIndex(([, last]) => last >= now);
  return at < 0 ? lengthOf(p.phases) - 1 : at;
}

export interface Standing {
  person: string;
  /** The one they are on, or the last they were on, or else the first to come. */
  program: PersonProgram;
  next: PersonProgram | undefined;
  state: "on" | "ended" | "to come";
  last: string;
  /** Nothing follows, and it ends in the next two weeks or already has. */
  needs: boolean;
}
/** Everyone who has had a program. Those who need a new one are first, and then who runs out soonest. */
export function standings(all: PersonProgram[]): Standing[] {
  return [...new Set(all.map((p) => p.person))]
    .flatMap((person): Standing[] => {
      const its = programsOf(all, person);
      const next = its.find((p) => p.from > TODAY);
      const now = its.findLast((p) => p.from <= TODAY);
      const program = now ?? next;
      if (!program) return [];
      const last = lastDayOf(all, program);
      return [
        {
          ...{ person, program, last },
          next: now && next,
          state: !now ? "to come" : last < TODAY ? "ended" : "on",
          needs: !!now && !next && last < addDays(TODAY, 14),
        },
      ];
    })
    .toSorted(
      (a, b) =>
        Number(b.needs) - Number(a.needs) ||
        a.last.localeCompare(b.last) ||
        a.person.localeCompare(b.person),
    );
}

/** The first day with nothing planned, today at the soonest. */
export function freeFrom(all: PersonProgram[], person: string): string {
  const last = programsOf(all, person).at(-1);
  const after = last ? stopOf(all, last) : TODAY;
  return laterOf(after, TODAY);
}

export const timesLine = (n: number) =>
  `${n === 1 ? "once" : n === 2 ? "twice" : `${n} times`} a week`;

/** One phase whose week has this many empty workouts. */
export function blankPhases(times: number): Phase[] {
  const phase = newPhase();
  const own = withoutDays(blankOn(Array.from({ length: times }, () => [])));
  return [{ ...phase, weeks: phase.weeks.map((w) => ({ ...w, own })) }];
}
