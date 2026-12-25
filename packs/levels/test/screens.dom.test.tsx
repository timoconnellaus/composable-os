// The Levels screens pressed through, over the pack's own tools in the in-memory host: a manager
// sets up six belts in one sitting and an induction by itself, a coach ticks, undoes and moves
// someone up, and a member reads their own, on the website and in the app.
import type { TestHost } from "@composable-os/sdk/testing";
import { act, type ReactNode, useCallback, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClassLevels } from "../blocks/levels-class/class-levels.tsx";
import { MyLevels } from "../blocks/levels-mine/my-levels.tsx";
import { levelsPart, MyLevelsScreen } from "../blocks/levels-native-mine/my-levels.tsx";
import { LevelsPeople } from "../blocks/levels-people/levels-people.tsx";
import { LevelsSetup } from "../blocks/levels-setup/setup.tsx";
import {
  createLevelsHooks,
  LEVELS_HOOKS_CALL,
  type LevelsHooks,
  type Mine,
  type SetUp,
} from "../client/index.ts";
import { attendedBy, hostOf, run } from "./host.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Call = (input: unknown) => Promise<unknown>;

/** Reads when it is drawn, when what it asks changes, and when asked again. */
function useQuery({
  call,
  input,
  enabled = true,
}: {
  call: Call;
  input: unknown;
  enabled?: boolean;
}) {
  const key = JSON.stringify(input);
  const [state, setState] = useState<{ key?: string; data?: unknown; error?: unknown }>({});
  const refetch = useCallback(async () => {
    try {
      setState({ key, data: await call(JSON.parse(key)) });
    } catch (error) {
      setState({ key, error });
    }
  }, [call, key]);
  useEffect(() => {
    if (enabled) void refetch();
  }, [enabled, refetch]);
  const here = state.key === key;
  return {
    data: here ? state.data : undefined,
    error: here ? (state.error ?? null) : null,
    isPending: enabled && !here,
    refetch,
  };
}
const useMutation = ({ call }: { call: Call }) => ({
  isPending: false,
  error: null,
  mutateAsync: call,
});

/** What a screen has asked the host and not heard back. */
let waiting = 0;

/** The pack's hooks over the host's tools, or over the answers given. */
function hooksOver(host: TestHost, answers: Record<string, unknown> = {}): LevelsHooks {
  const names = [...new Set(Object.values(LEVELS_HOOKS_CALL).flat())];
  const calls = Object.fromEntries(
    names.map((name): [string, Call] => [
      name,
      async (input) => {
        if (name in answers) return answers[name];
        waiting += 1;
        try {
          // An answer reaches a screen as JSON, never as the host's own objects.
          return JSON.parse(JSON.stringify(await run(host, name.replace("x.levels.", ""), input)));
        } finally {
          waiting -= 1;
        }
      },
    ]),
  );
  const client = {
    operations: calls,
    query: (name: string, input: unknown) => ({ call: calls[name], input }),
    mutation: (name: string) => ({ call: calls[name] }),
  };
  return createLevelsHooks(
    { useQuery, useMutation } as never,
    client as never,
  ) as unknown as LevelsHooks;
}

let root: Root | null = null;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-25T01:00:00.000Z"));
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.useRealTimers();
});

/** Waits until the host has answered all that was asked, however slow the machine. */
const settled = () =>
  act(async () => {
    let quiet = 0;
    while (quiet < 2) {
      await new Promise((done) => setTimeout(done, 10));
      quiet = waiting === 0 ? quiet + 1 : 0;
    }
  });
async function mount(node: ReactNode) {
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root?.render(node));
  await settled();
}
const words = () => document.body.textContent ?? "";
const named = (element: Element) =>
  element.getAttribute("aria-label") ?? element.textContent?.trim() ?? "";
