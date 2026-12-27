// The class program builder's logic (stage 93 step 21, ADR 1300): pure functions the screens call
// over a working copy. Each leaves what it was given unchanged and returns a layout the schema holds.
import { validateDocument } from "@composable-os/sdk";
import { describe, expect, it } from "vitest";
import {
  addBlock,
  addSession,
  addWeek,
  blockFacts,
  cardSummary,
  classDays,
  columnsToOffer,
  copyOfProgression,
  fillDown,
  ladderOf,
  lastUsedSets,
  levelRx,
  levelSets,
  makeWeekDifferent,
  moveBlock,
  moveCard,
  moveSession,
  newClassLayout,
  nextRuns,
  pickerKey,
  publishChanges,
  pushEdit,
  readAmount,
  redo,
  redoLabel,
  removeWeek,
  reorderInPhase,
  repeatWeekAgain,
  rxAfter,
  savedToLibrary,
  sessionPlace,
  setPhaseLength,
  undo,
  undoLabel,
  undoStack,
  weekTiles,
  withItemRest,
  withLevelExercise,
  withLevelRx,
  withLevelSets,
} from "../client/class-builder.ts";
import {
  type Item,
  LAYOUT_SCHEMA,
  type Layout,
  type ProgressionItem,
  type Session,
  type SetTarget,
} from "../layout.ts";

const card = (
  label: string,
  exercise: string,
  sets: SetTarget[] = [{ kind: "reps", reps: 8 }],
) => ({
  kind: "all" as const,
  label,
  exercises: [{ exercise, sets }],
});

const session = (): Session => ({
  name: "Press",
  blocks: [
    { label: "A", items: [card("A1", "ex_pike"), card("A2", "ex_row")] },
    { label: "B", items: [card("B1", "ex_hollow")] },
  ],
});

/** Base, three weeks: week 1 written, weeks 2 and 3 repeating it. */
const based = (): Layout => {
  let l: Layout = { ...newClassLayout("ph_base"), weeks: [{ sessions: [session()] }] };
  l = setPhaseLength(l, 0, 3);
  return l;
};

const labels = (s: Session) => s.blocks.map((b) => [b.label, b.items.map((i) => i.label)]);

describe("weeks and phases", () => {
  it("a new program is one week in the first phase, with session 1 and nothing in it", () => {
    const l = newClassLayout("ph_base");
    expect(l).toEqual({
      weeks: [{ sessions: [{ blocks: [] }] }],
      phases: [{ phase: "ph_base", from: 1, to: 1 }],
    });
    expect(validateDocument(LAYOUT_SCHEMA, l)).toMatchObject({ ok: true });
  });

  it("a phase made longer repeats its first week, and shorter loses weeks from its end", () => {
    const l = based();
    expect(l.phases).toEqual([{ phase: "ph_base", from: 1, to: 3 }]);
    expect(l.weeks.map((w) => Boolean(w.repeat))).toEqual([false, true, true]);
    expect(weekTiles(l).map((t) => [t.first, t.repeat, t.source])).toEqual([
      [true, false, 0],
      [false, true, 0],
      [false, true, 0],
    ]);
    expect(validateDocument(LAYOUT_SCHEMA, l)).toMatchObject({ ok: true });
    const shorter = setPhaseLength(l, 0, 1);
    expect(shorter.weeks).toHaveLength(1);
    expect(shorter.phases).toEqual([{ phase: "ph_base", from: 1, to: 1 }]);
  });

  it("a week added after the last phase repeats it; with a phase, starts a run of its own", () => {
    const l = addWeek(based());
    expect(l.phases).toEqual([{ phase: "ph_base", from: 1, to: 4 }]);
    const built = addWeek(l, "ph_build");
    expect(built.phases).toEqual([
      { phase: "ph_base", from: 1, to: 4 },
      { phase: "ph_build", from: 5, to: 5 },
    ]);
    expect(built.weeks[4]?.repeat).toBeUndefined();
    expect(built.weeks[4]?.sessions.map((s) => s.name)).toEqual(["Press"]);
  });

  it("a repeating week made different is its own copy, and can repeat again", () => {
    const l = based();
    const different = makeWeekDifferent(l, 1);
    expect(different.weeks[1]?.repeat).toBeUndefined();
    expect(different.weeks[1]?.sessions).toEqual(l.weeks[0]?.sessions);
    expect(weekTiles(different)[1]).toMatchObject({ different: true, source: 1 });
    expect(repeatWeekAgain(different, 1).weeks[1]).toEqual({ repeat: true, sessions: [] });
    // The phase's first week cannot repeat.
    expect(repeatWeekAgain(different, 0)).toEqual(different);
    // What was given is unchanged.
    expect(l.weeks[1]?.repeat).toBe(true);
  });

  it("taking out a phase's first week hands its sessions to the next", () => {
    const l = removeWeek(based(), 0);
    expect(l.weeks).toHaveLength(2);
    expect(l.weeks[0]?.repeat).toBeUndefined();
    expect(l.weeks[0]?.sessions[0]?.name).toBe("Press");
    expect(l.phases).toEqual([{ phase: "ph_base", from: 1, to: 2 }]);
  });
});

