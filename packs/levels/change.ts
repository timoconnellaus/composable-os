// The three changes to where a person is: a skill ticked, a level reached, and what moves by
// itself. Each keeps what was there: a record is made or marked undone, never rewritten. Two
// people pressing at once make one record (the object's `unique`).
import type { ExtensionContext } from "@composable-os/sdk";
import {
  all,
  codeOf,
  DONE,
  everythingOf,
  is,
  marksOf,
  RESULT,
  recordsOf,
  STANDING,
  setsOf,
  todayOf,
} from "./read.ts";
import {
  attended,
  counts,
  type Day,
  type Done,
  type LevelSet,
  levelOf,
  monthsAfter,
  nextOf,
  type Reached,
  type Records,
  type Skill,
} from "./rules.ts";

type Ctx = Pick<ExtensionContext, "ops" | "caller">;

/** How a skill came about: a staff member here, somewhere else before, or by itself. */
export type How = Exclude<Reached, "grading">;

export const byWhom = (ctx: Ctx) =>
  ctx.caller?.kind === "staff" ? { by: ctx.caller.userId, byName: ctx.caller.name } : {};

export const undo = (ctx: Ctx, object: string, id: string, state = "undone") =>
  ctx.ops.call("record.update", { object, id, values: { state } });

/** Makes the record, or null when someone else made it first. */
export async function make(ctx: Ctx, object: string, values: Record<string, unknown>) {
  try {
    const made = await ctx.ops.call<{ id: string }>("record.create", { object, values });
    return made.id;
  } catch (error) {
    if (codeOf(error) === "conflict") return null;
    throw error;
  }
}

/** Marks a skill done on a day. A tick that has run out is kept as history and replaced. */
export async function tick(
  ctx: Ctx,
  skill: Skill,
  personId: string,
  options: { on: Day; how: How; held?: Done | undefined },
): Promise<string | null> {
  const { held } = options;
  if (held) await undo(ctx, DONE, held.id, "replaced");
  try {
    return await make(ctx, DONE, {
      person: personId,
      set: skill.setId,
      skill: skill.id,
      name: skill.name,
      on: options.on,
      ...(skill.runsOutAfter ? { runsOut: monthsAfter(options.on, skill.runsOutAfter) } : {}),
      how: options.how,
      ...(options.how === "itself" ? {} : byWhom(ctx)),
    });
  } catch (error) {
    // The new tick was refused: the one it replaces is theirs still.
    if (held) await undo(ctx, DONE, held.id, "done");
    throw error;
  }
}

/** Marks a level reached on a day. */
export function reach(
  ctx: Ctx,
  set: LevelSet,
  levelId: string,
  personId: string,
  options: { since: Day; how: Reached },
): Promise<string | null> {
  const level = set.levels.find((l) => l.id === levelId);
  return make(ctx, STANDING, {
    person: personId,
    set: set.id,
    level: levelId,
    name: level?.name ?? "",
    since: options.since,
    how: options.how,
    ...(options.how === "itself" ? {} : byWhom(ctx)),
  });
}

/** Whether anything in the set happens by itself. */
const moves = (set: LevelSet) =>
  set.levels.some((level) => level.movedBy === "itself") ||
  set.skills.some((skill) => skill.autoClasses);

/** The skills a number of classes ticks for this person now. */
async function autoSkills(
  ctx: Ctx,
  set: LevelSet,
  records: Records,
  personId: string,
  today: Day,
): Promise<{ skill: Skill; held: Done | undefined }[]> {
  const next = nextOf(set, records, personId, today);
  const waiting = set.skills
    .filter((skill) => skill.autoClasses && (skill.levelId === null || skill.levelId === next?.id))
    .map((skill) => ({
      skill,
      held: records.done.find((d) => d.personId === personId && d.skillId === skill.id),
    }))
    .filter(({ held }) => !held || !counts(held, today));
  if (!waiting.length) return [];
  const marks = await marksOf(ctx, "record.list", new Map([[personId, null]]));
  return waiting.filter(
    ({ skill, held }) =>
      attended(marks, personId, skill.autoTypes, held?.on ?? null) >=
      (skill.autoClasses ?? Number.POSITIVE_INFINITY),
  );
}

/**
 * Does what happens by itself for one person: ticks the skills their classes have earned, then
 * moves them up while the next level moves people by itself and everything it takes is done.
 */
export async function settle(
  ctx: Ctx,
  personId: string,
  sets?: readonly LevelSet[],
): Promise<{ ticked: number; moved: number }> {
  const theirs = (sets ?? (await setsOf(ctx))).filter(moves);
  const today = await todayOf(ctx);
  let ticked = 0;
  let moved = 0;
  for (const set of theirs) {
    // Each pass moves at most one level, and a set has at most so many.
    for (let pass = 0; pass <= set.levels.length; pass += 1) {
      const records = await everythingOf(ctx, "record.list", [set], [personId]);
      const at = levelOf(set, records, personId);
      // Someone who never started this set is put on its first level by a person.
      if (set.kind === "levels" && !at) break;
      const earned = await autoSkills(ctx, set, records, personId, today);
      for (const { skill, held } of earned) {
        if (await tick(ctx, skill, personId, { on: today, how: "itself", held })) ticked += 1;
      }
      if (earned.length) continue;
      const next = nextOf(set, records, personId, today);
      if (!next?.ready || next.movedBy !== "itself") break;
      if (!(await reach(ctx, set, next.id, personId, { since: today, how: "itself" }))) break;
      moved += 1;
    }
  }
  return { ticked, moved };
}

/** Ticks the skills that are done by coming to this one to one, for someone without them. */
export async function afterOneToOne(ctx: Ctx, personId: string, serviceId: string) {
  const sets = (await setsOf(ctx)).filter((set) =>
    set.skills.some((skill) => skill.autoOneToOne && skill.from?.id === serviceId),
  );
  if (!sets.length) return { ticked: 0 };
  const today = await todayOf(ctx);
  const { done } = await recordsOf(ctx, "record.list", {
    people: [personId],
    sets: sets.map((set) => set.id),
  });
  let ticked = 0;
  for (const skill of sets.flatMap((set) => set.skills)) {
    if (!skill.autoOneToOne || skill.from?.id !== serviceId) continue;
    const held = done.find((d) => d.skillId === skill.id);
    if (held && counts(held, today)) continue;
    if (await tick(ctx, skill, personId, { on: today, how: "itself", held })) ticked += 1;
  }
  return { ticked };
}

/**
 * Marks one record undone; the record stays. A level taken back takes the grading it was passed at
 * with it, so nobody is told they passed something they no longer have.
 */
export async function takeBack(
  ctx: Ctx,
  object: typeof STANDING | typeof DONE,
  id: string,
): Promise<void> {
  await undo(ctx, object, id);
  if (object !== STANDING) return;
  const passed = await all(ctx, "record.list", RESULT, {
    filter: { and: [is("standing", id), is("state", "given")] },
  });
  for (const result of passed) await undo(ctx, RESULT, result.id);
}
