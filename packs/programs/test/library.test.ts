// The library (stage 100), against the SDK's test host: a block or a session saved, the three
// answers when the library already has it, and what the Add box finds as it is typed in.
import { validateDocument } from "@composable-os/sdk";
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import {
  addInto,
  addsKept,
  blankBlock,
  editorKey,
  insertBlocks,
  libraryStep,
  MAX_SESSION_BLOCKS,
  removeBlocks,
  sameAs,
  sessionSaveName,
  setsApart,
  undoDelete,
  withAdded,
  withoutAdded,
} from "../client/library.ts";
import programs from "../index.ts";
import { type Block, LAYOUT_SCHEMA, type Layout, LIBRARY_SCHEMA } from "../layout.ts";
import {
  alreadyIn,
  lettered,
  libraryState,
  markedFromLibrary,
  matchRank,
  sameExercises,
  sameWritten,
  withoutLoads,
  withoutMark,
} from "../library.ts";

const STAFF = { kind: "staff", userId: "usr_coach", name: "Coach Sam" } as const;
const BOOKINGS = { knownObjects: ["bookings.classtype", "bookings.series", "bookings.class"] };

const hollow = "rec_hollow";
const deadbug = "rec_deadbug";
const squat = "rec_squat";
const swing = "rec_swing";

/** A block of exercises, each doing `reps` for three sets. */
const block = (name: string, exercises: string[], reps = 10, label = "A"): Block => ({
  label,
  name,
  format: { kind: "rounds", rounds: 3 },
  items: exercises.map((exercise, i) => ({
    kind: "all" as const,
    label: `${label}${i + 1}`,
    exercises: [{ exercise, sets: [{ kind: "reps" as const, reps }] }],
  })),
});

const core = () => block("Core finisher", [hollow, deadbug]);
const legs = () => block("Squats", [squat], 5);

/** Two programs: a barbell class's, with two sessions a week, and a kettlebell class's. */
const barbell = (): Layout => ({
  weeks: [
    {
      sessions: [
        { name: "Squat day", blocks: [legs()] },
        { name: "Core day", blocks: [core()] },
      ],
    },
    { repeat: true, sessions: [] },
  ],
  phases: [{ phase: "rec_base", from: 1, to: 2 }],
});
const bells = (): Layout => ({
  weeks: [{ sessions: [{ name: "Swing practice", blocks: [block("Swings", [swing])] }] }],
});

function hostWith(library: ({ id: string } & Record<string, unknown>)[] = []) {
  return createTestHost(programs, {
    validate: BOOKINGS,
    records: {
      "programs.exercise": [
        { id: hollow, name: "Hollow hold", measure: "hold" },
        { id: deadbug, name: "Dead bug", measure: "reps" },
        { id: squat, name: "Back squat", measure: "reps" },
        { id: swing, name: "Two-hand swing", measure: "reps" },
      ],
      "programs.phase": [{ id: "rec_base", name: "Base", colour: "sky", order: 0 }],
      "programs.program": [
        {
          id: "rec_barbell",
          title: "Strong start",
          kind: "class",
          classType: "rec_bb",
          layout: barbell(),
        },
        {
          id: "rec_bells",
          title: "Swing and snatch",
          kind: "class",
          classType: "rec_kb",
          layout: bells(),
        },
        { id: "rec_client", title: "Ada's plan", kind: "client", layout: bells() },
      ],
      "bookings.classtype": [
        { id: "rec_bb", name: "Barbell basics" },
        { id: "rec_kb", name: "Kettlebells" },
      ],
      "programs.libraryitem": library,
    },
  });
}

type Saved = {
  outcome: "saved" | "updated" | "same" | "nameTaken";
  item: { id: string; name: string; kind: string; blocks: Block[]; savedByName: string } | null;
  same: { id: string; name: string; blocks: Block[] } | null;
  identical: boolean;
};
const save = (host: ReturnType<typeof hostWith>, input: Record<string, unknown>) =>
  host.runTool<Saved>("librarySave", input, { caller: STAFF });

type Found = {
  results: {
    id: string;
    type: string;
    from: string;
    own: boolean;
    name: string;
    about: string | null;
    blocks: Block[];
    exercise: { id: string; name: string } | null;
  }[];
};
const find = (host: ReturnType<typeof hostWith>, input: Record<string, unknown>) =>
  host.runTool<Found>("libraryFind", input, { caller: STAFF });

