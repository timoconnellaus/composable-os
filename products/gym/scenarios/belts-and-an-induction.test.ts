// Belts and an induction at a gym (stage 147, "Done when"): the owner sets up six belts with
// skills, and an induction on its own. A child comes to fifteen classes and a coach ticks four
// skills; the coach and the parent are both told the child is ready. The coach moves them up. A
// skill that lasts twelve months stops counting on the day it runs out, another family sees none
// of it, and a belt the owner keeps from parents is not shown to one.
import { beforeAll, describe, expect, it } from "vitest";
import {
  type Actor,
  type Customer,
  type ProductHost,
  productHost,
} from "../../src/testing/index.ts";

const DAY = 86_400_000;
const HOUR = 3_600_000;
const ZONE = "Australia/Sydney";
const COLORS = ["#ffffff", "#ffd43b", "#ff8a3d", "#2fa35a", "#3b6fe0", "#16181d"];
const BELTS = ["White", "Yellow", "Orange", "Green", "Blue", "Black"].map((c) => `${c} belt`);
const SKILLS = [
  "Forward roll, both sides",
  "Front stance",
  "Three-step combination",
  "Names five techniques",
];

interface Skill {
  id: string;
  name: string;
  done: boolean;
}
interface SetUp {
  id: string;
  name: string;
  levels: { id: string; name: string; skills: Skill[] }[];
  skill: Skill | null;
}
interface InSet {
  setId: string;
  set: string;
  level: { id: string; name: string; since: string } | null;
  next: {
    name: string;
    ready: boolean;
    classes: { attended: number; needed: number } | null;
    skills: Skill[];
  } | null;
  skill: { done: boolean; runsOut: string | null } | null;
}

/** The gym's date `days` from today. */
const date = (days: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date(Date.now() + days * DAY));
/** The same date a year before `day`. */
const yearBefore = (day: string) => `${Number(day.slice(0, 4)) - 1}${day.slice(4)}`;

let gym: ProductHost;
let coach: Actor;
let parent: Customer;
let stranger: Customer;
let child: string;
let belts: SetUp;
let induction: SetUp;
let classType: string;
let lastClass: string;

const level = (at: number) => {
  const one = belts.levels[at];
  if (!one) throw new Error(`No belt ${at}`);
  return one;
};
const theirs = async (who: Customer) =>
  (await who.call<{ people: { personId: string; sets: InSet[] }[] }>("x.levels.mine")).people;
const seenByCoach = async (personId = child) =>
  (await coach.call<{ sets: InSet[] }>("x.levels.person", { personId })).sets.find(
    (set) => set.setId === belts.id,
  );

/** A class `days` from today, with the child booked and, once it has been, marked as there. */
async function attend(days: number): Promise<string> {
  const startsAt = new Date(Date.now() + days * DAY);
  const at = { at: new Date(startsAt.getTime() - HOUR / 2) };
  const klass = await gym.admin.call<{ id: string }>(
    "record.create",
    {
      object: "bookings.class",
      values: {
        classType,
        startsAt: startsAt.toISOString(),
        endsAt: new Date(startsAt.getTime() + HOUR).toISOString(),
        timezone: ZONE,
        places: 12,
      },
    },
    at,
  );
  const { bookingId } = await gym.staff.call<{ bookingId: string }>(
    "x.bookings.bookFor",
    { classId: klass.id, personId: child, paidAtDesk: true },
    at,
  );
  await coach.call("x.bookings.markAttended", { bookingId }, { at: startsAt });
  return klass.id;
}

beforeAll(async () => {
  gym = await productHost("gym");
  const role = gym.roles.staffmember;
  if (!role) throw new Error("the gym has a coach role");
  coach = role;
  parent = await gym.customer("parent");
  stranger = await gym.customer("stranger");
  const make = async (givenName: string, guardianId: string) => {
    const { id } = await gym.admin.call<{ id: string }>("person.create", { givenName });
    await gym.admin.call("person.link.add", { guardianId, dependantId: id });
    return id;
  };
  child = await make("Leo", parent.personId);
  await make("Ava", stranger.personId);
  classType = (
    await gym.admin.call<{ id: string }>("record.create", {
      object: "bookings.classtype",
      values: { name: "Juniors" },
    })
  ).id;
}, 600_000);

