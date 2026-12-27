// Checklist history, read as someone who manages checklists reads it (ADR 0651), in a DOM
// (happy-dom under Node; test/vitest.dom.config.ts). What matters to a business here: each day
// says truthfully how it went (done, by whom, for whom, when in the business's own time, late or
// not; missed, with the steps nobody ticked), the days asked for are the days shown, a day opens
// to who ticked each step, and someone the host refuses sees a refusal and no day.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChecklistHistory } from "../blocks/dailychecks-history/history.tsx";
import type { DailyChecksHooks, DayItem, History } from "../client/index.ts";
import { ANN, historyDay, itemOf, runOf, SAM, tickOf, ZONE } from "./fixtures.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function hooksFor(
  days: History["days"],
  over: { truncated?: boolean; error?: unknown; pending?: boolean; item?: DayItem } = {},
) {
  const asked = vi.fn();
  const dayAsked = vi.fn();
  const hooks = {
    useHistory: (input: unknown) => {
      asked(input);
      if (over.pending) return { data: undefined, error: null, isPending: true };
      if (over.error) return { data: undefined, error: over.error, isPending: false };
      return {
        data: { zone: ZONE, days, truncated: over.truncated ?? false },
        error: null,
        isPending: false,
      };
    },
    useDay: (input: unknown) => {
      dayAsked(input);
      return {
        data: over.item ? { item: over.item, zone: ZONE, doers: null, you: SAM } : undefined,
        error: null,
        isPending: !over.item,
      };
    },
  } as unknown as DailyChecksHooks;
  return { hooks, asked, dayAsked };
}

