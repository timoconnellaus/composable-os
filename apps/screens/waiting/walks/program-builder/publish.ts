// What a program has that nobody else sees yet, workout by workout.
import { dateLine } from "../model.ts";
import type { Week, Workout } from "./blocks.ts";
import { hasExercises, withoutDays } from "./class-days.ts";
import type { ProgramExercise, WeightUnit } from "./model.ts";
import { type Phase, type PhaseLabel, type PlacedWeek, weeksOf, weeksText } from "./phases.ts";
import { type Change, phaseNames, weekChanges } from "./shelf.ts";

/** What can be published of a program. */
export interface Plan {
  name: string;
  from: string;
  phases: Phase[];
  turns?: boolean | undefined;
  /** For a person: how many times a week they train. */
  times?: number | undefined;
}
export const planOf = ({ name, from, phases, turns, times }: Plan): Plan => ({
  ...{ name, from, phases, turns, times },
});

/** One thing that is different. */
export interface Row {
  id: string;
  /** Which week it is under, and the weeks that repeat that one. None for the program's own details. */
  week?: string;
  name: string;
  how: "in" | "out" | "other";
  changes: Change[];
  /** Nothing in it yet. */
  empty?: boolean;
}

const DETAILS = "details";

/** One workout by itself, out of its week. */
const only = (week: Week, id: string): Week => {
  const blocks = week.blocks.filter((b) => b.workout === id);
  return {
    workouts: week.workouts.filter((w) => w.id === id),
    blocks,
    groups: week.groups.filter((g) => blocks.some((b) => b.id === g.block)),
  };
};

/** Two that say the same are the same, whatever their ids are. */
const IDS = new Set(["id", "key", "copyOf", "workout", "block", "was"]);
const said = (week: Week) =>
  JSON.stringify(week, function (this: unknown, k: string, v: unknown) {
    if (k === "pick") return (this as ProgramExercise).levels?.findIndex((l) => l.key === v);
    return IDS.has(k) || v === "" || v === false ? undefined : v;
  });

/** With the ids of what it was copied from, so that what is the same isn't said to be new. */
function aligned(was: Week, now: Week): Week {
  const blocks = new Map(
    now.blocks.map((b, i) => {
      const same = was.blocks.some((o) => o.id === b.id);
      const old = was.blocks[i];
      const free = old && !now.blocks.some((x) => x.id === old.id);
      return [b.id, !same && free && old.name === b.name ? old.id : b.id];
    }),
  );
  const [before, after] = [was, now].map((w) => w.groups.flatMap((g) => g.exercises));
  const left = (before ?? []).filter((x) => !after?.some((n) => n.key === x.key));
  const likeOld = (x: ProgramExercise): ProgramExercise => {
    if (before?.some((o) => o.key === x.key)) return x;
    const at = left.findIndex((o) => o.name === x.name);
    const [old] = at < 0 ? [] : left.splice(at, 1);
    return old ? withKeys(x, old) : x;
  };
  return {
    workouts: now.workouts.map((w, i) => ({ ...w, id: was.workouts[i]?.id ?? w.id })),
    blocks: now.blocks.map((b) => ({ ...b, id: blocks.get(b.id) ?? b.id })),
    groups: now.groups.map((g) => ({
      ...g,
      block: blocks.get(g.block) ?? g.block,
      exercises: g.exercises.map(likeOld),
    })),
  };
}
function withKeys(x: ProgramExercise, old: ProgramExercise): ProgramExercise {
  const each = (all: ProgramExercise[], olds: ProgramExercise[] = []) =>
    all.map((one, i) => {
      const same = olds[i];
      return same && same.name === one.name ? withKeys(one, same) : one;
    });
  const levels = x.levels && each(x.levels, old.levels);
  const picked = x.levels?.findIndex((l) => l.key === x.pick) ?? -1;
  const pick = levels?.[picked]?.key;
  return {
    ...x,
    key: old.key,
    ...(levels ? { levels } : {}),
    ...(pick ? { pick } : {}),
    ...(x.parts
      ? { parts: { ...x.parts, exercises: each(x.parts.exercises, old.parts?.exercises) } }
      : {}),
  };
}

