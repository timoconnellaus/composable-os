// A client's training days and where their sessions fall (stage 101).
import { describe, expect, it } from "vitest";
import {
  clientEnd,
  clientSlots,
  clientWeek,
  dayKeys,
  groupName,
  nextStart,
  trainingDays,
} from "../clients.ts";

describe("a client's training days", () => {
  it("reads the record's days in the week's order, once each", () => {
    expect(trainingDays(["thu", "mon", "mon"])).toEqual([1, 4]);
    expect(trainingDays(null)).toEqual([]);
    expect(trainingDays(["someday"])).toEqual([]);
    expect(dayKeys([4, 1])).toEqual(["mon", "thu"]);
  });
});

describe("where a client's sessions fall", () => {
  it("puts each session of a week on the client's next training day", () => {
    // 2026-12-07 is a Monday.
    const slots = clientSlots("2026-12-07", [1, 4], [2, 2]);
    expect(slots.map((s) => [s.week, s.position, s.number, s.date, s.day])).toEqual([
      [1, 0, 1, "2026-12-07", 1],
      [1, 1, 2, "2026-12-10", 4],
      [2, 0, 3, "2026-12-14", 1],
      [2, 1, 4, "2026-12-17", 4],
    ]);
  });

  it("counts week 1 from the Monday of the week it starts in", () => {
    expect(clientSlots("2026-12-09", [6], [1])[0]?.date).toBe("2026-12-12");
  });

  it("gives a session past the client's days no day, dated after the one before", () => {
    const slots = clientSlots("2026-12-07", [1, 4], [3]);
    expect(slots.map((s) => [s.date, s.day])).toEqual([
      ["2026-12-07", 1],
      ["2026-12-10", 4],
      ["2026-12-11", null],
    ]);
    // Never past the week's Sunday.
    expect(clientSlots("2026-12-07", [7], [3]).map((s) => s.date)).toEqual([
      "2026-12-13",
      "2026-12-13",
      "2026-12-13",
    ]);
  });

  it("spreads a client with no set days over the week, numbered in order", () => {
    const slots = clientSlots("2026-12-07", [], [3, 3]);
    expect(slots.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(slots.every((s) => s.day === null)).toBe(true);
    expect(slots.slice(0, 3).map((s) => s.date)).toEqual([
      "2026-12-07",
      "2026-12-09",
      "2026-12-11",
    ]);
  });

  it("ends on the Sunday of its last week", () => {
    expect(clientEnd("2026-12-09", 3)).toBe("2026-12-27");
  });
});

describe("a client's next program", () => {
  it("starts the Monday after the one before ends, never before this week", () => {
    expect(nextStart("2026-12-27", "2026-12-22")).toBe("2026-12-28");
    expect(nextStart("2026-11-01", "2026-12-22")).toBe("2026-12-21");
    expect(nextStart(null, "2026-12-22")).toBe("2026-12-21");
  });

  it("says which week of the program a day is in", () => {
    expect(clientWeek("2026-12-07", 3, "2026-12-22")).toBe(3);
    expect(clientWeek("2026-12-07", 3, "2026-12-28")).toBeNull();
    expect(clientWeek("2026-12-07", 3, "2026-12-06")).toBeNull();
  });
});

describe("a small group's name", () => {
  it("is its people's first names until the coach gives one", () => {
    expect(groupName(["Ari Benson", "Mia Okafor", "Rafael Diaz"])).toBe("Ari, Mia and Rafael");
    expect(groupName(["Nina Kowalski"])).toBe("Nina Kowalski");
  });
});
