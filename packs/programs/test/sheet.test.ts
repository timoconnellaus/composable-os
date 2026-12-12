// The sheet's reading of a program (client/sheet.ts): a block's line, a session's tab, where a
// person stands in words, a week strip's phases, and the layout a new program starts with.
import { validateDocument } from "@composable-os/sdk";
import { describe, expect, it } from "vitest";
import {
  blockNote,
  daysLine,
  equipmentLine,
  harderRules,
  initialsOf,
  kgOfPercent,
  layoutEdits,
  madeHarder,
  movePhase,
  percentsOf,
  phaseSpans,
  programFacts,
  type Standing,
  sessionTab,
  spreadDays,
  standingRows,
  standingTitle,
  standingWords,
  startingLayout,
  startingPhases,
} from "../client/index.ts";
import { LAYOUT_SCHEMA, type Layout, type Session } from "../layout.ts";

const session = (name: string, day: number): Session => ({
  name,
  day,
  blocks: [
    {
      label: "A",
      name: "Strength",
      items: [
        {
          kind: "all",
          label: "A1",
          exercises: [
            {
              exercise: "rec_bench",
              sets: [
                { kind: "reps", reps: 5, percent: 75, rest: 120 },
                { kind: "reps", reps: 5, percent: 75, rest: 120 },
              ],
            },
          ],
        },
        {
          kind: "levels",
          label: "A2",
          levels: [
            {
              mode: "one",
              level: 1,
              exercise: { exercise: "rec_tuck", sets: [{ kind: "hold", seconds: 10 }] },
            },
          ],
        },
        {
          kind: "all",
          label: "A3",
          exercises: [{ exercise: "rec_row", sets: [{ kind: "reps", reps: 10 }] }],
        },
      ],
    },
  ],
});

const source: Layout = {
  weeks: [
    { label: "Base", sessions: [session("Monday", 1), session("Thursday", 4)] },
    { label: "Test", sessions: [session("Monday", 1)] },
  ],
};

describe("a block and a session on the sheet", () => {
  it("says how many exercises a block holds, or its rounds as written", () => {
    const block = source.weeks[0]?.sessions[0]?.blocks[0];
    if (!block) throw new Error("no block");
    expect(blockNote(block)).toBe("3 exercises");
    expect(blockNote({ ...block, items: block.items.slice(0, 1) })).toBe("1 exercise");
    expect(blockNote({ ...block, rounds: 3 })).toBe("3 rounds");
    expect(blockNote({ ...block, rounds: 3, roundsText: "3 rounds · rest 1:30" })).toBe(
      "3 rounds · rest 1:30",
    );
  });

  it("names a block, and takes the name away again", () => {
    const at = { week: 0, session: 0, block: 0 };
    const named = layoutEdits.setBlock(source, at, { name: " Skill " });
    expect(named.weeks[0]?.sessions[0]?.blocks[0]?.name).toBe("Skill");
    expect(validateDocument(LAYOUT_SCHEMA, named).ok).toBe(true);
    const bare = layoutEdits.setBlock(named, at, { name: "" });
    expect(bare.weeks[0]?.sessions[0]?.blocks[0]).not.toHaveProperty("name");
  });

  it("tabs a class's sessions by their days and one person's by their number", () => {
    const sessions = source.weeks[0]?.sessions ?? [];
    expect(sessions.map((s, n) => sessionTab(s, n, true))).toEqual(["Monday", "Thursday"]);
    expect(sessions.map((s, n) => sessionTab(s, n, false))).toEqual(["Session 1", "Session 2"]);
    expect(daysLine(sessions)).toBe("Mon and Thu");
    expect(daysLine([...sessions, session("Friday", 5)])).toBe("Mon, Thu and Fri");
  });

  it("says an exercise's equipment in the bank's words, and a person's initials", () => {
    expect(equipmentLine(["barbell"])).toBe("Barbell");
    expect(equipmentLine(undefined)).toBe("");
    expect(initialsOf("Sam Lee")).toBe("SL");
    expect(initialsOf("Sam")).toBe("S");
  });
});

