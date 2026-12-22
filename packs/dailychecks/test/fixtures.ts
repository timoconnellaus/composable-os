// What the host answers for a day's checklist, as the tests of the tools, the headless entry and
// the screens all use it: an opening checklist of three steps (two required, one of them asking
// for a note, and one optional), due by 9 am in Sydney on Tuesday 2 June 2026, at each point of
// its day.
import type { DayItem, DayRun, DayTick, HistoryDay } from "../client/index.ts";

export const ZONE = "Australia/Sydney";
export const DATE = "2026-06-02";
export const SAM = "usr_sam";
export const ANN = "usr_ann";
export const MAX = "usr_max";

export const STEPS = [
  { text: "Lights on", required: true, asksNote: false },
  { text: "Note the fridge's temperature", required: true, asksNote: true },
  { text: "Water the plants", required: false, asksNote: false },
] as const;

/** A tick as the host gives it. `at` is 8:15 am in Sydney unless said. */
export function tickOf(over: Partial<DayTick> = {}): DayTick {
  const by = over.by ?? SAM;
  const byName = over.byName ?? "Sam";
  return {
    id: "ckt_1",
    state: "done",
    done: true,
    why: null,
    note: null,
    onBehalfWhy: null,
    withheld: false,
    by,
    byName,
    for: by,
    forName: byName,
    onBehalf: false,
    at: "2026-06-01T22:15:00.000Z",
    label: `Ticked by ${byName}`,
    ...over,
  };
}

/** The day before anyone has started: no run, the steps as a preview. */
export function itemOf(over: Partial<DayItem> = {}): DayItem {
  return {
    template: { id: "ckl_open", name: "Opening up", purpose: null },
    date: DATE,
    who: { kind: "role", value: "rostering.team" },
    dueBy: "09:00",
    dueAt: "2026-06-01T23:00:00.000Z",
    opens: "2026-06-01T14:00:00.000Z",
    closes: "2026-06-02T14:00:00.000Z",
    state: "not_started",
    late: false,
    run: null,
    preview: STEPS.map((s) => ({ ...s })),
    mayDo: true,
    canTick: true,
    ...over,
  };
}

/** A run of the three steps, each with the tick given (null: not ticked). */
export function runOf(ticks: (DayTick | null)[], over: Partial<DayRun> = {}): DayRun {
  return {
    id: "ckr_1",
    object: "checklist_day",
    record: `ckl_open:${DATE}`,
    template: { id: "ckl_open", name: "Opening up", version: 3 },
    state: "open",
    account: null,
    name: null,
    opens: "2026-06-01T14:00:00.000Z",
    closes: "2026-06-02T14:00:00.000Z",
    tickUntil: "2026-06-02T14:00:00.000Z",
    madeAt: "2026-06-01T22:10:00.000Z",
    closedAt: null,
    closedBy: null,
    closedByName: null,
    closedWhy: null,
    steps: STEPS.map((s, position) => ({
      position,
      ...s,
      tick: ticks[position] ?? null,
      history: [],
      historyTruncated: false,
      missed: false,
    })),
    corrections: [],
    ...over,
  };
}

/** The day under way: a run, with the ticks given. */
export function openItem(ticks: (DayTick | null)[], over: Partial<DayItem> = {}): DayItem {
  return itemOf({ state: "open", run: runOf(ticks), preview: null, ...over });
}

/** A line of the history, as the host gives it. */
export function historyDay(over: Partial<HistoryDay> = {}): HistoryDay {
  return {
    run: "ckr_1",
    template: { id: "ckl_open", name: "Opening up" },
    date: DATE,
    state: "done",
    dueAt: "2026-06-01T23:00:00.000Z",
    late: false,
    finishedAt: "2026-06-01T22:40:00.000Z",
    finishedBy: "Sam",
    finishedFor: null,
    steps: 3,
    ticked: 3,
    notDone: 0,
    onBehalf: 0,
    missed: [],
    ...over,
  };
}

/** A refusal as the staff client throws it for a tool: the host's rule kept inside. */
export function refusal(rule: string, message: string) {
  return Object.assign(new Error(message), {
    code: "tool_failed",
    details: { details: { rule } },
  });
}
