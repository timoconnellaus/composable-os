// A library progression's level with more than one exercise, together or as alternatives (issue
// #1434): what the schema takes, what one person and a class are given, what a card keeps when it
// is saved to the library or copied from it, and what counts as done.
import { redactDocument, validateDocument } from "@composable-os/sdk";
import { describe, expect, it } from "vitest";
import {
  copyOfProgression,
  ladderOf,
  ladderWith,
  levelNames,
  levelRx,
  levelSets,
  replacement,
  savedToLibrary,
  tooMany,
  withItemRest,
  withLevelRx,
  withLevelSets,
} from "../client/class-builder.ts";
import { layoutEdits, sessionSets } from "../client/index.ts";
import {
  emptyLog,
  exercisesInPlay,
  logExercisesOf,
  logReducer,
  progressOf,
} from "../client/logging.ts";
import {
  type Item,
  isOneOf,
  LAYOUT_SCHEMA,
  type LadderLevel,
  type Layout,
  ladderLevel,
  PROGRESSION_LEVELS_SCHEMA,
  type Prescription,
  type ProgressionItem,
  prescribedAt,
  progressionEntry,
  resolveProgressions,
  type Session,
  type SetTarget,
} from "../layout.ts";
import { dataOf, layoutOf } from "../program-data.ts";

const reps = (n: number): SetTarget[] => [{ kind: "reps", reps: n }];
const ladder: LadderLevel[] = [
  { exercise: "ex_ring_row" },
  ladderLevel(["ex_band", "ex_negative"], "alternatives"),
  ladderLevel(["ex_pullup", "ex_hollow"], "together"),
];
const item: ProgressionItem = {
  kind: "progression",
  label: "A1",
  progression: "prg_pull",
  from: 1,
  to: 3,
  levels: [
    { level: 1, sets: reps(10) },
    {
      level: 2,
      sets: reps(8),
      rx: "8 slow",
      exercises: [{ exercise: "ex_negative", sets: reps(3), note: "Five seconds down" }],
      notes: [{ text: "Use the box", members: true }],
    },
    { level: 3, sets: reps(5) },
  ],
};
const session = (...items: Item[]): Session => ({ blocks: [{ label: "A", items }] });
const layout = (...items: Item[]): Layout => ({ weeks: [{ sessions: [session(...items)] }] });
const shapes = new Map([["prg_pull", { id: "prg_pull", name: "Pull-up", levels: ladder }]]);
const at = (level: number | null) =>
  resolveProgressions(session(item), shapes, () => level).blocks[0]?.items[0] as Item;

const typed: Extract<Item, { kind: "levels" }> = {
  kind: "levels",
  label: "A1",
  levels: [
    {
      mode: "alternatives",
      level: 1,
      exercises: [
        { exercise: "ex_band", sets: reps(8), rx: "8 slow", eachSide: true },
        { exercise: "ex_negative", sets: reps(3), coachNote: { text: "Watch the elbow" } },
      ],
      notes: [{ text: "Use the box", members: true }],
    },
    {
      mode: "together",
      level: 2,
      exercises: [
        { exercise: "ex_pullup", sets: reps(5) },
        { exercise: "ex_hollow", sets: [{ kind: "time", seconds: 20 }] },
      ],
    },
  ],
};

describe("a progression's levels as stored", () => {
  it("one exercise is stored as it always was", () => {
    expect(ladderLevel(["ex_a"], "together")).toEqual({ exercise: "ex_a" });
  });

  it("holds one to five exercises a level", () => {
    const five = ["ex_1", "ex_2", "ex_3", "ex_4", "ex_5"];
    const of = (level: LadderLevel) =>
      validateDocument(PROGRESSION_LEVELS_SCHEMA, { levels: [{ exercise: "ex_a" }, level] }).ok;
    expect(of({ exercise: "ex_b" })).toBe(true);
    expect(of(ladderLevel(five, "alternatives"))).toBe(true);
    expect(of(ladderLevel([...five, "ex_6"], "alternatives"))).toBe(false);
  });
});

