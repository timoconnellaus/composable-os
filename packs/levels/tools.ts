// The Levels pack's tools (stage 147, ADR 2070). Staff set levels up, tick skills and move people;
// a customer reads their own and, where parents see it, a child's. What a person has done is
// worked out in rules.ts from the records each time it is asked.
import { defineTool, type ExtensionContext, z } from "@composable-os/sdk";
import { reach, settle, takeBack, tick } from "./change.ts";
import {
  all,
  among,
  BOOKING,
  CLASS,
  CLASS_TYPE,
  type Ctx,
  codeOf,
  DONE,
  dayBefore,
  everythingOf,
  GRADING,
  type HostRecord,
  INVITATION,
  is,
  LEVEL,
  namesOf,
  ONE_TO_ONE,
  RESULT,
  recordsOf,
  SET,
  SKILL,
  STANDING,
  setsOf,
  text,
  todayOf,
  withBookings,
} from "./read.ts";
import { type Result, resultsOf } from "./results.ts";
import {
  byPerson,
  counts,
  holdsLevel,
  holdsSkill,
  isCertificate,
  type Level,
  type LevelSet,
  levelOf,
  type NextLevel,
  nextOf,
  type Records,
  skillState,
} from "./rules.ts";

export const COACH = "levels:coach";
export const SETUP = "levels:setup";

const id = z.string().min(1).max(64);
export const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "A date, YYYY-MM-DD");
const color = z.string().regex(/^#[0-9a-f]{6}$/i, "A colour, #rrggbb");
const movedBy = z
  .enum(["coach", "grading", "itself"])
  .describe(
    "Who moves people up to this level: staff at any time, at a grading, or by itself as soon " +
      "as everything it takes is done",
  );
const unit = z.enum(["weeks", "months"]);
export const style = z.enum(["belt", "mark"]).describe("How its levels are drawn");

const inviteWhen = z
  .enum(["staff", "itself"])
  .describe("Who invites people to a grading once they are ready: staff, or by itself");

// --- What a screen is given --------------------------------------------------------------------

export const levelOut = z.object({
  id: z.string(),
  name: z.string(),
  color: z.string(),
  stripes: z.number(),
});
const skillOut = z.object({
  id: z.string(),
  name: z.string(),
  video: z.string().nullable(),
  done: z.boolean().describe("Done, and counting today"),
  doneId: z.string().nullable(),
  doneOn: z.string().nullable(),
  runsOut: z.string().nullable().describe("The day it stops, or stopped, counting"),
});
const nextOut = levelOut.extend({
  movedBy,
  skills: z.array(skillOut),
  classes: z
    .object({ attended: z.number(), needed: z.number() })
    .nullable()
    .describe("Classes attended since they reached their level. Null: none are needed"),
  time: z
    .object({ count: z.number(), unit, on: z.string(), met: z.boolean() })
    .nullable()
    .describe("Time at their level, and the day it is up. Null: none is needed"),
  ready: z
    .boolean()
    .describe("Everything it takes is done. False for a level that asks for nothing"),
});
const inSetOut = z.object({
  setId: z.string(),
  set: z.string(),
  kind: z.enum(["levels", "skill"]),
  style,
  level: levelOut
    .extend({ standingId: z.string(), since: z.string() })
    .nullable()
    .describe("The level they are at. Null: none yet"),
  next: nextOut.nullable().describe("What is left for the next level. Null: they are at the top"),
  skill: skillOut.nullable().describe("The one skill of a set that is a single skill"),
  history: z
    .array(
      levelOut.extend({
        standingId: z.string(),
        on: z.string(),
        by: z.string().nullable().describe("Who gave it. Null: nobody, it came by itself"),
        passed: z.boolean().describe("At a grading"),
        elsewhere: z.boolean(),
        certificate: z.boolean().describe("There is one to open: record.certificate"),
      }),
    )
    .describe("Every level they reached, newest first"),
  lastGrading: z
    .object({
      on: z.string(),
      level: z.string(),
      passed: z.boolean(),
      note: z.string().nullable(),
      by: z.string().nullable(),
    })
    .nullable()
    .describe("The last grading they were at. Null: none"),
});
export type InSet = z.output<typeof inSetOut>;

export const look = (level: Level) => ({
  id: level.id,
  name: level.name,
  color: level.color,
  stripes: level.stripes,
});

/** One person in one set, as every screen shows it. `results` are theirs, newest first. */
function inSet(
  set: LevelSet,
  records: Records,
  personId: string,
  today: string,
  results: readonly Result[] = [],
): InSet {
  const last = results.find((one) => one.personId === personId && one.setId === set.id);
  const at = levelOf(set, records, personId);
  const lone = set.kind === "skill" ? set.skills[0] : undefined;
  return {
    setId: set.id,
    set: set.name,
    kind: set.kind,
    style: set.style,
    level: at ? { ...look(at.level), standingId: at.standing.id, since: at.standing.since } : null,
    next: set.kind === "levels" ? nextOf(set, records, personId, today) : null,
    skill: lone ? skillState(lone, records, personId, today) : null,
    history: records.standings
      .filter((one) => one.personId === personId)
      .flatMap((one) => {
        const level = set.levels.find((l) => l.id === one.levelId);
        return level ? [{ level, one }] : [];
      })
      .sort((a, b) => b.one.since.localeCompare(a.one.since) || b.level.order - a.level.order)
      .map(({ level, one }) => ({
        ...look(level),
        standingId: one.id,
        on: one.since,
        by: one.by ?? null,
        passed: one.how === "grading",
        elsewhere: one.how === "elsewhere",
        certificate: isCertificate(set, one),
      })),
    lastGrading: last
      ? {
          on: last.on,
          level: last.level,
          passed: last.passed,
          // Staff read their own note; a customer's read has only the one that was shared.
          note: last.note ?? last.said,
          by: last.by,
        }
      : null,
  };
}

// --- Setting up --------------------------------------------------------------------------------

const autoShape = z
  .object({
    classes: z.number().int().min(1).max(500),
    classTypes: z.array(id).max(50).describe("The class types counted. Empty: any"),
  })
  .describe("Ticked by itself after this many classes");
const skillShape = z.object({
  id: id.optional().describe("Left out: a new one"),
  name: z.string().trim().min(1).max(120),
  video: z
    .url({ protocol: /^https?$/ })
    .max(500)
    .nullable()
    .optional(),
  runsOutAfter: z
    .number()
    .int()
    .min(1)
    .max(120)
    .nullable()
    .optional()
    .describe("Months a tick counts for. Null: for good"),
  auto: autoShape.nullable().optional(),
  from: z
    .object({ kind: z.enum(["class", "oneToOne"]), id })
    .nullable()
    .optional()
    .describe("The class type or one to one people get it in. Null: they ask. Needs Bookings"),
  afterOneToOne: z
    .boolean()
    .optional()
    .describe("With a one to one in `from`: ticked by itself once they came to it"),
});
const levelShape = z.object({
  id: id.optional().describe("Left out: a new one"),
  name: z.string().trim().min(1).max(60),
  color,
  stripes: z.number().int().min(0).max(4).optional(),
  movedBy: movedBy.optional(),
  classesNeeded: z
    .number()
    .int()
    .min(1)
    .max(1000)
    .nullable()
    .optional()
    .describe("Classes to attend at the level before. Needs Bookings"),
  classTypes: z.array(id).max(50).optional().describe("The class types counted. Empty: the set's"),
  time: z
    .object({ count: z.number().int().min(1).max(120), unit })
    .nullable()
    .optional()
    .describe("Time to spend at the level before"),
  skills: z.array(skillShape).max(40).optional(),
});
const skillOnFile = skillShape.required();

const setShape = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(["levels", "skill"]),
  style,
  parentsSee: z.boolean(),
  inviteWhen,
  certificate: z.boolean().describe("People can save a certificate for a level they reached"),
  classTypes: z.array(z.string()),
  levels: z.array(levelShape.required().extend({ skills: z.array(skillOnFile) })),
  skill: skillOnFile.nullable(),
});

