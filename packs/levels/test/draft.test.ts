// What the set-up screen asks to be saved from what was typed (client/draft.ts).
import { describe, expect, it } from "vitest";
import { formFrom, inputOf, newSkill, type SetForm, TEMPLATES } from "../client/index.ts";

const start = (key: string): SetForm => {
  const template = TEMPLATES.find((one) => one.key === key);
  if (!template) throw new Error(key);
  return { ...formFrom(template), name: "Juniors" };
};
const saved = (form: SetForm) => {
  const answer = inputOf(form);
  if ("problem" in answer) throw new Error(answer.problem.message);
  return answer.input;
};
const problem = (form: SetForm) => {
  const answer = inputOf(form);
  return "problem" in answer ? answer.problem : null;
};
const second = (form: SetForm, change: Partial<SetForm["levels"][number]>): SetForm => ({
  ...form,
  levels: form.levels.map((level, i) => (i === 1 ? { ...level, ...change } : level)),
});

describe("what is saved", () => {
  it("each start is ready to save once it has a name", () => {
    for (const { key, levels } of TEMPLATES) {
      expect(problem({ ...start(key), name: " " })?.field).toBe("name");
      expect(saved(start(key)).levels).toHaveLength(levels.length);
    }
  });

  it("counts, time and skills as numbers, and nothing typed as none", () => {
    const form = second(start("belts"), {
      classes: " 15 ",
      time: "3",
      timeUnit: "months",
      skills: [newSkill("Forward roll")],
    });
    expect(saved(form).levels?.[1]).toMatchObject({
      name: "Yellow belt",
      classesNeeded: 15,
      time: { count: 3, unit: "months" },
      skills: [{ name: "Forward roll", video: null, runsOutAfter: null, auto: null }],
    });
    expect(saved(second(start("belts"), { classes: "0" })).levels?.[1]?.classesNeeded).toBeNull();
  });

  it("a first level asks for no classes or time, whatever it held when it was second", () => {
    const form = start("belts");
    const [first, ...rest] = form.levels;
    if (!first) throw new Error("no level");
    expect(
      saved({ ...form, levels: [{ ...first, classes: "9", time: "2" }, ...rest] }).levels?.[0],
    ).toMatchObject({ classesNeeded: null, time: null });
  });

  it("one skill is called what its entry is called", () => {
    expect(saved({ ...start("skill"), name: " Induction " })).toMatchObject({
      name: "Induction",
      kind: "skill",
      levels: [],
      skill: { name: "Induction" },
    });
  });
});

describe("what is put right first", () => {
  it("names the level and the field", () => {
    const form = start("belts");
    const key = form.levels[1]?.key;
    expect(problem(second(form, { classes: "1.5" }))).toMatchObject({
      level: key,
      field: "classes",
    });
    expect(problem(second(form, { time: "-2" }))).toMatchObject({ level: key, field: "time" });
    expect(problem(second(form, { name: "" }))).toMatchObject({ level: key, field: "levelName" });
  });

  it("a video is a web address, never a script", () => {
    for (const video of ["example.com/roll", "javascript:alert(1)"]) {
      const skill = { ...newSkill("Roll"), video };
      expect(problem(second(start("belts"), { skills: [skill] }))).toMatchObject({
        skill: skill.key,
        field: "video",
      });
    }
  });
});
