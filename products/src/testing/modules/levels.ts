import { expect } from "vitest";
import type { Customer, ProductHost } from "../index.ts";
import { create, dateOf, first, HOUR, holding, type Journey, ZONE } from "./journey.ts";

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
      level: { name: string; standingId: string } | null;
      next: { name: string; ready: boolean } | null;
      skill: { done: boolean; runsOut: string | null } | null;
    }[];
  }[];
};

type Said = { result: string; reason?: string; message?: string };

/** A session that needs the ticket first, and what it says to somebody before they have it. */
async function needing(host: ProductHost, customer: Customer, skillId: string | undefined) {
  const type = await create(host.admin, "bookings.classtype", {
    name: "Roof access",
    needs: { match: "all", items: [{ of: "levels.skill", id: skillId }] },
  });
  const startsAt = Date.now() + 5 * HOUR;
  const session = await create(host.admin, "bookings.class", {
    classType: type.id,
    startsAt: new Date(startsAt).toISOString(),
    endsAt: new Date(startsAt + HOUR).toISOString(),
    timezone: ZONE,
    places: 6,
  });
  const input = { classId: session.id, personId: customer.personId, paidAtDesk: true };
  return {
    atTheDesk: () => host.staff.call<Said>("x.bookings.bookFor", input),
    themselves: () => customer.call<Said>("x.bookings.book", { classId: session.id }),
  };
}

/** The next level, passed on a day that is an event only the invited can book (stage 175). */
async function passed(
  host: ProductHost,
  customer: Customer,
  given: { setId: string; levelId: string | undefined },
) {
  const staff = holding(host, "staffmember");
  const { personId } = customer;
  const event = await create(host.admin, "ticketing.event", {
    name: "Assessment day",
    timezone: ZONE,
    startsAt: new Date(Date.now() + 5 * HOUR).toISOString(),
  });
  await host.admin.call("record.update", {
    object: "ticketing.event",
    id: event.id,
    values: { status: "on_sale" },
  });
  const { gradingId } = await host.admin.call<{ gradingId: string }>("x.levels.setGrading", {
    eventId: event.id,
    setId: given.setId,
  });
  await staff.call("x.levels.invite", { gradingId, personIds: [personId] });
  const asked = await customer.call<{ invitations: unknown[] }>("x.levels.myGradings");
  expect(asked.invitations).toEqual([expect.objectContaining({ personId, booked: false })]);
  const pass = { personId, levelId: given.levelId, outcome: "passed", gradingId };
  expect(await staff.call<Said>("x.levels.grade", pass)).toMatchObject({ result: "passed" });
  expect(await staff.call<Said>("x.levels.grade", pass)).toMatchObject({ result: "already" });
}

/**
 * The owner sets up three grades and a ticket that lasts a year. Staff give someone the ticket and
 * the first grade, tick what the next takes and move them up; the person sees where they are.
 * A session that needs the ticket is booked by nobody without it, and by them the moment it is
 * ticked (stage 157). They pass the third at a grading and open its certificate (stage 175).
 */
export const levels: Journey = async (host) => {
  const save = async (input: Record<string, unknown>) =>
    (await host.admin.call<{ set: Set }>("x.levels.save", input)).set;
  const grades = await save({
    name: "Grades",
    kind: "levels",
    certificate: true,
    levels: [
      { name: "Grade 1", color: "#ffffff" },
      { name: "Grade 2", color: "#3b6fe0", skills: [{ name: "Works unsupervised" }] },
      { name: "Grade 3", color: "#1f8a4c", movedBy: "grading" },
    ],
  });
  const ticket = await save({
    name: "Working at heights",
    kind: "skill",
    skill: { name: "Working at heights", runsOutAfter: 12 },
  });
  const [one, two, three] = grades.levels;
  const customer = await host.customer("grader");
  const { personId } = customer;
  const coach = holding(host, "staffmember");
  const roof = await needing(host, customer, ticket.skill?.id);
  for (const told of [await roof.atTheDesk(), await roof.themselves()]) {
    expect(told).toMatchObject({ result: "refused", reason: "needs" });
    expect(told.message).toContain("Roof access needs Working at heights first.");
  }
  await coach.call("x.levels.tickSkill", { personId, skillId: ticket.skill?.id });
  expect((await roof.atTheDesk()).result).toBe("booked");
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
  await passed(host, customer, { setId: grades.id, levelId: three?.id });
  const reached = first(await seen(), "their grades").level;
  expect(reached?.name).toBe("Grade 3");
  expect(
    await customer.call("record.certificate", {
      object: "levels.standing",
      id: reached?.standingId,
    }),
  ).toMatchObject({ certificate: { what: "Grade 3", says: "has passed the grading for" } });
};