describe("sessions, numbered in every week", () => {
  it("are added and moved in every written week, never in a repeating one", () => {
    const l = makeWeekDifferent(based(), 2);
    const added = addSession(l, " Pull ");
    expect(added.weeks.map((w) => w.sessions.map((s) => s.name ?? null))).toEqual([
      ["Press", "Pull"],
      [],
      ["Press", "Pull"],
    ]);
    const moved = moveSession(added, 1, 0);
    expect(moved.weeks[0]?.sessions.map((s) => s.name)).toEqual(["Pull", "Press"]);
    expect(moved.weeks[2]?.sessions.map((s) => s.name)).toEqual(["Pull", "Press"]);
  });
});

describe("reordering blocks and cards", () => {
  it("letters renumber when a block moves", () => {
    const s = moveBlock(session(), 1, 0);
    expect(labels(s)).toEqual([
      ["A", ["A1"]],
      ["B", ["B1", "B2"]],
    ]);
    expect(s.blocks[0]?.items[0]).toMatchObject({ exercises: [{ exercise: "ex_hollow" }] });
  });

  it("a card dropped below every block is a block of its own; a block left empty goes", () => {
    const s = moveCard(session(), { block: 0, item: 0 }, "new");
    expect(labels(s)).toEqual([
      ["A", ["A1"]],
      ["B", ["B1"]],
      ["C", ["C1"]],
    ]);
    const emptied = moveCard(s, { block: 1, item: 0 }, { block: 0, item: 0 });
    expect(labels(emptied)).toEqual([
      ["A", ["A1", "A2"]],
      ["B", ["B1"]],
    ]);
    expect(emptied.blocks[0]?.items[0]).toMatchObject({ exercises: [{ exercise: "ex_hollow" }] });
  });

  it("a reorder in one week applies to every week of its phase that had the same cards", () => {
    // Week 2 made different but the same cards; week 3 made different with a card changed out.
    let l = makeWeekDifferent(makeWeekDifferent(based(), 1), 2);
    const w3 = l.weeks[2]?.sessions[0]?.blocks[1];
    if (!w3) throw new Error("week 3 B");
    w3.items[0] = card("B1", "ex_lsit");
    l = reorderInPhase(l, { week: 1, session: 0 }, (s) => moveBlock(s, 1, 0));
    const first = (w: number) => {
      const item = l.weeks[w]?.sessions[0]?.blocks[0]?.items[0];
      return item?.kind === "all" ? item.exercises[0]?.exercise : null;
    };
    expect([first(0), first(1), first(2)]).toEqual(["ex_hollow", "ex_hollow", "ex_pike"]);
  });
});

