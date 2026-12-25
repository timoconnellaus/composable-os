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