describe("a person's own level", () => {
  it("of one exercise is what it always was", () => {
    expect(at(1)).toMatchObject({ kind: "all", exercises: [{ exercise: "ex_ring_row" }] });
    expect(isOneOf(at(1))).toBe(false);
    expect((at(1) as { progression?: object }).progression).not.toHaveProperty("mode");
  });

  it("has every exercise of it, each with its own sets or the level's", () => {
    expect(at(2)).toMatchObject({
      kind: "all",
      exercises: [
        { exercise: "ex_band", sets: reps(8), rx: "8 slow" },
        { exercise: "ex_negative", sets: reps(3), note: "Five seconds down" },
      ],
      notes: [{ text: "Use the box", members: true }],
      progression: { level: 2, mode: "alternatives" },
    });
    expect(isOneOf(at(2))).toBe(true);
    expect(at(3)).toMatchObject({
      exercises: [
        { exercise: "ex_pullup", sets: reps(5) },
        { exercise: "ex_hollow", sets: reps(5) },
      ],
    });
    expect(isOneOf(at(3))).toBe(false);
  });

  it("read about no one, a class has every level and how it is done", () => {
    const all = resolveProgressions(session(item), shapes, null).blocks[0]?.items[0];
    expect(all?.kind === "levels" && all.levels.map((l) => l.mode)).toEqual([
      "one",
      "alternatives",
      "together",
    ]);
  });

  it("alternatives count once, as the one they did", () => {
    const did = { item: "A1", exercise: "ex_negative", level: null, setNumber: 1 };
    const names = (logged: (typeof did)[]) =>
      sessionSets(session(at(2)), logged).map((s) => s.exercise);
    expect(names([])).toEqual(["ex_band"]);
    expect(names([did])).toEqual(["ex_negative"]);
    expect(sessionSets(session(at(3)), []).map((s) => s.exercise)).toEqual([
      "ex_pullup",
      "ex_hollow",
    ]);
  });

  it("the session is done once one of the alternatives is", () => {
    const start = logReducer(emptyLog(), {
      type: "load",
      exercises: logExercisesOf(session(at(2)), []),
      logged: [],
    });
    expect(exercisesInPlay(start).map((e) => e.exercise)).toEqual(["ex_band"]);
    const ticked = logReducer(start, {
      type: "tick",
      item: "A1",
      exercise: "ex_negative",
      setNumber: 1,
    });
    expect(exercisesInPlay(ticked).map((e) => e.exercise)).toEqual(["ex_negative"]);
    expect(progressOf(ticked)).toMatchObject({ done: 1, planned: 1 });
  });
});

describe("Save to library", () => {
  const [saved] = savedToLibrary(typed, "prg_pull") as [ProgressionItem];
  const written = ladderOf(typed).map((l) => ladderLevel(l.exercises, l.mode ?? "one"));

  it("keeps every exercise of a level, and whether all or one is done", () => {
    expect(ladderOf(typed)).toEqual([
      { exercises: ["ex_band", "ex_negative"], mode: "alternatives" },
      { exercises: ["ex_pullup", "ex_hollow"], mode: "together" },
    ]);
    expect(validateDocument(LAYOUT_SCHEMA, layout(saved))).toMatchObject({ ok: true });
  });

  it("gives back what was typed: sets, words, sides and notes", () => {
    expect(copyOfProgression(saved, written)).toEqual(typed);
  });

  it("numbers the levels as the library does", () => {
    const gaps = { ...typed, levels: typed.levels.map((l) => ({ ...l, level: l.level * 2 })) };
    expect(savedToLibrary(gaps, "prg_pull")).toEqual([saved]);
  });

  it("keeps what everyone does beside the levels, as a card after it", () => {
    const beside: Prescription[] = [{ exercise: "ex_row", sets: reps(12) }];
    expect(savedToLibrary({ ...typed, exercises: beside }, "prg_pull")).toEqual([
      saved,
      { kind: "all", label: "A1", exercises: beside },
    ]);
  });
});

describe("a library progression in a program", () => {
  it("the longest one can be copied for a program", () => {
    const long: LadderLevel[] = Array.from({ length: 12 }, (_, i) => ({
      exercise: `ex_l${i + 1}`,
    }));
    const card: ProgressionItem = {
      kind: "progression",
      label: "A1",
      progression: "prg_pull",
      from: 1,
      to: 12,
      levels: long.map((_, i) => ({ level: i + 1, sets: reps(5) })),
    };
    const copy = copyOfProgression(card, long);
    const layout = {
      weeks: [{ sessions: [{ blocks: [{ label: "A", items: [copy] }] }] }],
    } as Layout;
    expect(copy.kind === "levels" && copy.levels.length).toBe(12);
    expect(tooMany(layout)).toBeNull();
    expect(validateDocument(LAYOUT_SCHEMA, layout).ok).toBe(true);
  });

  it("reads a level's exercises with the words the class TV uses", () => {
    expect(levelNames(["Pull-up", "Hollow hold"], "together")).toBe("Pull-up then Hollow hold");
    expect(levelNames(["Pull-up", "Row", "Chin-up"], "alternatives")).toBe(
      "Pull-up or Row or Chin-up",
    );
    expect(levelNames(["Pull-up"], "one")).toBe("Pull-up");
    expect(levelNames([], undefined)).toBe("");
  });

  it("one level's exercise changed in the library keeps every other", () => {
    const named = ladder.map((l, i) => ({ ...l, label: `L${i + 1}`, moveOn: "3 x 5" }));
    expect(ladderWith(named, 2, "ex_new")).toEqual([
      { exercises: ["ex_ring_row"], label: "L1", moveOn: "3 x 5" },
      { exercises: ["ex_new", "ex_negative"], mode: "alternatives" },
      { exercises: ["ex_pullup", "ex_hollow"], mode: "together", label: "L3", moveOn: "3 x 5" },
    ]);
    expect(ladderWith(ladder, 2, "ex_negative")[1]).toEqual({ exercises: ["ex_negative"] });
  });

  it("the card's rest is every exercise's", () => {
    const rested = withItemRest(item, 60) as ProgressionItem;
    expect(rested.levels[1]?.exercises?.[0]?.sets).toEqual([{ kind: "reps", reps: 3, rest: 60 }]);
  });

  it("replaced by an exercise, it leaves no level's things on it", () => {
    const first = { ...item, levels: item.levels.slice(1) };
    const next = replacement(first, {
      kind: "all",
      label: "A1",
      exercises: [{ exercise: "ex_new", sets: reps(8) }],
    });
    expect(next).toEqual({
      kind: "all",
      label: "A1",
      exercises: [{ exercise: "ex_new", sets: reps(8), rx: "8 slow" }],
    });
  });

  it("programGet's data saves back as it was, typed levels and named", () => {
    const bank = ["ex_ring_row", "ex_band", "ex_negative", "ex_pullup", "ex_hollow"].map((id) => ({
      id,
      name: id,
    }));
    const was = layout(item, { ...typed, label: "A2" });
    const data = dataOf({ title: "Pull", kind: "class" as never }, was);
    const back = layoutOf(data, bank as never, [{ id: "prg_pull", name: "Pull-up" }]);
    expect(back.problems).toEqual([]);
    expect(back.layout).toEqual(was);
  });
});

