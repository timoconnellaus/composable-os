// The pack's tools in the in-memory host, with Bookings and without it. What only the real host
// decides (who reads whose, two presses at once, the Trash) is in
// products/gym/scenarios/belts-and-an-induction.test.ts.
import type { TestHost } from "@composable-os/sdk/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SetUp } from "../client/index.ts";
import { attendedBy, hostOf, run } from "./host.ts";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  // Midday on 25 December 2026 in Sydney.
  vi.setSystemTime(new Date("2026-12-25T01:00:00.000Z"));
});
afterEach(() => {
  vi.useRealTimers();
});

type OneSet = SetUp["sets"][number];
const belts = (more: Record<string, unknown> = {}) => ({
  name: "Juniors",
  kind: "levels",
  style: "belt",
  levels: [
    { name: "White belt", color: "#ffffff" },
    {
      name: "Yellow belt",
      color: "#ffd43b",
      skills: [{ name: "Roll" }, { name: "Fall" }],
      ...more,
    },
    { name: "Orange belt", color: "#ff8a3d" },
  ],
});
async function save(host: TestHost, input: unknown): Promise<OneSet> {
  const answer = await run<{ result: string; set: OneSet }>(host, "save", input);
  expect(answer.result).toBe("saved");
  return answer.set;
}
const level = (set: OneSet, at: number) => set.levels[at] as OneSet["levels"][number];

describe("setting up", () => {
  it("declares nothing the contract refuses", () => {
    expect(hostOf().issues).toEqual([]);
  });

  it("saves in order, and saving again changes nothing it was not asked to", async () => {
    const host = hostOf();
    const set = await save(host, belts({ classesNeeded: 15 }));
    expect(set.levels.map((l) => l.name)).toEqual(["White belt", "Yellow belt", "Orange belt"]);
    const before = host.calls.length;
    const again = await save(host, { ...set, skill: null });
    expect(again).toEqual(set);
    const wrote = host.calls.slice(before).filter((c) => !/list|timezone/.test(c.operation));
    expect(wrote).toEqual([]);
  });

  it("a level left out stays; one named in remove goes, unless someone is at it", async () => {
    const host = hostOf();
    const set = await save(host, belts());
    const kept = await save(host, { ...set, levels: [level(set, 2)] });
    expect(kept.levels.map((l) => l.name)).toEqual(["Orange belt", "White belt", "Yellow belt"]);
    await run(host, "move", { personId: "per_leo", levelId: level(set, 1).id });
    const without = {
      ...set,
      levels: [level(set, 0), level(set, 2)],
      remove: { levels: [level(set, 1).id] },
    };
    expect(await run(host, "save", without)).toEqual({
      result: "in_use",
      level: "Yellow belt",
      people: 1,
    });
    await run(host, "move", { personId: "per_leo", levelId: level(set, 0).id });
    expect((await save(host, without)).levels.map((l) => l.name)).toEqual([
      "White belt",
      "Orange belt",
    ]);
  });

  it("refuses two of one name, and levels with none, with nothing written", async () => {
    const host = hostOf();
    const two = { name: " yellow BELT", color: "#ffffff" };
    expect(await run(host, "save", { ...belts(), levels: [...belts().levels, two] })).toMatchObject(
      { result: "same_name" },
    );
    expect(await run(host, "save", { ...belts(), levels: [] })).toEqual({ result: "empty" });
    expect((await run<SetUp>(host, "sets", {})).sets).toEqual([]);
  });
});