describe("belts and an induction", () => {
  it("lets the owner set up six belts with skills, and an induction on its own", async () => {
    belts = (
      await gym.admin.call<{ set: SetUp }>("x.levels.save", {
        name: "Juniors",
        kind: "levels",
        style: "belt",
        classTypes: [classType],
        levels: BELTS.map((name, at) => ({
          name,
          color: COLORS[at],
          ...(at ? { classesNeeded: 15, skills: SKILLS.map((skill) => ({ name: skill })) } : {}),
        })),
      })
    ).set;
    expect(belts.levels.map((l) => l.name)).toEqual(BELTS);
    expect(level(2).skills.map((s) => s.name)).toEqual(SKILLS);
    induction = (
      await gym.admin.call<{ set: SetUp }>("x.levels.save", {
        name: "Induction",
        kind: "skill",
        skill: { name: "Induction", runsOutAfter: 12 },
      })
    ).set;
    const { sets } = await coach.call<{ sets: SetUp[] }>("x.levels.sets");
    expect(sets).toEqual([belts, induction]);
  });

  it("does not let a coach change what a belt takes", async () => {
    const save = { id: belts.id, name: "Mine", kind: "levels", levels: [level(0)] };
    expect(await coach.refused("x.levels.save", save)).toMatchObject({ code: "forbidden" });
    expect(await parent.refused("x.levels.sets")).toBeTruthy();
  });

  it("counts the classes since the belt, and says ready to the coach and the parent alike", async () => {
    await coach.call("x.levels.move", { personId: child, levelId: level(1).id, since: date(-40) });
    // Before the belt, so not counted.
    await attend(-45);
    for (let days = 16; days > 2; days -= 1) await attend(-days);
    for (const skill of level(2).skills) {
      await coach.call("x.levels.tickSkill", { personId: child, skillId: skill.id });
    }
    expect((await seenByCoach())?.next).toMatchObject({
      ready: false,
      classes: { attended: 14, needed: 15 },
    });
    lastClass = await attend(-1);
    const ready = { ready: true, name: "Orange belt", classes: { attended: 15, needed: 15 } };
    expect((await seenByCoach())?.next).toMatchObject(ready);
    const [leo] = await theirs(parent);
    expect(leo?.personId).toBe(child);
    expect(leo?.sets[0]).toMatchObject({ level: { name: "Yellow belt" }, next: ready });
    // And on the class's own list by level.
    const { sets } = await coach.call<{
      sets: { groups: { level: { name: string }; people: unknown[] }[] }[];
    }>("x.levels.classLevels", { classId: lastClass });
    expect(sets[0]?.groups).toEqual([
      expect.objectContaining({
        level: expect.objectContaining({ name: "Yellow belt" }),
        people: [
          expect.objectContaining({
            next: expect.objectContaining({ ready: true, skillsDone: 4, skillsNeeded: 4 }),
          }),
        ],
      }),
    ]);
    // Sixteen classes made, booked and ticked one after another: 12 to 15 seconds, more on a busy
    // machine.
  }, 60_000);

  it("shows another family none of it", async () => {
    expect(await theirs(stranger)).toEqual([]);
    const list = (object: string) =>
      stranger.call<{ items: unknown[] }>("my.list", { object }).then((r) => r.items);
    expect(await list("levels.standing")).toEqual([]);
    expect(await list("levels.done")).toEqual([]);
    expect(await stranger.refused("x.levels.person", { personId: child })).toBeTruthy();
  });

  it("moves the child up once however many press, and takes a mistake back", async () => {
    const up = { personId: child, levelId: level(2).id, from: level(1).id };
    const answers = await Promise.all([
      coach.call<{ result: string; standingId?: string }>("x.levels.move", up),
      gym.staff.call<{ result: string; standingId?: string }>("x.levels.move", up),
    ]);
    expect(answers.map((a) => a.result).sort()).toEqual(["moved", "moved_already"]);
    expect((await seenByCoach())?.level).toMatchObject({ name: "Orange belt" });
    // Classes for the next belt start again.
    expect((await seenByCoach())?.next?.classes).toEqual({ attended: 0, needed: 15 });
    const standingId = answers.find((a) => a.result === "moved")?.standingId;
    await coach.call("x.levels.undoMove", { standingId });
    expect((await seenByCoach())?.level).toMatchObject({ name: "Yellow belt", since: date(-40) });
    // Pressed twice, it is still undone once.
    expect(await coach.call("x.levels.undoMove", { standingId })).toEqual({ result: "undone" });
    expect((await seenByCoach())?.level).toMatchObject({ name: "Yellow belt", since: date(-40) });
  });

  it("answers whether they have a belt or higher, and no higher than another", async () => {
    const holds = async (input: Record<string, unknown>) =>
      coach.call("x.levels.holds", { personId: child, ...input });
    expect(await holds({ levelId: level(0).id })).toMatchObject({ holds: true, reason: "ok" });
    expect(await holds({ levelId: level(2).id })).toMatchObject({ holds: false, reason: "below" });
    expect(await holds({ levelId: level(0).id, noHigherThanId: level(0).id })).toMatchObject({
      holds: false,
      reason: "above",
    });
    expect(await holds({ skillId: induction.skill?.id })).toMatchObject({
      holds: false,
      reason: "not_done",
    });
  });

  it("stops counting an induction on the day it runs out", async () => {
    const skillId = induction.skill?.id;
    const holds = () => coach.call("x.levels.holds", { personId: child, skillId });
    const tick = (on: string) =>
      coach.call<{ result: string; doneId: string }>("x.levels.tickSkill", {
        personId: child,
        skillId,
        on,
      });
    // Done a year ago tomorrow: today is its last day.
    const last = await tick(yearBefore(date(1)));
    expect(await holds()).toMatchObject({ holds: true });
    await coach.call("x.levels.untick", { doneId: last.doneId });
    // Done a year ago today: it stopped this morning.
    expect(await tick(yearBefore(date(0)))).toMatchObject({ result: "done" });
    expect(await holds()).toMatchObject({ holds: false, reason: "ran_out" });
    expect((await theirs(parent))[0]?.sets[1]?.skill).toMatchObject({
      done: false,
      runsOut: date(0),
    });
    // Done again, it counts, and the old one is kept.
    expect(await tick(date(0))).toMatchObject({ result: "done" });
    expect(await holds()).toMatchObject({ holds: true });
    const { items } = await gym.admin.call<{ items: { values: { state: string } }[] }>(
      "record.list",
      { object: "levels.done", filter: { field: "skill", op: "eq", value: skillId } },
    );
    expect(items.map((d) => d.values.state).sort()).toEqual(["done", "replaced", "undone"]);
  });

  it("keeps from a parent what the owner keeps from parents, and not from the member", async () => {
    const setTo = (parentsSee: boolean) =>
      gym.admin.call("x.levels.save", {
        id: belts.id,
        name: "Juniors",
        kind: "levels",
        style: "belt",
        classTypes: [classType],
        parentsSee,
        levels: belts.levels,
      });
    await coach.call("x.levels.move", { personId: parent.personId, levelId: level(0).id });
    await setTo(false);
    const seen = await theirs(parent);
    expect(seen.map((p) => [p.personId, p.sets.map((s) => s.set)])).toEqual([
      [parent.personId, ["Juniors"]],
      [child, ["Induction"]],
    ]);
    // Not through the records either.
    const { items } = await parent.call<{ items: { values: { person: unknown } }[] }>("my.list", {
      object: "levels.standing",
    });
    expect(items).toHaveLength(1);
    await setTo(true);
    expect((await theirs(parent)).map((p) => p.sets.length)).toEqual([1, 2]);
  });

  it("refuses to remove a belt someone is at, and keeps what was reached when a set goes", async () => {
    const without = {
      id: belts.id,
      name: "Juniors",
      kind: "levels",
      levels: belts.levels.filter((l) => l.id !== level(1).id),
      remove: { levels: [level(1).id] },
    };
    expect(await gym.admin.call("x.levels.save", without)).toEqual({
      result: "in_use",
      level: "Yellow belt",
      people: 1,
    });
    await gym.admin.call("x.levels.remove", { id: belts.id });
    expect((await theirs(parent)).flatMap((p) => p.sets.map((s) => s.set))).toEqual(["Induction"]);
    await gym.admin.call("x.levels.putBack", { id: belts.id });
    expect((await seenByCoach())?.level).toMatchObject({ name: "Yellow belt" });
  });

  it("moves someone up by itself after the classes a level takes", async () => {
    const swim = (
      await gym.admin.call<{ set: SetUp }>("x.levels.save", {
        name: "Swim",
        kind: "levels",
        levels: [
          { name: "Level 1", color: "#bfe3f7" },
          { name: "Level 2", color: "#8fcdf0", movedBy: "itself", classesNeeded: 1 },
        ],
      })
    ).set;
    await coach.call("x.levels.move", {
      personId: child,
      levelId: swim.levels[0]?.id,
      since: date(-1),
    });
    await attend(0);
    const at = async () =>
      (await coach.call<{ sets: InSet[] }>("x.levels.person", { personId: child })).sets.find(
        (set) => set.setId === swim.id,
      );
    // The class counts at once; the move follows it (an automation, run by the host after).
    expect((await at())?.next).toMatchObject({ ready: true });
    const skill = await gym.admin.call<{ set: SetUp }>("x.levels.save", {
      id: swim.id,
      name: "Swim",
      kind: "levels",
      levels: [
        swim.levels[0],
        { ...swim.levels[1], classesNeeded: null, skills: [{ name: "Floats" }] },
      ],
    });
    const answer = await coach.call("x.levels.tickSkill", {
      personId: child,
      skillId: skill.set.levels[1]?.skills[0]?.id,
    });
    expect(answer).toMatchObject({ result: "done", moved: true });
    expect((await at())?.level).toMatchObject({ name: "Level 2" });
  });
});
