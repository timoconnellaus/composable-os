// What a level takes and what counts, over plain records (rules.ts).
import { describe, expect, it } from "vitest";
import {
  holdsLevel,
  holdsSkill,
  type Level,
  type LevelSet,
  levelOf,
  monthsAfter,
  nextOf,
  type Records,
  type Skill,
  timeAfter,
} from "../rules.ts";

const level = (id: string, order: number, more: Partial<Level> = {}): Level => ({
  id,
  setId: "s",
  name: id,
  color: "#ffffff",
  stripes: 0,
  order,
  classesNeeded: null,
  classTypes: [],
  timeCount: null,
  timeUnit: "months",
  movedBy: "coach",
  ...more,
});
const skill = (id: string, levelId: string | null, more: Partial<Skill> = {}): Skill => ({
  id,
  setId: "s",
  levelId,
  name: id,
  video: null,
  order: 0,
  runsOutAfter: null,
  autoClasses: null,
  autoTypes: [],
  autoOneToOne: false,
  from: null,
  ...more,
});
const setOf = (levels: Level[], skills: Skill[] = [], more: Partial<LevelSet> = {}): LevelSet => ({
  id: "s",
  name: "Juniors",
  kind: "levels",
  style: "belt",
  order: 0,
  parentsSee: true,
  inviteWhen: "staff",
  certificate: false,
  classTypes: [],
  levels,
  skills,
  ...more,
});
const at = (levelId: string, since = "2026-01-01") => ({
  id: `st_${levelId}`,
  personId: "leo",
  levelId,
  since,
});
const records = (more: Partial<Records> = {}): Records => ({
  standings: [],
  done: [],
  marks: null,
  ...more,
});
const marks = (n: number, day: string, classType: string | null = "a") =>
  Array.from({ length: n }, () => ({ personId: "leo", day, classType }));

describe("days", () => {
  it("a month on is the same day, or the last of a shorter month", () => {
    expect(monthsAfter("2026-01-31", 1)).toBe("2026-02-28");
    expect(monthsAfter("2027-12-25", 2)).toBe("2028-02-25");
    expect(monthsAfter("2024-02-29", 12)).toBe("2025-02-28");
    expect(timeAfter("2026-12-25", 2, "weeks")).toBe("2027-01-08");
  });
});

describe("what is left for the next level", () => {
  const white = level("white", 0);
  const yellow = level("yellow", 1, { classesNeeded: 15, timeCount: 3 });
  const set = setOf([white, yellow], [skill("roll", "yellow"), skill("fall", "yellow")]);
  const tick = (id: string, runsOut: string | null = null) => ({
    id: `d_${id}`,
    personId: "leo",
    skillId: id,
    on: "2026-02-01",
    runsOut,
  });

  it("is ready only when the classes, the time and every skill are done", () => {
    const all = records({
      standings: [at("white")],
      done: [tick("roll"), tick("fall")],
      marks: marks(15, "2026-02-01"),
    });
    expect(nextOf(set, all, "leo", "2026-04-01")).toMatchObject({ id: "yellow", ready: true });
    expect(nextOf(set, all, "leo", "2026-03-31")?.ready).toBe(false);
    expect(
      nextOf(set, { ...all, marks: marks(14, "2026-02-01") }, "leo", "2026-04-01"),
    ).toMatchObject({ classes: { attended: 14, needed: 15 }, ready: false });
    expect(nextOf(set, { ...all, done: [tick("roll")] }, "leo", "2026-04-01")?.ready).toBe(false);
  });

  it("never says ready when the classes were not read", () => {
    const next = nextOf(
      set,
      records({ standings: [at("white")], done: [tick("roll"), tick("fall")] }),
      "leo",
      "2026-04-01",
    );
    expect(next).toMatchObject({ classes: { attended: 0, needed: 15 }, ready: false });
  });

  it("counts only classes after the day they reached the level, of the types asked", () => {
    const typed = setOf([white, level("yellow", 1, { classesNeeded: 5, classTypes: ["a"] })]);
    const counted = (given: Records["marks"]) =>
      nextOf(typed, records({ standings: [at("white")], marks: given }), "leo", "2026-04-01")
        ?.classes?.attended;
    expect(counted(marks(3, "2026-01-01"))).toBe(0);
    expect(counted(marks(3, "2026-01-02"))).toBe(3);
    expect(counted(marks(3, "2026-01-02", "b"))).toBe(0);
    expect(counted(marks(3, "2026-01-02", null))).toBe(0);
    // A level that names no types counts the set's.
    const wide = { ...setOf([white, level("yellow", 1, { classesNeeded: 5 })]), classTypes: ["b"] };
    expect(
      nextOf(
        wide,
        records({
          standings: [at("white")],
          marks: [...marks(2, "2026-01-02", "b"), ...marks(3, "2026-01-02")],
        }),
        "leo",
        "2026-04-01",
      )?.classes?.attended,
    ).toBe(2);
  });

  it("asks someone with no level for the first level's skills alone, and nothing at the top", () => {
    const first = setOf([level("one", 0, { classesNeeded: 5, timeCount: 1 })], [skill("k", "one")]);
    expect(nextOf(first, records(), "leo", "2026-04-01")).toMatchObject({
      id: "one",
      classes: null,
      time: null,
      ready: false,
    });
    expect(nextOf(set, records({ standings: [at("yellow")] }), "leo", "2026-04-01")).toBeNull();
  });
});