describe("where a person stands, in words", () => {
  const bench: Standing = {
    exerciseId: "rec_bench",
    measure: "oneRepMax",
    latest: {
      date: "2026-12-03",
      value: 80,
      reps: 1,
      load: 80,
      seconds: null,
      tested: true,
      best: true,
    },
    change: { by: 10, since: "2026-09-21" },
    trend: [70, 75, 77.5, 80],
    history: [
      { date: "2026-12-03", value: 80, reps: 1, load: 80, seconds: null, tested: true, best: true },
      {
        date: "2026-11-19",
        value: 72.9,
        reps: 5,
        load: 62.5,
        seconds: null,
        tested: false,
        best: false,
      },
    ],
    loads: [{ percent: 75, kg: 60 }],
  };

  it("says the figure, its day and how far it has moved", () => {
    expect(standingWords(bench)).toEqual({
      figure: "1RM 80 kg",
      when: "3 Dec ·",
      change: "↑ 10 kg",
      tail: "since Sep",
    });
    expect(standingTitle("Bench press", bench)).toBe("Bench press, 1RM");
    expect(standingRows(bench)).toEqual([
      { id: "2026-12-03", date: "3 Dec", what: "Tested", value: "80 kg", best: true },
      { id: "2026-11-19", date: "19 Nov", what: "5 × 62.5 kg", value: "≈ 72.9", best: false },
    ]);
  });

  it("says a best set where nothing has moved, and nothing with no sets", () => {
    const rows: Standing = {
      exerciseId: "rec_row",
      measure: "reps",
      latest: {
        date: "2026-12-09",
        value: 12,
        reps: 12,
        load: null,
        seconds: null,
        tested: false,
        best: true,
      },
      change: { by: 0, since: "2026-11-01" },
      trend: [12, 12],
      history: [
        {
          date: "2026-12-09",
          value: 12,
          reps: 12,
          load: null,
          seconds: null,
          tested: false,
          best: true,
        },
        {
          date: "2026-11-01",
          value: 12,
          reps: 12,
          load: null,
          seconds: null,
          tested: false,
          best: false,
        },
      ],
      loads: [],
    };
    expect(standingWords(rows)).toEqual({ figure: "12 reps", when: "9 Dec ·", tail: "best set" });
    const hold: Standing = {
      ...rows,
      measure: "seconds",
      latest: {
        date: "2026-12-09",
        value: 6,
        reps: null,
        load: null,
        seconds: 6,
        tested: false,
        best: false,
      },
      change: { by: -2, since: "2026-11-14" },
    };
    expect(standingWords(hold)).toMatchObject({
      figure: "0:06",
      change: "↓ 0:02",
      tail: "since Nov",
    });
    expect(
      standingWords({ ...rows, measure: null, latest: null, change: null, trend: [], history: [] }),
    ).toBeNull();
  });

  it("reads a percentage in kilograms only as the host answered it", () => {
    expect(kgOfPercent(bench, 75)).toBe("60");
    // Not asked for, or no one-rep max: nothing is worked out here.
    expect(kgOfPercent(bench, 80)).toBe("");
    expect(kgOfPercent(undefined, 75)).toBe("");
    expect(
      percentsOf([
        { kind: "reps", reps: 5, percent: 75 },
        { kind: "reps", reps: 5, percent: 75 },
        { kind: "reps", reps: 5 },
      ]),
    ).toEqual([75]);
  });
});

