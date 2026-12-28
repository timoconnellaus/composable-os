// Passing somebody, or not yet (stage 175, ADR 2352). On a grading day from the event's list, and
// for whoever missed it from their own page or a class: one tool, so both leave the same record and
// tell the family the same way. Passing gives the level as moving up does; undoing takes back only
// what the pass gave. Pressed twice, or by two people at once, it is one result.
import { dateIn, defineTool, type ExtensionContext, z } from "@composable-os/sdk";
import { byWhom, make, reach, takeBack, undo } from "./change.ts";
import {
  all,
  among,
  type Ctx,
  codeOf,
  GRADING,
  type HostRecord,
  INVITATION,
  is,
  RESULT,
  recordsOf,
  STANDING,
  setsOf,
  text,
  todayOf,
} from "./read.ts";
import { type Result, resultsOf } from "./results.ts";
import { type Day, type LevelSet, levelOf } from "./rules.ts";
import { COACH, day } from "./tools.ts";

const id = z.string().min(1).max(64);
/** The longest note: a few sentences, that fit an email the host sends by itself. */
export const NOTE_MAX = 300;

/** The grading somebody was invited to for this level and has no result from: the latest begun. */
async function missed(ctx: Ctx, personId: string, levelId: string): Promise<string | null> {
  const invitations = await all(ctx, "record.list", INVITATION, {
    filter: {
      and: [is("person", personId), is("level", levelId), among("state", ["invited", "declined"])],
    },
  });
  const ids = invitations.flatMap((one) => text(one.values.grading) ?? []);
  if (!ids.length) return null;
  const [gradings, results] = await Promise.all([
    all(ctx, "record.list", GRADING, { filter: among("id", ids) }),
    resultsOf(ctx, "record.list", [is("person", personId), among("grading", ids)]),
  ]);
  const begun = gradings
    .filter((one) => Date.parse(text(one.values.startsAt) ?? "") <= Date.now())
    .filter((one) => !results.some((result) => result.gradingId === one.id))
    .sort((a, b) => String(b.values.startsAt).localeCompare(String(a.values.startsAt)));
  return begun[0]?.id ?? null;
}

/** The day a result is of: the grading's own, or today when that is still to come. */
const dayOf = (grading: HostRecord, today: Day): Day => {
  const startsAt = text(grading.values.startsAt);
  if (!startsAt) return today;
  const on = dateIn(startsAt, text(grading.values.timezone) ?? "UTC");
  return on < today ? on : today;
};

/** Takes back a result, and the level it gave. */
async function takeBackResult(ctx: ExtensionContext, result: Result) {
  await undo(ctx, RESULT, result.id);
  if (result.standingId) await takeBackLevel(ctx, result.standingId);
}

async function takeBackLevel(ctx: ExtensionContext, standingId: string) {
  try {
    await takeBack(ctx, STANDING, standingId);
  } catch (error) {
    // Taken back on their own page meanwhile.
    if (codeOf(error) !== "conflict" && codeOf(error) !== "invalid_input") throw error;
  }
}

const levelOut = z.object({ id: z.string(), name: z.string() });