describe("the library's pure functions", () => {
  it("an add stays to be taken out on its row until its own block is written in", () => {
    const session = { blocks: lettered([legs(), core()]) };
    // Core finisher was added second; then a block goes in before it and the first is renamed.
    const adds = [{ at: 1, count: 1 }];
    const moved = insertBlocks(session, 0, [block("Warm-up", [deadbug], 5)]);
    expect(addsKept(adds, session.blocks, moved.blocks)).toEqual([{ at: 2, count: 1 }]);
    const renamed = lettered([{ ...legs(), name: "Legs day" }, core()]);
    expect(addsKept(adds, session.blocks, renamed)).toEqual(adds);
    // Its own block written in, or taken out: Undo no longer takes it out.
    const written = lettered([legs(), { ...core(), name: "Core, longer" }]);
    expect(addsKept(adds, session.blocks, written)).toEqual([]);
    expect(addsKept(adds, session.blocks, removeBlocks(session, 1, 1).blocks)).toEqual([]);
    // The same block twice: each add keeps its own.
    const twice = { blocks: lettered([core(), legs(), core()]) };
    const both = [
      { at: 0, count: 1 },
      { at: 2, count: 1 },
    ];
    expect(addsKept(both, twice.blocks, twice.blocks)).toEqual(both);
  });

  it("blocks go in at a place and come out again, lettered where they stand, the session's own left as they were", () => {
    const session = { name: "Day 1", blocks: lettered([legs(), core()]) };
    const put = insertBlocks(session, 1, [block("Warm-up", [deadbug], 5, "Z")]);
    expect(put.name).toBe("Day 1");
    expect(put.blocks.map((b) => [b.label, b.name])).toEqual([
      ["A", "Squats"],
      ["B", "Warm-up"],
      ["C", "Core finisher"],
    ]);
    // A place past the end is the end; before the start, the start.
    expect(insertBlocks(session, 99, [block("Last", [swing])]).blocks.at(-1)?.name).toBe("Last");
    expect(insertBlocks(session, -3, [block("First", [swing])]).blocks[0]?.name).toBe("First");
    // What went in is its own: writing in it does not write in what it came from.
    const source = [block("Warm-up", [deadbug], 5)];
    const copyOf = insertBlocks(session, 0, source).blocks[0];
    expect(copyOf).not.toBe(source[0]);
    expect(copyOf?.items).not.toBe(source[0]?.items);
    // Taken out again: the session as it was.
    expect(removeBlocks(put, 1, 1)).toEqual(session);
    expect(removeBlocks(put, 0, 2).blocks.map((b) => [b.label, b.name])).toEqual([
      ["A", "Core finisher"],
    ]);
    expect(removeBlocks(session, 5, 1)).toEqual(session);
  });

  it("an add puts in what fits and says what did not; nothing to add, or no room, adds nothing", () => {
    const eight = {
      blocks: lettered(Array.from({ length: MAX_SESSION_BLOCKS - 2 }, () => legs())),
    };
    const four = [core(), core(), core(), core()];
    const put = addInto(eight, 3, four);
    expect(put).toMatchObject({ at: 3, count: 2, left: 2 });
    expect(put?.session.blocks).toHaveLength(MAX_SESSION_BLOCKS);
    expect(put?.session.blocks.slice(3, 5).map((b) => b.name)).toEqual([
      "Core finisher",
      "Core finisher",
    ]);
    expect(addInto(eight, 99, [core()])).toMatchObject({ at: 8, count: 1, left: 0 });
    // A library item with no blocks: no add is made, so no row gets its Undo.
    expect(addInto(eight, 0, [])).toBeNull();
    const full = { blocks: lettered(Array.from({ length: MAX_SESSION_BLOCKS }, () => legs())) };
    expect(addInto(full, 0, [core()])).toBeNull();
  });

  it("the adds still on their rows move with what goes in and comes out around them", () => {
    const first = { at: 1, count: 2 };
    const later = { at: 5, count: 1 };
    // Another add before them moves both down; one at the end moves neither.
    expect(withAdded([first, later], { at: 0, count: 3 })).toEqual([
      { at: 4, count: 2 },
      { at: 8, count: 1 },
      { at: 0, count: 3 },
    ]);
    expect(withAdded([first], { at: 9, count: 1 })).toEqual([first, { at: 9, count: 1 }]);
    // An add at another's own place goes in before it.
    expect(withAdded([first], { at: 1, count: 1 })[0]).toEqual({ at: 2, count: 2 });
    // One taken out: those after it move up, those before stay.
    expect(withoutAdded([first, later], first)).toEqual([{ at: 3, count: 1 }]);
    expect(withoutAdded([first, later], later)).toEqual([first]);
  });

  it("a new block takes its name, cut to 60 letters, and none when nothing is typed", () => {
    expect(blankBlock("  Finisher ")).toEqual({ label: "", name: "Finisher", items: [] });
    expect(blankBlock("   ")).toEqual({ label: "", items: [] });
    expect(blankBlock("x".repeat(80)).name).toHaveLength(60);
  });

  it("letters blocks and their cards in order", () => {
    const out = lettered([block("One", [squat], 5, "C"), block("Two", [hollow, deadbug], 5, "F")]);
    expect(out.map((b) => b.label)).toEqual(["A", "B"]);
    expect(out[1]?.items.map((i) => i.label)).toEqual(["B1", "B2"]);
  });

  it("the same exercises are the same whatever the name, order and sets; none is never the same", () => {
    expect(sameExercises([core()], [block("Other", [deadbug, hollow], 20)])).toBe(true);
    expect(sameExercises([core()], [legs()])).toBe(false);
    expect(sameExercises([{ label: "A", items: [] }], [{ label: "A", items: [] }])).toBe(false);
    expect(sameWritten([core()], [block("Core finisher", [hollow, deadbug], 10, "D")])).toBe(true);
    expect(sameWritten([core()], [block("Core finisher", [hollow, deadbug], 12)])).toBe(false);
  });

  it("finds the one already there by its name first, then by its exercises, within its kind", () => {
    const library = [
      { id: "a", kind: "block" as const, name: "Core finisher", blocks: [legs()] },
      { id: "b", kind: "block" as const, name: "Abs", blocks: [core()] },
      { id: "c", kind: "session" as const, name: "Core finisher", blocks: [core()] },
    ];
    expect(alreadyIn(library, "block", " core FINISHER ", [core()])?.id).toBe("a");
    expect(alreadyIn(library, "block", "New name", [core()])?.id).toBe("b");
    expect(alreadyIn(library, "session", "New name", [legs()])).toBeNull();
  });

  it("takes the kilograms out of blocks for a class program", () => {
    const loaded: Block = {
      label: "A",
      items: [
        {
          kind: "all",
          label: "A1",
          exercises: [{ exercise: squat, sets: [{ kind: "reps", reps: 5, load: 60, rpe: 8 }] }],
        },
      ],
    };
    const [out] = withoutLoads([loaded]);
    expect(out?.items[0]).toMatchObject({ exercises: [{ sets: [{ reps: 5, rpe: 8 }] }] });
    expect(JSON.stringify(out)).not.toContain("load");
  });

  it("ranks a name that starts with what is typed, then one with it, then what is inside", () => {
    const found = { name: "Core finisher", about: "Barbell basics", inside: ["Hollow hold"] };
    expect(matchRank("", found)).toBe(0);
    expect(matchRank("core", found)).toBe(0);
    expect(matchRank("finish", found)).toBe(1);
    expect(matchRank("barbell", found)).toBe(1);
    expect(matchRank("hollow", found)).toBe(2);
    expect(matchRank("swing", found)).toBe(3);
  });

  it("a block may stand empty in a layout, and the library's content is blocks", () => {
    const layout: Layout = {
      weeks: [{ sessions: [{ blocks: [{ label: "A", name: "Core", items: [] }] }] }],
    };
    expect(validateDocument(LAYOUT_SCHEMA, layout)).toMatchObject({ ok: true });
    expect(validateDocument(LIBRARY_SCHEMA, { blocks: [core()] })).toMatchObject({ ok: true });
    expect(validateDocument(LIBRARY_SCHEMA, { blocks: [{ label: "A" }] }).ok).toBe(false);
  });
});