const written = (skill: LevelSet["skills"][number]) => ({
  id: skill.id,
  name: skill.name,
  video: skill.video,
  runsOutAfter: skill.runsOutAfter,
  auto: skill.autoClasses ? { classes: skill.autoClasses, classTypes: [...skill.autoTypes] } : null,
  from: skill.from,
  afterOneToOne: skill.autoOneToOne,
});

/** A set as it is set up, to show and to change. */
const asSetUp = (set: LevelSet): z.output<typeof setShape> => ({
  id: set.id,
  name: set.name,
  kind: set.kind,
  style: set.style,
  parentsSee: set.parentsSee,
  inviteWhen: set.inviteWhen,
  certificate: set.certificate,
  classTypes: [...set.classTypes],
  levels: set.levels.map((level) => ({
    ...look(level),
    movedBy: level.movedBy,
    classesNeeded: level.classesNeeded,
    classTypes: [...level.classTypes],
    time: level.timeCount ? { count: level.timeCount, unit: level.timeUnit } : null,
    skills: set.skills.filter((s) => s.levelId === level.id).map(written),
  })),
  skill: set.kind === "skill" && set.skills[0] ? written(set.skills[0]) : null,
});

export const sets = defineTool({
  description:
    "Every set of levels and every single skill the business has set up, in order: each level's " +
    "name, colour and what it takes (skills, classes at the level before, time), and the class " +
    "types there are to choose from. Read-only.",
  input: z.object({}),
  output: z.object({
    sets: z.array(setShape),
    classTypes: z
      .array(z.object({ id: z.string(), name: z.string() }))
      .nullable()
      .describe("Null: the business has no classes here, so nothing can count them"),
    oneToOnes: z
      .array(z.object({ id: z.string(), name: z.string() }))
      .describe("The one to ones people can get a skill in"),
  }),
  risk: "read",
  permission: [COACH, SETUP],
  // The coach role has no limit on it to lift: the same list answers both.
  grantLiftsRoleLimits: true,
  async handler(_input, ctx) {
    const [found, types, services] = await Promise.all([
      setsOf(ctx),
      withBookings(() =>
        all(ctx, "record.list", CLASS_TYPE, { sort: { field: "name", direction: "asc" } }),
      ),
      withBookings(() =>
        all(ctx, "record.list", ONE_TO_ONE, { sort: { field: "title", direction: "asc" } }),
      ),
    ]);
    return {
      sets: found.map(asSetUp),
      classTypes: types?.map((t) => ({ id: t.id, name: text(t.values.name) ?? "" })) ?? null,
      oneToOnes: services?.map((s) => ({ id: s.id, name: text(s.values.title) ?? "" })) ?? [],
    };
  },
});