export const grade = defineTool({
  description:
    "Record that a person passed a level, or not yet. A pass puts them at the level, dated the " +
    "grading's day, and they or their parents are told, unless it was over a month ago. Give `gradingId` on a grading day; leave " +
    "it out for somebody who missed the day and passes later, in a class. `share` lets the " +
    "person and their parents read the note. The same result twice changes nothing; the other " +
    "result replaces it. Take it back with undoGrade.",
  input: z.object({
    personId: id,
    levelId: id,
    outcome: z.enum(["passed", "not_yet"]),
    gradingId: id.optional(),
    note: z.string().trim().max(NOTE_MAX).optional(),
    on: day.optional().describe("The day it was. Left out: the grading's, or today"),
    share: z.boolean().default(false).describe("The person and their parents can read the note"),
  }),
  output: z.union([
    z.object({
      result: z.enum(["passed", "not_yet"]),
      resultId: z.string(),
      level: levelOut,
    }),
    z.object({
      result: z.literal("already"),
      resultId: z.string().nullable().describe("Null: they had the level without a grading"),
      level: levelOut,
    }),
    z.object({ result: z.enum(["not_found", "no_grading"]) }),
  ]),
  risk: "write",
  permission: COACH,
  async handler(input, ctx) {
    const [every, today] = await Promise.all([setsOf(ctx), todayOf(ctx)]);
    const set = every.find((s) => s.levels.some((l) => l.id === input.levelId));
    const found = set?.levels.find((l) => l.id === input.levelId);
    if (!set || !found) return { result: "not_found" as const };
    const level = { id: found.id, name: found.name };
    const gradingId = input.gradingId ?? (await missed(ctx, input.personId, level.id));
    const grading = gradingId ? await gradingFor(ctx, gradingId, set) : null;
    if (input.gradingId && !grading) return { result: "not_found" as const };
    if (input.outcome === "not_yet" && !grading) return { result: "no_grading" as const };

    const note = input.note || null;
    const said = input.share ? note : null;
    const before = grading
      ? (
          await resultsOf(ctx, "record.list", [
            is("person", input.personId),
            is("grading", grading.id),
          ])
        )[0]
      : undefined;
    if (before) {
      if (before.levelId === level.id && before.passed === (input.outcome === "passed")) {
        if (input.note !== undefined && (before.note !== note || before.said !== said)) {
          await ctx.ops.call("record.update", {
            object: RESULT,
            id: before.id,
            values: { note, said },
          });
        }
        return { result: "already" as const, resultId: before.id, level };
      }
      await takeBackResult(ctx, before);
    }

    const usual = grading && input.gradingId ? dayOf(grading, today) : today;
    // Never a day to come.
    const on = input.on && input.on < today ? input.on : usual;
    let standingId: string | null = null;
    /** The level this call gave, for as long as no result says so. */
    let gave: string | null = null;
    if (input.outcome === "passed") {
      const who = { people: [input.personId], sets: [set.id] };
      const read = async () => ({ ...(await recordsOf(ctx, "record.list", who)), marks: null });
      let records = await read();
      const at = levelOf(set, records, input.personId);
      if (at && at.level.order >= found.order && !grading) {
        return { result: "already" as const, resultId: null, level };
      }
      if (!records.standings.some((s) => s.levelId === level.id)) {
        const given = await reach(ctx, set, level.id, input.personId, {
          since: on,
          how: "grading",
        });
        // Somebody else gave it this moment, and theirs is the record of it.
        if (!given && !grading) return { result: "already" as const, resultId: null, level };
        gave = given;
        records = await read();
      }
      // One somebody else passed them to this moment is this grading's too; one they were moved to
      // another way is not a pass's to take back.
      const held = records.standings.find((s) => s.levelId === level.id);
      standingId = held?.how === "grading" ? held.id : null;
    }
    const resultId = await make(ctx, RESULT, {
      person: input.personId,
      set: set.id,
      level: level.id,
      name: level.name,
      ...(grading ? { grading: grading.id } : {}),
      ...(standingId ? { standing: standingId } : {}),
      on,
      outcome: input.outcome,
      ...(note ? { note } : {}),
      ...(said ? { said } : {}),
      ...byWhom(ctx),
    });
    if (resultId) return { result: input.outcome, resultId, level };
    const [theirs] = await resultsOf(ctx, "record.list", [
      is("person", input.personId),
      ...(grading ? [is("grading", grading.id)] : [is("level", level.id)]),
    ]);
    // Somebody else said not yet, or took it back, this moment: their word stands, so the level this
    // call gave goes back with it.
    if (gave && !(theirs?.passed && theirs.levelId === level.id)) await takeBackLevel(ctx, gave);
    return { result: "already" as const, resultId: theirs?.id ?? null, level };
  },
});

async function gradingFor(ctx: Ctx, gradingId: string, set: LevelSet): Promise<HostRecord | null> {
  const [found] = await all(ctx, "record.list", GRADING, { filter: is("id", gradingId) });
  return found?.values.set === set.id ? found : null;
}

export const undoGrade = defineTool({
  description:
    "Take back a pass or a not yet that was a mistake. The level the pass gave goes back too, and " +
    "if it is done within two minutes nobody is told. The record of it is kept.",
  input: z.object({ resultId: id }),
  output: z.object({ result: z.enum(["undone", "not_found"]) }),
  risk: "write",
  permission: COACH,
  async handler(input, ctx) {
    const [found] = await resultsOf(ctx, "record.list", [is("id", input.resultId)]);
    if (!found) return { result: "not_found" as const };
    await takeBackResult(ctx, found);
    return { result: "undone" as const };
  },
});