describe("what the already-there dialog says of the two", () => {
  const names = (id: string) => id;
  it("sets differ only between exercises both hold", () => {
    // The same exercises, ten reps here and twelve there.
    expect(setsApart([core()], [block("Core finisher", [hollow, deadbug], 12)], names)).toEqual([
      expect.objectContaining({ exercise: hollow }),
      expect.objectContaining({ exercise: deadbug }),
    ]);
    // Different exercises under one name: no exercise is listed against an empty column.
    expect(
      setsApart([block("Core finisher", [deadbug])], [block("Core finisher", [hollow])], names),
    ).toEqual([]);
    // One in common, with the same sets: nothing differs in sets.
    expect(setsApart([core()], [block("Core finisher", [hollow])], names)).toEqual([]);
  });

  it("says identical, different sets, written differently, or different exercises", () => {
    expect(sameAs([core()], [core()])).toBe("identical");
    expect(sameAs([core()], [block("Core finisher", [hollow, deadbug], 12)])).toBe("sets");
    expect(sameAs([core()], [block("Midline", [hollow, deadbug])])).toBe("written");
    expect(sameAs([block("Core finisher", [deadbug])], [block("Core finisher", [hollow])])).toBe(
      "exercises",
    );
  });
});

describe("librarySave", () => {
  it("Save as new under a taken name asks for another name once, then saves", async () => {
    const host = hostWith();
    await save(host, { kind: "block", name: "Core finisher", blocks: [core()] });
    // The same block again: the library has it.
    const asked = await save(host, { kind: "block", name: "Core finisher", blocks: [core()] });
    expect(asked.outcome).toBe("same");
    // As new, under the name it has: another name is needed.
    const taken = await save(host, {
      kind: "block",
      name: "core finisher",
      blocks: [core()],
      answer: "new",
    });
    expect(taken.outcome).toBe("nameTaken");
    // As new under a name of its own: saved, though the exercises are the same as the other's.
    const saved = await save(host, {
      kind: "block",
      name: "Core finisher 2",
      blocks: [core()],
      answer: "new",
    });
    expect(saved).toMatchObject({ outcome: "saved", item: { name: "Core finisher 2" } });
  });

  it("the dialog's Save as new asks for a name once, then saves as new (review 2, finding 4)", async () => {
    const host = hostWith();
    await save(host, { kind: "block", name: "Core finisher", blocks: [core()] });
    // Save: the library has it, and the three answers are shown.
    let state = { asNew: false, typed: "Core finisher", sameName: null as string | null };
    let step = libraryStep("save", state);
    const asked = await save(host, { kind: "block", name: state.typed, blocks: [core()] });
    expect(asked.outcome).toBe("same");
    // Save as new under its name: the coach is asked for a name, nothing is sent.
    state = { ...state, asNew: step.asNew, sameName: "Core finisher" };
    step = libraryStep("new", state);
    expect(step).toEqual({ asNew: true, send: false });
    // Another name, then Save: sent as new, so it is saved and not asked about again.
    state = { asNew: step.asNew, typed: "Core finisher 2", sameName: null };
    step = libraryStep("save", state);
    expect(step).toEqual({ asNew: true, send: true, answer: "new" });
    const saved = await save(host, {
      kind: "block",
      name: state.typed,
      blocks: [core()],
      ...(step.answer ? { answer: step.answer } : {}),
    });
    expect(saved).toMatchObject({ outcome: "saved", item: { name: "Core finisher 2" } });
    // What the old dialog sent (no answer) is asked about again: the same exercises are there.
    const again = await save(host, { kind: "block", name: "Core finisher 3", blocks: [core()] });
    expect(again.outcome).toBe("same");
  });

  it("saves a block under its name, lettered from A, with who saved it", async () => {
    const host = hostWith();
    expect(host.issues).toEqual([]);
    const out = await save(host, {
      kind: "block",
      name: " Core finisher ",
      blocks: [block("Core finisher", [hollow, deadbug], 10, "C")],
    });
    expect(out).toMatchObject({
      outcome: "saved",
      item: { name: "Core finisher", kind: "block", savedByName: "Coach Sam" },
    });
    expect(out.item?.blocks[0]?.label).toBe("A");
    expect(host.records.get("programs.libraryitem")?.size).toBe(1);
  });

  it("a library block is one block; a session holds several", async () => {
    const host = hostWith();
    await expect(
      save(host, { kind: "block", name: "Two", blocks: [core(), legs()] }),
    ).rejects.toThrow();
    const out = await save(host, {
      kind: "session",
      name: "Full body",
      blocks: [legs(), block("Core finisher", [hollow, deadbug], 10, "B")],
    });
    expect(out.item?.blocks.map((b) => b.label)).toEqual(["A", "B"]);
  });

  it("asks when the library has one with the same name, saving nothing", async () => {
    const host = hostWith([
      { id: "rec_core", name: "Core finisher", kind: "block", content: { blocks: [core()] } },
    ]);
    const asked = await save(host, {
      kind: "block",
      name: "core finisher",
      blocks: [block("Core finisher", [hollow, deadbug], 12)],
    });
    expect(asked).toMatchObject({
      outcome: "same",
      item: null,
      same: { id: "rec_core", name: "Core finisher" },
      identical: false,
    });
    expect(host.records.get("programs.libraryitem")?.size).toBe(1);
    // One written the same says so: there is nothing to update.
    const again = await save(host, { kind: "block", name: "Core finisher", blocks: [core()] });
    expect(again).toMatchObject({ outcome: "same", identical: true });
  });

  it("asks when one of another name has the same exercises; a session of that name does not count", async () => {
    const host = hostWith([
      { id: "rec_abs", name: "Abs", kind: "block", content: { blocks: [core()] } },
      { id: "rec_s", name: "Core finisher", kind: "session", content: { blocks: [legs()] } },
    ]);
    const asked = await save(host, { kind: "block", name: "Core finisher", blocks: [core()] });
    expect(asked).toMatchObject({ outcome: "same", same: { id: "rec_abs" } });
  });

  it("Update it replaces the library's blocks and keeps its name", async () => {
    const host = hostWith([
      { id: "rec_core", name: "Core finisher", kind: "block", content: { blocks: [core()] } },
    ]);
    const out = await save(host, {
      kind: "block",
      name: "Something else",
      blocks: [block("Core finisher", [hollow, deadbug], 12)],
      answer: "update",
      itemId: "rec_core",
    });
    expect(out).toMatchObject({
      outcome: "updated",
      item: { id: "rec_core", name: "Core finisher", savedByName: "Coach Sam" },
    });
    expect(JSON.stringify(out.item?.blocks)).toContain('"reps":12');
    expect(host.records.get("programs.libraryitem")?.size).toBe(1);
    // An item of the other kind, or none, is not updated.
    await expect(
      save(host, {
        kind: "session",
        name: "x",
        blocks: [core()],
        answer: "update",
        itemId: "rec_core",
      }),
    ).rejects.toMatchObject({ code: "not_found" });
    await expect(
      save(host, { kind: "block", name: "x", blocks: [core()], answer: "update" }),
    ).rejects.toThrow();
  });

  it("Save as new keeps both under another name, and says when the name is taken", async () => {
    const host = hostWith([
      { id: "rec_core", name: "Core finisher", kind: "block", content: { blocks: [core()] } },
    ]);
    const taken = await save(host, {
      kind: "block",
      name: "Core Finisher",
      blocks: [core()],
      answer: "new",
    });
    expect(taken).toMatchObject({ outcome: "nameTaken", item: null, same: { id: "rec_core" } });
    const kept = await save(host, {
      kind: "block",
      name: "Core finisher 2",
      blocks: [core()],
      answer: "new",
    });
    expect(kept).toMatchObject({ outcome: "saved", item: { name: "Core finisher 2" } });
    expect(host.records.get("programs.libraryitem")?.size).toBe(2);
  });
});