function button(name: string): HTMLElement {
  const all = [...document.querySelectorAll<HTMLElement>("button")];
  const found = all.find((b) => named(b) === name) ?? all.find((b) => named(b).startsWith(name));
  if (!found) throw new Error(`no button "${name}" among: ${all.map(named).join(" | ")}`);
  return found;
}
async function press(name: string | HTMLElement) {
  const element = typeof name === "string" ? button(name) : name;
  await act(async () => element.click());
  await settled();
}
function field(label: string): HTMLInputElement {
  const labelled = [...document.querySelectorAll("label")].find((l) => l.textContent === label);
  const found =
    (labelled?.htmlFor ? document.getElementById(labelled.htmlFor) : null) ??
    [...document.querySelectorAll("input")].find((i) => i.getAttribute("aria-label") === label);
  if (!found) throw new Error(`no field "${label}"`);
  return found as HTMLInputElement;
}
async function type(label: string, value: string) {
  const input = field(label);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const setsOf = async (host: TestHost) => (await run<SetUp>(host, "sets", {})).sets;

describe("setting up", () => {
  it("six belts with their skills in one sitting", async () => {
    const host = hostOf();
    await mount(<LevelsSetup levels={hooksOver(host)} />);
    // Nothing there yet: it opens on what to start from.
    await press("Belts");
    await type("Name", "Juniors");
    const wanted = {
      "Yellow belt": ["Forward roll", "Side fall"],
      "Orange belt": ["Hip throw"],
      "Green belt": ["Shoulder throw"],
      "Blue belt": ["Sweep"],
      "Black belt": ["Teach a class"],
    };
    for (const [belt, skills] of Object.entries(wanted)) {
      await press(belt);
      expect(words()).toContain(`To reach ${belt}`);
      for (const skill of skills) {
        await type("Add a skill", skill);
        await press("Add");
      }
      await type("At least classes at the level before", "15");
    }
    await press("Save");
    expect(words()).toContain("Saved");
    const [set] = await setsOf(host);
    expect(set?.name).toBe("Juniors");
    expect(set?.levels).toHaveLength(6);
    expect(
      Object.fromEntries(
        set?.levels.slice(1).map((l) => [l.name, l.skills.map((s) => s.name)]) ?? [],
      ),
    ).toEqual(wanted);
    expect(set?.levels.map((l) => l.classesNeeded)).toEqual([null, 15, 15, 15, 15, 15]);
    // Saved twice is still one set of six.
    await press("Save");
    expect((await setsOf(host)).map((s) => s.levels.length)).toEqual([6]);
  });

  it("one skill by itself", async () => {
    const host = hostOf();
    await mount(<LevelsSetup levels={hooksOver(host)} />);
    await press("One skill");
    await type("Name", "Induction");
    await press("Save");
    expect(await setsOf(host)).toMatchObject([
      { name: "Induction", kind: "skill", levels: [], skill: { name: "Induction" } },
    ]);
  });

  it("says what to put right beside it, and saves nothing", async () => {
    const host = hostOf();
    await mount(<LevelsSetup levels={hooksOver(host)} />);
    await press("Belts");
    await press("Save");
    expect(words()).toContain("Add a name");
    await type("Name", "Juniors");
    await press("Orange belt");
    await type("At least classes at the level before", "lots");
    await press("White belt");
    await press("Save");
    // It opens the level that is wrong.
    expect(words()).toContain("To reach Orange belt");
    expect(words()).toContain("Use a whole number from 1 to 1000");
    expect(await setsOf(host)).toEqual([]);
  });

  it("asks nothing about classes where the business has none", async () => {
    await mount(<LevelsSetup levels={hooksOver(hostOf({ withoutBookings: true }))} />);
    await press("Belts");
    await press("Yellow belt");
    expect(words()).not.toContain("classes at the level before");
    expect(words()).toContain("Time at that level");
  });
});

/** Juniors, with Leo a white belt since October who has come to `came` classes. */
async function juniors(came: number) {
  const { classes, bookings } = attendedBy("per_leo", came, "2026-11-01");
  const tonight = {
    id: "cls_tonight",
    title: "Juniors",
    startsAt: "2026-12-25T06:00:00.000Z",
    timezone: "Australia/Sydney",
    classType: "ct_juniors",
  };
  const booked = ["per_leo", "per_ava"].map((person) => ({
    id: `bkg_${person}`,
    class: "cls_tonight",
    person,
    state: "booked",
  }));
  const host = hostOf({ classes: [...classes, tonight], bookings: [...bookings, ...booked] });
  const { set } = await run<{ set: SetUp["sets"][number] }>(host, "save", {
    name: "Juniors",
    kind: "levels",
    style: "belt",
    levels: [
      { name: "White belt", color: "#ffffff" },
      {
        name: "Yellow belt",
        color: "#ffd43b",
        classesNeeded: 15,
        skills: [{ name: "Forward roll" }, { name: "Side fall" }],
      },
    ],
  });
  await run(host, "move", {
    personId: "per_leo",
    levelId: set.levels[0]?.id,
    since: "2026-10-01",
  });
  return { host, set };
}
const box = (skill: string) => {
  const label = [...document.querySelectorAll("label")].find((l) => l.textContent === skill);
  const found = label?.htmlFor ? document.getElementById(label.htmlFor) : null;
  if (!found) throw new Error(`no tick for ${skill}`);
  return found;
};
const ticked = (skill: string) => box(skill).getAttribute("aria-checked");

describe("a coach, on a class", () => {
  it("sees people by level, ticks in one press with Undo, and moves someone up with Undo", async () => {
    const { host } = await juniors(15);
    await mount(<ClassLevels levels={hooksOver(host)} classId="cls_tonight" />);
    expect(words()).toContain("15 of 15 classes · 0 of 2 skills");
    expect(document.querySelector('section[aria-label="No level yet"]')?.textContent).toContain(
      "Ava Nair",
    );
    expect(words()).not.toContain("Ready");
    await press("Leo Nair");
    await press(box("Forward roll"));
    expect(ticked("Forward roll")).toBe("true");
    await press("Undo");
    expect(ticked("Forward roll")).toBe("false");
    await press(box("Forward roll"));
    await press(box("Side fall"));
    expect(words()).toContain("Ready");
    await press("Move up");
    expect(words()).toContain("Leo Nair is now at Yellow belt");
    expect(words()).toContain("At the top level");
    await press("Undo");
    expect(words()).toContain("For Yellow belt");
    expect(ticked("Side fall")).toBe("true");
  });

  it("can move up someone who is not ready, and is told what is not done", async () => {
    const { host } = await juniors(14);
    await mount(<ClassLevels levels={hooksOver(host)} classId="cls_tonight" />);
    await press("Leo Nair");
    expect(words()).toContain("Not done yet: 14 of 15 classes, Forward roll, Side fall");
    await press("Move up");
    expect(words()).toContain("Leo Nair is now at Yellow belt");
  });

  it("finds someone by name and gives them their first level", async () => {
    const { host } = await juniors(0);
    await mount(<LevelsPeople levels={hooksOver(host)} />);
    await press("Add a person");
    await type("Name", "sam");
    await settled();
    await press("Sam Okoro");
    await press("Start at White belt");
    expect(words()).toContain("Sam Okoro is now at White belt");
  });
});

describe("a member", () => {
  const next = {
    id: "l2",
    name: "Orange belt",
    color: "#ff8a3d",
    stripes: 0,
    movedBy: "coach" as const,
    classes: { attended: 14, needed: 15 },
    time: null,
    skills: ["Forward roll", "Side fall"].map((name, i) => ({
      id: name,
      name,
      video: null,
      done: i === 0,
      doneId: null,
      doneOn: i === 0 ? "2026-12-01" : null,
      runsOut: null,
    })),
    ready: false,
  };
  const level = {
    id: "l1",
    name: "Yellow belt",
    color: "#ffd43b",
    stripes: 0,
    standingId: "s1",
    since: "2026-10-24",
  };
  const answer = (people: Mine["people"]) => ({ "x.levels.mine": { people } });
  const leo = {
    personId: "per_leo",
    name: "Leo Nair",
    self: false,
    sets: [
      {
        setId: "s",
        set: "Juniors",
        kind: "levels" as const,
        style: "belt" as const,
        level,
        next,
        skill: null,
      },
    ],
  };

  it("reads where their child is and what is left, on the website and in the app", async () => {
    const hooks = hooksOver(hostOf(), answer([leo] as never));
    for (const screen of [
      <MyLevels key="web" levels={hooks} />,
      <MyLevelsScreen key="app" levels={hooks} />,
    ]) {
      await mount(screen);
      expect(words()).toContain("Leo");
      expect(words()).toContain("Juniors · Since 24 Oct 2026");
      expect(words()).toContain("14 of 15");
      expect(words()).toMatch(/Side fall\s*Not yet/);
      expect(words()).not.toContain("Ready");
      await act(async () => root?.unmount());
      document.body.innerHTML = "";
    }
    root = null;
  });

  it("draws nothing on the Training tab for someone with no level", async () => {
    const part = levelsPart(hooksOver(hostOf(), answer([])));
    await mount(part.render({ show: () => {}, open: () => {}, from: "Training" }));
    expect(words()).toBe("");
  });
});
