// What Replace exercise keeps of the card it goes over (finding 12).
import { validateDocument } from "@composable-os/sdk";
import { expect, it } from "vitest";
import { replacement } from "../client/class-builder.ts";
import { newSet } from "../client/index.ts";
import { type Item, LAYOUT_SCHEMA, type SetTarget } from "../layout.ts";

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

const one = (item: Item) => (item.kind === "all" ? item.exercises[0] : undefined);
const sets = (old: SetTarget[], next: SetTarget[]) =>
  one(replacement(card("ex_a", old), card("ex_b", next)))?.sets;

it("a distance takes no % of best, which the host would refuse", () => {
  const kept = sets(fives, [{ kind: "distance", metres: 30 }]) ?? [];
  expect(kept).toEqual(fives.map(() => ({ kind: "distance", metres: 30, rest: 120 })));
  const layout = (list: SetTarget[]) => ({
    weeks: [{ sessions: [{ blocks: [{ label: "A", items: [card("ex_b", list)] }] }] }],
  });
  expect(validateDocument(LAYOUT_SCHEMA, layout(kept))).toMatchObject({ ok: true });
});

it("a time typed on a hold, and as long as they can, stay for another hold", () => {
  const hold: SetTarget[] = [{ kind: "hold", seconds: 20 }];
  for (const old of [
    { kind: "time", seconds: 45 },
    { kind: "max", of: "time" },
  ] as SetTarget[])
    expect(sets([old], hold)).toEqual([old]);
});

it("a distance stays for another exercise counted in distance", () => {
  const carry: SetTarget[] = [{ kind: "distance", metres: 30 }];
  expect(sets(carry, [newSet("distance")])).toEqual(carry);
});

it("a target hidden on purpose stays hidden", () => {
  const old: Item = {
    kind: "all",
    label: "A1",
    exercises: [{ exercise: "ex_a", sets: fives, rx: "" }],
  };
  expect(one(replacement(old, card("ex_b", eights)))?.rx).toBe("");
});

it("the coach's own note goes on the card where a progression takes the place", () => {
  const old: Item = {
    kind: "all",
    label: "A1",
    exercises: [{ exercise: "ex_a", sets: fives, coachNote: { text: "Watch the knee" } }],
  };
  const next: Item = {
    kind: "progression",
    label: "",
    progression: "prg_1",
    from: 1,
    to: 1,
    levels: [{ level: 1, sets: eights }],
  };
  expect(replacement(old, next).notes).toEqual([{ text: "Watch the knee" }]);
});

it("what everyone does beside a card's levels stays", () => {
  const beside = { exercise: "ex_c", sets: eights };
  const old: Item = {
    kind: "levels",
    label: "A1",
    exercises: [beside],
    levels: [{ level: 1, mode: "one", exercise: { exercise: "ex_a", sets: fives } }],
  };
  const out = replacement(old, card("ex_b", eights));
  expect(out.kind === "all" && out.exercises).toEqual([{ exercise: "ex_b", sets: fives }, beside]);
});
