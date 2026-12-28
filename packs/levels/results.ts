// What a grading's result reads as (stage 175). Apart from the tools, so each can read it.
import { all, type Ctx, type HostRecord, is, RESULT, text } from "./read.ts";
import type { Day } from "./rules.ts";

/** A result as it stands. */
export interface Result {
  id: string;
  personId: string;
  setId: string;
  levelId: string;
  level: string;
  gradingId: string | null;
  standingId: string | null;
  on: Day;
  passed: boolean;
  /** Staff's own note; null for a customer's read. */
  note: string | null;
  /** The note the person and their parents read. */
  said: string | null;
  by: string | null;
}

export const resultOf = (record: HostRecord): Result => {
  const v = record.values;
  return {
    id: record.id,
    personId: text(v.person) ?? "",
    setId: text(v.set) ?? "",
    levelId: text(v.level) ?? "",
    level: text(v.name) ?? "",
    gradingId: text(v.grading),
    standingId: text(v.standing),
    on: text(v.on) ?? "",
    passed: v.outcome === "passed",
    note: text(v.note),
    said: text(v.said),
    by: text(v.byName),
  };
};

/** Live results, newest first. */
export async function resultsOf(
  ctx: Ctx,
  op: "record.list" | "my.list",
  where: unknown[],
): Promise<Result[]> {
  const found = await all(ctx, op, RESULT, {
    filter: { and: [...where, is("state", "given")] },
  });
  return found.map(resultOf).sort((a, b) => b.on.localeCompare(a.on));
}
