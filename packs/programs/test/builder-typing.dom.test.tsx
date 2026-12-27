// @vitest-environment happy-dom
// Typing in the program builder (findings 9, 10, 14 and 16): a number typed takes the old one's
// place, one the host would refuse is said at its field and never sent, and Enter before the bank
// has answered makes nothing in it.
import { validateDocument } from "@composable-os/sdk";
import { afterEach, expect, it } from "vitest";
import {
  type Counted,
  fillDown,
  freeLevel,
  readSetText,
  type TableColumn,
  tooMany,
} from "../client/class-builder.ts";
import { LAYOUT_SCHEMA, type Layout, type SetTarget } from "../layout.ts";
import { type BuilderScreen, cardAt, openBuilder } from "./builder-screen.tsx";

const sets: SetTarget[] = [1, 2].map(() => ({
  kind: "reps",
  reps: 8,
  load: 60,
  percent: 70,
  rpe: 8,
  tempo: "3010",
}));
const program = (): Layout => ({
  weeks: [
    {
      sessions: [
        {
          blocks: [
            {
              label: "A",
              items: [{ kind: "all", label: "A1", exercises: [{ exercise: "ex_squat", sets }] }],
            },
          ],
        },
      ],
    },
  ],
});
const bank = () => [
  { id: "ex_squat", name: "Back squat", measure: "reps" },
  { id: "ex_chin", name: "Weighted chin-up", measure: "reps" },
];

let screen: BuilderScreen | undefined;
afterEach(() => {
  screen?.close();
  screen = undefined;
});
const open = async (
  start = program(),
  exercises = bank(),
  options: Parameters<typeof openBuilder>[2] = {},
) => {
  screen = await openBuilder(start, exercises, options);
  return screen;
};
/** The program with something of its first card, or its block, made different. */
const withCard = (change: object, block: object = {}): Layout => {
  const layout = program();
  Object.assign(cardAt(layout), change);
  Object.assign(layout.weeks[0]?.sessions[0]?.blocks[0] ?? {}, block);
  return layout;
};
const typedIn = async (s: BuilderScreen, label: string, text: string) => {
  await s.type(s.field(label), text);
  await s.key("Enter");
};

it("what is typed takes the place of the number, by Tab or a click", async () => {
  const s = await open();
  await s.type(s.field("Set 1 Reps"), "5");
  await s.key("Enter");
  expect(cardAt(s.layout()).sets[0]).toMatchObject({ reps: 5 });
  const load = s.field("Set 1 Weight (kg)");
  const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 });
  load.dispatchEvent(down);
  // The press is not left to the browser, which would put the caret between two digits.
  expect(down.defaultPrevented).toBe(true);
  expect(document.activeElement).toBe(load);
  expect([load.selectionStart, load.selectionEnd]).toEqual([0, 2]);
  // Pressed again, the caret goes where the coach puts it.
  const again = new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 });
  load.dispatchEvent(again);
  expect(again.defaultPrevented).toBe(false);
});

for (const [label, typed, why] of [
  ["Set 1 Reps", "1200", "Use 1 to 999, a range like 8–12, or max."],
  ["Set 1 Reps", "82.5", "Use 1 to 999, a range like 8–12, or max."],
  ["Set 1 Weight (kg)", "-5", "Use 0.25 to 1000 kg, in steps of 0.25."],
  ["Set 1 % of best", "200", "Use 30 to 110%, in steps of 0.5."],
  ["Set 1 RPE", "hard", "Use 1 to 10, in steps of 0.5."],
  ["Set 1 Tempo", "slow", "Use four numbers or X, like 32X1."],
] as const)
  it(`${typed} in ${label} changes nothing, stays where it was typed and says why`, async () => {
    const s = await open();
    const field = s.field(label);
    await s.type(field, typed);
    await s.key("Enter");
    expect(s.layout()).toEqual(program());
    expect(field.value).toBe(typed);
    expect(field.getAttribute("aria-invalid")).toBe("true");
    const said = document.getElementById(field.getAttribute("aria-describedby") ?? "");
    expect(said?.textContent).toContain(why);
    // Escape puts the saved one back and takes the words off.
    await s.tab(field);
    await s.key("Escape");
    expect(field.value).not.toBe(typed);
    expect(s.text()).not.toContain(why);
  });