const fold = (name: string) => name.trim().toLocaleLowerCase();
const repeated = (names: readonly string[]) => {
  const seen = names.map(fold);
  return names.find((_, i) => seen.indexOf(seen[i] as string) !== i) ?? null;
};
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Creates the record, or changes only what is given and differs from what is there. */
async function put(
  ctx: Ctx,
  object: string,
  there: { id: string; values: Record<string, unknown> } | undefined,
  given: Record<string, unknown>,
): Promise<string> {
  const values = Object.fromEntries(Object.entries(given).filter(([, v]) => v !== undefined));
  if (!there) {
    return (await ctx.ops.call<{ id: string }>("record.create", { object, values })).id;
  }
  const changed = Object.fromEntries(
    Object.entries(values).filter(([key, value]) => {
      const now = there.values[key];
      return !same(Array.isArray(value) && !value.length ? null : value, empty(now));
    }),
  );
  if (Object.keys(changed).length) {
    await ctx.ops.call("record.update", { object, id: there.id, values: changed });
  }
  return there.id;
}

/** What needs this level, skill or whole set first, by name (ADR 2170). */
async function neededBy(ctx: Ctx, object: string, recordId: string): Promise<string[]> {
  const { usedBy } = await ctx.ops.call<{ usedBy: { title: string | null }[] }>("record.usedBy", {
    object,
    id: recordId,
  });
  return usedBy.map((one) => one.title ?? "");
}
const needed = z
  .object({ result: z.literal("needed"), name: z.string(), by: z.array(z.string()) })
  .describe("Refused: these class types, one to ones, plans or passes need it. Change them first");

const empty = (value: unknown) => (Array.isArray(value) && !value.length ? null : value);

