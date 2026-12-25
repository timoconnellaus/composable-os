import { expect } from "vitest";
import { dateOf, first, holding, type Journey } from "./journey.ts";

type Set = {
  id: string;
  levels: { id: string; name: string; skills: { id: string }[] }[];
  skill: { id: string } | null;
};
type Mine = {
  people: {
    self: boolean;
    sets: {
      set: string;
      level: { name: string } | null;
      next: { name: string; ready: boolean } | null;
      skill: { done: boolean; runsOut: string | null } | null;
    }[];
  }[];
};

/**
 * The owner sets up two grades and a ticket that lasts a year. Staff give someone the ticket and
 * the first grade, tick what the next takes and move them up; the person sees where they are.
 */
export const levels: Journey = async (host) => {
  const save = async (input: Record<string, unknown>) =>
    (await host.admin.call<{ set: Set }>("x.levels.save", input)).set;
  const grades = await save({
    name: "Grades",
    kind: "levels",
    levels: [
      { name: "Grade 1", color: "#ffffff" },
      { name: "Grade 2", color: "#3b6fe0", skills: [{ name: "Works unsupervised" }] },
    ],
  });
  const ticket = await save({
    name: "Working at heights",
    kind: "skill",
    skill: { name: "Working at heights", runsOutAfter: 12 },
  });
  const [one, two] = grades.levels;
  const customer = await host.customer("grader");
  const { personId } = customer;
  const coach = holding(host, "staffmember");
  await coach.call("x.levels.tickSkill", { personId, skillId: ticket.skill?.id });
  await coach.call("x.levels.move", { personId, levelId: one?.id, from: null });
  const task = first(two?.skills, "the second grade's skill");
  await coach.call("x.levels.tickSkill", { personId, skillId: task.id });

  const seen = async () => {
    const { people } = await customer.call<Mine>("x.levels.mine");
    return people.find((p) => p.self)?.sets ?? [];
  };
  const year = Number(dateOf(new Date()).slice(0, 4)) + 1;
  expect(await seen()).toEqual([
    expect.objectContaining({
      set: "Grades",
      level: expect.objectContaining({ name: "Grade 1" }),
      next: expect.objectContaining({ name: "Grade 2", ready: true }),
    }),
    expect.objectContaining({
      set: "Working at heights",
      skill: expect.objectContaining({
        done: true,
        runsOut: expect.stringContaining(String(year)),
      }),
    }),
  ]);
  await coach.call("x.levels.move", { personId, levelId: two?.id, from: one?.id });
  expect(first(await seen(), "their grades").level?.name).toBe("Grade 2");
  expect(
    await host.staff.call("x.levels.holds", { personId, skillId: ticket.skill?.id }),
  ).toMatchObject({ holds: true, reason: "ok" });
};