it("reads a number written with its unit, and a comma for the point", () => {
  const read = (column: Counted | TableColumn, text: string) => {
    const typed = readSetText(column, text);
    return "why" in typed ? null : typed.change;
  };
  expect(read("load", "80kg")).toEqual({ load: 80 });
  expect(read("load", "80,5")).toEqual({ load: 80.5 });
  expect(read("load", "80,125")).toBeNull();
  expect(read("load", "1,000")).toBeNull();
  expect(read("load", "")).toEqual({ load: undefined });
  expect(read("percent", "72.5 %")).toEqual({ percent: 72.5 });
  expect(read("rpe", "RPE 8,5")).toEqual({ rpe: 8.5 });
  expect(read("rpe", "@8")).toEqual({ rpe: 8 });
  expect(read("tempo", "3-1-x-0")).toEqual({ tempo: "31X0" });
  expect(read("tempo", "3-1-1")).toBeNull();
  expect(read("reps", "8 to 12")).toEqual({ kind: "reps", reps: 8, repsMax: 12 });
  expect(read("reps", "8 reps")).toEqual({ kind: "reps", reps: 8 });
  for (const text of ["8+", "10 each", "3x5", "8-1000", "0"]) expect(read("reps", text)).toBeNull();
  expect(read("time", "20 sec")).toEqual({ kind: "time", seconds: 20 });
  expect(read("time", "2 min")).toEqual({ kind: "time", seconds: 120 });
  expect(read("time", "1:75")).toBeNull();
  expect(read("distance", "100001")).toBeNull();
  // Written in ways that can mean only one thing.
  expect(read("load", "80.")).toEqual({ load: 80 });
  expect(read("load", ".5")).toEqual({ load: 0.5 });
  expect(read("load", ".")).toBeNull();
  expect(read("time", "2m")).toEqual({ kind: "time", seconds: 120 });
  expect(read("distance", "30 metres")).toEqual({ kind: "distance", metres: 30 });
  expect(read("distance", "1,000 m")).toEqual({ kind: "distance", metres: 1000 });
  expect(read("distance", "1,00")).toBeNull();
  expect(read("tempo", "3 0 1 0")).toEqual({ tempo: "3010" });
});

for (const [column, text] of [
  ["load", "80 5"],
  ["load", "62 5"],
  ["percent", "7 5"],
  ["rpe", "1 0"],
  ["reps", "8 12"],
  ["reps", "8 8 8"],
  ["time", "1 30"],
  ["time", "30 10"],
  ["distance", "10 0"],
  ["tempo", "2-0-10"],
  ["tempo", "10-1-0"],
  ["tempo", "1.5-0-1"],
  ["tempo", "30 10"],
] as const)
  it(`does not run ${text} (${column}) together into another number`, () => {
    expect(readSetText(column, text)).toHaveProperty("why");
  });

it("why a number is refused is said where it moves nothing below it", async () => {
  const s = await open();
  await typedIn(s, "Set 1 Reps", "1200");
  const said = document.querySelector("[role=alert]");
  // Beside "+ Set", in a row whose height is its own, never in the table the button is under.
  expect(said?.closest("table")).toBeNull();
  expect(
    said?.closest("[data-cos='part:programs.setFoot']")?.contains(s.button("Set") ?? null),
  ).toBe(true);
  expect(said?.textContent).toContain("Set 1 Reps");
  // A second refused number is said too, and the first is not lost.
  await typedIn(s, "Set 2 Weight (kg)", "-5");
  expect(document.querySelectorAll("[role=alert]").length).toBe(2);
});

it("a refused number keeps the cursor, and its ⌘Z leaves what was changed before alone", async () => {
  const s = await open();
  await typedIn(s, "Set 1 Weight (kg)", "70");
  const field = s.field("Set 1 Reps");
  await typedIn(s, "Set 1 Reps", "1200");
  expect(document.activeElement).toBe(field);
  expect([field.selectionStart, field.selectionEnd]).toEqual([0, 4]);
  await s.key("z", { meta: true });
  expect(cardAt(s.layout()).sets[0]).toMatchObject({ load: 70 });
  // Typed again, it is taken.
  await typedIn(s, "Set 1 Reps", "6");
  expect(cardAt(s.layout()).sets[0]).toMatchObject({ reps: 6, load: 70 });
  expect(field.getAttribute("aria-invalid")).toBeNull();
});