export const save = defineTool({
  description:
    "Set up levels in order (belts, swim levels) or one skill on its own (an induction, a " +
    "licence), or change one already there: give its id, and the ids of the levels and skills " +
    "kept. On a change, whatever is left out stays as it is. Levels are saved in the order given. A level or skill is removed only when it is " +
    "named in `remove`; one left out stays. Refused with nothing changed when two levels have " +
    "the same name, or a level to remove has people at it, or something needs what is removed.",
  input: z.object({
    id: id.optional().describe("The set to change. Left out: a new one"),
    name: z.string().trim().min(1).max(80),
    kind: z.enum(["levels", "skill"]),
    style: style.optional().describe("How its levels are drawn. A new one: mark"),
    parentsSee: z
      .boolean()
      .optional()
      .describe("Whether a parent sees where their child is. A new one: yes"),
    inviteWhen: inviteWhen.optional().describe("A new one: staff"),
    certificate: z
      .boolean()
      .optional()
      .describe("People can open and save a certificate for a level reached here. A new one: no"),
    classTypes: z
      .array(id)
      .max(50)
      .optional()
      .describe("The class types it is for. Empty: any. Needs Bookings"),
    levels: z.array(levelShape).max(30).optional(),
    skill: skillShape.nullable().optional().describe("For one skill: the skill"),
    remove: z
      .object({ levels: z.array(id).max(30).default([]), skills: z.array(id).max(200).default([]) })
      .default({ levels: [], skills: [] }),
  }),
  output: z.union([
    z.object({
      result: z.literal("saved"),
      set: setShape.describe("As it is now, with the ids of what was new"),
    }),
    z.object({
      result: z.literal("same_name"),
      name: z.string().describe("The name given to two of them"),
    }),
    z.object({
      result: z.literal("in_use"),
      level: z.string(),
      people: z.number().describe("How many people are at it"),
    }),
    needed,
    z.object({ result: z.literal("empty") }).describe("Levels with none, or one skill with none"),
    z.object({ result: z.literal("not_found") }),
  ]),
  risk: "write",
  // What a level takes is a person's to decide: an AI's call waits for one.
  personApproves: true,
  permission: SETUP,
  async handler(input, ctx) {
    const lone = input.kind === "skill";
    const levels = input.levels ?? [];
    // Left out on a change, they stay; none given, or none to start with, is nothing to save.
    const given = lone ? input.skill : input.levels?.length;
    const leftOut = (lone ? input.skill : input.levels) === undefined;
    if (!given && !(input.id && leftOut)) return { result: "empty" as const };
    const twice =
      repeated(levels.map((l) => l.name)) ??
      levels.map((l) => repeated((l.skills ?? []).map((s) => s.name))).find(Boolean);
    if (twice) return { result: "same_name" as const, name: twice };

    const everySet = await setsOf(ctx);
    const old = input.id ? everySet.find((s) => s.id === input.id) : undefined;
    if (input.id && !old) return { result: "not_found" as const };
    const goneLevels = input.remove.levels.filter((l) => old?.levels.some((o) => o.id === l));
    if (old && !given && !lone && goneLevels.length === old.levels.length) {
      return { result: "empty" as const };
    }
    if (old && goneLevels.length) {
      const { standings } = await recordsOf(ctx, "record.list", { sets: [old.id] });
      for (const level of old.levels.filter((l) => goneLevels.includes(l.id))) {
        const people = standings.filter((s) => s.levelId === level.id).length;
        if (people) return { result: "in_use" as const, level: level.name, people };
      }
    }

    const goneSkills = (old?.skills ?? []).filter(
      (s) => input.remove.skills.includes(s.id) || goneLevels.includes(s.levelId ?? ""),
    );
    // What a class or a plan needs stays: asked before anything is written.
    for (const skill of goneSkills) {
      const by = await neededBy(ctx, SKILL, skill.id);
      if (by.length) return { result: "needed" as const, name: skill.name, by };
    }
    for (const level of old?.levels.filter((l) => goneLevels.includes(l.id)) ?? []) {
      const by = await neededBy(ctx, LEVEL, level.id);
      if (by.length) return { result: "needed" as const, name: level.name, by };
    }

    // What counts classes is Bookings' part of the pack: not sent where it is not there.
    const classes =
      (await withBookings(() => ctx.ops.call("record.list", { object: CLASS_TYPE, limit: 1 }))) !==
      null;

    const setId = await put(
      ctx,
      SET,
      old && {
        id: old.id,
        values: {
          ...old,
          parentsSee: old.parentsSee ? "yes" : "no",
          certificate: old.certificate ? "yes" : "no",
        },
      },
      {
        name: input.name,
        kind: input.kind,
        style: input.style ?? old?.style ?? "mark",
        parentsSee: (input.parentsSee ?? old?.parentsSee ?? true) ? "yes" : "no",
        inviteWhen: input.inviteWhen ?? old?.inviteWhen ?? "staff",
        certificate: (input.certificate ?? old?.certificate ?? false) ? "yes" : "no",
        ...(old ? {} : { order: Math.max(-1, ...everySet.map((s) => s.order)) + 1 }),
        ...(classes ? { classTypes: input.classTypes ?? old?.classTypes ?? [] } : {}),
      },
    );
    try {
      // A new one saved again after a save that stopped half way is the one already made.
      const levelOfInput = (level: z.output<typeof levelShape>) =>
        old?.levels.find((o) =>
          level.id
            ? o.id === level.id
            : fold(o.name) === fold(level.name) && !levels.some((l) => l.id === o.id),
        );
      const putSkill = (
        skill: z.output<typeof skillShape>,
        order: number,
        levelId: string | null,
        siblings: readonly z.output<typeof skillShape>[],
      ) => {
        const there = old?.skills.find((o) =>
          skill.id
            ? o.id === skill.id
            : o.levelId === levelId &&
              fold(o.name) === fold(skill.name) &&
              !siblings.some((s) => s.id === o.id),
        );
        return put(
          ctx,
          SKILL,
          there && {
            id: there.id,
            values: {
              ...there,
              set: there.setId,
              level: there.levelId,
              fromClass: there.from?.kind === "class" ? there.from.id : null,
              fromOneToOne: there.from?.kind === "oneToOne" ? there.from.id : null,
            },
          },
          {
            name: skill.name,
            set: setId,
            level: levelId,
            video: skill.video,
            order,
            runsOutAfter: skill.runsOutAfter,
            ...(classes && skill.auto !== undefined
              ? {
                  autoClasses: skill.auto?.classes ?? null,
                  autoTypes: skill.auto?.classTypes ?? [],
                }
              : {}),
            ...(classes && skill.from !== undefined
              ? {
                  fromClass: skill.from?.kind === "class" ? skill.from.id : null,
                  fromOneToOne: skill.from?.kind === "oneToOne" ? skill.from.id : null,
                  // Kept only while there is a one to one to come to.
                  autoOneToOne:
                    skill.from?.kind === "oneToOne" &&
                    (skill.afterOneToOne ?? there?.autoOneToOne ?? false),
                }
              : {}),
          },
        );
      };
      if (input.skill && lone) await putSkill(input.skill, 0, null, [input.skill]);
      if (!lone && given) {
        for (const [order, level] of levels.entries()) {
          const there = levelOfInput(level);
          const levelId = await put(
            ctx,
            LEVEL,
            there && { id: there.id, values: { ...there, set: there.setId } },
            {
              name: level.name,
              set: setId,
              color: level.color,
              stripes: level.stripes,
              order,
              movedBy: level.movedBy ?? there?.movedBy ?? "coach",
              ...(level.time === undefined && there
                ? {}
                : {
                    timeCount: level.time?.count ?? null,
                    timeUnit: level.time?.unit ?? "months",
                  }),
              ...(classes
                ? { classesNeeded: level.classesNeeded, classTypes: level.classTypes }
                : {}),
            },
          );
          const skills = level.skills ?? [];
          for (const [at, skill] of skills.entries()) {
            await putSkill(skill, at, levelId, skills);
          }
        }
        // A level left out stays, after the ones given.
        const kept = new Set(levels.map((l) => levelOfInput(l)?.id));
        const others = (old?.levels ?? []).filter(
          (o) => !kept.has(o.id) && !goneLevels.includes(o.id),
        );
        for (const [at, level] of others.entries()) {
          await put(
            ctx,
            LEVEL,
            { id: level.id, values: { ...level } },
            {
              order: levels.length + at,
            },
          );
        }
      }
    } catch (error) {
      // A new set that could not be finished leaves nothing half made in the list.
      if (!old) await ctx.ops.call("record.delete", { object: SET, id: setId });
      throw error;
    }
    for (const skill of goneSkills) {
      await ctx.ops.call("record.delete", { object: SKILL, id: skill.id });
    }
    for (const level of goneLevels) {
      await ctx.ops.call("record.delete", { object: LEVEL, id: level });
    }
    const [now] = await setsOf(ctx, "record.list", [setId]);
    if (!now) return { result: "not_found" as const };
    return { result: "saved" as const, set: asSetUp(now) };
  },
});

