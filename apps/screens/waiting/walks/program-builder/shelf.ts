// What the library keeps: each thing as the library gives it out, and as it is being changed.
import { typeText } from "./block-types.ts";
import { copyOfWeek, newBlock, newWorkout, type Week } from "./blocks.ts";
import { type LibraryItem, newItem, swapsOf } from "./library.ts";
import {
  type ExerciseType,
  groupText,
  type ProgramExercise,
  roundText,
  setGroups,
  type WeightUnit,
} from "./model.ts";
import { copyOfPhase, newPhase, type Phase, type PhaseLabel, weeksOf } from "./phases.ts";
import { forAnyone, type Saved, savedAs, workoutToSave } from "./saved.ts";
import { single } from "./supersets.ts";

export type Kind = "exercise" | "progression" | "block" | "workout" | "program";
export const KINDS: { id: Kind; name: string }[] = [
  { id: "exercise", name: "Exercises" },
  { id: "progression", name: "Progressions" },
  { id: "block", name: "Blocks" },
  { id: "workout", name: "Workouts" },
  { id: "program", name: "Programs" },
];

/** What is in it: an exercise's details, a week holding only this block, workout or progression, or phases. */
export interface Content {
  name: string;
  item?: LibraryItem;
  week?: Week;
  phases?: Phase[];
}

/** A program with a copy of it whose exercises were left as they are. */
export interface Use {
  program: string;
  /** What it has, when that is older than what the library gives out. */
  has?: Content | undefined;
  /** Its own numbers, by exercise, which an update leaves alone. */
  own?: Record<string, string>;
}

export interface Thing {
  id: string;
  kind: Kind;
  /** As the library gives it out. None until it is published. */
  given?: Content;
  /** With changes nobody else sees yet. */
  draft?: Content | undefined;
  /** As it was when it was started, to tell whether anything was put in it. */
  blank?: Content;
  uses: Use[];
}

export const contentOf = ({ given, draft }: Thing): Content => draft ?? given ?? { name: "" };

const ONLY = "only";
/** A block or a progression, in a workout that isn't shown. */
export const alone = ({ blocks, groups }: Week): Week => ({
  workouts: [{ id: ONLY, name: "" }],
  blocks: blocks.map((b) => ({ ...b, workout: ONLY })),
  groups,
});
const ofProgression = (x: ProgramExercise): Week =>
  alone({
    workouts: [],
    blocks: [{ ...newBlock(""), id: "its" }],
    groups: [single(forAnyone(x), "its")],
  });

export function thingOfItem(item: LibraryItem): Thing {
  const { progression } = item;
  const kind = progression ? "progression" : "exercise";
  return {
    id: `${kind} ${item.name}`,
    kind,
    given: {
      name: item.name,
      item: { ...item, swaps: swapsOf(item) },
      ...(progression ? { week: ofProgression(progression) } : {}),
    },
    uses: [],
  };
}
export const thingOfSaved = ({ id, kind, name, its }: Saved): Thing => ({
  id,
  kind,
  given: { name, week: workoutToSave(kind === "block" ? alone(its) : its) },
  uses: [],
});

/** What programs add from: only what has been published. */
export const itemsOf = (things: Thing[]): LibraryItem[] =>
  things.flatMap(({ given }) => {
    if (!given?.item) return [];
    const { name, item, week } = given;
    const progression = week?.groups[0]?.exercises[0];
    return [{ ...item, name, ...(progression ? { progression: { ...progression, name } } : {}) }];
  });
export const savedOf = (things: Thing[]): Saved[] =>
  things.flatMap(({ id, kind, given }) => {
    if (!given?.week || (kind !== "block" && kind !== "workout")) return [];
    const its =
      kind === "block"
        ? {
            ...given.week,
            workouts: [],
            blocks: given.week.blocks.map((b) => ({ ...b, workout: "" })),
          }
        : given.week;
    return [{ ...savedAs(kind, given.name, its), id }];
  });