describe("blocks and cards", () => {
  it("a block of a kind starts with its settings and reads them in its header", () => {
    const s = addBlock(session(), "everyMinute");
    expect(s.blocks[2]).toMatchObject({ label: "C", format: { kind: "everyMinute", minutes: 10 } });
    expect(blockFacts(s.blocks[2] as Session["blocks"][number])).toBe("EMOM 10");
    expect(blockFacts({ format: { kind: "rounds", rounds: 3, rest: 90 } })).toBe(
      "3 rounds · 1:30 rest",
    );
  });

  it("reads what is typed in the counted column", () => {
    expect(readAmount("reps", "8–12")).toEqual({ kind: "reps", reps: 8, repsMax: 12 });
    expect(readAmount("reps", "8-12")).toEqual({ kind: "reps", reps: 8, repsMax: 12 });
    expect(readAmount("reps", "max")).toEqual({ kind: "max", of: "reps" });
    expect(readAmount("time", "0:20")).toEqual({ kind: "time", seconds: 20 });
    expect(readAmount("distance", "30 m")).toEqual({ kind: "distance", metres: 30 });
    expect(readAmount("distance", "max")).toBeNull();
    expect(readAmount("reps", "12-8")).toBeNull();
  });

  it("fills a change to set 1 down to the sets that matched it, not one made different", () => {
    const sets: SetTarget[] = [
      { kind: "reps", reps: 8 },
      { kind: "reps", reps: 8 },
      { kind: "reps", reps: 6 },
    ];
    expect(fillDown(sets, 0, { reps: 10 })).toEqual([
      { kind: "reps", reps: 10 },
      { kind: "reps", reps: 10 },
      { kind: "reps", reps: 6 },
    ]);
    expect(fillDown(sets, 1, { reps: 10 })[0]).toEqual({ kind: "reps", reps: 8 });
    expect(sets[0]).toEqual({ kind: "reps", reps: 8 });
  });

  it("summarises a card as the mockups draw it", () => {
    const reps = (reps: number, more: Partial<SetTarget> = {}) =>
      ({ kind: "reps", reps, ...more }) as SetTarget;
    expect(cardSummary({ exercise: "e", sets: [reps(8), reps(8), reps(8), reps(8)] }).text).toBe(
      "4 × 8",
    );
    expect(cardSummary({ exercise: "e", sets: [reps(5), reps(4), reps(3), reps(2)] }).text).toBe(
      "5 · 4 · 3 · 2",
    );
    expect(
      cardSummary({ exercise: "e", sets: [reps(5, { percent: 70 }), reps(3, { percent: 78 })] })
        .text,
    ).toBe("5 @ 70% · 3 @ 78%");
    expect(cardSummary({ exercise: "e", sets: Array(3).fill(reps(5, { percent: 75 })) }).text).toBe(
      "3 × 5 75%",
    );
    expect(cardSummary({ exercise: "e", sets: Array(4).fill(reps(15, { rpe: 8 })) }).text).toBe(
      "4 × 15 RPE 8",
    );
    expect(
      cardSummary({ exercise: "e", eachSide: true, sets: Array(3).fill(reps(8, { rest: 120 })) }),
    ).toEqual({ text: "3 × 8 each side", rest: "2:00" });
    expect(cardSummary({ exercise: "e", sets: [reps(6, { tempo: "3000" })] }).text).toBe(
      "6 3 s down",
    );
    // In a rounds block, the one amount done every round.
    expect(cardSummary({ exercise: "e", sets: [reps(10)] }, true).text).toBe("10");
  });

  it("shows a card in a rounds block as one amount a round, or its rounds' when they differ", () => {
    const reps = (reps: number) => ({ kind: "reps", reps }) as SetTarget;
    // A set a round, the same every round: the one amount.
    expect(cardSummary({ exercise: "e", sets: [reps(8), reps(8), reps(8)] }, true).text).toBe("8");
    expect(cardSummary({ exercise: "e", sets: [reps(8), reps(8), reps(8)] }).text).toBe("3 × 8");
    expect(
      cardSummary({ exercise: "e", byRound: true, sets: [reps(5), reps(4), reps(3)] }, true).text,
    ).toBe("5 · 4 · 3");
  });

  it("shows a person's kilograms: the same for every set after the count, else set by set (stage 101)", () => {
    const set = (load: number) => ({ kind: "reps", reps: 5, load }) as SetTarget;
    const same = { exercise: "e", sets: [set(67.5), set(67.5), set(67.5), set(67.5)] };
    expect(cardSummary(same).text).toBe("4 × 5 @ 67.5 kg");
    expect(cardSummary(same, true).text).toBe("5 @ 67.5 kg");
    const climbing = { exercise: "e", sets: [set(40), set(42.5), set(45)] };
    expect(cardSummary(climbing).text).toBe("5 @ 40 kg · 5 @ 42.5 kg · 5 @ 45 kg");
    // A class program has no load to show (ADR 1300).
    const plain = { kind: "reps", reps: 5 } as SetTarget;
    expect(cardSummary({ exercise: "e", sets: [plain, plain] }).text).not.toMatch(/kg/);
  });

  it("offers the weight column only where sets carry kilograms (stage 101)", () => {
    const sets = [
      { kind: "reps", reps: 5 },
      { kind: "reps", reps: 5 },
    ] as SetTarget[];
    expect(columnsToOffer(sets, []).map((c) => c.key)).toEqual(["percent", "rpe", "tempo"]);
    expect(columnsToOffer(sets, [], true).map((c) => c.key)).toEqual([
      "load",
      "percent",
      "rpe",
      "tempo",
    ]);
    expect(columnsToOffer(sets, ["load"], true).map((c) => c.key)).not.toContain("load");
  });
});