it("a value the set has no place for is refused, not dropped", async () => {
  const s = await open(withCard({ sets: [{ kind: "max", of: "reps" }, sets[0]] }));
  await typedIn(s, "Set 1 Tempo", "3010");
  expect(s.text()).toContain("Only a set of reps has a tempo.");
  s.close();
  const far = await open(withCard({ sets: [{ kind: "distance", metres: 100 }, sets[0]] }));
  await typedIn(far, "Set 1 % of best", "70");
  expect(far.text()).toContain("A distance has no % of best.");
});

it("a time typed over holds keeps the holds", () => {
  const holds: SetTarget[] = [{ kind: "hold", seconds: 20, holds: 3, rest: 60 }];
  const read = (text: string) => {
    const typed = readSetText("time", text, holds[0]);
    return "why" in typed ? null : fillDown(holds, 0, typed.change)[0];
  };
  expect(read("25")).toEqual({ kind: "hold", seconds: 25, holds: 3, rest: 60 });
  expect(read("11:00")).toBeNull();
  expect(read("max")).toMatchObject({ kind: "max" });
});

it("a note with line breaks, only looked at, keeps them", async () => {
  const s = await open(withCard({ coachNote: { text: "Knees out\nBrace" }, note: "One\nTwo" }));
  const before = JSON.stringify(s.layout());
  for (const label of ["Coach note", "Note"]) {
    const field = [...document.querySelectorAll("input")].find((f) =>
      f.getAttribute("aria-label")?.startsWith(label),
    );
    if (!field) throw new Error(`no ${label}: ${document.body.innerHTML.slice(0, 3000)}`);
    // As a browser holds it: one line.
    expect(field.value).not.toContain("\n");
    await s.tab(field);
    await s.key("Enter");
  }
  expect(JSON.stringify(s.layout())).toBe(before);
});

it("offers no more sets, rounds or exercises than a program holds", async () => {
  const full = await open(withCard({ sets: Array.from({ length: 12 }, () => sets[0]) }));
  await full.press("Set").catch(() => undefined);
  expect(cardAt(full.layout()).sets.length).toBe(12);
  full.close();
  const items = Array.from({ length: 12 }, (_, i) => ({
    kind: "all",
    label: `A${i + 1}`,
    exercises: [{ exercise: "ex_squat", sets }],
  }));
  const block = await open(withCard({}, { items }));
  expect(block.button("Add exercise")).toBeUndefined();
});

it("a block's setting the host would refuse is said, and never sent", async () => {
  const start = withCard({}, { format: { kind: "rounds", rounds: 3, rest: 90 } });
  const s = await open(start);
  await s.press("3 rounds · 1:30 rest");
  const rounds = s.field("Rounds");
  for (const [text, why] of [
    ["60", "Use 1 to 50."],
    ["2.5", "Use 1 to 50."],
  ] as const) {
    rounds.select();
    await s.type(rounds, text);
    expect(s.text()).toContain(why);
    await s.key("Enter");
    expect(s.layout()).toEqual(start);
  }
  // Rounds cannot be left out; the rest can.
  rounds.select();
  await s.type(rounds, "4");
  await s.key("Enter");
  expect(s.layout().weeks[0]?.sessions[0]?.blocks[0]?.format).toMatchObject({ rounds: 4 });
});

it("takes nothing the host would refuse", () => {
  const numbers = ["0", "0.1", "0.25", "1", "10", "10.5", "29", "30", "110", "111", "999", "1000"];
  const texts = [...numbers, "1001", "7200", "7201", "100000", "100001", "8-12", "max", "32X1"];
  const start: Record<Counted, SetTarget> = {
    reps: { kind: "reps", reps: 8 },
    time: { kind: "time", seconds: 30 },
    distance: { kind: "distance", metres: 30 },
  };
  let read = 0;
  for (const column of ["reps", "time", "distance", "load", "percent", "rpe", "tempo"] as const)
    for (const text of texts) {
      const typed = readSetText(column, text);
      if ("why" in typed) continue;
      read++;
      const from = column === "time" || column === "distance" ? start[column] : start.reps;
      const set = { ...from, ...typed.change };
      if (typed.change.kind === "max")
        for (const k of ["reps", "seconds"]) delete (set as never)[k];
      const layout = program();
      cardAt(layout).sets.splice(0, 2, set as SetTarget);
      expect([column, text, validateDocument(LAYOUT_SCHEMA, layout)]).toMatchObject([
        column,
        text,
        { ok: true },
      ]);
    }
  expect(read).toBeGreaterThan(30);
});