describe("what something else needs", () => {
  it("keeps where people get a skill, and the choices for it", async () => {
    const host = hostOf();
    const made = async (from: object | null) =>
      (await save(host, { name: "Induction", kind: "skill", skill: { name: "Induction", from } }))
        .skill?.from;
    expect(await made({ kind: "class", id: "ct_open" })).toEqual({ kind: "class", id: "ct_open" });
    const oneToOne = { kind: "oneToOne", id: "svc_intro" };
    expect(await made(oneToOne)).toEqual(oneToOne);
    expect(await made(null)).toBeNull();
    expect(await run(host, "sets", {})).toMatchObject({
      oneToOnes: [{ id: "svc_intro", name: "Intro session" }],
    });
  });

  it("stays while a class needs it, and says which, with nothing written", async () => {
    let needed = true;
    const host = hostOf({
      operations: {
        "record.usedBy": () => ({ usedBy: needed ? [{ id: "ct_open", title: "Open mat" }] : [] }),
      },
    });
    const set = await save(host, belts());
    const without = { ...set, name: "Renamed", remove: { levels: [level(set, 2).id] } };
    const named = { result: "needed", by: ["Open mat"] };
    expect(await run(host, "save", { ...without, levels: set.levels.slice(0, 2) })).toMatchObject(
      named,
    );
    expect(await run(host, "remove", { id: set.id })).toMatchObject({ ...named, name: set.name });
    expect((await run<SetUp>(host, "sets", {})).sets[0]).toMatchObject({ name: set.name });
    needed = false;
    expect(await run(host, "remove", { id: set.id })).toEqual({ result: "removed" });
  });
});

describe("a business with no classes", () => {
  it("sets up a licence that runs out, and has nothing that counts classes", async () => {
    const host = hostOf({ withoutBookings: true });
    const set = await save(host, {
      name: "Working at heights",
      kind: "skill",
      // Sent by a caller that does not know: there is nothing here to count, so it is not kept.
      skill: { name: "Working at heights", runsOutAfter: 24, auto: { classes: 3, classTypes: [] } },
    });
    expect((await run<SetUp>(host, "sets", {})).classTypes).toBeNull();
    expect(set.skill?.auto).toBeNull();
    const skillId = set.skill?.id;
    await run(host, "tickSkill", { personId: "per_sam", skillId, on: "2024-12-26" });
    const holds = () => run(host, "holds", { personId: "per_sam", skillId });
    expect(await holds()).toMatchObject({ holds: true, reason: "ok" });
    vi.setSystemTime(new Date("2026-12-26T01:00:00.000Z"));
    expect(await holds()).toMatchObject({ holds: false, reason: "ran_out" });
  });
});

describe("by itself", () => {
  it("moves someone when the last thing is done, and never without a first level", async () => {
    const host = hostOf(attendedBy("per_leo", 15, "2026-11-01"));
    const set = await save(host, belts({ classesNeeded: 15, movedBy: "itself" }));
    const [roll, fall] = level(set, 1).skills;
    const tick = (personId: string, skillId?: string) =>
      run(host, "tickSkill", { personId, skillId });
    await run(host, "move", {
      personId: "per_leo",
      levelId: level(set, 0).id,
      since: "2026-10-01",
    });
    expect(await tick("per_leo", roll?.id)).toMatchObject({ result: "done", moved: false });
    expect(await tick("per_leo", fall?.id)).toMatchObject({ result: "done", moved: true });
    await tick("per_ava", roll?.id);
    expect(await tick("per_ava", fall?.id)).toMatchObject({ result: "done", moved: false });
  });

  it("ticks a skill after its number of classes, each morning too", async () => {
    const { classes, bookings } = attendedBy("per_leo", 3, "2026-12-01", "ct_open");
    const host = hostOf({ classes, bookings });
    const set = await save(host, {
      name: "Open mat",
      kind: "skill",
      skill: { name: "Open mat", auto: { classes: 3, classTypes: ["ct_open"] } },
    });
    const last = bookings.at(-1);
    await host.runAutomation("afterAClass", {
      record: { object: "bookings.booking", id: String(last?.id) },
    });
    expect(await run(host, "holds", { personId: "per_leo", skillId: set.skill?.id })).toMatchObject(
      { holds: true },
    );
  });
});