export const remove = defineTool({
  description:
    "Take a set of levels, or a single skill, out of the list. Nobody sees it any more; what " +
    "each person reached is kept, and comes back if it is put back with putBack.",
  input: z.object({ id }),
  output: z.union([z.object({ result: z.enum(["removed", "not_found"]) }), needed]),
  risk: "write",
  // What a level takes is a person's to decide: an AI's call waits for one.
  personApproves: true,
  permission: SETUP,
  async handler(input, ctx) {
    try {
      const by = await neededBy(ctx, SET, input.id);
      if (by.length) {
        const [set] = await setsOf(ctx, "record.list", [input.id]);
        return { result: "needed" as const, name: set?.name ?? "", by };
      }
      await ctx.ops.call("record.delete", { object: SET, id: input.id });
    } catch (error) {
      if (codeOf(error) === "not_found") return { result: "not_found" as const };
      throw error;
    }
    return { result: "removed" as const };
  },
});

export const putBack = defineTool({
  description: "Put back a set of levels, or a single skill, that was taken out of the list.",
  input: z.object({ id }),
  output: z.object({ result: z.enum(["back", "not_found"]) }),
  risk: "write",
  // What a level takes is a person's to decide: an AI's call waits for one.
  personApproves: true,
  permission: SETUP,
  async handler(input, ctx) {
    try {
      await ctx.ops.call("record.restore", { object: SET, id: input.id });
    } catch (error) {
      if (codeOf(error) === "not_found") return { result: "not_found" as const };
      throw error;
    }
    return { result: "back" as const };
  },
});

// --- Where people are, for staff ---------------------------------------------------------------

const who = z.object({ id: z.string(), name: z.string() });
/** What somebody has towards their next level, in a list. */
export const rowNext = z.object({
  name: z.string(),
  classes: z.object({ attended: z.number(), needed: z.number() }).nullable(),
  skillsDone: z.number(),
  skillsNeeded: z.number(),
  timeOn: z.string().nullable().describe("The day their time at this level is up, if it is not"),
  ready: z.boolean(),
});
export const towards = (
  next: Pick<NextLevel, "name" | "classes" | "skills" | "time" | "ready">,
): z.output<typeof rowNext> => ({
  name: next.name,
  classes: next.classes,
  skillsDone: next.skills.filter((s) => s.done).length,
  skillsNeeded: next.skills.length,
  timeOn: next.time && !next.time.met ? next.time.on : null,
  ready: next.ready,
});
const rowOut = z.object({
  person: who,
  since: z.string().nullable(),
  next: rowNext.nullable().describe("What is left for the next level. Null: they are at the top"),
  invited: z.boolean().describe("To a grading of this set still to come"),
});
const groupOut = z.object({
  level: levelOut.nullable().describe("Null: no level yet"),
  people: z.array(rowOut),
});
export type PersonRow = z.output<typeof rowOut>;

/** These people at their levels, highest level first and those with none last. */
function groupsOf(
  set: LevelSet,
  records: Records,
  people: ReadonlyMap<string, string>,
  today: string,
  invited: ReadonlySet<string>,
): z.output<typeof groupOut>[] {
  const each = byPerson(records);
  const none: Records = { standings: [], done: [], marks: records.marks ? [] : null };
  const rows = [...people].map(([personId, name]) => {
    const { level, next } = inSet(set, each.get(personId) ?? none, personId, today);
    return {
      levelId: level?.id ?? null,
      row: {
        person: { id: personId, name },
        since: level?.since ?? null,
        next: next && towards(next),
        invited: invited.has(`${set.id}/${personId}`),
      },
    };
  });
  const at = (levelId: string | null) =>
    rows
      .filter((r) => r.levelId === levelId)
      .map((r) => r.row)
      .sort((a, b) => a.person.name.localeCompare(b.person.name));
  return [
    ...[...set.levels].reverse().map((level) => ({ level: look(level), people: at(level.id) })),
    { level: null, people: at(null) },
  ].filter((group) => group.people.length);
}

/** Who is invited to a grading of these sets still to come, as `<set>/<person>`. */
async function invitedTo(
  ctx: ExtensionContext,
  setIds: readonly string[],
  today: string,
): Promise<Set<string>> {
  if (!setIds.length) return new Set();
  const gradings = await all(ctx, "record.list", GRADING, {
    filter: {
      and: [
        among("set", setIds),
        is("state", "on"),
        { field: "startsAt", op: "gte", value: dayBefore(today) },
      ],
    },
  });
  if (!gradings.length) return new Set();
  const setOf = new Map(gradings.map((one) => [one.id, text(one.values.set) ?? ""]));
  for (const id of setOf.keys()) ctx.live.watch(INVITATION, "grading", id);
  const invitations = await all(ctx, "record.list", INVITATION, {
    filter: { and: [among("grading", [...setOf.keys()]), is("state", "invited")] },
  });
  return new Set(
    invitations.map(
      (one) => `${setOf.get(text(one.values.grading) ?? "")}/${text(one.values.person)}`,
    ),
  );
}

const watchPeople = (ctx: ExtensionContext, people: Iterable<string>) => {
  for (const personId of people) {
    ctx.live.watch(STANDING, "person", personId);
    ctx.live.watch(DONE, "person", personId);
    ctx.live.watch(RESULT, "person", personId);
  }
};