/** An empty one, to fill in. */
export function newThing(kind: Kind): Thing {
  const item = { ...newItem("", "weight-reps"), name: "" };
  const week = newWorkout();
  const content: Record<Kind, Omit<Content, "name">> = {
    exercise: { item },
    progression: {
      item,
      week: ofProgression({
        ...{ key: crypto.randomUUID(), name: "", type: "reps", moves: ["Up", "Down"] },
        ...{ added: [], sets: [], levels: [] },
      }),
    },
    block: { week: alone(week) },
    workout: { week },
    program: { phases: [newPhase()] },
  };
  const blank = { name: "", ...content[kind] };
  return { id: crypto.randomUUID(), kind, draft: blank, blank, uses: [] };
}

export const copyOfThing = (thing: Thing): Thing => {
  const { name, item, week, phases } = contentOf(thing);
  return {
    id: crypto.randomUUID(),
    kind: thing.kind,
    draft: {
      name: `${name} copy`,
      ...(item ? { item: { ...item, swaps: swapsOf(item) } } : {}),
      ...(week ? { week: copyOfWeek(week) } : {}),
      ...(phases ? { phases: phases.map(copyOfPhase) } : {}),
    },
    uses: [],
  };
};

export const sameAs = (a: Content | undefined, b: Content | undefined) =>
  JSON.stringify(a) === JSON.stringify(b);

/** One thing that is different: what it was and what it is, or only that it came, went or moved. */
export interface Change {
  id: string;
  name: string;
  how: "in" | "out" | "other";
  was?: string;
  now?: string;
  /** What else, in words. */
  what?: string;
}

const setsOf = (x: ProgramExercise, unit: WeightUnit) =>
  setGroups(x)
    .map((g) => groupText(x, g, unit))
    .join(" · ");

/** Every exercise in it by itself: a level, and each of a level's or a superset's. */
const flat = (x: ProgramExercise, within = ""): { x: ProgramExercise; name: string }[] => {
  const name = within && x.name ? `${within}: ${x.name}` : x.name;
  if (x.levels) return x.levels.flatMap((l) => flat(l, x.name));
  return x.parts ? x.parts.exercises.flatMap((p) => flat(p, within)) : [{ x, name }];
};

export function weekChanges(was: Week, now: Week, unit: WeightUnit): Change[] {
  const changes: Change[] = [];
  const say = (id: string, name: string, before = "", after = "", what?: string) => {
    if (before !== after)
      changes.push({
        ...{ id: `${id} ${what ?? "is"}`, name, how: "other" },
        ...(what ? { what } : { was: before || "Nothing", now: after || "Nothing" }),
      });
  };
  for (const w of now.workouts) {
    const old = was.workouts.find((x) => x.id === w.id);
    const name = w.name || "Workout";
    if (!old) changes.push({ id: w.id, name, how: "in" });
    else {
      if (w.name || old.name) say(w.id, "Workout name", old.name, w.name);
      say(w.id, name, old.note, w.note, "New note");
      say(w.id, name, old.coachNote, w.coachNote, "New coach note");
    }
  }
  for (const w of was.workouts)
    if (!now.workouts.some((x) => x.id === w.id))
      changes.push({ id: w.id, name: w.name || "Workout", how: "out" });
  for (const b of now.blocks) {
    const old = was.blocks.find((x) => x.id === b.id);
    const name = b.name || "Block";
    if (!old) changes.push({ id: b.id, name, how: "in" });
    else {
      say(b.id, name, typeText(old) ?? "No block type", typeText(b) ?? "No block type");
      say(b.id, name, old.note, b.note, "New note");
      say(b.id, name, old.coachNote, b.coachNote, "New coach note");
    }
  }
  for (const b of was.blocks)
    if (!now.blocks.some((x) => x.id === b.id))
      changes.push({ id: b.id, name: b.name || "Block", how: "out" });
  // The level a coach picked for the person.
  const picks = (week: Week) =>
    week.groups
      .flatMap((g) => g.exercises)
      .map((x) => ({ x, level: x.levels?.find((l) => l.key === x.pick)?.name }));
  for (const { x, level } of picks(now)) {
    const old = picks(was).find((o) => o.x.key === x.key);
    if (old) say(`${x.key} level`, `${x.name} level`, old.level, level);
  }
  const all = (week: Week) => week.groups.flatMap((g) => g.exercises.flatMap((x) => flat(x)));
  const [before, after] = [all(was), all(now)];
  for (const { x, name } of after) {
    const old = before.find((o) => o.x.key === x.key)?.x;
    if (!old) changes.push({ id: x.key, name, how: "in" });
    else {
      say(x.key, name, setsOf(old, unit), setsOf(x, unit));
      if (old.rounds || x.rounds) {
        const count = Math.max(old.rounds?.length ?? 1, x.rounds?.length ?? 1);
        say(
          `${x.key} rounds`,
          name,
          roundText(old, unit, { count }),
          roundText(x, unit, { count }),
        );
      }
      say(x.key, name, old.note, x.note, "New note");
      say(x.key, name, old.coachNote, x.coachNote, "New coach note");
    }
  }
  for (const { x, name } of before)
    if (!after.some((n) => n.x.key === x.key)) changes.push({ id: x.key, name, how: "out" });
  const order = (one: typeof after, other: typeof after) =>
    one.filter(({ x }) => other.some((o) => o.x.key === x.key)).map(({ x }) => x.key);
  say("order", "Order", order(before, after).join(), order(after, before).join(), "New order");
  for (const g of now.groups) {
    const old = was.groups.find((o) => o.id === g.id);
    if (old && g.exercises.length > 1)
      say(g.id, g.exercises.map((x) => x.name).join(" + "), old.rest, g.rest);
  }
  return changes;
}