describe("undo and Publish's list", () => {
  it("undoes and redoes with the change's words", () => {
    let stack = undoStack(1);
    expect(undoLabel(stack)).toBeNull();
    stack = pushEdit(stack, 2, "Compression lift 8 → 10");
    stack = pushEdit(stack, 2, "nothing changed");
    expect(stack.past).toHaveLength(1);
    expect(undoLabel(stack)).toBe("Undo Compression lift 8 → 10");
    stack = undo(stack);
    expect(stack.present).toBe(1);
    expect(redoLabel(stack)).toBe("Redo Compression lift 8 → 10");
    stack = redo(stack);
    expect(stack.present).toBe(2);
    // A new change after an undo drops what could be redone.
    stack = pushEdit(undo(stack), 3, "three");
    expect(redoLabel(stack)).toBeNull();
  });

  it("lists what changed since the published version", () => {
    const published = based();
    let working = makeWeekDifferent(published, 1);
    const b1 = working.weeks[1]?.sessions[0]?.blocks[1]?.items[0];
    if (b1?.kind !== "all") throw new Error("B1");
    b1.exercises[0] = { exercise: "ex_hollow", sets: [{ kind: "reps", reps: 10 }] };
    working = addSession(working, "Pull");
    const names: Record<string, string> = { ex_hollow: "Hollow hold" };
    const list = publishChanges(published, working, (id) => names[id] ?? id);
    expect(list.map((c) => [c.where, c.what])).toEqual([
      ["Every week", "Session 2 added"],
      ["Week 2", "Made different from its phase's first week"],
      ["Week 2 · Session 1 · B1", "Hollow hold 8 → 10"],
    ]);
    // A class's sessions are called by the days it runs.
    const days = ["Monday", "Wednesday"];
    const byDay = publishChanges(
      published,
      working,
      (id) => names[id] ?? id,
      undefined,
      (i) => days[i] ?? "",
    );
    expect(byDay.map((c) => [c.where, c.what])).toEqual([
      ["Every week", "Wednesday added"],
      ["Week 2", "Made different from its phase's first week"],
      ["Week 2 · Monday · B1", "Hollow hold 8 → 10"],
    ]);
    expect(publishChanges(published, published, (id) => id)).toEqual([]);
  });
});

describe("a new card's sets (decision 54)", () => {
  it("takes the sets the exercise was last given, from the last written week back", () => {
    const layout: Layout = {
      weeks: [
        { sessions: [{ blocks: [{ label: "A", items: [card("A1", "ex_a")] }] }] },
        {
          sessions: [
            {
              blocks: [
                {
                  label: "A",
                  items: [
                    card("A1", "ex_a", [
                      { kind: "reps", reps: 5 },
                      { kind: "reps", reps: 3 },
                    ]),
                  ],
                },
              ],
            },
          ],
        },
        { repeat: true, sessions: [] },
      ],
      phases: [{ phase: "base", from: 2, to: 3 }],
    };
    expect(lastUsedSets(layout, "ex_a")).toEqual([
      { kind: "reps", reps: 5 },
      { kind: "reps", reps: 3 },
    ]);
    expect(lastUsedSets(layout, "ex_b")).toBeNull();
  });

  it("looks in the gym's other programs when this one does not use it, the first given first", () => {
    const one = (sets: SetTarget[]): Layout => ({
      weeks: [{ sessions: [{ blocks: [{ label: "A", items: [card("A1", "ex_b", sets)] }] }] }],
    });
    const here: Layout = { weeks: [{ sessions: [{ blocks: [] }] }] };
    const recent = one([{ kind: "time", seconds: 30 }]);
    const older = one([{ kind: "reps", reps: 12 }]);
    expect(lastUsedSets(here, "ex_b", [recent, older])).toEqual([{ kind: "time", seconds: 30 }]);
    expect(lastUsedSets(here, "ex_c", [recent, older])).toBeNull();
  });
});