describe("a level changed in a builder", () => {
  const place = { week: 0, session: 0, block: 0, item: 0 };

  it("typed levels are numbered up to twelve, and no further", () => {
    let l = layout({
      kind: "levels",
      label: "A1",
      levels: [{ mode: "one", level: 1, exercise: { exercise: "ex_band", sets: reps(8) } }],
    });
    for (let i = 0; i < 12; i += 1) l = layoutEdits.addLevel(l, place, "ex_band");
    const made = l.weeks[0]?.sessions?.[0]?.blocks[0]?.items[0];
    expect(made?.kind === "levels" && made.levels.map((x) => x.level)).toEqual(
      Array.from({ length: 12 }, (_, i) => i + 1),
    );
    expect(validateDocument(LAYOUT_SCHEMA, l).ok).toBe(true);
  });

  it("shows and changes the first exercise's own sets and target, and leaves the others", () => {
    const own: ProgressionItem = {
      ...item,
      levels: [{ level: 2, sets: reps(8), exercises: [{ exercise: "ex_band", sets: reps(3) }] }],
    };
    expect(levelSets(own, 2, "ex_band")).toEqual(reps(3));
    const next = withLevelRx(withLevelSets(own, 2, reps(12), "ex_band"), 2, "12 slow", "ex_band");
    expect(levelRx(next, 2, "ex_band")).toBe("12 slow");
    const entry = progressionEntry(next as ProgressionItem, 2);
    expect(prescribedAt(entry, "ex_band")).toEqual({
      exercise: "ex_band",
      sets: reps(12),
      rx: "12 slow",
    });
    expect(prescribedAt(entry, "ex_negative")).toEqual({
      exercise: "ex_negative",
      sets: reps(8),
    });
    const typedOver = layoutEdits.setSets(
      layout(own),
      { ...place, level: 0, exercise: 0 },
      reps(6),
    );
    const after = typedOver.weeks[0]?.sessions?.[0]?.blocks[0]?.items[0] as ProgressionItem;
    expect(prescribedAt(progressionEntry(after, 2), "ex_band").sets).toEqual(reps(6));
    expect(after.levels[0]?.sets).toEqual(reps(8));
  });

  it("a copy has every level the card covers, those with no sets of their own too", () => {
    const some: ProgressionItem = { ...item, levels: item.levels.filter((l) => l.level !== 2) };
    const copy = copyOfProgression({ ...some, to: 2 }, ladder);
    expect(copy.kind === "levels" && copy.levels.map((l) => l.level)).toEqual([1, 2]);
  });

  it("given sets of its own, a level keeps the sides and notes it had from the one below", () => {
    const below: ProgressionItem = {
      ...item,
      levels: [
        {
          level: 1,
          sets: reps(10),
          rx: "10 easy",
          eachSide: true,
          notes: [{ text: "Use the box", members: true }],
        },
      ],
    };
    const l = layoutEdits.addProgressionLevel(layout(below), place, 2);
    const made = l.weeks[0]?.sessions?.[0]?.blocks[0]?.items[0] as ProgressionItem;
    expect(made.levels[1]).toEqual({
      level: 2,
      sets: reps(10),
      eachSide: true,
      notes: [{ text: "Use the box", members: true }],
    });
  });
});

it("a member is never given what a coach wrote for coaches on a level", () => {
  const secret = { text: "Coaches only", members: false };
  const plan = layout({
    ...item,
    levels: [
      {
        level: 2,
        sets: reps(8),
        coachNote: { text: secret.text },
        notes: [secret, { text: "Use the box", members: true }],
        exercises: [{ exercise: "ex_negative", sets: reps(3), coachNote: { text: secret.text } }],
      },
    ],
  });
  expect(validateDocument(LAYOUT_SCHEMA, plan).ok).toBe(true);
  const seen = JSON.stringify(redactDocument(LAYOUT_SCHEMA, plan));
  expect(seen).toContain("Use the box");
  expect(seen).not.toContain("Coaches only");
});