export const classLevels = defineTool({
  description:
    "A class's people by level: for each set of levels the class is for, who is at which level, " +
    "how many classes and skills they have towards the next, and who is ready to move up. " +
    "Everyone booked or marked on the class. Read-only.",
  input: z.object({ classId: id }),
  output: z.object({
    class: z.object({
      id: z.string(),
      title: z.string(),
      startsAt: z.string().nullable(),
      timeZone: z.string(),
      booked: z.number(),
    }),
    sets: z.array(z.object({ id: z.string(), name: z.string(), style, groups: z.array(groupOut) })),
  }),
  risk: "read",
  permission: COACH,
  live: true,
  async handler(input, ctx) {
    const [klass, booked, every, today] = await Promise.all([
      ctx.ops.call<HostRecord & { title?: string | null }>("record.get", {
        object: CLASS,
        id: input.classId,
      }),
      all(ctx, "record.list", BOOKING, {
        filter: {
          and: [
            { field: "class", op: "eq", value: input.classId },
            { field: "state", op: "in", value: ["booked", "attended", "no_show"] },
          ],
        },
      }),
      setsOf(ctx),
      todayOf(ctx),
    ]);
    ctx.live.watch(BOOKING, "class", klass.id);
    const type = text(klass.values.classType);
    const theirs = every.filter(
      (set) =>
        set.kind === "levels" &&
        (!set.classTypes.length || (type !== null && set.classTypes.includes(type))),
    );
    const ids = [...new Set(booked.map((b) => text(b.values.person)).filter((p) => p !== null))];
    const [names, records, invited] = await Promise.all([
      namesOf(ctx, ids),
      theirs.length && ids.length
        ? everythingOf(ctx, "record.list", theirs, ids)
        : { standings: [], done: [], marks: null },
      invitedTo(
        ctx,
        theirs.map((set) => set.id),
        today,
      ),
    ]);
    watchPeople(ctx, names.keys());
    return {
      class: {
        id: klass.id,
        title: text(klass.values.title) ?? klass.title ?? "",
        startsAt: text(klass.values.startsAt),
        timeZone: text(klass.values.timezone) ?? "UTC",
        booked: names.size,
      },
      sets: theirs.map((set) => ({
        id: set.id,
        name: set.name,
        style: set.style,
        groups: groupsOf(set, records, names, today, invited),
      })),
    };
  },
});

export const people = defineTool({
  description:
    "Who is at each level of a set, with what each has towards the next, or for a single skill " +
    "who has it and when it runs out. Read-only.",
  input: z.object({ setId: id }),
  output: z.object({
    groups: z.array(groupOut),
    skill: z
      .array(
        z.object({
          person: who,
          doneOn: z.string(),
          runsOut: z.string().nullable(),
          counts: z.boolean(),
        }),
      )
      .describe("For a single skill: who has it, the ones that ran out too"),
  }),
  risk: "read",
  permission: COACH,
  live: true,
  async handler(input, ctx) {
    const [set] = await setsOf(ctx, "record.list", [input.setId]);
    if (!set) return { groups: [], skill: [] };
    const [records, today] = await Promise.all([
      everythingOf(ctx, "record.list", [set]),
      todayOf(ctx),
    ]);
    ctx.live.watch(STANDING, "set", set.id);
    ctx.live.watch(DONE, "set", set.id);
    const names = await namesOf(
      ctx,
      set.kind === "skill"
        ? records.done.map((d) => d.personId)
        : records.standings.map((s) => s.personId),
    );
    if (set.kind === "levels") {
      const invited = await invitedTo(ctx, [set.id], today);
      return { groups: groupsOf(set, records, names, today, invited), skill: [] };
    }
    return {
      groups: [],
      skill: records.done
        .filter((d) => names.has(d.personId))
        .map((d) => ({
          person: { id: d.personId, name: names.get(d.personId) ?? "" },
          doneOn: d.on,
          runsOut: d.runsOut,
          counts: counts(d, today),
        }))
        .sort((a, b) => a.person.name.localeCompare(b.person.name)),
    };
  },
});

export const person = defineTool({
  description:
    "One person in every set of levels and every single skill: the level they are at and since " +
    "when, each skill of the next with whether it is done, classes and time towards it, and " +
    "whether they are ready to move up. Read-only.",
  input: z.object({ personId: id }),
  output: z.object({
    person: who,
    sets: z.array(inSetOut.extend({ levels: z.array(levelOut) })),
  }),
  risk: "read",
  permission: COACH,
  live: true,
  async handler(input, ctx) {
    const [every, names, today] = await Promise.all([
      setsOf(ctx),
      namesOf(ctx, [input.personId]),
      todayOf(ctx),
    ]);
    const [records, results] = await Promise.all([
      everythingOf(ctx, "record.list", every, [input.personId]),
      resultsOf(ctx, "record.list", [is("person", input.personId)]),
    ]);
    watchPeople(ctx, [input.personId]);
    return {
      person: { id: input.personId, name: names.get(input.personId) ?? "" },
      sets: every.map((set) => ({
        ...inSet(set, records, input.personId, today, results),
        levels: set.levels.map(look),
      })),
    };
  },
});

export const find = defineTool({
  description:
    "Look a person up by name to give them a level or a skill: at most 10 people whose name " +
    "contains the text, each with their email so two of one name are told apart. Read-only.",
  input: z.object({ query: z.string().trim().min(2).max(100) }),
  output: z.object({ people: z.array(who.extend({ email: z.string().nullable() })) }),
  risk: "read",
  permission: COACH,
  async handler(input, ctx) {
    const { items } = await ctx.ops.call<{
      items: { id: string; displayName?: string | null; primaryEmail?: string | null }[];
    }>("person.list", {
      filter: { field: "displayName", op: "contains", value: input.query },
      limit: 10,
    });
    return {
      people: items.map((p) => ({
        id: p.id,
        name: p.displayName ?? "",
        email: p.primaryEmail ?? null,
      })),
    };
  },
});