describe("days", () => {
  it("takes no day to come", async () => {
    const host = hostOf();
    const set = await save(host, belts());
    // It is already the 25th in Sydney, and never the 26th.
    const move = (since: string) =>
      run(host, "move", { personId: "per_leo", levelId: level(set, 0).id, since });
    expect(await move("2026-12-26")).toEqual({ result: "not_yet" });
    expect(await move("2026-12-25")).toMatchObject({ result: "moved" });
    expect(
      await run(host, "tickSkill", {
        personId: "per_leo",
        skillId: level(set, 1).skills[0]?.id,
        on: "2026-12-26",
      }),
    ).toEqual({ result: "not_yet" });
  });
});

type Ticked = { id: string; doneId: string | null };

describe("one person and a set's people", () => {
  it("finds, ticks and takes back, moves and takes back", async () => {
    const host = hostOf();
    const set = await save(host, belts());
    const [white, yellow] = [level(set, 0).id, level(set, 1).id];
    const found = await run<{ people: { id: string; name: string }[] }>(host, "find", {
      query: "leo",
    });
    expect(found.people).toEqual([{ id: "per_leo", name: "Leo Nair", email: null }]);

    await run(host, "move", { personId: "per_leo", levelId: white });
    const moved = await run<{ standingId: string }>(host, "move", {
      personId: "per_leo",
      levelId: yellow,
    });
    const at = async () => {
      const { groups } = await run<{ groups: { level: { id: string }; people: unknown[] }[] }>(
        host,
        "people",
        { setId: set.id },
      );
      return groups.filter((g) => g.people.length).map((g) => g.level.id);
    };
    expect(await at()).toEqual([yellow]);
    expect(await run(host, "undoMove", { standingId: moved.standingId })).toEqual({
      result: "undone",
    });
    expect(await at()).toEqual([white]);

    const skillId = level(set, 1).skills[0]?.id;
    const ticked = await run<{ doneId: string }>(host, "tickSkill", {
      personId: "per_leo",
      skillId,
    });
    const done = async () => {
      const { sets } = await run<{ sets: { next: { skills: Ticked[] } | null }[] }>(
        host,
        "person",
        { personId: "per_leo" },
      );
      return sets[0]?.next?.skills.find((s) => s.id === skillId)?.doneId ?? null;
    };
    expect(await done()).toBe(ticked.doneId);
    expect(await run(host, "untick", { doneId: ticked.doneId })).toEqual({ result: "undone" });
    expect(await done()).toBeNull();
  });

  it("removes a set and puts it back", async () => {
    // What comes back from the Trash is the host's (the gym's scenario has it).
    const restored: unknown[] = [];
    const host = hostOf({
      operations: { "record.restore": (input) => restored.push(input) && { restored: true } },
    });
    const set = await save(host, belts());
    const names = async () =>
      (await run<{ sets: { name: string }[] }>(host, "sets", {})).sets.map((s) => s.name);
    expect(await run(host, "remove", { id: set.id })).toEqual({ result: "removed" });
    expect(await names()).toEqual([]);
    expect(await run(host, "putBack", { id: set.id })).toEqual({ result: "back" });
    expect(restored).toEqual([{ object: "levels.set", id: set.id }]);
  });

  it("moves people whose time is up, each morning", async () => {
    const host = hostOf();
    const set = await save(host, {
      name: "Tickets",
      kind: "levels",
      levels: [
        { name: "Learner", color: "#2f9e44" },
        {
          name: "Licensed",
          color: "#2f9e44",
          movedBy: "itself",
          time: { count: 1, unit: "months" },
        },
      ],
    });
    const [first, next] = [level(set, 0).id, level(set, 1).id];
    await run(host, "move", { personId: "per_leo", levelId: first, since: "2026-11-25" });
    await run(host, "move", { personId: "per_ava", levelId: first, since: "2026-11-26" });
    await host.runAutomation("everyMorning");
    const holds = async (personId: string) =>
      (await run<{ holds: boolean }>(host, "holds", { personId, levelId: next })).holds;
    expect([await holds("per_leo"), await holds("per_ava")]).toEqual([true, false]);
  });
});

