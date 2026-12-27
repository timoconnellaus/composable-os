// @vitest-environment happy-dom
// Undo in the program builder, as a coach presses it (findings 11 and 17): the Undo beside words
// takes back what the words say, and Cmd Z after a number is typed takes back the whole change.
import { afterEach, expect, it } from "vitest";
import type { Item, Layout } from "../layout.ts";
import { type BuilderScreen, cardAt, openBuilder } from "./builder-screen.tsx";

const card = (exercise: string, reps: number): Item => ({
  kind: "all",
  label: "A1",
  exercises: [
    {
      exercise,
      sets: [
        { kind: "reps", reps },
        { kind: "reps", reps },
        { kind: "reps", reps },
      ],
    },
  ],
});
const program = (): Layout => ({
  weeks: [
    {
      sessions: [5, 8, 3].map((reps) => ({
        blocks: [{ label: "A", items: [card("ex_squat", reps)] }],
      })),
    },
  ],
});
const reps = (screen: BuilderScreen) =>
  cardAt(screen.layout()).sets.map((s) => (s.kind === "reps" ? s.reps : null));

let screen: BuilderScreen;
afterEach(() => screen.close());
const open = async () => {
  screen = await openBuilder(program(), [{ id: "ex_squat", name: "Back squat", measure: "reps" }]);
};

it("the Undo beside a deleted session goes when something else is changed, and never undoes that", async () => {
  await open();
  await screen.menu("Session 3");
  await screen.press("Delete");
  expect(screen.text()).toContain("deleted");
  const cell = screen.field("Set 1 Reps");
  cell.select();
  await screen.type(cell, "6");
  await screen.tab(screen.field("Set 2 Reps"));
  expect(reps(screen)).toEqual([6, 6, 6]);
  expect(screen.text()).not.toContain("deleted");
});

it("Cmd Z after a number is typed and left takes back the whole change", async () => {
  await open();
  const cell = screen.field("Set 1 Reps");
  cell.select();
  await screen.type(cell, "6");
  await screen.tab(screen.field("Set 2 Reps"));
  expect(reps(screen)).toEqual([6, 6, 6]);
  await screen.key("z", { meta: true });
  expect(reps(screen)).toEqual([5, 5, 5]);
  // And again with Shift, still in the field.
  await screen.key("z", { meta: true, shift: true });
  expect(reps(screen)).toEqual([6, 6, 6]);
});

it("Cmd Z while a number is being typed is the field's own", async () => {
  await open();
  const first = screen.field("Set 1 Reps");
  first.select();
  await screen.type(first, "6");
  const second = screen.field("Set 2 Reps");
  await screen.tab(second);
  await screen.type(second, "7");
  await screen.key("z", { meta: true });
  expect(reps(screen)).toEqual([6, 6, 6]);
});

it("Cmd Z in a name field opened and not typed in is the field's own", async () => {
  await open();
  const cell = screen.field("Set 1 Reps");
  cell.select();
  await screen.type(cell, "6");
  await screen.tab(screen.field("Set 2 Reps"));
  await screen.menu("Session 1");
  await screen.press("Rename");
  await screen.tab(screen.field("Name of session 1"));
  await screen.key("z", { meta: true });
  expect(reps(screen)).toEqual([6, 6, 6]);
});

it("Cmd Z in a field beside the builder, not in it, leaves the program alone", async () => {
  await open();
  const cell = screen.field("Set 1 Reps");
  cell.select();
  await screen.type(cell, "6");
  await screen.tab(screen.field("Set 2 Reps"));
  const beside = document.createElement("input");
  document.body.append(beside);
  await screen.tab(beside);
  await screen.key("z", { meta: true });
  beside.remove();
  expect(reps(screen)).toEqual([6, 6, 6]);
});

it("Cmd Z in a search left with its words in it is the field's own; in an empty Add box it is not", async () => {
  await open();
  const cell = screen.field("Set 1 Reps");
  cell.select();
  await screen.type(cell, "6");
  await screen.tab(screen.field("Set 2 Reps"));
  await screen.press("Add exercise");
  await screen.type(screen.field("Search exercises"), "rom");
  await screen.tab(screen.field("Set 2 Reps"));
  await screen.tab(screen.field("Search exercises"));
  await screen.key("z", { meta: true });
  expect(reps(screen)).toEqual([6, 6, 6]);
  await screen.key("k", { meta: true });
  expect(document.activeElement?.closest("[data-palette]")).toBeTruthy();
  await screen.key("z", { meta: true });
  expect(reps(screen)).toEqual([5, 5, 5]);
});