const search = async (s: BuilderScreen, words: string) => {
  await s.press("Add exercise");
  await s.type(s.field("Search exercises"), words);
};

it("Enter before the bank has answered waits, and adds the best it finds", async () => {
  const s = await open();
  await s.press("Add exercise");
  await s.answer(false);
  await s.type(s.field("Search exercises"), "weighted chi");
  await s.key("Enter");
  expect(s.made).toEqual([]);
  await s.answer(true);
  expect(s.made).toEqual([]);
  expect(JSON.stringify(s.layout())).toContain("ex_chin");
});

it("Enter before the bank has answered makes nothing when it finds nothing", async () => {
  const s = await open();
  await s.press("Add exercise");
  await s.answer(false);
  await s.type(s.field("Search exercises"), "Wieghted chin");
  await s.key("Enter");
  await s.answer(true);
  expect(s.made).toEqual([]);
  expect(s.layout()).toEqual(program());
  // Seen to be new, it is made as before.
  await s.key("Enter");
  expect(s.made).toEqual(["Wieghted chin"]);
});

it("Enter once the bank has answered still makes a new one", async () => {
  const s = await open();
  await search(s, "Sled drag");
  await s.key("Enter");
  expect(s.made).toEqual(["Sled drag"]);
});

it("Enter adds the exercise of that exact name, not the first that has it in it", async () => {
  const names = [...bank(), { id: "ex_plain", name: "Squat", measure: "reps" }];
  const s = await open(program(), names);
  await search(s, "squat");
  await s.key("Enter");
  expect(JSON.stringify(s.layout())).toContain("ex_plain");
  s.close();
  const early = await open(program(), names);
  await early.press("Add exercise");
  await early.answer(false);
  await early.type(early.field("Search exercises"), "squat");
  await early.key("Enter");
  await early.answer(true);
  expect(JSON.stringify(early.layout())).toContain("ex_plain");
});

it("an Enter the bank failed to answer is not kept for later", async () => {
  const s = await open();
  await s.press("Add exercise");
  await s.answer(false);
  await s.type(s.field("Search exercises"), "weighted chi");
  await s.key("Enter");
  await s.answer("fails");
  await s.answer(true);
  expect(s.layout()).toEqual(program());
});

it("a change made while a new exercise is being made is kept", async () => {
  const s = await open();
  await search(s, "Sled drag");
  await s.answer("finds");
  await s.key("Enter");
  await typedIn(s, "Set 1 Reps", "5");
  await s.answer(true);
  expect(s.made).toEqual(["Sled drag"]);
  expect(cardAt(s.layout()).sets[0]).toMatchObject({ reps: 5 });
  expect(JSON.stringify(s.layout())).toContain("ex_made_1");
});

const cards = (n: number, block = "A") =>
  Array.from({ length: n }, (_, i) => ({
    kind: "all" as const,
    label: `${block}${i + 1}`,
    exercises: [{ exercise: "ex_squat", sets }],
  }));
const blocks = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ label: String.fromCharCode(65 + i), items: cards(1) }));

it("says what a program has too many of, wherever the host would refuse it", () => {
  const holds = (sessions: unknown[]) => ({ weeks: [{ sessions }] }) as unknown as Layout;
  const levels = (n: number) => ({
    kind: "levels",
    label: "A1",
    levels: Array.from({ length: n }, (_, i) => ({
      mode: "one",
      level: i + 1,
      exercise: { exercise: "ex_squat", sets },
    })),
  });
  const block = (items: unknown[]) => [{ blocks: [{ label: "A", items }] }];
  const day = { blocks: [] };
  const weeksOf = (n: number) =>
    ({ weeks: Array.from({ length: n }, () => ({ sessions: [day] })) }) as unknown as Layout;
  for (const [name, most, make] of [
    ["exercises", 12, (n: number) => holds(block(cards(n)))],
    ["blocks", 10, (n: number) => holds([{ blocks: blocks(n) }])],
    ["sessions", 14, (n: number) => holds(Array.from({ length: n }, () => day))],
    ["levels", 12, (n: number) => holds(block([levels(n)]))],
    ["weeks", 52, weeksOf],
  ] as const) {
    expect(tooMany(make(most)), name).toBeNull();
    expect(validateDocument(LAYOUT_SCHEMA, make(most)).ok, name).toBe(true);
    expect(tooMany(make(most + 1)), name).toContain(`${most} ${name}`);
    expect(validateDocument(LAYOUT_SCHEMA, make(most + 1)).ok, name).toBe(false);
  }
});

