// A program as data (ADR 0448, amended 2026-12-09): the shape `x.programs.programSave` takes and
// `x.programs.programGet` returns, laid out as the host keeps it, and the two tools on the SDK's
// test host. The real host (refs checked, a member's read without the coaches' notes) is
// apps/runner/test/programs-authoring.test.ts.
import { validateDocument } from "@composable-os/sdk";
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import programs from "../index.ts";
import { LAYOUT_SCHEMA } from "../layout.ts";
import { dataOf, layoutOf, PROGRAM_DATA, type ProgramData } from "../program-data.ts";
import { BANK, PROGRAM } from "./program.ts";

const bank = BANK.map((e) => ({ ...e }));
const idOf = (name: string) => bank.find((e) => e.name === name)?.id as string;
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

describe("a program as data", () => {
  it("takes a whole program from a coach's document", () => {
    expect(PROGRAM_DATA.safeParse(PROGRAM).success).toBe(true);
  });

  it("lays it out as the host keeps it, every exercise found in the bank by name or id", () => {
    const { layout, problems } = layoutOf(PROGRAM, bank);
    expect(problems).toEqual([]);
    expect(validateDocument(LAYOUT_SCHEMA, layout)).toMatchObject({ ok: true });
    // A class program's sessions are numbered, with no weekday (ADR 1290).
    const [monday, thursday] = layout.weeks[0]?.sessions ?? [];
    expect([monday?.day, thursday?.name]).toEqual([undefined, "Thursday"]);
    expect(monday?.warmup).toEqual({
      text: "Wrists, shoulders and a light forward fold\n- Wrist circles",
      exercises: [{ exercise: idOf("Scap push ups"), sets: [{ kind: "reps", reps: 10 }] }],
    });
    const [a, b] = monday?.blocks ?? [];
    expect(a).toMatchObject({ label: "A", rounds: 4, roundsText: "Approx 4-7 rounds" });
    const a1 = a?.items[0];
    if (a1?.kind !== "levels") throw new Error("A1 has levels");
    expect(a1.levels.map((l) => [l.level, l.mode])).toEqual([
      [1, "together"],
      [3, "alternatives"],
      [5, "one"],
    ]);
    // A name matched case aside; the coach's words kept beside the numbers.
    const one = a1.levels[0];
    if (one?.mode !== "together") throw new Error("level 1 is two together");
    expect(one.exercises.map((p) => p.exercise)).toEqual([idOf("L sit"), idOf("Planche lean")]);
    expect(one.exercises[0]?.note).toBe("8-12 sec, legs as straight as possible");
    expect(one.exercises[1]?.sets[0]).toEqual({ kind: "hold", seconds: 5, holds: 3 });
    // Notes are the coaches' unless marked for members.
    expect(a1.notes).toEqual([
      { text: "L sit to planche", members: true },
      { text: "if this is too hard they can do L-sit walk ups" },
      { text: "Breathe out on the press", members: true },
    ]);
    expect(a?.items[1]).toEqual({
      kind: "all",
      label: "A2",
      exercises: [
        {
          exercise: idOf("Ring rows"),
          sets: Array(4).fill({ kind: "reps", reps: 5, tempo: "5050", rpe: 7 }),
        },
      ],
      notes: [{ text: "elevate the feet to make it harder" }],
    });
    // Labels as written, and an item with five levels and an exercise for everyone beside them.
    expect(b?.items.map((i) => i.label)).toEqual(["B1", "B3", "B4"]);
    const b3 = b?.items[1];
    if (b3?.kind !== "levels") throw new Error("B3 has levels");
    expect(b3.levels.map((l) => l.level)).toEqual([1, 2, 3, 4, 5]);
    expect(b3.exercises?.[0]?.exercise).toBe(idOf("Hollow hold"));
  });

  it("reads back as the same data, each exercise by its id", () => {
    const { layout } = layoutOf(PROGRAM, bank);
    const back = dataOf(PROGRAM, layout);
    const byId = copy(PROGRAM);
    const walk = (value: unknown): void => {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === "object") {
        const o = value as Record<string, unknown>;
        // A level of more than one says its mode when read back.
        if (typeof o.level === "number" && Array.isArray(o.exercises) && o.exercises.length > 1) {
          o.mode = o.mode ?? "together";
        }
        if (typeof o.exercise === "string" && Array.isArray(o.sets)) {
          o.exercise = bank.find(
            (e) => e.name.toLowerCase() === String(o.exercise).toLowerCase(),
          )?.id;
        }
        Object.values(o).forEach(walk);
      }
    };
    walk(byId);
    expect(back).toEqual(byId);
    // Saved again as read, it is the same layout.
    expect(layoutOf(back, bank).layout).toEqual(layout);
  });

  it("keeps a target as the coach wrote it, saved and read back, and five exercises in a level", () => {
    const data = copy(PROGRAM) as ProgramData;
    const block = data.weeks[0]?.sessions[0]?.blocks[0];
    if (!block) throw new Error("the first block");
    const names = ["L sit", "Planche lean", "Pike push throughs", "L-sit walk ups", "Tuck planche"];
    block.items = [
      {
        label: "A1",
        exercises: [
          {
            exercise: "Hollow hold",
            sets: [{ kind: "time", seconds: 60 }],
            rx: "60 sec to settle, then 5 x 5 sec squeeze",
          },
        ],
        levels: [
          {
            level: 1,
            mode: "alternatives",
            exercises: names.map((exercise, i) => ({
              exercise,
              sets: [{ kind: "reps" as const, reps: 3 }],
              // Empty is a target too: nothing shown at this choice.
              ...(i === 0 ? { rx: "1+1" } : i === 1 ? { rx: "" } : {}),
            })),
          },
        ],
      },
    ];
    const { layout, problems } = layoutOf(data, bank);
    expect(problems).toEqual([]);
    const item = layout.weeks[0]?.sessions[0]?.blocks[0]?.items[0];
    if (item?.kind !== "levels") throw new Error("A1 has levels");
    expect(item.exercises?.[0]?.rx).toBe("60 sec to settle, then 5 x 5 sec squeeze");
    const level = item.levels[0];
    if (level?.mode !== "alternatives") throw new Error("alternatives");
    expect(level.exercises.map((e) => e.rx)).toEqual(["1+1", "", undefined, undefined, undefined]);
    // Read, then saved as read: nothing is dropped.
    const back = dataOf(data, layout);
    expect(layoutOf(back, bank).layout).toEqual(layout);
    // A sixth is refused, with where it is.
    const first = block.items[0]?.levels?.[0];
    first?.exercises.push({ exercise: "Ring rows", sets: [{ kind: "reps", reps: 3 }] });
    expect(layoutOf(data, bank).problems.length).toBeGreaterThan(0);
  });

  it("names every problem with where it is, and guesses nothing", () => {
    const data = copy(PROGRAM) as ProgramData;
    const monday = data.weeks[0]?.sessions[0];
    if (!monday) throw new Error("Monday");
    const a1 = monday.blocks[0]?.items[0];
    if (!a1?.levels?.[1]) throw new Error("A1 level 3");
    a1.levels[1].exercises[1] = { exercise: "Wrist circles", sets: [{ kind: "reps", reps: 10 }] };
    // Two levels numbered 3: the layout schema's rule.
    a1.levels.push({
      level: 3,
      exercises: [{ exercise: "Muscle up", sets: [{ kind: "reps", reps: 1 }] }],
    });
    monday.blocks[1]?.items.push({ label: "B5" });
    const twice = [...bank, { id: "rec_dup", name: "Ring Rows", measure: "reps" }];
    const { problems } = layoutOf(data, twice);
    expect(problems).toEqual(
      expect.arrayContaining([
        {
          path: "weeks.0.sessions.0.blocks.0.items.0.levels.1.exercises.1.exercise",
          message:
            'no exercise in the bank is called "Wrist circles": add it to the bank first, or use the bank\'s name for it',
        },
        {
          path: "weeks.0.sessions.0.blocks.0.items.1.exercises.0.exercise",
          message: '2 exercises in the bank are called "Ring rows": name it by its id',
        },
        {
          path: "weeks.0.sessions.0.blocks.1.items.3",
          message: "item B5 has no exercises for everyone and no levels",
        },
      ]),
    );
    expect(
      problems.some((p) => p.path.startsWith("weeks.0.sessions.0.blocks.0.items.0.levels")),
    ).toBe(true);
  });
});