// --- Ticking and moving ------------------------------------------------------------------------

export const tickSkill = defineTool({
  description:
    "Mark that a person has a skill, today unless a day is given. `elsewhere` is for one they " +
    "learned before coming here. If it completes a level that moves people by itself, they " +
    "move. Take it back with untick.",
  input: z.object({
    personId: id,
    skillId: id,
    on: day.optional().describe("The day they did it. Left out: today. Never a day to come"),
    elsewhere: z.boolean().default(false),
  }),
  output: z.union([
    z.object({
      result: z.literal("done"),
      doneId: z.string(),
      moved: z.boolean().describe("They moved up a level by itself"),
    }),
    z.object({ result: z.enum(["already", "not_found", "not_yet"]) }),
  ]),
  risk: "write",
  permission: COACH,
  async handler(input, ctx) {
    const [every, today] = await Promise.all([setsOf(ctx), todayOf(ctx)]);
    const set = every.find((s) => s.skills.some((k) => k.id === input.skillId));
    const skill = set?.skills.find((k) => k.id === input.skillId);
    if (!set || !skill) return { result: "not_found" as const };
    const on = input.on ?? today;
    if (on > today) return { result: "not_yet" as const };
    const { done } = await recordsOf(ctx, "record.list", {
      people: [input.personId],
      sets: [set.id],
    });
    const held = done.find((d) => d.skillId === skill.id);
    if (held && counts(held, today)) return { result: "already" as const };
    const doneId = await tick(ctx, skill, input.personId, {
      on,
      how: input.elsewhere ? "elsewhere" : "here",
      held,
    });
    if (!doneId) return { result: "already" as const };
    const { moved } = await settle(ctx, input.personId, [set]);
    return { result: "done" as const, doneId, moved: moved > 0 };
  },
});

/** Marks one of the pack's records undone, or says it is not there to undo. */
async function backed(ctx: ExtensionContext, object: typeof STANDING | typeof DONE, one: string) {
  try {
    await takeBack(ctx, object, one);
  } catch (error) {
    const code = codeOf(error);
    if (code === "not_found" || code === "conflict" || code === "invalid_input") {
      return { result: "not_found" as const };
    }
    throw error;
  }
  return { result: "undone" as const };
}
const undone = z.object({ result: z.enum(["undone", "not_found"]) });

export const untick = defineTool({
  description:
    "Take back that a person has a skill, when it was ticked by mistake. It stops counting at " +
    "once; the record of it is kept.",
  input: z.object({ doneId: id }),
  output: undone,
  risk: "write",
  permission: COACH,
  handler: (input, ctx) => backed(ctx, DONE, input.doneId),
});

export const move = defineTool({
  description:
    "Put a person at a level: their first, the next one up, or any other, whether or not they " +
    "have done all it takes. Moving down takes back the levels above. Give `from` (the level " +
    "on the screen, null for none) so that a person someone else moved meanwhile is not moved " +
    "twice. Take a move up back with undoMove.",
  input: z.object({
    personId: id,
    levelId: id,
    from: id.nullable().optional(),
    since: day.optional().describe("The day they reached it. Left out: today. Never a day to come"),
  }),
  output: z.union([
    z.object({ result: z.literal("moved"), standingId: z.string(), level: levelOut }),
    z.object({
      result: z.literal("moved_already"),
      level: levelOut.nullable().describe("Where they are now"),
    }),
    z.object({ result: z.enum(["not_found", "not_yet"]) }),
  ]),
  risk: "write",
  permission: COACH,
  async handler(input, ctx) {
    const [every, today] = await Promise.all([setsOf(ctx), todayOf(ctx)]);
    const set = every.find((s) => s.levels.some((l) => l.id === input.levelId));
    const level = set?.levels.find((l) => l.id === input.levelId);
    if (!set || !level) return { result: "not_found" as const };
    const since = input.since ?? today;
    if (since > today) return { result: "not_yet" as const };
    const records = {
      ...(await recordsOf(ctx, "record.list", { people: [input.personId], sets: [set.id] })),
      marks: null,
    };
    const at = levelOf(set, records, input.personId);
    const stale = input.from !== undefined && (at?.level.id ?? null) !== input.from;
    if (stale || at?.level.id === level.id) {
      return { result: "moved_already" as const, level: at ? look(at.level) : null };
    }
    const held = records.standings.find((s) => s.levelId === level.id);
    const standingId =
      held?.id ?? (await reach(ctx, set, level.id, input.personId, { since, how: "here" }));
    if (!standingId) return { result: "moved_already" as const, level: look(level) };
    // Moving down: the levels above are taken back once the one they go to is theirs.
    const above = records.standings.filter(
      (s) => (set.levels.find((l) => l.id === s.levelId)?.order ?? 0) > level.order,
    );
    for (const standing of above) await takeBack(ctx, STANDING, standing.id);
    return { result: "moved" as const, standingId, level: look(level) };
  },
});

export const undoMove = defineTool({
  description:
    "Take back a move up that was a mistake: the person is at the level they were at before. " +
    "The record of the move is kept.",
  input: z.object({ standingId: id }),
  output: undone,
  risk: "write",
  permission: COACH,
  handler: (input, ctx) => backed(ctx, STANDING, input.standingId),
});

// --- The question other packs ask --------------------------------------------------------------

