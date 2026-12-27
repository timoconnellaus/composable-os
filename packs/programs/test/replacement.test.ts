// What Replace exercise keeps of the card it goes over (finding 12).
import { expect, it } from "vitest";
import { replacement } from "../client/class-builder.ts";
import type { Item, SetTarget } from "../layout.ts";

const fives: SetTarget[] = [1, 2].map(() => ({ kind: "reps", reps: 5, percent: 80, rest: 120 }));
const eights: SetTarget[] = [1, 2, 3].map(() => ({ kind: "reps", reps: 8 }));
const card = (exercise: string, sets: SetTarget[]): Item => ({
  kind: "all",
  label: "A1",
  exercises: [{ exercise, sets }],
});

it("keeps what is done beside the exercise on the same card, and the card's notes", () => {
  const old: Item = {
    kind: "all",
    label: "A1",
    exercises: [
      { exercise: "ex_a", sets: fives, rx: "2 x 5 @ 80%" },
      { exercise: "ex_b", sets: eights },
    ],
    notes: [{ text: "No rest between" }],
  };
  expect(replacement(old, card("ex_c", eights))).toEqual({
    ...old,
    exercises: [
      { exercise: "ex_c", sets: fives, rx: "2 x 5 @ 80%" },
      { exercise: "ex_b", sets: eights },
    ],
  });
});

it("a progression in an exercise's place asks for its sets at every level", () => {
  const next: Item = {
    kind: "progression",
    label: "",
    progression: "prg_1",
    from: 1,
    to: 2,
    levels: [1, 2].map((level) => ({ level, sets: eights })),
  };
  expect(replacement(card("ex_a", fives), next)).toEqual({
    ...next,
    levels: [1, 2].map((level) => ({ level, sets: fives })),
  });
  // And back: the first level's.
  const back = replacement({ ...next, levels: [{ level: 1, sets: fives }] }, card("ex_a", eights));
  expect(back).toEqual(card("ex_a", fives));
});

it("a card with nothing on it takes the new one as it is", () => {
  const empty: Item = { kind: "all", label: "A1", exercises: [] };
  expect(replacement(empty, card("ex_a", eights))).toEqual(card("ex_a", eights));
  expect(replacement(card("ex_b", []), card("ex_a", eights))).toEqual(card("ex_a", eights));
});