describe("a level that asks for nothing", () => {
  it("is a person's to give: nobody is ready for it, and nobody moves to it by itself", () => {
    const set = setOf([level("white", 0), level("yellow", 1, { movedBy: "itself" })]);
    for (const standings of [[], [at("white")]]) {
      expect(nextOf(set, records({ standings }), "leo", "2026-04-01")?.ready).toBe(false);
    }
  });
});

describe("the question another pack asks", () => {
  const set = setOf([level("white", 0), level("yellow", 1), level("orange", 2)]);
  const holds = (levelId: string | null, wanted: { levelId: string; noHigherThanId?: string }) =>
    holdsLevel(set, records({ standings: levelId ? [at(levelId)] : [] }), "leo", wanted);

  it("this level or higher, and no higher than another", () => {
    expect(holds(null, { levelId: "white" })).toMatchObject({ holds: false, reason: "no_level" });
    expect(holds("white", { levelId: "yellow" })).toMatchObject({ holds: false, reason: "below" });
    expect(holds("orange", { levelId: "yellow" }).holds).toBe(true);
    expect(holds("orange", { levelId: "white", noHigherThanId: "yellow" })).toMatchObject({
      holds: false,
      reason: "above",
    });
    expect(holds("yellow", { levelId: "yellow", noHigherThanId: "yellow" }).holds).toBe(true);
  });

  it("a level that is not there is held by nobody", () => {
    expect(holds("orange", { levelId: "gone" }).holds).toBe(false);
    expect(holds("white", { levelId: "white", noHigherThanId: "gone" }).holds).toBe(false);
  });

  it("the highest level someone holds is the one they are at", () => {
    const both = records({ standings: [at("yellow"), at("white")] });
    expect(levelOf(set, both, "leo")?.level.id).toBe("yellow");
    expect(levelOf(set, both, "ava")).toBeNull();
  });

  it("a skill stops counting on the day it runs out", () => {
    const belay = skill("belay", null, { runsOutAfter: 12 });
    const done = records({
      done: [
        { id: "d", personId: "leo", skillId: "belay", on: "2026-01-10", runsOut: "2027-01-10" },
      ],
    });
    expect(holdsSkill(belay, done, "leo", "2027-01-09")).toEqual({ holds: true, reason: "ok" });
    expect(holdsSkill(belay, done, "leo", "2027-01-10")).toEqual({
      holds: false,
      reason: "ran_out",
    });
    expect(holdsSkill(belay, done, "ava", "2026-02-01").reason).toBe("not_done");
  });
});