export function changesOf(was: Content, now: Content, unit: WeightUnit): Change[] {
  const changes: Change[] = [];
  if (was.name !== now.name)
    changes.push({ id: "name", name: "Name", how: "other", was: was.name, now: now.name });
  if (was.week && now.week) changes.push(...weekChanges(was.week, now.week, unit));
  if (was.phases && now.phases) {
    const [before, after] = [weeksOf(was.phases), weeksOf(now.phases)];
    const weeks = (n: number) => `${n} ${n === 1 ? "week" : "weeks"}`;
    if (before.length !== after.length)
      changes.push({
        ...{ id: "length", name: "Length", how: "other" },
        ...{ was: weeks(before.length), now: weeks(after.length) },
      });
    for (const w of after.filter((w) => !w.repeats)) {
      const old = before.find((o) => o.id === w.id);
      if (!old) changes.push({ id: w.id, name: `Week ${w.number}`, how: "in" });
      else
        for (const c of weekChanges(old.week, w.week, unit))
          changes.push({ ...c, id: `${w.id} ${c.id}`, name: `Week ${w.number}, ${c.name}` });
    }
  }
  return changes;
}

/** How an exercise is done, which decides how it can be counted. */
export const MOVEMENTS = [
  { id: "spot", name: "On the spot", types: ["weight-reps", "reps", "time"] },
  { id: "held", name: "Held still", types: ["time"] },
  { id: "ground", name: "Covering ground", types: ["distance", "time"] },
  // The builder has no calories yet.
  { id: "machine", name: "Machine with calories", types: ["distance", "time"] },
] as const satisfies { id: string; name: string; types: ExerciseType[] }[];
export type Movement = (typeof MOVEMENTS)[number]["id"];
export function movementOf({ types, movement, equipment }: LibraryItem): Movement {
  if (movement) return movement;
  if (types.includes("distance")) return equipment.includes("Machine") ? "machine" : "ground";
  return types[0] === "time" ? "held" : "spot";
}
/** "Base, Build and Deload". */
export const phaseNames = (phases: Phase[], labels: PhaseLabel[]) =>
  new Intl.ListFormat("en-AU", { type: "conjunction" }).format([
    ...new Set(phases.flatMap((p) => labels.find((l) => l.id === p.label)?.name ?? [])),
  ]);