describe("a progression's levels (decision 51)", () => {
  const library: ProgressionItem = {
    kind: "progression",
    label: "B1",
    progression: "prg_lsit",
    from: 1,
    to: 2,
    levels: [
      { level: 1, sets: [{ kind: "time", seconds: 20 }] },
      { level: 2, sets: [{ kind: "time", seconds: 15 }] },
    ],
  };
  const inSession = (item: Item): Layout => ({
    weeks: [{ sessions: [{ blocks: [{ label: "B", items: [item] }] }] }],
  });

  it("the program sets each level's sets, on a library card and on its own", () => {
    const changed = withLevelSets(library, 2, [{ kind: "time", seconds: 25 }]);
    expect(levelSets(changed, 2)).toEqual([{ kind: "time", seconds: 25 }]);
    expect(levelSets(changed, 1)).toEqual([{ kind: "time", seconds: 20 }]);
    expect(levelSets(library, 2)).toEqual([{ kind: "time", seconds: 15 }]);
    const own = copyOfProgression(library, [{ exercise: "ex_tuck" }, { exercise: "ex_lsit" }]);
    expect(levelSets(withLevelSets(own, 1, [{ kind: "reps", reps: 5 }]), 1)).toEqual([
      { kind: "reps", reps: 5 },
    ]);
    expect(validateDocument(LAYOUT_SCHEMA, inSession(changed))).toMatchObject({ ok: true });
  });

  it("a copy for this program is its own progression of the library's exercises, sets kept", () => {
    const own = copyOfProgression(library, [{ exercise: "ex_tuck" }, { exercise: "ex_lsit" }]);
    expect(own).toEqual({
      kind: "levels",
      label: "B1",
      levels: [
        {
          mode: "one",
          level: 1,
          exercise: { exercise: "ex_tuck", sets: [{ kind: "time", seconds: 20 }] },
        },
        {
          mode: "one",
          level: 2,
          exercise: { exercise: "ex_lsit", sets: [{ kind: "time", seconds: 15 }] },
        },
      ],
    });
    // A level's exercise changed in the copy keeps its sets.
    const swapped = withLevelExercise(own, 2, "ex_straddle");
    expect(ladderOf(swapped)).toEqual([{ exercises: ["ex_tuck"] }, { exercises: ["ex_straddle"] }]);
    expect(levelSets(swapped, 2)).toEqual([{ kind: "time", seconds: 15 }]);
    expect(validateDocument(LAYOUT_SCHEMA, inSession(swapped))).toMatchObject({ ok: true });
  });

  it("saved to the library, its own progression becomes a card naming it, each level's sets kept", () => {
    const own = copyOfProgression(library, [{ exercise: "ex_tuck" }, { exercise: "ex_lsit" }]);
    expect(savedToLibrary(own, "prg_new")).toEqual([{ ...library, progression: "prg_new" }]);
    expect(savedToLibrary(card("A1", "ex_a"), "prg_new")).toEqual([card("A1", "ex_a")]);
  });

  it("the clock under a card's name sets every set's rest, each level's too", () => {
    const rested = withItemRest(library, 60);
    expect(levelSets(rested, 1)).toEqual([{ kind: "time", seconds: 20, rest: 60 }]);
    expect(levelSets(withItemRest(rested, 0), 2)).toEqual([{ kind: "time", seconds: 15 }]);
    const plain = withItemRest(card("A1", "ex_a"), 90);
    expect(plain.kind === "all" && plain.exercises[0]?.sets).toEqual([
      { kind: "reps", reps: 8, rest: 90 },
    ]);
  });
});

describe("the exercise picker (issue #910)", () => {
  it("an exercise is one row wherever it is listed, and a progression of its id another", () => {
    const exercise = { kind: "exercise", id: "ex_hollow" } as const;
    expect(pickerKey({ ...exercise })).toBe(pickerKey(exercise));
    expect(pickerKey({ kind: "progression", id: "ex_hollow" })).not.toBe(pickerKey(exercise));
  });
});

describe("a class's days on its sessions", () => {
  const weekly = [
    { weekdays: ["thu"], number: 2 },
    { weekdays: ["tue"], number: 1 },
    { weekdays: ["sat", "tue"], number: 1 },
  ];
  it("names a session by the days its class runs it, Monday first, each day once", () => {
    expect(classDays(weekly, 0)).toEqual({ short: "Tue, Sat", long: "Tuesday, Saturday" });
    expect(classDays(weekly, 1)).toEqual({ short: "Thu", long: "Thursday" });
  });
  it("a session no weekly class runs has no day", () => {
    expect(classDays(weekly, 2)).toBeNull();
    expect(classDays([], 0)).toBeNull();
  });
});