describe("the person's own", () => {
  it("shows what the host gives them, theirs and their child's", async () => {
    const today = "2026-12-01";
    // What `my.list` answers a parent: the host leaves out a set that is not shown to parents.
    const theirs: Record<string, { id: string; values: Record<string, unknown> }[]> = {
      "levels.set": [
        { id: "set", values: { name: "Induction", kind: "skill", style: "mark", position: 0 } },
      ],
      "levels.skill": [{ id: "skl", values: { set: "set", name: "Induction", position: 0 } }],
      "levels.done": [
        { id: "don", values: { set: "set", person: "per_leo", skill: "skl", on: today } },
      ],
    };
    const host = hostOf({
      withoutBookings: true,
      operations: {
        "me.family": () => ({
          self: { personId: "per_sam", name: "Sam" },
          dependants: [{ personId: "per_leo", name: "Leo" }],
        }),
        "my.list": (input) => ({ items: theirs[String(input.object)] ?? [], nextCursor: null }),
      },
    });
    const seen = await host.runTool("mine", {}, { caller: { kind: "customer" } });
    // Sam has done nothing, so only Leo is listed.
    expect(seen).toMatchObject({
      people: [{ personId: "per_leo", self: false, sets: [{ skill: { doneId: "don" } }] }],
    });
  });
});

describe("a big business", () => {
  // Three levels each and 12 classes each: 1,800 levels reached and 7,200 marks.
  const people = Array.from({ length: 600 }, (_, i) => ({
    id: `per_${i}`,
    displayName: `Member ${i}`,
  }));
  type Groups = {
    groups: {
      level: { name: string } | null;
      people: { person: { id: string }; next: { classes: unknown; ready: boolean } | null }[];
    }[];
  };

  async function full() {
    const each = attendedBy("per_x", 12, "2026-12-02");
    const host = hostOf({
      people,
      classes: [...each.classes, ...attendedBy("per_x", 5, "2026-10-01").classes],
      bookings: people.flatMap((p) => [
        ...each.bookings.map((b, i) => ({
          ...b,
          id: `${b.id}_${p.id}`,
          person: p.id,
          // Half came from another system, which does not say when they were ticked.
          ...(i % 2 ? { markedAt: `2026-12-${String(i + 2).padStart(2, "0")}T06:30:00.000Z` } : {}),
        })),
        // Before the level they are at: never counted.
        ...attendedBy("per_x", 5, "2026-10-01").bookings.map((b) => ({
          ...b,
          id: `${b.id}_${p.id}`,
          person: p.id,
          markedAt: "2026-10-05T07:00:00.000Z",
        })),
      ]),
    });
    const set = await save(host, belts({ classesNeeded: 5 }));
    const orange = { ...level(set, 2), classesNeeded: 12 };
    await save(host, { ...set, levels: [level(set, 0), level(set, 1), orange] });
    for (const [at, since] of ["2026-09-01", "2026-12-01"].entries()) {
      for (const p of people) {
        await run(host, "move", { personId: p.id, levelId: level(set, at).id, since });
      }
    }
    return { host, set };
  }

  it("counts everyone and every class, in questions the host takes", async () => {
    const { host, set } = await full();
    const before = host.calls.length;
    const { groups } = await run<Groups>(host, "people", { setId: set.id });
    expect(groups.map((g) => [g.level?.name, g.people.length])).toEqual([["Yellow belt", 600]]);
    const counts = groups[0]?.people.map((p) => p.next?.classes);
    expect(new Set(counts?.map((c) => JSON.stringify(c)))).toEqual(
      new Set([JSON.stringify({ attended: 12, needed: 12 })]),
    );
    const asked = host.calls.slice(before).map((c) => JSON.stringify(c.input));
    expect(Math.max(...asked.map((a) => (a.match(/per_\d+/g) ?? []).length))).toBeLessThanOrEqual(
      500,
    );
    // The same as on their own page.
    const own = await run<{ sets: { next: { classes: unknown } }[] }>(host, "person", {
      personId: "per_599",
    });
    expect(own.sets[0]?.next.classes).toEqual({ attended: 12, needed: 12 });
  });

  it("does not remove a level anyone is at, the last of them included", async () => {
    const { host, set } = await full();
    const answer = await run(host, "save", {
      id: set.id,
      name: set.name,
      kind: "levels",
      remove: { levels: [level(set, 1).id] },
    });
    expect(answer).toEqual({ result: "in_use", level: "Yellow belt", people: 600 });
  });

  it("moves everyone whose time is up that morning, and nobody a skill is waiting for", async () => {
    vi.setSystemTime(new Date("2026-12-03T01:00:00.000Z"));
    const host = hostOf({ people });
    const set = await save(host, belts({ movedBy: "itself", time: { count: 1, unit: "weeks" } }));
    const skills = level(set, 1).skills.map((s) => s.id);
    for (const [i, p] of people.entries()) {
      await run(host, "move", { personId: p.id, levelId: level(set, 0).id, since: "2026-12-01" });
      for (const skillId of i < 599 ? skills : []) {
        expect(await run(host, "tickSkill", { personId: p.id, skillId })).toMatchObject({
          moved: false,
        });
      }
    }
    vi.setSystemTime(new Date("2026-12-08T01:00:00.000Z"));
    await host.runAutomation("everyMorning");
    const { groups } = await run<Groups>(host, "people", { setId: set.id });
    expect(groups.map((g) => [g.level?.name, g.people.length])).toEqual([
      ["Yellow belt", 599],
      ["White belt", 1],
    ]);
  });
});

