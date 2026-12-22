// Today's checklists, pressed and typed in as a person does (ADR 0651), in a DOM (happy-dom under
// Node; test/vitest.dom.config.ts), on the web and in the app. What matters to a business here:
// a tick says exactly what the person did (the step, done or not, their words, for whom) and
// nothing else; the host's refusal is shown where it happened and never as ticked; nobody is
// offered what the host will not let them do (someone else's tick, a finished day, finishing with
// a required step left); and what someone wrote does not stay on a screen that was left.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TodaysChecklistsScreen } from "../blocks/dailychecks-native-today/today-screen.tsx";
import { TodaysChecklists } from "../blocks/dailychecks-today/today.tsx";
import type { DailyChecksHooks, DayItem, Today } from "../client/index.ts";
import { ANN, DATE, itemOf, MAX, openItem, refusal, runOf, SAM, tickOf, ZONE } from "./fixtures.ts";
// The app going to the background (the shim's hand on the phone); the real module has no such thing.
import { appStateBecomes } from "./react-native-shim.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Sent = Record<string, unknown>;

/** The hooks a screen is handed, answering as the host did and keeping what was sent. */
function hooksFor(
  today: Partial<Today> & { items: DayItem[] },
  over: {
    tick?: (input: Sent) => Promise<unknown>;
    done?: (input: Sent) => Promise<unknown>;
    doers?: { id: string; name: string }[];
    error?: unknown;
    pending?: boolean;
  } = {},
) {
  const tick = vi.fn(over.tick ?? (async () => ({ finished: false })));
  const done = vi.fn(over.done ?? (async () => ({ state: "done" })));
  const refetch = vi.fn(async () => undefined);
  const tickReset = vi.fn();
  const doneReset = vi.fn();
  const dayAsked = vi.fn();
  const data: Today = { zone: ZONE, date: DATE, you: SAM, youManage: false, ...today };
  const hooks = {
    useToday: () =>
      over.pending
        ? { data: undefined, error: null, isPending: true, refetch }
        : over.error
          ? { data: undefined, error: over.error, isPending: false, refetch }
          : { data, error: null, isPending: false, refetch },
    useDay: (input: unknown) => {
      dayAsked(input);
      return {
        data: input
          ? { item: data.items[0], zone: ZONE, doers: over.doers ?? null, you: data.you }
          : undefined,
        error: null,
        isPending: false,
      };
    },
    useTick: () => ({ mutateAsync: tick, reset: tickReset, isPending: false }),
    useDone: () => ({ mutateAsync: done, reset: doneReset, isPending: false }),
  } as unknown as DailyChecksHooks;
  return { hooks, tick, done, refetch, tickReset, doneReset, dayAsked };
}

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

async function mount(node: ReactNode): Promise<HTMLElement> {
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root?.render(node));
  return container;
}