describe("libraryFind", () => {
  const library = [
    { id: "rec_core", name: "Core finisher", kind: "block", content: { blocks: [core()] } },
    {
      id: "rec_full",
      name: "Full body",
      kind: "session",
      content: { blocks: [legs(), block("Core finisher", [hollow, deadbug], 10, "B")] },
    },
  ];

  it("with nothing typed: this program's other sessions first, then the library, then other classes' sessions, and no exercises", async () => {
    const host = hostWith(library);
    const out = await find(host, { programId: "rec_barbell", week: 1, session: 1 });
    expect(out.results.map((r) => [r.type, r.from, r.name, r.about])).toEqual([
      ["session", "program", "Core day", null],
      ["block", "library", "Core finisher", "Hollow hold, Dead bug"],
      ["session", "library", "Full body", "Back squat, Hollow hold, Dead bug"],
      ["session", "program", "Swing and snatch, Swing practice", "Kettlebells"],
    ]);
    expect(out.results[0]).toMatchObject({ own: true });
    // A session comes with its blocks, each of which can be added on its own.
    expect(out.results[2]?.blocks.map((b) => b.name)).toEqual(["Squats", "Core finisher"]);
    // Programs of another kind are not offered to a class program.
    expect(out.results.some((r) => r.name.includes("Ada"))).toBe(false);
  });

  it("the open session is left out, and the other one is offered", async () => {
    const host = hostWith();
    const out = await find(host, { programId: "rec_barbell", week: 1, session: 2 });
    expect(out.results.filter((r) => r.own).map((r) => r.name)).toEqual(["Squat day"]);
  });

  it("finds by a name, by the class a session is from, by what is inside, and exercises by name", async () => {
    const host = hostWith(library);
    const core = await find(host, { query: "core", programId: "rec_barbell", week: 1, session: 1 });
    expect(core.results.map((r) => r.name)).toEqual(["Core day", "Core finisher", "Full body"]);
    const kettle = await find(host, { query: "kettle", programId: "rec_barbell" });
    expect(kettle.results.map((r) => r.name)).toEqual(["Swing and snatch, Swing practice"]);
    const squat = await find(host, { query: "squat", programId: "rec_bells" });
    expect(squat.results.map((r) => [r.type, r.from, r.name])).toEqual([
      ["session", "library", "Full body"],
      ["session", "program", "Strong start, Squat day"],
      ["exercise", "bank", "Back squat"],
    ]);
    expect(squat.results[2]).toMatchObject({ exercise: { id: "rec_squat" }, blocks: [] });
    const none = await find(host, { query: "zzz" });
    expect(none.results).toEqual([]);
  });

  it("what is named by what is typed comes before a session that only holds it, this program's too", async () => {
    const host = hostWith(library);
    const out = await find(host, {
      query: "back sq",
      programId: "rec_barbell",
      week: 1,
      session: 2,
    });
    expect(out.results.map((r) => [r.type, r.own, r.name])).toEqual([
      ["exercise", false, "Back squat"],
      ["session", false, "Full body"],
      ["session", true, "Squat day"],
    ]);
  });

  it("reads the same number of times whatever the number of classes, and finds the open program past the first 200", async () => {
    const few = hostWith(library);
    await find(few, { query: "core", programId: "rec_barbell", week: 1, session: 1 });
    const reads = few.calls.length;
    expect(reads).toBe(6);
    // 240 more class programs, each of its own class, all before "Strong start" by title.
    const many = hostWith(library);
    for (let n = 0; n < 240; n++) {
      const key = String(n).padStart(3, "0");
      many.records
        .get("bookings.classtype")
        ?.set(`rec_c${key}`, { id: `rec_c${key}`, name: `Class ${key}` });
      many.records.get("programs.program")?.set(`rec_p${key}`, {
        id: `rec_p${key}`,
        title: `A program ${key}`,
        kind: "class",
        classType: `rec_c${key}`,
        layout: bells(),
      });
    }
    const out = await find(many, { query: "", programId: "rec_barbell", week: 1, session: 1 });
    // Two lists run to a second page, and the classes past the first list are read by id in one
    // more; none is read once per class.
    expect(many.calls.length).toBeLessThanOrEqual(reads + 3);
    expect(out.results[0]).toMatchObject({ own: true, name: "Core day" });
    // A class past the first 200 still names its session (review 2, finding 8).
    (
      many.records.get("programs.program")?.get("rec_p005") as unknown as { classType: string }
    ).classType = "rec_c230";
    const late = await find(many, { query: "program 005", programId: "rec_barbell" });
    expect(late.results[0]).toMatchObject({
      name: expect.stringContaining("A program 005"),
      about: "Class 230",
    });
    // Still only programs of its kind: the client program's session is not offered.
    const swing = await find(many, { query: "ada", programId: "rec_barbell", limit: 100 });
    expect(swing.results.some((r) => r.name.includes("Ada"))).toBe(false);
  });

  it("with no program named, sessions of every kind of program are offered", async () => {
    const host = hostWith();
    const out = await find(host, { query: "swing" });
    expect(out.results.map((r) => r.name).sort()).toEqual([
      "Ada's plan, Swing practice",
      "Swing and snatch, Swing practice",
      "Two-hand swing",
    ]);
  });
});