describe("a change that leaves something out", () => {
  it("keeps it: who sees it, the class types, the levels and what they take", async () => {
    const host = hostOf();
    const set = await save(host, {
      ...belts({
        stripes: 2,
        movedBy: "grading",
        classesNeeded: 15,
        classTypes: ["ct_open"],
        time: { count: 3, unit: "weeks" },
        skills: [
          {
            name: "Roll",
            video: "https://example.com/roll",
            runsOutAfter: 12,
            auto: { classes: 3, classTypes: ["ct_open"] },
          },
        ],
      }),
      parentsSee: false,
      classTypes: ["ct_juniors"],
    });
    const renamed = await save(host, { id: set.id, name: "Kids", kind: "levels" });
    expect(renamed).toEqual({ ...set, name: "Kids" });

    const yellow = level(set, 1);
    const bare = {
      id: yellow.id,
      name: "Gold belt",
      color: yellow.color,
      skills: [{ id: yellow.skills[0]?.id, name: "Forward roll" }],
    };
    const levels = [level(set, 0), bare, level(set, 2)];
    const changed = await save(host, { id: set.id, name: "Kids", kind: "levels", levels });
    expect(level(changed, 1)).toEqual({
      ...yellow,
      name: "Gold belt",
      skills: [{ ...yellow.skills[0], name: "Forward roll" }],
    });

    // Said, it changes; emptied, it is emptied.
    const said = await save(host, {
      id: set.id,
      name: "Kids",
      kind: "levels",
      parentsSee: true,
      classTypes: [],
      levels: [level(set, 0), { ...bare, time: null, classesNeeded: null }, level(set, 2)],
    });
    expect(said).toMatchObject({ parentsSee: true, classTypes: [] });
    expect(level(said, 1)).toMatchObject({ time: null, classesNeeded: null, stripes: 2 });
  });

  it("keeps a lone skill, and never leaves a set of levels with none", async () => {
    const host = hostOf();
    const one = await save(host, {
      name: "Induction",
      kind: "skill",
      parentsSee: false,
      skill: { name: "Induction", runsOutAfter: 12 },
    });
    expect(await save(host, { id: one.id, name: "Welcome", kind: "skill" })).toEqual({
      ...one,
      name: "Welcome",
    });
    const set = await save(host, belts());
    const none = { remove: { levels: set.levels.map((l) => l.id) } };
    expect(
      await run(host, "save", { id: set.id, name: set.name, kind: "levels", ...none }),
    ).toEqual({ result: "empty" });
  });
});