interface Pair {
  now?: Workout | undefined;
  was?: Workout | undefined;
}
/** Each workout with what it was: the same one, or in a copied week the one in its place. */
function pairsOf(now: Week, was: Week): Pair[] {
  const had = (w: Workout) => was.workouts.find((o) => o.id === w.id);
  const gone = (o: Workout | undefined) => o && !now.workouts.some((w) => w.id === o.id);
  const pairs: Pair[] = now.workouts.map((w, i) => {
    const old = was.workouts[i];
    return { now: w, was: had(w) ?? (gone(old) ? old : undefined) };
  });
  const left = was.workouts.filter((o) => !pairs.some((p) => p.was === o));
  return [...pairs, ...left.map((o) => ({ was: o }))];
}
const idOf = (week: string, { now, was }: Pair) => `${week} ${now?.id ?? was?.id}`;

const orderOf = (week: string) => `${week} order`;
/** The pairs are in the order they are in now. */
const isReordered = (pairs: Pair[], was: Week) => {
  const places = pairs.flatMap((p) => (p.now && p.was ? [was.workouts.indexOf(p.was)] : []));
  return places.some((at, i) => i > 0 && at < (places[i - 1] ?? 0));
};

/** Those that are in both, in the order of the first. */
const ranks = <T>(all: T[], others: T[]) => all.filter((x) => others.includes(x));

/** Both, week by week, and which week each one's changes are said under. */
function sidesOf(now: Plan, was: Plan | undefined) {
  const [after, before] = [weeksOf(now.phases), weeksOf(was?.phases ?? [])];
  const old = new Map(before.map((w) => [w.id, w]));
  /** One that only repeats another, now as before, changes with it. */
  const under = (w: PlacedWeek) => {
    const { repeats } = w;
    if (!repeats) return w.id;
    const same = old.has(w.id) ? old.get(w.id)?.repeats?.id === repeats.id : !old.has(repeats.id);
    return same ? repeats.id : w.id;
  };
  return { after, before, old, under };
}

export function rowsOf(
  now: Plan,
  was: Plan | undefined,
  {
    unit,
    labels,
    nameOf,
  }: { unit: WeightUnit; labels: PhaseLabel[]; nameOf: (w: Workout, at: number) => string },
): Row[] {
  const { after, before, old, under } = sidesOf(now, was);
  const switched = !!was && !!was.turns !== !!now.turns;
  const plain = (week: Week) => (switched || now.turns ? withoutDays(week) : week);
  const rows: Row[] = was ? detailsOf(now, was, labels) : [];
  for (const w of after) {
    if (under(w) !== w.id) continue;
    const also = after.filter((o) => o !== w && under(o) === w.id).map((o) => o.number);
    const its = weeksText([w.number, ...also]);
    const week = `W${its.slice(1)}`;
    const had = old.get(w.id);
    if (!had && w.repeats) {
      const changes: Change[] = [
        { id: "repeats", name: `Repeats week ${w.repeats.number}`, how: "other" },
      ];
      rows.push({ ...{ id: w.id, week, name: "The whole week", how: "in", changes } });
      continue;
    }
    const pairs = pairsOf(w.week, had?.week ?? { workouts: [], blocks: [], groups: [] });
    if (now.turns && had && isReordered(pairs, had.week)) {
      const name = (o: Workout) => o.name || nameOf(o, had.week.workouts.indexOf(o));
      const order = pairs.flatMap((p) => (p.now && p.was ? [name(p.was)] : []));
      const what = order.join(", then ");
      rows.push({
        ...{ id: orderOf(w.id), week, name: "Order", how: "other" },
        changes: [{ id: "order", name: "Workouts in a new order", how: "other", what }],
      });
    }
    for (const pair of pairs) {
      const at = w.week.workouts.indexOf(pair.now as Workout);
      const wasAt = had?.week.workouts.indexOf(pair.was as Workout) ?? -1;
      const shown = pair.now ?? pair.was;
      if (!shown) continue;
      const row = {
        ...{ id: idOf(w.id, pair), week },
        name: [nameOf(shown, pair.now ? at : wasAt), shown.name].filter(Boolean).join(", "),
      };
      if (!pair.now) rows.push({ ...row, how: "out", changes: [] });
      else if (!pair.was || !had)
        rows.push({ ...row, how: "in", changes: [], empty: !hasExercises(w.week, shown.id) });
      else {
        const [mine, its] = [plain(only(w.week, shown.id)), plain(only(had.week, pair.was.id))];
        const changes =
          said(mine) === said(its) ? [] : inside(its, aligned(its, mine), unit, nameOf);
        if (changes.length > 0) rows.push({ ...row, how: "other", changes });
      }
    }
  }
  for (const w of before)
    if (!after.some((n) => n.id === w.id))
      rows.push({
        ...{ id: w.id, week: `Week ${w.number} before`, name: "The whole week", how: "out" },
        changes: [],
      });
  return rows;
}