describe("a new program", () => {
  it("fills eight weeks with their phases, and names none for a short program", () => {
    expect(startingPhases(8)).toEqual([
      "Base",
      "Base",
      "Base",
      "Ease off",
      "Build",
      "Build",
      "Peak",
      "Test",
    ]);
    expect(startingPhases(3)).toEqual(["", "", ""]);
    const spans = phaseSpans(startingPhases(8));
    expect(spans.map((s) => [s.name, s.phase, s.range])).toEqual([
      ["Base", 1, "1–3"],
      ["Ease off", 2, "4"],
      ["Build", 3, "5–6"],
      ["Peak", 4, "7"],
      ["Test", 5, "8"],
    ]);
    // A phase's last week is given to the phase after it.
    expect(phaseSpans(movePhase(startingPhases(8), 2, "after")).map((s) => s.range)).toEqual([
      "1–2",
      "3–4",
      "5–6",
      "7",
      "8",
    ]);
  });

  it("starts blank with a session on each day, named for a class or numbered for a person", () => {
    const blank = startingLayout({
      weeks: 2,
      phases: ["Base", ""],
      days: [5, 1],
      forClass: true,
    });
    expect(blank.weeks.map((w) => [w.label, w.sessions.map((s) => [s.name, s.day])])).toEqual([
      [
        "Base",
        [
          ["Monday", 1],
          ["Friday", 5],
        ],
      ],
      [
        undefined,
        [
          ["Monday", 1],
          ["Friday", 5],
        ],
      ],
    ]);
    expect(validateDocument(LAYOUT_SCHEMA, blank).ok).toBe(true);
    const person = startingLayout({ weeks: 1, phases: [""], days: spreadDays(3), forClass: false });
    expect(person.weeks[0]?.sessions.map((s) => [s.name, s.day])).toEqual([
      ["Session 1", 1],
      ["Session 2", 3],
      ["Session 3", 5],
    ]);
  });

  it("starts from a copy of another program, on the days chosen, made harder by a rule", () => {
    const small = harderRules().find((r) => r.id === "small");
    const copy = startingLayout({
      weeks: 3,
      phases: ["Base", "Base", "Test"],
      days: [2, 4, 6],
      forClass: true,
      from: source,
      rule: small,
    });
    // The source's weeks, its last one again for the third; a day with no session there is blank.
    expect(copy.weeks.map((w) => w.sessions.map((s) => [s.name, s.day, s.blocks.length]))).toEqual([
      [
        ["Monday", 2, 1],
        ["Thursday", 4, 1],
        ["Saturday", 6, 0],
      ],
      [
        ["Monday", 2, 1],
        ["Thursday", 4, 0],
        ["Saturday", 6, 0],
      ],
      [
        ["Monday", 2, 1],
        ["Thursday", 4, 0],
        ["Saturday", 6, 0],
      ],
    ]);
    const items = copy.weeks[0]?.sessions[0]?.blocks[0]?.items ?? [];
    // 2.5% more of the one-rep max, five seconds more on a hold, and reps left as they are.
    expect(items[0]).toMatchObject({
      exercises: [{ sets: [{ percent: 77.5 }, { percent: 77.5 }] }],
    });
    expect(items[1]).toMatchObject({ levels: [{ exercise: { sets: [{ seconds: 15 }] } }] });
    expect(items[2]).toMatchObject({ exercises: [{ sets: [{ reps: 10 }] }] });
    expect(validateDocument(LAYOUT_SCHEMA, copy).ok).toBe(true);
    // The program it started from is not changed.
    expect(source.weeks[0]?.sessions[0]?.day).toBe(1);
    expect(source.weeks[0]?.sessions[0]?.blocks[0]?.items[0]).toMatchObject({
      exercises: [{ sets: [{ percent: 75 }, { percent: 75 }] }],
    });
    // A rep more only where a set has no load to add to.
    const byReps = harderRules().find((r) => r.id === "reps");
    if (!byReps) throw new Error("no rule adds reps");
    const reps = madeHarder(source, byReps);
    expect(reps.weeks[0]?.sessions[0]?.blocks[0]?.items[2]).toMatchObject({
      exercises: [{ sets: [{ reps: 11 }] }],
    });
    expect(reps.weeks[0]?.sessions[0]?.blocks[0]?.items[0]).toMatchObject({
      exercises: [{ sets: [{ reps: 5 }, { reps: 5 }] }],
    });
    expect(programFacts(source)).toBe("2 weeks · 3 sessions");
  });
});