describe("what a session is called where it is written about", () => {
  it("is its day, with its number only when two run on that day, or its number alone", () => {
    const days = ["Tuesday", "Tuesday", "Thursday", null];
    expect(days.map((_, i) => sessionPlace((n) => days[n] ?? null, i, days.length))).toEqual([
      "Tuesday, session 1",
      "Tuesday, session 2",
      "Thursday",
      "Session 4",
    ]);
  });
});

describe("the Next program box's dates (review 2, finding 8)", () => {
  it("are each program's next run, not its earliest, in whatever order the runs come", () => {
    const runs = [
      // Still active in the queue, though it ended in October.
      { program: "rec_a", startDate: "2026-09-07", endDate: "2026-10-25" },
      { program: "rec_a", startDate: "2027-02-01", endDate: "2027-03-28" },
      { program: "rec_a", startDate: "2027-01-04", endDate: "2027-01-31" },
      { program: "rec_b", startDate: "2026-12-14", endDate: null },
      { program: "rec_c", startDate: "2026-06-01", endDate: "2026-07-26" },
    ];
    const next = nextRuns(runs, "2026-12-21");
    expect(next.get("rec_a")).toEqual({ startDate: "2027-01-04", endDate: "2027-01-31" });
    // Running this week, with no end: still its run.
    expect(next.get("rec_b")).toEqual({ startDate: "2026-12-14", endDate: null });
    // All over: no dates, never an old one.
    expect(next.has("rec_c")).toBe(false);
  });
});

describe("a target as the coach wrote it (ADR 1680)", () => {
  const sets = [{ kind: "time" as const, seconds: 60 }];
  it("stands in for the sets on a card, tidied as on the gym's TV", () => {
    expect(cardSummary({ exercise: "e", sets, rx: "20-30 sec (knees bent)" }).text).toBe(
      "20–30 sec · knees bent",
    );
    expect(cardSummary({ exercise: "e", sets }).text).not.toContain("knees");
  });

  it("is set on a level's first exercise and taken away when emptied", () => {
    const item: Item = {
      kind: "levels",
      label: "A1",
      levels: [
        { mode: "one", level: 1, exercise: { exercise: "a", sets } },
        {
          mode: "alternatives",
          level: 2,
          exercises: [
            { exercise: "b", sets },
            { exercise: "c", sets, rx: "2+1" },
          ],
        },
      ],
    };
    const one = withLevelRx(item, 1, " 45 sec easy, then 4 x 6 sec hard ");
    expect(levelRx(one, 1)).toBe("45 sec easy, then 4 x 6 sec hard");
    const two = withLevelRx(one, 2, "4 reps with a 6 sec hold each rep");
    expect(levelRx(two, 2)).toBe("4 reps with a 6 sec hold each rep");
    // The level's other exercises keep theirs.
    const l2 = two.kind === "levels" ? two.levels[1] : undefined;
    expect(l2?.mode === "alternatives" ? l2.exercises[1]?.rx : null).toBe("2+1");
    const none = withLevelRx(two, 1, "  ");
    expect(levelRx(none, 1)).toBe("");
    const l1 = none.kind === "levels" ? none.levels[0] : undefined;
    expect(l1?.mode === "one" ? "rx" in l1.exercise : null).toBe(false);
  });

  it("an empty target saved as empty stays empty when the line is committed with no words", () => {
    // Saved through x.programs.programSave with rx "": no target is shown for that level.
    const item: Item = {
      kind: "levels",
      label: "A1",
      levels: [
        { level: 1, mode: "one", exercise: { exercise: "ex_a", sets: [], rx: "" } },
        { level: 2, mode: "one", exercise: { exercise: "ex_b", sets: [], rx: "20-30 sec" } },
      ],
    };
    const same = withLevelRx(item, 1, "  ");
    const l1 = same.kind === "levels" ? same.levels[0] : undefined;
    expect(l1?.mode === "one" ? l1.exercise.rx : null).toBe("");
    // Words cleared from a target that had some: the sets are read out again.
    const cleared = withLevelRx(item, 2, "");
    const l2 = cleared.kind === "levels" ? cleared.levels[1] : undefined;
    expect(l2?.mode === "one" ? "rx" in l2.exercise : null).toBe(false);
    // The open card's line follows the same rule.
    expect([
      rxAfter("", " "),
      rxAfter("20-30 sec", ""),
      rxAfter(undefined, ""),
      rxAfter("", " 2+1 "),
    ]).toEqual(["", undefined, undefined, "2+1"]);
  });
});