describe("the editor's keys (review 2, finding 5)", () => {
  const press = {
    key: "z",
    command: true,
    shift: false,
    overlay: false,
    enabled: true,
    typing: false,
  };

  it("Cmd Z and Cmd K do nothing while a dialog or a menu is open over the editor", () => {
    expect(editorKey(press)).toBe("undo");
    expect(editorKey({ ...press, overlay: true })).toBeNull();
    expect(editorKey({ ...press, shift: true, overlay: true })).toBeNull();
    expect(editorKey({ ...press, key: "k", overlay: true })).toBeNull();
  });

  it("Cmd Z in a field being typed in is the field's own", () => {
    expect(editorKey({ ...press, typing: true })).toBeNull();
    expect(editorKey({ ...press, shift: true, typing: true })).toBeNull();
    expect(editorKey({ ...press, key: "k", typing: true })).toBe("open");
    expect(editorKey({ ...press, shift: true })).toBe("redo");
    expect(editorKey({ ...press, key: "k" })).toBe("open");
    expect(editorKey({ ...press, command: false })).toBeNull();
  });
});

describe("Undo of a library item's delete (review 2, finding 6)", () => {
  it("is back: nothing to say", async () => {
    expect(await undoDelete(async () => ({ id: "rec_item" }))).toBeNull();
  });

  it("refused (its name taken meanwhile): says the host's words, and nothing is left unhandled", async () => {
    const taken =
      "This Library item cannot come back from the Trash: another Library item now has the same Name. Change or remove that one first, then restore this one.";
    await expect(
      undoDelete(() => Promise.reject(Object.assign(new Error(taken), { code: "conflict" }))),
    ).resolves.toBe(taken);
    await expect(undoDelete(() => Promise.reject({}))).resolves.toBe("Couldn't bring it back.");
  });
});