describe("the tools on the test host", () => {
  const host = () =>
    createTestHost(programs, {
      validate: { knownObjects: ["bookings.classtype"] },
      records: { "programs.exercise": bank.map((e) => ({ ...e })) },
    });
  type Out = {
    programId: string | null;
    outcome: string;
    problems: { path: string; message: string }[];
    sessions: number;
    items: number;
    published: boolean;
  };

  it("programSave makes a working copy, and programGet reads it back as data", async () => {
    const h = host();
    const out = await h.runTool<Out>("programSave", { program: PROGRAM });
    expect(out).toMatchObject({
      outcome: "created",
      sessions: 2,
      items: 6,
      published: false,
      problems: [],
    });
    expect(h.calls.map((c) => c.operation)).not.toContain("record.publish");
    const read = await h.runTool<{
      program: ProgramData;
      exercises: { id: string; name: string }[];
      publishedVersion: number | null;
    }>("programGet", { programId: out.programId });
    expect(read.program.title).toBe("Strength block");
    expect(read.program.weeks[0]?.sessions[0]?.blocks[0]?.roundsText).toBe("Approx 4-7 rounds");
    expect(read.exercises).toContainEqual({ id: idOf("Dragon flag"), name: "Dragon flag" });
    expect(read.publishedVersion).toBeNull();
    // Changed and saved with its id: the same program.
    read.program.title = "Strength block two";
    const changed = await h.runTool<Out>("programSave", {
      program: read.program,
      programId: out.programId,
    });
    expect(changed).toMatchObject({ programId: out.programId, outcome: "updated" });
    const same = await h.runTool<Out>("programSave", {
      program: read.program,
      programId: out.programId,
    });
    expect(same.outcome).toBe("unchanged");
  });

  it("with a key makes one program however often it runs, and a dry run writes nothing", async () => {
    const h = host();
    const made = () => [...(h.records.get("programs.program")?.values() ?? [])];
    const dry = await h.runTool<Out>("programSave", {
      program: PROGRAM,
      key: "strength",
      dryRun: true,
    });
    expect(dry).toMatchObject({ programId: null, outcome: "created", problems: [] });
    expect(made()).toHaveLength(0);
    const first = await h.runTool<Out>("programSave", { program: PROGRAM, key: "strength" });
    expect(first.outcome).toBe("created");
    const again = await h.runTool<Out>("programSave", { program: PROGRAM, key: "strength" });
    expect(again).toMatchObject({ programId: first.programId, outcome: "unchanged" });
    const changed = await h.runTool<Out>("programSave", {
      program: { ...PROGRAM, title: "Strength block two" },
      key: "strength",
    });
    expect(changed).toMatchObject({ programId: first.programId, outcome: "updated" });
    expect(made()).toHaveLength(1);
    // A coach's edit since is never overwritten.
    (made()[0] as Record<string, unknown>).title = "Renamed by the coach";
    const edited = await h.runTool<Out>("programSave", { program: PROGRAM, key: "strength" });
    expect(edited).toMatchObject({ programId: first.programId, outcome: "conflict" });
    expect((made()[0] as Record<string, unknown>).title).toBe("Renamed by the coach");
  });

  it("refuses a program with problems, naming them, and a dry run lists them", async () => {
    const h = host();
    const bad = copy(PROGRAM);
    const b1 = bad.weeks[0]?.sessions[0]?.blocks[1]?.items[0]?.exercises?.[0];
    if (!b1) throw new Error("B1");
    b1.exercise = "Ring push-up variations";
    const dry = await h.runTool<Out>("programSave", { program: bad, dryRun: true });
    expect(dry.outcome).toBe("invalid");
    expect(dry.problems).toEqual([
      {
        path: "weeks.0.sessions.0.blocks.1.items.0.exercises.0.exercise",
        message:
          'no exercise in the bank is called "Ring push-up variations": add it to the bank first, or use the bank\'s name for it',
      },
    ]);
    await expect(h.runTool("programSave", { program: bad })).rejects.toThrow(
      /Ring push-up variations/,
    );
    expect([...(h.records.get("programs.program")?.values() ?? [])]).toHaveLength(0);
    await expect(
      h.runTool("programSave", { program: PROGRAM, key: "k", programId: "rec_x" }),
    ).rejects.toThrow(/not both/);
  });
});