export const holds = defineTool({
  description:
    "Whether a person has a level or higher (and no higher than another, when one is given), or " +
    "has a skill, today. For a rule that depends on it, such as who may book a class. " +
    "Read-only.",
  input: z.object({
    personId: id,
    levelId: id.optional().describe("This level or any above it"),
    noHigherThanId: id.optional().describe("With levelId: a level of the same set"),
    skillId: id.optional().describe("In place of a level: this skill"),
  }),
  output: z.object({
    holds: z.boolean(),
    reason: z.enum(["ok", "no_level", "below", "above", "not_done", "ran_out", "not_found"]),
    level: z
      .object({ id: z.string(), name: z.string() })
      .nullable()
      .describe("The level they are at, when a level was asked about"),
  }),
  risk: "read",
  permission: COACH,
  async handler(input, ctx) {
    const nothing = { holds: false, reason: "not_found" as const, level: null };
    const every = await setsOf(ctx);
    const set = every.find((s) =>
      input.skillId
        ? s.skills.some((k) => k.id === input.skillId)
        : s.levels.some((l) => l.id === input.levelId),
    );
    if (!set) return nothing;
    const records = {
      ...(await recordsOf(ctx, "record.list", { people: [input.personId], sets: [set.id] })),
      marks: null,
    };
    const skill = set.skills.find((k) => k.id === input.skillId);
    if (skill) {
      return { ...holdsSkill(skill, records, input.personId, await todayOf(ctx)), level: null };
    }
    if (!input.levelId) return nothing;
    if (input.noHigherThanId && !set.levels.some((l) => l.id === input.noHigherThanId)) {
      return nothing;
    }
    const { level, ...answer } = holdsLevel(set, records, input.personId, {
      levelId: input.levelId,
      noHigherThanId: input.noHigherThanId,
    });
    return { ...answer, level: level && { id: level.id, name: level.name } };
  },
});

// --- The person's own --------------------------------------------------------------------------

export const mine = defineTool({
  description:
    "Your levels and skills, and your children's where the business shows them to parents: the " +
    "level each is at and since when, and what is left for the next. Only sets they have " +
    "started. Read-only.",
  input: z.object({}),
  output: z.object({
    people: z.array(
      z.object({
        personId: z.string(),
        name: z.string(),
        self: z.boolean(),
        sets: z.array(inSetOut),
      }),
    ),
  }),
  risk: "read",
  audiences: ["customer"],
  live: true,
  async handler(_input, ctx) {
    const [family, every, today] = await Promise.all([
      ctx.ops.call<{
        self: { personId: string; name: string };
        dependants: { personId: string; name: string }[];
      }>("me.family", {}),
      setsOf(ctx, "my.list"),
      todayOf(ctx),
    ]);
    // The host gives a parent their child's records only where the set says parents see them.
    const [records, results] = await Promise.all([
      everythingOf(ctx, "my.list", every),
      resultsOf(ctx, "my.list", []),
    ]);
    const everyone = [
      { ...family.self, self: true },
      ...family.dependants.map((d) => ({ ...d, self: false })),
    ];
    watchPeople(
      ctx,
      everyone.map((p) => p.personId),
    );
    return {
      people: everyone
        .map((p) => ({
          ...p,
          sets: every
            .map((set) => inSet(set, records, p.personId, today, results))
            .filter((s) => s.level !== null || s.skill?.doneId),
        }))
        .filter((p) => p.sets.length),
    };
  },
});

export const nextClasses = defineTool({
  description:
    "The class types that need a level you, or a child of yours, are at: what a level just reached " +
    "opens. Read-only.",
  input: z.object({}),
  output: z.object({
    opens: z.array(
      z.object({
        personId: z.string(),
        levelId: z.string(),
        classes: z.array(z.object({ id: z.string(), name: z.string() })),
      }),
    ),
  }),
  risk: "read",
  audiences: ["customer"],
  live: true,
  async handler(_input, ctx) {
    const [every, types] = await Promise.all([
      setsOf(ctx, "my.list"),
      all(ctx, "public.list", CLASS_TYPE, { sort: { field: "name", direction: "asc" } }),
    ]);
    const { standings } = await recordsOf(ctx, "my.list", {});
    const people = [...new Set(standings.map((s) => s.personId))];
    for (const personId of people) ctx.live.watch(STANDING, "person", personId);
    const at = people.flatMap((personId) =>
      every.flatMap((set) => {
        const level = levelOf(set, { standings, done: [], marks: null }, personId)?.level;
        return level ? [{ personId, levelId: level.id }] : [];
      }),
    );
    if (!at.length || !types.length) return { opens: [] };
    // The host says what each class type needs to whoever may see it.
    const needs = new Map<string, string[]>();
    for (let from = 0; from < types.length; from += 100) {
      const { items } = await ctx.ops.call<{
        items: { id: string; needs: { of: string; id: string }[] }[];
      }>("needs.check", {
        object: CLASS_TYPE,
        ids: types.slice(from, from + 100).map((type) => type.id),
      });
      for (const item of items) {
        needs.set(
          item.id,
          item.needs.filter((need) => need.of === LEVEL).map((need) => need.id),
        );
      }
    }
    return {
      opens: at
        .map((one) => ({
          ...one,
          classes: types
            .filter((type) => needs.get(type.id)?.includes(one.levelId))
            .map((type) => ({ id: type.id, name: text(type.values.name) ?? "" })),
        }))
        .filter((one) => one.classes.length),
    };
  },
});