async function press(element: Element | null | undefined) {
  expect(element, "the button").toBeTruthy();
  await act(async () => {
    element?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

/** Types into a field as a person does (React reads the input's own setter). */
async function type(element: Element | null | undefined, value: string) {
  expect(element, "the field").toBeTruthy();
  const input = element as HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

/** Chooses whom to tick as, from the "Ticking as" list, by the keyboard. */
async function tickAs(c: ParentNode, name: string) {
  const trigger = c.querySelector('[role="combobox"]') as HTMLElement | null;
  expect(trigger, "the Ticking as list").toBeTruthy();
  await act(async () => {
    trigger?.focus();
    trigger?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
  const option = [...document.querySelectorAll('[role="option"]')].find(
    (o) => o.textContent === name,
  ) as HTMLElement | undefined;
  expect(option, `${name} in the list`).toBeTruthy();
  await act(async () => {
    option?.focus();
    option?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
}
const offered = async (c: ParentNode) => {
  const trigger = c.querySelector('[role="combobox"]') as HTMLElement;
  await act(async () => {
    trigger.focus();
    trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
  return [...document.querySelectorAll('[role="option"]')].map((o) => o.textContent);
};

const labelled = (c: ParentNode, label: string) => c.querySelector(`[aria-label="${label}"]`);
const step = (c: ParentNode, position: number) => c.querySelector(`[data-step="${position}"]`);
const status = (c: ParentNode) => c.querySelector('[role="status"]')?.textContent ?? null;

describe("ticking a step on the web", () => {
  it("sends the step as done, and nothing the person did not give", async () => {
    const h = hooksFor({ items: [itemOf()] });
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    await press(labelled(c, "Tick Lights on done"));
    expect(h.tick.mock.calls).toEqual([
      [{ template: "ckl_open", date: DATE, step: 0, state: "done" }],
    ]);
    expect(status(c)).toBe("Ticked.");
    // The day is read again from the host, and what was sent is forgotten.
    expect(h.refetch).toHaveBeenCalledTimes(1);
    expect(h.tickReset).toHaveBeenCalledTimes(1);
  });

  it("sends the note with a done tick, without the spaces around it, and then clears the field", async () => {
    const h = hooksFor({ items: [itemOf()] });
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    const note = labelled(c, "Note on Note the fridge's temperature") as HTMLInputElement;
    await type(note, "  3 degrees ");
    await press(labelled(c, "Tick Note the fridge's temperature done"));
    expect(h.tick.mock.calls[0]?.[0]).toEqual({
      template: "ckl_open",
      date: DATE,
      step: 1,
      state: "done",
      note: "3 degrees",
    });
    expect(note.value).toBe("");
  });

  it("a note of spaces alone is not sent as a note", async () => {
    const h = hooksFor({ items: [itemOf()] });
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    await type(labelled(c, "Note on Lights on"), "   ");
    await press(labelled(c, "Tick Lights on done"));
    expect(h.tick.mock.calls[0]?.[0]).toEqual({
      template: "ckl_open",
      date: DATE,
      step: 0,
      state: "done",
    });
  });

  it("says which steps are required and which ask for a note", async () => {
    const c = await mount(<TodaysChecklists dailychecks={hooksFor({ items: [itemOf()] }).hooks} />);
    expect(step(c, 0)?.textContent).toContain("Required");
    expect(step(c, 1)?.textContent).toContain("Required · asks for a note");
    expect(step(c, 1)?.textContent).toContain("Note (needed to tick it done)");
    expect(step(c, 2)?.textContent).toContain("Optional");
    expect(step(c, 2)?.textContent).toContain("Note (optional)");
  });

  it("not done asks why first and sends nothing until it is saved, then sends the why and no note", async () => {
    const h = hooksFor({ items: [itemOf()] });
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    // A note typed for done is not sent with a not-done tick.
    await type(labelled(c, "Note on Lights on"), "typed by mistake");
    expect(labelled(c, "Why Lights on was not done")).toBeNull();
    await press(labelled(c, "Mark Lights on not done"));
    expect(h.tick).not.toHaveBeenCalled();
    await type(labelled(c, "Why Lights on was not done"), " Globe blown ");
    await press(labelled(c, "Save Lights on as not done"));
    expect(h.tick.mock.calls).toEqual([
      [{ template: "ckl_open", date: DATE, step: 0, state: "not_done", why: "Globe blown" }],
    ]);
    // Saved: the step is back to how it started, the why gone from the screen.
    expect(labelled(c, "Why Lights on was not done")).toBeNull();
  });

  it("clearing is offered only on a ticked step, and sends a clearing", async () => {
    const h = hooksFor({ items: [openItem([tickOf(), null, null])] });
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    expect(labelled(c, "Clear the tick of Note the fridge's temperature")).toBeNull();
    await press(labelled(c, "Clear the tick of Lights on"));
    expect(h.tick.mock.calls).toEqual([
      [{ template: "ckl_open", date: DATE, step: 0, state: "clear" }],
    ]);
    expect(status(c)).toBe("Tick cleared.");
  });

  it("ticks the checklist that was pressed when two are due", async () => {
    const closing = itemOf({
      template: { id: "ckl_close", name: "Closing down", purpose: "Before the alarm is set" },
      dueBy: "21:00",
      dueAt: "2026-06-02T11:00:00.000Z",
      preview: [{ text: "Lock the back door", required: true, asksNote: false }],
    });
    const h = hooksFor({ items: [itemOf(), closing] });
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    const second = c.querySelector('[data-day-checklist="ckl_close"]');
    expect(second?.textContent).toContain("Before the alarm is set");
    expect(second?.textContent).toContain("Due by 9:00 pm");
    await press(labelled(c, "Tick Lock the back door done"));
    expect(h.tick.mock.calls[0]?.[0]).toMatchObject({ template: "ckl_close", step: 0 });
    // Said on the one that was ticked, not on the other.
    expect(status(second as Element)).toBe("Ticked.");
    expect(status(c.querySelector('[data-day-checklist="ckl_open"]') as Element)).toBeNull();
  });
});

describe("the host's refusal on the web", () => {
  it("is shown on the step it was for, never as ticked, and what was typed stays to send again", async () => {
    const words = "This step asks for a note before it is ticked done.";
    const h = hooksFor(
      { items: [itemOf()] },
      {
        tick: async () => {
          throw refusal("checklist_note_needed", words);
        },
      },
    );
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    await type(labelled(c, "Note on Lights on"), "kept");
    await press(labelled(c, "Tick Note the fridge's temperature done"));
    const shown = step(c, 1)?.querySelector("[data-refusal]");
    expect(shown?.getAttribute("data-refusal")).toBe("checklist_note_needed");
    expect(shown?.textContent).toContain(words);
    expect(step(c, 0)?.querySelector("[data-refusal]")).toBeNull();
    expect(status(c)).toBeNull();
    expect(c.textContent).not.toContain("Ticked.");
    expect((labelled(c, "Note on Lights on") as HTMLInputElement).value).toBe("kept");
    // What was sent is forgotten and the day read again, refused or not.
    expect(h.tickReset).toHaveBeenCalledTimes(1);
    expect(h.refetch).toHaveBeenCalledTimes(1);
  });

  it("a refusal goes away when the next tick works", async () => {
    let first = true;
    const h = hooksFor(
      { items: [itemOf()] },
      {
        tick: async () => {
          if (first) {
            first = false;
            throw refusal("checklist_window", "It is not open yet.");
          }
          return { finished: false };
        },
      },
    );
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    await press(labelled(c, "Tick Lights on done"));
    expect(c.querySelector("[data-refusal]")).toBeTruthy();
    await press(labelled(c, "Tick Lights on done"));
    expect(c.querySelector("[data-refusal]")).toBeNull();
    expect(status(c)).toBe("Ticked.");
  });

  it("no connection is said as that, with the step still there to tick again", async () => {
    const h = hooksFor(
      { items: [itemOf()] },
      {
        tick: async () => {
          throw Object.assign(new Error("Failed to fetch"), { name: "NetworkError" });
        },
      },
    );
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    await press(labelled(c, "Tick Lights on done"));
    expect(c.querySelector('[data-refusal="network"]')?.textContent).toContain(
      "Check your connection and try again",
    );
    expect(labelled(c, "Tick Lights on done")).toBeTruthy();
  });

  it("a refusal to finish is shown under the checklist, not on a step", async () => {
    const item = openItem([tickOf(), tickOf(), null]);
    const h = hooksFor(
      { items: [item] },
      {
        done: async () => {
          throw refusal("checklist_closed", "It was finished a moment ago.");
        },
      },
    );
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    await press(labelled(c, "Finish Opening up with the optional steps left"));
    const shown = c.querySelector('[data-refusal="checklist_closed"]');
    expect(shown?.textContent).toContain("It was finished a moment ago.");
    expect(shown?.closest("[data-step]")).toBeNull();
    expect(c.textContent).not.toContain("Finished. It does not change now.");
  });
});

describe("finishing with optional steps left, on the web", () => {
  const finish = (c: ParentNode) => labelled(c, "Finish Opening up with the optional steps left");

  it("is not offered while a required step is left", async () => {
    const c = await mount(
      <TodaysChecklists
        dailychecks={hooksFor({ items: [openItem([tickOf(), null, null])] }).hooks}
      />,
    );
    expect(finish(c)).toBeNull();
    const fresh = await mount(
      <TodaysChecklists dailychecks={hooksFor({ items: [itemOf()] }).hooks} />,
    );
    expect(finish(fresh)).toBeNull();
  });

  it("is offered once every required step is ticked, and sends the checklist and day alone", async () => {
    const h = hooksFor({ items: [openItem([tickOf(), tickOf({ note: "3 degrees" }), null])] });
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    await press(finish(c));
    expect(h.done.mock.calls).toEqual([[{ template: "ckl_open", date: DATE }]]);
    expect(h.tick).not.toHaveBeenCalled();
    expect(status(c)).toBe("Finished. It does not change now.");
    expect(h.doneReset).toHaveBeenCalledTimes(1);
  });

  it("a required step ticked not done counts as ticked: the host decides if that finishes it", async () => {
    const notDone = tickOf({ state: "not_done", done: false, why: "Globe blown" });
    const c = await mount(
      <TodaysChecklists
        dailychecks={hooksFor({ items: [openItem([notDone, tickOf(), null])] }).hooks}
      />,
    );
    expect(finish(c)).toBeTruthy();
    expect(step(c, 0)?.getAttribute("data-ticked")).toBe("not_done");
    expect(step(c, 0)?.textContent).toContain("Not done: Ticked by Sam");
    expect(step(c, 0)?.textContent).toContain("Why: Globe blown");
  });
});

describe("what nobody is offered on the web", () => {
  it("a finished day: who finished it and when in the business's time, and nothing to press", async () => {
    const item = itemOf({
      state: "done",
      canTick: false,
      preview: null,
      run: runOf([tickOf(), tickOf({ note: "3 degrees" }), null], {
        state: "done",
        closedAt: "2026-06-01T22:40:00.000Z",
        closedBy: SAM,
        closedByName: "Sam",
      }),
    });
    const h = hooksFor({ items: [item] });
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    expect(c.querySelector('[data-finished="true"]')?.textContent).toBe("Done by Sam at 8:40 am");
    expect(c.querySelector('[data-checklist-state="done"]')?.textContent).toBe("Done");
    expect(c.querySelectorAll("button")).toHaveLength(0);
    expect(c.querySelectorAll("input")).toHaveLength(0);
    expect(step(c, 1)?.textContent).toContain("Note: 3 degrees");
    expect(step(c, 0)?.textContent).toContain("Done: Ticked by Sam · 8:15 am");
  });

  it("a missed day: says missed, marks the steps nobody ticked, and nothing to press", async () => {
    const run = runOf([tickOf(), null, null], { state: "missed" });
    for (const s of run.steps) s.missed = !s.tick;
    const c = await mount(
      <TodaysChecklists
        dailychecks={
          hooksFor({ items: [itemOf({ state: "missed", canTick: false, preview: null, run })] })
            .hooks
        }
      />,
    );
    expect(c.querySelector("[data-checklist-state]")?.textContent).toBe("Missed");
    expect(step(c, 0)?.getAttribute("data-missed")).toBeNull();
    expect(step(c, 1)?.getAttribute("data-missed")).toBe("true");
    expect(step(c, 1)?.textContent).toContain("Missed");
    expect(c.querySelectorAll("button")).toHaveLength(0);
  });

  it("someone else's tick: read, with nothing to change it, while their own steps stay open", async () => {
    const anns = tickOf({ by: ANN, byName: "Ann", label: "Ticked by Ann" });
    const h = hooksFor({ items: [openItem([anns, null, null])] });
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    expect(step(c, 0)?.textContent).toContain("Done: Ticked by Ann");
    expect(step(c, 0)?.querySelectorAll("button, input")).toHaveLength(0);
    expect(labelled(c, "Tick Note the fridge's temperature done")).toBeTruthy();
  });

  it("words on a tick the host withheld: told they are private, and shown none of them", async () => {
    const anns = tickOf({ by: ANN, byName: "Ann", label: "Ticked by Ann", withheld: true });
    const c = await mount(
      <TodaysChecklists dailychecks={hooksFor({ items: [openItem([anns, null, null])] }).hooks} />,
    );
    expect(step(c, 0)?.textContent).toContain(
      "What they wrote is theirs and whoever manages checklists' to read.",
    );
    expect(step(c, 0)?.textContent).not.toContain("Note:");
    expect(step(c, 0)?.textContent).not.toContain("Why:");
  });

  it("someone who only does checklists is never offered ticking for someone, and who may do it is not read", async () => {
    const h = hooksFor({ items: [itemOf()] });
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    expect(c.textContent).not.toContain("Ticking as");
    expect(h.dayAsked.mock.calls.every(([input]) => input === null)).toBe(true);
  });
});

describe("the day as a whole on the web", () => {
  it("says when it is due in the business's time zone, and when it is past due", async () => {
    const c = await mount(
      <TodaysChecklists dailychecks={hooksFor({ items: [itemOf({ late: true })] }).hooks} />,
    );
    // 23:00 UTC on 1 June is 9:00 am on 2 June in Sydney; the device here is in UTC.
    expect(c.textContent).toContain("Due by 9:00 am");
    expect(c.querySelector('[data-late="true"]')?.textContent).toBe("Past due");
    expect(c.querySelector("[data-checklist-state]")?.textContent).toBe("Not started");
  });

  it("a checklist with no time to be done by shows none, and a late finish says done late", async () => {
    const lateDone = itemOf({
      state: "done",
      late: true,
      canTick: false,
      dueBy: null,
      dueAt: null,
      preview: null,
      run: runOf([tickOf(), tickOf(), tickOf()], {
        state: "done",
        closedAt: "2026-06-01T23:30:00.000Z",
        closedBy: SAM,
        closedByName: "Sam",
      }),
    });
    const c = await mount(<TodaysChecklists dailychecks={hooksFor({ items: [lateDone] }).hooks} />);
    expect(c.textContent).not.toContain("Due by");
    expect(c.querySelector('[data-late="true"]')?.textContent).toBe("Done late");
    expect(c.querySelector('[data-finished="true"]')?.textContent).toBe(
      "Done by Sam at 9:30 am (after it was due)",
    );
  });

  it("nothing due says so", async () => {
    const c = await mount(<TodaysChecklists dailychecks={hooksFor({ items: [] }).hooks} />);
    expect(c.querySelector('[data-empty="today"]')?.textContent).toContain(
      "Nothing is due for you today.",
    );
    expect(c.querySelectorAll("[data-day-checklist]")).toHaveLength(0);
  });

  it("while it loads it says so, and never that nothing is due", async () => {
    const c = await mount(
      <TodaysChecklists dailychecks={hooksFor({ items: [] }, { pending: true }).hooks} />,
    );
    expect(c.querySelector('[aria-busy="true"]')?.textContent).toContain("Loading");
    expect(c.textContent).not.toContain("Nothing is due");
  });

  it("when the day cannot be read it says why, and never that nothing is due", async () => {
    const offline = Object.assign(new Error("Failed to fetch"), { name: "NetworkError" });
    const c = await mount(
      <TodaysChecklists dailychecks={hooksFor({ items: [] }, { error: offline }).hooks} />,
    );
    expect(c.querySelector('[data-refusal="network"]')?.textContent).toContain(
      "We could not reach the business just now.",
    );
    expect(c.textContent).not.toContain("Nothing is due");
  });
});

describe("what was written, when the page is left (web)", () => {
  it("is gone from the screen, and the day is read again before it is shown to whoever comes back", async () => {
    let read: (() => void) | undefined;
    const h = hooksFor({ items: [itemOf()] });
    h.refetch.mockImplementation(() => new Promise<undefined>((r) => (read = () => r(undefined))));
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    await type(labelled(c, "Note on Lights on"), "Key is under the mat");
    await act(async () => {
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(c.querySelectorAll("[data-day-checklist]")).toHaveLength(0);
    expect(c.querySelectorAll("input")).toHaveLength(0);
    // Back is pressed: the browser brings the page back as it was left.
    await act(async () => {
      window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
    });
    expect(h.refetch).toHaveBeenCalledTimes(1);
    expect(c.querySelectorAll("[data-day-checklist]")).toHaveLength(0);
    expect(c.textContent).toContain("Loading");
    await act(async () => read?.());
    expect(c.querySelectorAll("[data-day-checklist]")).toHaveLength(1);
    expect((labelled(c, "Note on Lights on") as HTMLInputElement).value).toBe("");
  });
});

describe("someone who manages checklists, on the web", () => {
  const DOERS = [
    { id: ANN, name: "Ann" },
    { id: MAX, name: "Max" },
    { id: SAM, name: "Sam" },
  ];

  it("may change someone else's tick, and reads who may do the checklist from the host", async () => {
    const anns = tickOf({ by: ANN, byName: "Ann", label: "Ticked by Ann" });
    const h = hooksFor(
      { items: [openItem([anns, null, null])], youManage: true },
      { doers: DOERS },
    );
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    expect(c.textContent).toContain("Ticking as");
    expect(h.dayAsked).toHaveBeenCalledWith({ template: "ckl_open", date: DATE });
    await press(labelled(c, "Clear the tick of Lights on"));
    // Ticking as themselves: no one named.
    expect(h.tick.mock.calls).toEqual([
      [{ template: "ckl_open", date: DATE, step: 0, state: "clear" }],
    ]);
  });

  it("is offered themselves and each person who may do it, once each", async () => {
    const h = hooksFor({ items: [itemOf()], youManage: true }, { doers: DOERS });
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    expect(await offered(c)).toEqual(["Myself", "For Ann", "For Max"]);
  });

  it("one who may not do it themselves is offered only the people who may", async () => {
    const h = hooksFor(
      { items: [itemOf({ mayDo: false })], youManage: true },
      { doers: DOERS.filter((d) => d.id !== SAM) },
    );
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    expect(await offered(c)).toEqual(["For Ann", "For Max"]);
  });

  it("ticks for someone with why, and the tick names that person and the reason", async () => {
    const h = hooksFor({ items: [itemOf()], youManage: true }, { doers: DOERS });
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    // Why is asked only once someone else is chosen.
    expect(c.textContent).not.toContain("Why you are ticking it for them");
    await tickAs(c, "For Ann");
    const why = c.querySelector('input[id$="-forwhy"]');
    await type(why, "  She rang from the car ");
    await press(labelled(c, "Tick Lights on done"));
    expect(h.tick.mock.calls).toEqual([
      [
        {
          template: "ckl_open",
          date: DATE,
          step: 0,
          state: "done",
          for: ANN,
          forWhy: "She rang from the car",
        },
      ],
    ]);
  });

  it("finishes for someone with the same person and reason", async () => {
    const h = hooksFor(
      { items: [openItem([tickOf(), tickOf(), null])], youManage: true },
      { doers: DOERS },
    );
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    await tickAs(c, "For Max");
    await type(c.querySelector('input[id$="-forwhy"]'), "He is on the floor");
    await press(labelled(c, "Finish Opening up with the optional steps left"));
    expect(h.done.mock.calls).toEqual([
      [{ template: "ckl_open", date: DATE, for: MAX, forWhy: "He is on the floor" }],
    ]);
  });

  it("with no reason typed, names the person and leaves the reason for the host to ask for", async () => {
    const h = hooksFor(
      { items: [itemOf()], youManage: true },
      {
        doers: DOERS,
        tick: async () => {
          throw refusal("checklist_for_why", "Say why you are ticking it for Ann.");
        },
      },
    );
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    await tickAs(c, "For Ann");
    await press(labelled(c, "Tick Lights on done"));
    expect(h.tick.mock.calls[0]?.[0]).toEqual({
      template: "ckl_open",
      date: DATE,
      step: 0,
      state: "done",
      for: ANN,
    });
    expect(c.querySelector('[data-refusal="checklist_for_why"]')?.textContent).toContain(
      "Say why you are ticking it for Ann.",
    );
  });

  it("back to themselves, a reason typed for someone else is not sent", async () => {
    const h = hooksFor({ items: [itemOf()], youManage: true }, { doers: DOERS });
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    await tickAs(c, "For Ann");
    await type(c.querySelector('input[id$="-forwhy"]'), "She rang");
    await tickAs(c, "Myself");
    await press(labelled(c, "Tick Lights on done"));
    expect(h.tick.mock.calls).toEqual([
      [{ template: "ckl_open", date: DATE, step: 0, state: "done" }],
    ]);
  });

  it("one who may not do it and has named nobody is told by the host to say whom", async () => {
    const words = "Say whom you are ticking this for: it is not yours to do.";
    const h = hooksFor(
      { items: [itemOf({ mayDo: false })], youManage: true },
      {
        doers: DOERS.filter((d) => d.id !== SAM),
        tick: async () => {
          throw refusal("checklist_for_whom", words);
        },
      },
    );
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    await press(labelled(c, "Tick Lights on done"));
    // Nobody is guessed: the tick names no one, and the host's words are shown.
    expect(h.tick.mock.calls[0]?.[0]).toEqual({
      template: "ckl_open",
      date: DATE,
      step: 0,
      state: "done",
    });
    expect(c.querySelector('[data-refusal="checklist_for_whom"]')?.textContent).toContain(words);
  });

  it("is not offered ticking for someone on a day that can no longer be ticked", async () => {
    const h = hooksFor(
      { items: [itemOf({ state: "missed", canTick: false })], youManage: true },
      { doers: DOERS },
    );
    const c = await mount(<TodaysChecklists dailychecks={h.hooks} />);
    expect(c.textContent).not.toContain("Ticking as");
    expect(h.dayAsked.mock.calls.every(([input]) => input === null)).toBe(true);
  });
});

// --- The app ----------------------------------------------------------------------------------

const nativeButton = (c: ParentNode, label: string) =>
  [...c.querySelectorAll("rn-pressable")].find((b) => b.textContent === label);
const nativeField = (c: ParentNode, label: string) =>
  c.querySelector(`input[data-label="${label}"]`);
const nativeAlerts = (c: ParentNode) =>
  [...c.querySelectorAll('rn-text[data-role="alert"]')].map((a) => a.textContent);

describe("today's checklists in the app", () => {
  it("ticks a step done with its note, for the person themselves", async () => {
    const h = hooksFor({ items: [itemOf()] });
    const c = await mount(<TodaysChecklistsScreen dailychecks={h.hooks} />);
    await type(nativeField(c, "Note on Note the fridge's temperature (needed)"), " 3 degrees ");
    await press(nativeButton(c, "Tick Note the fridge's temperature done"));
    expect(h.tick.mock.calls).toEqual([
      [{ template: "ckl_open", date: DATE, step: 1, state: "done", note: "3 degrees" }],
    ]);
    expect(nativeAlerts(c)).toEqual(["Ticked."]);
    expect(h.refetch).toHaveBeenCalledTimes(1);
    expect(h.tickReset).toHaveBeenCalledTimes(1);
  });

  it("not done asks why first, then sends it", async () => {
    const h = hooksFor({ items: [itemOf()] });
    const c = await mount(<TodaysChecklistsScreen dailychecks={h.hooks} />);
    await press(nativeButton(c, "Lights on: not done"));
    expect(h.tick).not.toHaveBeenCalled();
    await type(nativeField(c, "Why Lights on was not done"), "Globe blown");
    await press(nativeButton(c, "Save Lights on as not done"));
    expect(h.tick.mock.calls).toEqual([
      [{ template: "ckl_open", date: DATE, step: 0, state: "not_done", why: "Globe blown" }],
    ]);
  });

  it("shows the host's refusal and never that it was ticked", async () => {
    const h = hooksFor(
      { items: [itemOf()] },
      {
        tick: async () => {
          throw refusal("checklist_closed", "Ann finished it a moment ago.");
        },
      },
    );
    const c = await mount(<TodaysChecklistsScreen dailychecks={h.hooks} />);
    await press(nativeButton(c, "Tick Lights on done"));
    expect(nativeAlerts(c)).toEqual(["Ann finished it a moment ago."]);
  });

  it("finishes with the optional step left only once the required ones are ticked", async () => {
    const before = await mount(
      <TodaysChecklistsScreen
        dailychecks={hooksFor({ items: [openItem([tickOf(), null, null])] }).hooks}
      />,
    );
    expect(nativeButton(before, "Finish Opening up")).toBeUndefined();
    const h = hooksFor({ items: [openItem([tickOf(), tickOf(), null])] });
    const c = await mount(<TodaysChecklistsScreen dailychecks={h.hooks} />);
    await press(nativeButton(c, "Finish Opening up"));
    expect(h.done.mock.calls).toEqual([[{ template: "ckl_open", date: DATE }]]);
    expect(nativeAlerts(c)).toEqual(["Finished. It does not change now."]);
  });

  it("shows a person only the checklists they do themselves, even one who manages them all", async () => {
    const others = itemOf({
      template: { id: "ckl_clean", name: "The cleaning", purpose: null },
      mayDo: false,
      who: { kind: "staff", value: ANN },
    });
    const h = hooksFor({ items: [itemOf(), others], youManage: true });
    const c = await mount(<TodaysChecklistsScreen dailychecks={h.hooks} />);
    expect(c.textContent).toContain("Opening up");
    expect(c.textContent).not.toContain("The cleaning");
    const none = await mount(
      <TodaysChecklistsScreen dailychecks={hooksFor({ items: [others], youManage: true }).hooks} />,
    );
    expect(none.textContent).toContain("Nothing is due for you today.");
  });

  it("someone else's tick is read and cannot be changed, and a finished day has nothing to press", async () => {
    const anns = tickOf({ by: ANN, byName: "Ann", label: "Ticked by Ann" });
    const c = await mount(
      <TodaysChecklistsScreen
        dailychecks={hooksFor({ items: [openItem([anns, null, null])] }).hooks}
      />,
    );
    expect(c.textContent).toContain("Done: Ticked by Ann at 8:15 am");
    expect(nativeButton(c, "Clear the tick of Lights on")).toBeUndefined();
    expect(nativeButton(c, "Tick Lights on done")).toBeUndefined();
    expect(nativeButton(c, "Tick Water the plants done")).toBeTruthy();

    const finished = itemOf({
      state: "done",
      canTick: false,
      preview: null,
      run: runOf([tickOf(), tickOf(), null], {
        state: "done",
        closedAt: "2026-06-01T22:40:00.000Z",
        closedBy: SAM,
        closedByName: "Sam",
      }),
    });
    const done = await mount(
      <TodaysChecklistsScreen dailychecks={hooksFor({ items: [finished] }).hooks} />,
    );
    expect(done.textContent).toContain("Opening up · Done");
    expect(done.textContent).toContain("Done by Sam at 8:40 am");
    expect(done.querySelectorAll("rn-pressable, input")).toHaveLength(0);
  });

  it("forgets what was typed when the app goes to the background, and reads the day again on coming back", async () => {
    const h = hooksFor({ items: [itemOf()] });
    const c = await mount(<TodaysChecklistsScreen dailychecks={h.hooks} />);
    await type(nativeField(c, "Note on Lights on"), "Key is under the mat");
    await act(async () => appStateBecomes("background"));
    // The app switcher's snapshot shows no checklist and no words.
    expect(c.querySelectorAll("input")).toHaveLength(0);
    expect(c.textContent).not.toContain("Lights on");
    await act(async () => appStateBecomes("active"));
    expect(h.refetch).toHaveBeenCalledTimes(1);
    expect((nativeField(c, "Note on Lights on") as HTMLInputElement).value).toBe("");
  });
});