function inside(
  was: Week,
  now: Week,
  unit: WeightUnit,
  nameOf: (w: Workout, at: number) => string,
): Change[] {
  const [before, after] = [was.workouts[0], now.workouts[0]];
  const days = ({ days = [] }: Workout) => days.toSorted((a, b) => a - b).join();
  const changes: Change[] = [
    ...(before && after && days(before) !== days(after)
      ? [
          {
            ...{ id: "days", name: "Days", how: "other" as const },
            ...{ was: nameOf(before, 0), now: nameOf(after, 0) },
          },
        ]
      : []),
    ...weekChanges(was, now, unit),
  ];
  // Something that has no words of its own.
  return changes.length > 0 ? changes : [{ id: "other", name: "Small changes", how: "other" }];
}

function detailsOf(now: Plan, was: Plan, labels: PhaseLabel[]): Row[] {
  const [after, before] = [weeksOf(now.phases), weeksOf(was.phases)];
  const ids = (weeks: PlacedWeek[]) => weeks.map((w) => w.id);
  const [is, had] = [ids(after), ids(before)];
  const changes: Change[] = [];
  const say = (name: string, a: string, b: string, what?: string) => {
    if (a !== b)
      changes.push({
        ...{ id: name, name, how: "other" },
        ...(what ? { what } : { was: a || "None", now: b || "None" }),
      });
  };
  const order = (turns?: boolean) => (turns ? "In order" : "On set days");
  const label = (all: PlacedWeek[], id: string) => all.find((w) => w.id === id)?.phase.label ?? "";
  const kept = ranks(is, had);
  say("Program name", was.name, now.name);
  say("Starts", dateLine(was.from), dateLine(now.from));
  say("Times a week", String(was.times ?? ""), String(now.times ?? ""));
  say("Workouts", order(was.turns), order(now.turns));
  say("Weeks", ranks(had, is).join(), kept.join(), "In a new order");
  if (kept.some((id) => label(after, id) !== label(before, id))) {
    const [a, b] = [phaseNames(was.phases, labels), phaseNames(now.phases, labels)];
    if (a === b) say("Phases", "a", "b", "On other weeks");
    else say("Phases", a, b);
  }
  return changes.length > 0
    ? [
        {
          ...{ id: DETAILS, name: "Program details", how: "other", changes },
        },
      ]
    : [];
}

/** Whether they see all of it. */
export const isPublished = (now: Plan, was: Plan) =>
  now === was || rowsOf(now, was, { unit: "kg", labels: [], nameOf: () => "" }).length === 0;
