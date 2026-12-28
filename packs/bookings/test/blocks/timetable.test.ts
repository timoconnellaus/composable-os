// A class on the timetable of the gym's site: what its row and its own page offer to press, from
// the host's answers (stages 144, 153 and 154).
import { describe, expect, it } from "vitest";
import { busyDay } from "../../../../apps/screens/previews/data/bookings.ts";
import {
  classRow,
  openedClass,
  type TimetableHandlers,
  type TimetableState,
} from "../../blocks/bookings-timetable/timetable.tsx";

const data: TimetableState = {
  bookings: [],
  payable: new Set(),
  canPay: false,
  preview: null,
  busy: false,
};
const none = () => undefined;
const on: TimetableHandlers = {
  open: none,
  book: none,
  pay: none,
  cancel: none,
  confirmCancel: none,
  keep: none,
  see: none,
  answer: none,
  leave: none,
  tellMe: none,
  ask: none,
  takeBack: none,
};
const klass = busyDay.find((one) => one.title === "Kids Gymnastics");
if (!klass) throw new Error("the made-up gym changed");
const open = { ...klass, running: false };
const labels = (actions: { label: string }[]) => actions.map((action) => action.label);

describe("a class on the timetable", () => {
  it("says its ages, and is booked from its row or its page", () => {
    const row = classRow({ ...open, ages: "Ages 6 to 12" }, data, on);
    expect(row.line).toContain("Ages 6 to 12");
    expect(labels(row.actions)).toEqual(["Book"]);
    const page = openedClass({ ...open, ages: "Ages 6 to 12" }, data, {}, on);
    expect(page.facts).toContainEqual({ label: "Ages", value: "Ages 6 to 12" });
    expect(labels(page.actions)).toEqual(["Book"]);
  });

  it("not open to book yet says when, and offers nothing to press, full or not", () => {
    const opensAt = new Date(Date.now() + 2 * 86_400_000).toISOString();
    for (const places of [klass.places, { ...klass.places, status: "sold_out" as const }]) {
      const later = { ...open, opensAt, places };
      const row = classRow(later, data, on);
      expect(row.line).toContain("Booking opens");
      expect(row.actions).toEqual([]);
      const page = openedClass(later, data, {}, on);
      expect(page.line).toMatch(/^Booking opens .+\.$/);
      expect(page.actions).toEqual([]);
    }
  });

  it("one people just turn up to says so, and has nothing to press", () => {
    const nobodyBooks = { ...open, turnUp: true };
    const row = classRow(nobodyBooks, data, on);
    expect(row.line).toContain("Just turn up");
    expect(row.line).not.toContain("left");
    expect(row.actions).toEqual([]);
    const page = openedClass(nobodyBooks, data, {}, on);
    expect(page.facts).toContainEqual({ label: "Booking", value: "Just turn up" });
    expect(page.facts.map((fact) => fact.label)).not.toContain("Places left");
    expect(page.line).toBe("No booking needed. Just turn up, and we tick you in.");
    expect(page.actions).toEqual([]);
  });

  it("somebody without what it needs is told what, and where to get it", () => {
    const needs = {
      words: "Needs Barbell Basics",
      met: false,
      message: "Barbell Strength needs Barbell Basics first.",
      from: [{ object: "bookings.classtype", id: "ct_basics", title: "Barbell Basics" }],
    };
    const row = classRow({ ...open, needs }, data, on);
    expect(labels(row.actions)).not.toContain("Book");
    const page = openedClass({ ...open, needs }, data, {}, on);
    expect(page.facts).toContainEqual({ label: "Needs", value: "Barbell Basics" });
    // With it, a tick, and it is booked as any other.
    const has = { ...open, needs: { ...needs, met: true, message: null, from: [] } };
    expect(labels(classRow(has, data, on).actions)).toEqual(["Book"]);
    expect(openedClass(has, data, {}, on).facts).toContainEqual({
      label: "Needs",
      value: "Barbell Basics \u2713",
    });
  });

  it("a class whose places are asked for is asked for, once", () => {
    const row = (asked: (typeof klass)["asked"]) =>
      labels(classRow({ ...open, askFirst: true, asked }, data, on).actions);
    expect(row(null)).toEqual(["Ask"]);
    expect(row({ id: "ask_1", state: "asked" })).not.toContain("Ask");
    expect(row({ id: "ask_1", state: "no" })).toEqual([]);
  });
});
