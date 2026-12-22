// "Next session every class" (ADR 1680), as pure functions: a program's sessions are one list, and
// each class slot of each week takes the next, by the calendar.
import { describe, expect, it } from "vitest";
import type { Layout } from "../layout.ts";
import {
  classSessionCounts,
  type SeriesShape,
  turnNumbers,
  turnNumbersOf,
  turnNumbersText,
  weeksInTurn,
} from "../timetable.ts";

const session = (name: string) => ({ name, blocks: [] });
const layout = (...names: string[]): Layout => ({ weeks: [{ sessions: names.map(session) }] });
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const names = (l: Layout, slots: number | number[]) =>
  weeksInTurn(l, typeof slots === "number" ? upTo(slots) : slots).map((w) =>
    w.sessions.map((s) => s.name),
  );

const weekly = (id: string, weekday: string, sessionNumber: number | null): SeriesShape => ({
  id,
  title: null,
  classType: "rec_type",
  weekdays: [weekday],
  time: "06:00",
  firstDate: null,
  lastDate: null,
  state: "active",
  sessionNumber,
});

describe("sessions run in turn", () => {
  it("deals four sessions over three classes a week, and ends on the last", () => {
    expect(names(layout("Press", "Balance", "Pull", "Play"), 3)).toEqual([
      ["Press", "Balance", "Pull"],
      ["Play", "Press", "Balance"],
      ["Pull", "Play", "Press"],
      ["Balance", "Pull", "Play"],
    ]);
  });

  it("runs the fewest weeks that end on the list's last session", () => {
    expect(names(layout("A", "B", "C", "D"), 2)).toEqual([
      ["A", "B"],
      ["C", "D"],
    ]);
    expect(names(layout("A", "B"), 3)).toEqual([
      ["A", "B", "A"],
      ["B", "A", "B"],
    ]);
    expect(names(layout("A", "B", "C"), 3)).toEqual([["A", "B", "C"]]);
    expect(names(layout(), 3)).toEqual([]);
  });

  it("takes the sessions of every written week as one list; a repeating week adds none", () => {
    const l: Layout = {
      weeks: [
        { sessions: [session("A"), session("B")] },
        { repeat: true, sessions: [] },
        { sessions: [session("C")] },
      ],
    };
    expect(names(l, 2)).toEqual([
      ["A", "B"],
      ["C", "A"],
      ["B", "C"],
    ]);
  });

  it("counts a week's slots from the numbers the live weekly classes name", () => {
    const series = [
      weekly("s1", "tue", 1),
      weekly("s2", "tue", 1),
      weekly("s3", "thu", 2),
      weekly("s4", "sat", 3),
      { ...weekly("s5", "sun", 4), state: "ended" },
    ];
    expect(turnNumbers(series)).toEqual([1, 2, 3]);
    expect(turnNumbers([weekly("s1", "mon", null)])).toEqual([1]);
    expect(turnNumbers([])).toEqual([1]);
    expect(turnNumbersOf(turnNumbersText([1, 3]))).toEqual([1, 3]);
    expect(turnNumbersOf("")).toBeNull();
    expect(turnNumbersOf(null)).toBeNull();
  });

  it("a number no class names is not a slot: no session is dealt where no class runs", () => {
    // Classes name 1 and 3 (2 ended): two slots, and number 2 holds the session before it.
    const series = [
      weekly("s1", "tue", 1),
      { ...weekly("s2", "thu", 2), state: "ended" },
      weekly("s3", "sat", 3),
    ];
    expect(turnNumbers(series)).toEqual([1, 3]);
    expect(names(layout("A", "B", "C"), [1, 3])).toEqual([
      ["A", "A", "B"],
      ["C", "C", "A"],
      ["B", "B", "C"],
    ]);
    // What the classes run, week by week, is the list in order with none missed.
    const run = names(layout("A", "B", "C"), [1, 3]).flatMap((w) => [w[0], w[2]]);
    expect(run).toEqual(["A", "B", "C", "A", "B", "C"]);
  });

  it("goes by the calendar: every class of a slot runs that slot's session of the week", () => {
    const series = [weekly("s1", "tue", 1), weekly("s2", "thu", 2), weekly("s3", "sat", 3)];
    const counts = classSessionCounts(
      {
        startDate: "2027-01-04",
        endDate: "2027-01-31",
        layout: layout("Press", "Balance", "Pull", "Play"),
        inTurn: true,
      },
      series,
      "2027-01-04",
    );
    // Four weeks of three classes, each a session of its own.
    expect(counts).toHaveLength(12);
    expect(counts.every((c) => c.classes === 1)).toBe(true);
  });
});