it("a level added takes a number no other has", () => {
  const at = (...levels: number[]) => freeLevel(levels.map((level) => ({ level })));
  expect([at(1, 2), at(1, 3), at(1, 12), at(2, 12)]).toEqual([3, 4, 2, 1]);
});

it("a search left open adds nothing to a block that has filled since", async () => {
  const s = await open(withCard({}, { items: cards(11) }));
  await s.press("Add exercise");
  await s.type(s.field("Search exercises"), "weighted");
  const card = s.layout();
  await s.press("More for A1");
  await s.press("Duplicate");
  const items = () => s.layout().weeks[0]?.sessions[0]?.blocks[0]?.items ?? [];
  expect(s.layout()).not.toBe(card);
  expect(items().length).toBe(12);
  expect(() => s.field("Search exercises")).toThrow();
  expect(s.button("Duplicate")).toBeUndefined();
});

it("a session more than a week holds is not made, and why is said", async () => {
  const start = program();
  const first = start.weeks[0];
  if (first) first.sessions = Array.from({ length: 14 }, () => ({ blocks: [] }));
  const s = await open(start);
  await s.press("Add a session");
  expect(s.layout().weeks[0]?.sessions.length).toBe(14);
  expect(s.text()).toContain("A week holds 14 sessions");
});

it("a week more than a program holds is not made, why is said, and the week open stays", async () => {
  const start = program();
  const first = start.weeks[0];
  if (first) start.weeks = Array.from({ length: 52 }, () => structuredClone(first));
  const s = await open(start);
  await s.press("Add a week");
  expect(s.layout().weeks.length).toBe(52);
  expect(s.text()).toContain("A program holds 52 weeks");
  expect(s.field("Set 1 Reps").value).toBe("8");
});

it("a refused number goes with its exercise, not to the next one's card", async () => {
  const [one, two] = cards(2);
  if (two) two.exercises = [{ exercise: "ex_chin", sets }];
  const s = await open(withCard({}, { items: [one, two] }));
  await typedIn(s, "Set 1 Reps", "1200");
  await s.press("More for A1");
  await s.press("Remove");
  expect(s.text()).toContain("Weighted chin-up");
  expect(s.field("Set 1 Reps").value).toBe("8");
  expect(document.querySelector("[role=alert]")).toBeNull();
});

it.each(["once its results are in", "pressed before they are"])(
  "Browse all: Enter adds the exercise of that exact name, %s",
  async (when) => {
    const s = await open(program(), [
      ...bank(),
      { id: "ex_plain", name: "Squat", measure: "reps" },
    ]);
    await search(s, "squat");
    await s.press("Browse all");
    await s.type(s.field("Search exercises"), "squat");
    /** The box asks the bank once the typing rests. */
    const rest = () => s.wait(400);
    if (when !== "pressed before they are") await rest();
    await s.key("Enter");
    await rest();
    expect(JSON.stringify(s.layout())).toContain("ex_plain");
  },
);

it("Browse all: Enter adds the exercise of that exact name before a progression of it", async () => {
  const s = await open(program(), [...bank(), { id: "ex_plain", name: "Squat", measure: "reps" }], {
    progressions: [
      { id: "prog_1", values: { name: "Squat", ladder: { levels: [{ exercise: "ex_chin" }] } } },
    ],
  });
  await search(s, "squat");
  await s.press("Browse all");
  await s.type(s.field("Search exercises"), "squat");
  await s.wait(400);
  await s.key("Enter");
  expect(JSON.stringify(s.layout())).toContain("ex_plain");
});