let root: Root | null = null;
beforeEach(() => {
  // Wednesday 10 June 2026, midday, on a device in UTC.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-06-10T12:00:00.000Z"));
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.useRealTimers();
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

const row = (c: ParentNode, run: string) => c.querySelector(`[data-history-run="${run}"]`);
const cells = (c: ParentNode, run: string) =>
  [...(row(c, run)?.querySelectorAll('[role="cell"]') ?? [])].map((cell) => cell.textContent);
const button = (c: ParentNode, text: string) =>
  [...c.querySelectorAll("button")].find((b) => b.textContent === text);
const last = (spy: ReturnType<typeof vi.fn>) => spy.mock.calls.at(-1)?.[0];

describe("the days asked for", () => {
  it("starts with the fortnight up to today", async () => {
    const h = hooksFor([]);
    await mount(<ChecklistHistory dailychecks={h.hooks} />);
    expect(last(h.asked)).toEqual({ from: "2026-05-28", to: "2026-06-10" });
  });

  it("Earlier moves back a whole span, with no day skipped or shown twice", async () => {
    const h = hooksFor([]);
    const c = await mount(<ChecklistHistory dailychecks={h.hooks} />);
    await press(button(c, "Earlier"));
    expect(last(h.asked)).toEqual({ from: "2026-05-14", to: "2026-05-27" });
    await press(button(c, "Earlier"));
    expect(last(h.asked)).toEqual({ from: "2026-04-30", to: "2026-05-13" });
  });

  it("never asks for more than the 62 days the host allows, nor for less than one", async () => {
    const wide = hooksFor([]);
    await mount(<ChecklistHistory dailychecks={wide.hooks} days={365} />);
    expect(last(wide.asked)).toEqual({ from: "2026-04-10", to: "2026-06-10" });
    const none = hooksFor([]);
    await mount(<ChecklistHistory dailychecks={none.hooks} days={0} />);
    expect(last(none.asked)).toEqual({ from: "2026-06-10", to: "2026-06-10" });
  });

  it("a date chosen is the last day shown", async () => {
    const h = hooksFor([]);
    const c = await mount(<ChecklistHistory dailychecks={h.hooks} days={7} />);
    const input = c.querySelector('input[type="date"]') as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
        input,
        "2026-03-01",
      );
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    // Across the end of February.
    expect(last(h.asked)).toEqual({ from: "2026-02-23", to: "2026-03-01" });
  });
});

describe("how a day reads", () => {
  it("done on time: who finished it and when, in the business's time zone", async () => {
    const c = await mount(<ChecklistHistory dailychecks={hooksFor([historyDay()]).hooks} />);
    expect(row(c, "ckr_1")?.getAttribute("data-state")).toBe("done");
    expect(cells(c, "ckr_1").slice(0, 4)).toEqual([
      "Tue 2 Jun",
      "Opening up",
      // 22:40 UTC on 1 June is 8:40 am on 2 June in Sydney.
      "Done by Sam at 8:40 am",
      "3 of 3 steps",
    ]);
  });

  it("done late, for someone, with steps ticked not done: each is said", async () => {
    const day = historyDay({
      late: true,
      finishedAt: "2026-06-01T23:30:00.000Z",
      finishedBy: "Sam",
      finishedFor: "Ann",
      notDone: 2,
      onBehalf: 3,
    });
    const c = await mount(<ChecklistHistory dailychecks={hooksFor([day]).hooks} />);
    expect(cells(c, "ckr_1")[2]).toBe(
      "Done by Sam for Ann at 9:30 am (after it was due) · 2 steps ticked not done · 3 ticked for someone",
    );
  });

  it("one step ticked not done is one step", async () => {
    const c = await mount(
      <ChecklistHistory dailychecks={hooksFor([historyDay({ notDone: 1 })]).hooks} />,
    );
    expect(cells(c, "ckr_1")[2]).toBe("Done by Sam at 8:40 am · 1 step ticked not done");
  });

  it("missed: says so, names the steps nobody ticked, and never names anyone as having done it", async () => {
    const day = historyDay({
      state: "missed",
      finishedAt: null,
      finishedBy: null,
      ticked: 1,
      missed: ["Note the fridge's temperature", "Water the plants"],
    });
    const c = await mount(<ChecklistHistory dailychecks={hooksFor([day]).hooks} />);
    expect(row(c, "ckr_1")?.getAttribute("data-state")).toBe("missed");
    expect(cells(c, "ckr_1")[2]).toBe(
      "Missed · Not done: Note the fridge's temperature; Water the plants",
    );
    expect(cells(c, "ckr_1")[3]).toBe("1 of 3 steps");
  });

  it("still under way and past its time: in progress, past due, nobody named", async () => {
    const day = historyDay({
      state: "open",
      late: true,
      finishedAt: null,
      finishedBy: null,
      ticked: 2,
    });
    const c = await mount(<ChecklistHistory dailychecks={hooksFor([day]).hooks} />);
    expect(cells(c, "ckr_1")[2]).toBe("In progress (past due)");
  });

  it("shows every day the host gave, in the host's order", async () => {
    const days = [
      historyDay({ run: "ckr_3", date: "2026-06-03" }),
      historyDay({
        run: "ckr_2",
        date: "2026-06-02",
        template: { id: "ckl_close", name: "Closing down" },
      }),
      historyDay({ run: "ckr_1", date: "2026-06-02" }),
    ];
    const c = await mount(<ChecklistHistory dailychecks={hooksFor(days).hooks} />);
    expect(
      [...c.querySelectorAll("[data-history-run]")].map((r) => r.getAttribute("data-history-run")),
    ).toEqual(["ckr_3", "ckr_2", "ckr_1"]);
  });

  it("says when the host cut the list short", async () => {
    const cut = await mount(
      <ChecklistHistory dailychecks={hooksFor([historyDay()], { truncated: true }).hooks} />,
    );
    expect(cut.textContent).toContain("Only the latest 500 are shown: choose fewer days.");
    const whole = await mount(<ChecklistHistory dailychecks={hooksFor([historyDay()]).hooks} />);
    expect(whole.textContent).not.toContain("Only the latest 500");
  });
});

describe("opening a day", () => {
  const anns = tickOf({
    by: SAM,
    byName: "Sam",
    for: ANN,
    forName: "Ann",
    onBehalf: true,
    onBehalfWhy: "She rang from the car",
    label: "Ticked by Sam for Ann",
  });
  const notDone = tickOf({
    state: "not_done",
    done: false,
    why: "Thermometer flat",
    at: "2026-06-01T22:20:00.000Z",
  });
  const run = runOf([anns, notDone, null], {
    state: "done",
    account: ANN,
    name: "Ann",
    closedAt: "2026-06-01T22:40:00.000Z",
    closedBy: SAM,
    closedByName: "Sam",
    closedWhy: "She rang from the car",
  });
  const item = itemOf({ state: "done", canTick: false, preview: null, run });

  it("asks for that checklist on that day, and shows who ticked each step, when and why", async () => {
    const closing = historyDay({
      run: "ckr_9",
      date: "2026-06-01",
      template: { id: "ckl_close", name: "Closing down" },
    });
    const h = hooksFor([closing, historyDay()], { item });
    const c = await mount(<ChecklistHistory dailychecks={h.hooks} />);
    expect(c.querySelector("[data-history-detail]")).toBeNull();
    expect(h.dayAsked).not.toHaveBeenCalled();
    await press(c.querySelector('[aria-label="Open Opening up on Tue 2 Jun"]'));
    expect(last(h.dayAsked)).toEqual({ template: "ckl_open", date: "2026-06-02" });
    const detail = c.querySelector('[data-history-detail="ckr_1"]');
    const steps = [...(detail?.querySelectorAll("[data-step]") ?? [])].map((s) => s.textContent);
    expect(steps).toEqual([
      "Lights on · Done: Ticked by Sam for Ann at 8:15 am · For them because: She rang from the car",
      "Note the fridge's temperature · Not done: Ticked by Sam at 8:20 am · Why: Thermometer flat",
      "Water the plants · Not ticked",
    ]);
    expect(detail?.textContent).toContain("Finished for them because: She rang from the car");
    // Read-only: nothing in a day that is over can be pressed or typed in.
    expect(detail?.querySelectorAll("button, input")).toHaveLength(0);
  });

  it("a missed day's unticked steps say missed", async () => {
    const missedRun = runOf([tickOf(), null, null], { state: "missed" });
    for (const s of missedRun.steps) s.missed = !s.tick;
    const missed = itemOf({ state: "missed", canTick: false, preview: null, run: missedRun });
    const h = hooksFor([historyDay({ state: "missed", finishedBy: null, finishedAt: null })], {
      item: missed,
    });
    const c = await mount(<ChecklistHistory dailychecks={h.hooks} />);
    await press(button(c, "Open"));
    const steps = [...c.querySelectorAll("[data-history-detail] [data-step]")].map(
      (s) => s.textContent,
    );
    expect(steps[0]).toBe("Lights on · Done: Ticked by Sam at 8:15 am");
    expect(steps[1]).toBe("Note the fridge's temperature · Missed");
  });

  it("opens one day at a time, and closes again", async () => {
    const h = hooksFor([historyDay(), historyDay({ run: "ckr_2", date: "2026-06-01" })], { item });
    const c = await mount(<ChecklistHistory dailychecks={h.hooks} />);
    await press(c.querySelector('[aria-label="Open Opening up on Tue 2 Jun"]'));
    await press(c.querySelector('[aria-label="Open Opening up on Mon 1 Jun"]'));
    expect(c.querySelectorAll("[data-history-detail]")).toHaveLength(1);
    expect(c.querySelector('[data-history-detail="ckr_2"]')).toBeTruthy();
    expect(last(h.dayAsked)).toEqual({ template: "ckl_open", date: "2026-06-01" });
    const close = c.querySelector('[aria-label="Close Opening up on Mon 1 Jun"]');
    expect(close?.getAttribute("aria-expanded")).toBe("true");
    await press(close);
    expect(c.querySelectorAll("[data-history-detail]")).toHaveLength(0);
  });
});

describe("when there is nothing to show", () => {
  it("someone who does not manage checklists sees the refusal and no day", async () => {
    const refused = { code: "forbidden", message: "missing checklists:write" };
    const c = await mount(
      <ChecklistHistory dailychecks={hooksFor([historyDay()], { error: refused }).hooks} />,
    );
    expect(c.querySelector('[data-refusal="forbidden"]')?.textContent).toBe(
      "You can't do that. Ask whoever manages checklists.",
    );
    expect(c.querySelectorAll("[data-history-run]")).toHaveLength(0);
    expect(c.textContent).not.toContain("No checklist was due");
    expect(c.textContent).not.toContain("checklists:write");
  });

  it("no checklist due in those days says so", async () => {
    const c = await mount(<ChecklistHistory dailychecks={hooksFor([]).hooks} />);
    expect(c.querySelector('[data-empty="history"]')?.textContent).toContain(
      "No checklist was due in these days.",
    );
    expect(c.querySelector('[role="table"]')).toBeNull();
  });

  it("while it loads it says so, and never that nothing was due", async () => {
    const c = await mount(<ChecklistHistory dailychecks={hooksFor([], { pending: true }).hooks} />);
    expect(c.querySelector('[data-slot="page-skeleton"]')?.getAttribute("aria-label")).toContain(
      "Loading",
    );
    expect(c.textContent).not.toContain("No checklist was due");
  });
});
