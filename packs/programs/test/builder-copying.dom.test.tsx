// @vitest-environment happy-dom
// Copying and replacing in the program builder (findings 12 and 13): a replaced exercise leaves
// its sets, rest and notes to the new one, and what a copy goes over is said, with Undo.
import { afterEach, expect, it } from "vitest";
import type { Layout, Prescription, Session } from "../layout.ts";
import { type BuilderScreen, cardAt, openBuilder } from "./builder-screen.tsx";

const written: Prescription = {
  exercise: "ex_squat",
  sets: [1, 2, 3].map(() => ({ kind: "reps", reps: 5, load: 100, rest: 180 })),
  note: "Belt on",
  eachSide: true,
  coachNote: { text: "Watch the knee" },
};
const session = (card: Prescription, more: Partial<Session> = {}): Session => ({
  blocks: [{ label: "A", items: [{ kind: "all", label: "A1", exercises: [card] }] }],
  ...more,
});
const bench: Prescription = { exercise: "ex_bench", sets: [{ kind: "reps", reps: 3 }] };
const bank = () => [
  { id: "ex_squat", name: "Back squat", measure: "reps" },
  { id: "ex_front", name: "Front squat", measure: "reps" },
  { id: "ex_bench", name: "Bench press", measure: "reps" },
  { id: "ex_plank", name: "Plank", measure: "hold" },
];

let screen: BuilderScreen;
afterEach(() => screen.close());
const open = async (layout: Layout, warmups: { id: string; name: string }[] = []) => {
  screen = await openBuilder(layout, bank(), { warmups });
};
const replaceWith = async (name: string) => {
  await screen.press("More for A1");
  await screen.press("Replace exercise");
  await screen.type(screen.field("Search exercises"), name);
  await screen.key("Enter");
};
const twoWeeks = (second: Session): Layout => ({
  weeks: [{ sessions: [session(written)] }, { sessions: [second] }],
});
const copyToWeek2 = async () => {
  await screen.menu("Session 1");
  await screen.press("Copy to another week");
  await screen.press("Week 2");
};

it("a replaced exercise leaves its sets, weights, rest and notes to the new one", async () => {
  await open({ weeks: [{ sessions: [session(written)] }] });
  await replaceWith("Front squat");
  expect(cardAt(screen.layout())).toEqual({ ...written, exercise: "ex_front" });
});

it("one counted another way keeps the number of sets, the weight and the rest", async () => {
  await open({ weeks: [{ sessions: [session({ ...written, rx: "3 x 5 @ 100" })] }] });
  await replaceWith("Plank");
  expect(cardAt(screen.layout())).toEqual({
    ...written,
    exercise: "ex_plank",
    sets: [1, 2, 3].map(() => ({ kind: "hold", seconds: 20, load: 100, rest: 180 })),
  });
});

it("a copy over a session with something in it says so, and its Undo brings that back", async () => {
  await open(twoWeeks(session(bench)));
  await copyToWeek2();
  expect(cardAt(screen.layout(), { week: 1 }).exercise).toBe("ex_squat");
  expect(screen.text()).toContain("Week 2 · Session 1 replaced");
  await screen.press("Undo");
  expect(cardAt(screen.layout(), { week: 1 })).toEqual(bench);
});

it("the same copy again says nothing, so there is no Undo for an earlier change", async () => {
  await open(twoWeeks(session(bench)));
  await copyToWeek2();
  await copyToWeek2();
  expect(screen.text()).not.toContain("replaced");
});

it("a copy into an empty session says nothing was replaced", async () => {
  await open(twoWeeks({ blocks: [] }));
  await copyToWeek2();
  expect(cardAt(screen.layout(), { week: 1 }).exercise).toBe("ex_squat");
  expect(screen.text()).not.toContain("replaced");
});

for (const entry of ["New warm-up", "Hips"])
  it(`${entry} over a written warm-up says so, and its Undo brings that back`, async () => {
    const warmup = { text: "Row 5 minutes" };
    await open({ weeks: [{ sessions: [session(written, { warmup })] }] }, [
      { id: "wup_1", name: "Hips" },
    ]);
    await screen.press("More");
    await screen.press("Warm-up");
    await screen.press(entry);
    expect(screen.layout().weeks[0]?.sessions[0]?.warmup).not.toEqual(warmup);
    expect(screen.text()).toContain("Warm-up replaced");
    await screen.press("Undo");
    expect(screen.layout().weeks[0]?.sessions[0]?.warmup).toEqual(warmup);
  });