describe("the name a session is saved under (stage 101)", () => {
  it("is its own name when it has one, else the program's name and its number", () => {
    expect(sessionSaveName("Strength at home", { name: "Chest and shoulders" }, 1)).toBe(
      "Chest and shoulders",
    );
    expect(sessionSaveName("Strength at home", {}, 2)).toBe("Strength at home 2");
    expect(sessionSaveName("Strength at home", { name: "  " }, 3)).toBe("Strength at home 3");
  });
});

describe("a block that came from the library (stage 101)", () => {
  const block = (reps: number, load?: number): Block =>
    ({
      label: "A",
      name: "Strength",
      items: [
        {
          kind: "all",
          label: "A1",
          exercises: [
            {
              exercise: "ex_squat",
              sets: [{ kind: "reps", reps, ...(load ? { load } : {}) }],
            },
          ],
        },
      ],
    }) as unknown as Block;

  it("says nothing unless it was added from the library or saved to it", () => {
    expect(libraryState(block(5))).toBeNull();
  });

  it("reads Library as it was added, wherever it sits and whatever kilograms a person's program adds", () => {
    const [added] = markedFromLibrary([block(5)]);
    if (!added) throw new Error("no block");
    expect(libraryState(added)).toBe("library");
    // Its letter is the session's, and a client's kilograms are theirs: neither is a change.
    const moved = { ...added, label: "C", items: added.items.map((i) => ({ ...i, label: "C1" })) };
    expect(libraryState(moved)).toBe("library");
    expect(libraryState({ ...block(5, 60), library: added.library as string })).toBe("library");
  });

  it("reads changed once its sets or its name are written over", () => {
    const [added] = markedFromLibrary([block(5)]);
    if (!added) throw new Error("no block");
    expect(libraryState({ ...block(8), library: added.library as string })).toBe("changed");
    expect(libraryState({ ...added, name: "Heavy day" })).toBe("changed");
  });

  it("is kept out of what the library holds and compares, and is a field the layout accepts", () => {
    const [added] = markedFromLibrary([block(5)]);
    if (!added) throw new Error("no block");
    expect(withoutMark([added])).toEqual([block(5)]);
    expect(sameWritten([added], [block(5)])).toBe(true);
    const layout = { weeks: [{ sessions: [{ day: 1, blocks: [added] }] }] };
    expect(validateDocument(LAYOUT_SCHEMA, layout).ok).toBe(true);
  });
});
