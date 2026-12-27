// @vitest-environment happy-dom
// Typing in the program builder (findings 9, 10, 14 and 16): a number typed takes the old one's
// place, one the host would refuse is said at its field and never sent, and Enter before the bank
// has answered makes nothing in it.
import { validateDocument } from "@composable-os/sdk";
import { afterEach, expect, it } from "vitest";
import { type Counted, readSetText, type TableColumn } from "../client/class-builder.ts";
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
const open = async () => {
  screen = await openBuilder(program(), bank());
  return screen;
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
    expect(said?.textContent).toBe(why);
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
