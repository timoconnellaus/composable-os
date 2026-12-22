// The headless entry's words and hooks (ADR 0651): how a tick, a finished day and a refusal read
// to a person, in the business's own time zone, and that a client is given only the hooks it can
// back, each read and write kept no longer than it is on screen.
import { describe, expect, it } from "vitest";
import {
  createDailyChecksHooks,
  type DayRefusalKind,
  dayRefusal,
  dayStateLabel,
  finishedLabel,
  stepsOf,
  tickLabel,
  timeIn,
} from "../client/index.ts";
import { ANN, itemOf, openItem, runOf, STEPS, tickOf, ZONE } from "./fixtures.ts";

describe("a tick as a person reads it", () => {
  it("says done or not done before who ticked it, and for whom", () => {
    expect(tickLabel(tickOf())).toBe("Done: Ticked by Sam");
    expect(tickLabel(tickOf({ state: "not_done", done: false, why: "Globe blown" }))).toBe(
      "Not done: Ticked by Sam",
    );
    expect(
      tickLabel(
        tickOf({ for: ANN, forName: "Ann", onBehalf: true, label: "Ticked by Sam for Ann" }),
      ),
    ).toBe("Done: Ticked by Sam for Ann");
  });

  it("a cleared tick is neither done nor not done", () => {
    const cleared = tickOf({ state: "cleared", done: false, label: "Cleared by Sam" });
    expect(tickLabel(cleared)).toBe("Cleared by Sam");
  });
});

describe("a day's state and steps", () => {
  it("words each state, a history's open day included", () => {
    expect(dayStateLabel("not_started")).toBe("Not started");
    expect(dayStateLabel("open")).toBe("In progress");
    expect(dayStateLabel("done")).toBe("Done");
    expect(dayStateLabel("missed")).toBe("Missed");
  });

  it("shows the run's steps once there is a run, with its ticks, never the preview's", () => {
    const item = openItem([tickOf(), null, null], {
      preview: [{ text: "An older version's step", required: true, asksNote: false }],
    });
    expect(stepsOf(item).map((s) => [s.position, s.text, s.tick?.byName ?? null])).toEqual([
      [0, "Lights on", "Sam"],
      [1, "Note the fridge's temperature", null],
      [2, "Water the plants", null],
    ]);
  });

  it("before the run is made, shows the preview in order, nothing ticked or missed", () => {
    expect(stepsOf(itemOf())).toEqual(
      STEPS.map((s, position) => ({ ...s, position, tick: null, history: [], missed: false })),
    );
  });

  it("shows no steps for a day with neither a run nor a preview", () => {
    expect(stepsOf(itemOf({ preview: null }))).toEqual([]);
  });
});

describe("how a finished day reads", () => {
  const done = (over: Parameters<typeof runOf>[1] = {}) =>
    itemOf({
      state: "done",
      preview: null,
      run: runOf([tickOf(), tickOf(), tickOf()], {
        state: "done",
        closedAt: "2026-06-01T22:40:00.000Z",
        closedBy: "usr_sam",
        closedByName: "Sam",
        ...over,
      }),
    });

  it("who finished it and when, in the business's time zone, not the device's or UTC", () => {
    // 22:40 UTC on 1 June is 8:40 am on 2 June in Sydney.
    expect(finishedLabel(done(), "en-AU", ZONE)).toBe("Done by Sam at 8:40 am");
    expect(timeIn("2026-06-01T22:40:00.000Z", ZONE)).toBe("8:40 am");
    expect(timeIn("2026-06-01T22:40:00.000Z", "Pacific/Auckland")).toBe("10:40 am");
  });

  it("says when it was finished after it was due", () => {
    const late = { ...done({ closedAt: "2026-06-01T23:30:00.000Z" }), late: true };
    expect(finishedLabel(late, "en-AU", ZONE)).toBe("Done by Sam at 9:30 am (after it was due)");
  });

  it("names whom it was finished for when someone else finished it", () => {
    const forAnn = done({ account: ANN, name: "Ann", closedWhy: "She rang from the car" });
    expect(finishedLabel(forAnn, "en-AU", ZONE)).toBe("Done by Sam for Ann at 8:40 am");
  });

  it("does not say 'for' when the person finished their own", () => {
    const own = done({ account: "usr_sam", name: "Sam" });
    expect(finishedLabel(own, "en-AU", ZONE)).toBe("Done by Sam at 8:40 am");
  });

  it("still reads when the host gives no name for who finished it", () => {
    expect(finishedLabel(done({ closedByName: null }), "en-AU", ZONE)).toBe(
      "Done by someone at 8:40 am",
    );
  });

  it("says nothing for a day that is not finished: not started, under way or missed", () => {
    expect(finishedLabel(itemOf())).toBeNull();
    expect(finishedLabel(openItem([tickOf(), null, null]))).toBeNull();
    const missed = itemOf({
      state: "missed",
      run: runOf([tickOf(), null, null], {
        state: "missed",
        closedAt: "2026-06-02T14:00:00.000Z",
      }),
    });
    expect(finishedLabel(missed, "en-AU", ZONE)).toBeNull();
  });
});

describe("a refusal as the screen shows it", () => {
  const RULES: DayRefusalKind[] = [
    "checklist_window",
    "checklist_closed",
    "checklist_not_your_tick",
    "checklist_nothing_to_clear",
    "checklist_too_many_ticks",
    "checklist_for_why",
    "checklist_for_whom",
    "checklist_for_someone",
    "checklist_not_theirs",
    "checklist_note_needed",
    "checklist_why",
    "checklist_incomplete",
    "checklists_manage",
    "human_only",
  ];

  it.each(RULES)(
    "%s keeps the host's words, as the tool wraps it or as the host sends it",
    (rule) => {
      const words = `The host's words for ${rule}.`;
      expect(
        dayRefusal({ code: "tool_failed", message: words, details: { details: { rule } } }),
      ).toEqual({ kind: rule, message: words });
      expect(dayRefusal({ code: "conflict", message: words, details: { rule } })).toEqual({
        kind: rule,
        message: words,
      });
    },
  );

  it("a rule with no words still says something a person can act on", () => {
    expect(dayRefusal({ details: { rule: "checklist_closed" } })).toEqual({
      kind: "checklist_closed",
      message: "That did not work. Try again.",
    });
  });

  it("a rule this screen does not know is shown with the host's words, never dropped", () => {
    expect(
      dayRefusal({
        code: "conflict",
        message: "This checklist was changed just now.",
        details: { rule: "checklist_template_changed" },
      }),
    ).toEqual({ kind: "other", message: "This checklist was changed just now." });
  });

  it("someone who may not: told to ask whoever manages checklists, not shown the host's code", () => {
    for (const error of [
      { code: "forbidden", message: "missing checklists:write" },
      { code: "tool_failed", message: "x", details: { code: "forbidden" } },
    ]) {
      expect(dayRefusal(error)).toEqual({
        kind: "forbidden",
        message: "You can't do that. Ask whoever manages checklists.",
      });
    }
  });

  it("a checklist that is gone, or was never theirs: asked to refresh", () => {
    expect(dayRefusal({ code: "not_found", message: "no row" })).toEqual({
      kind: "not_found",
      message: "That checklist is not there for you. Refresh the page.",
    });
  });

  it("something entered wrongly keeps the host's words", () => {
    expect(dayRefusal({ code: "invalid_input", message: "A date, YYYY-MM-DD" })).toEqual({
      kind: "invalid",
      message: "A date, YYYY-MM-DD",
    });
    expect(dayRefusal({ code: "validation" }).message).toBe("Something entered is not right.");
  });

  it("no connection: says so, and that trying again is safe", () => {
    const offline = Object.assign(new Error("Failed to fetch"), { name: "NetworkError" });
    expect(dayRefusal(offline)).toEqual({
      kind: "network",
      message: "We could not reach the business just now. Check your connection and try again.",
    });
  });

  it("anything else, even nothing at all, still gives a sentence", () => {
    for (const error of [null, undefined, "boom", 42, {}, { code: "internal" }]) {
      expect(dayRefusal(error)).toEqual({
        kind: "other",
        message: "That did not work. Try again.",
      });
    }
  });
});

describe("the hooks a client is given", () => {
  const OPERATIONS = [
    "x.dailychecks.today",
    "x.dailychecks.day",
    "x.dailychecks.tick",
    "x.dailychecks.done",
    "x.dailychecks.history",
  ];

  /** A client holding the operations named, and a React that hands back what it was asked. */
  function clientHolding(names: string[]) {
    return {
      operations: Object.fromEntries(names.map((n) => [n, {}])),
      query: (name: string, input: unknown) => ({
        queryKey: [name, input],
        queryFn: async () => ({ name, input }),
      }),
      mutation: (name: string) => ({
        mutationKey: [name],
        mutationFn: async (input: unknown) => ({ name, input }),
      }),
    };
  }
  const react = {
    useQuery: (options: unknown) => options,
    useMutation: (options: unknown) => options,
  } as never;
  type Asked = { queryKey?: unknown[]; mutationKey?: unknown[]; enabled?: boolean; gcTime: number };

  it("a cleaner's client, without the history's tool, gets the doing and no history", () => {
    const hooks = createDailyChecksHooks(
      react,
      clientHolding(OPERATIONS.filter((n) => n !== "x.dailychecks.history")),
    );
    expect(Object.keys(hooks).sort()).toEqual(["useDay", "useDone", "useTick", "useToday"]);
  });

  it("a client holding nothing of the pack gets no hook", () => {
    expect(createDailyChecksHooks(react, clientHolding(["record.list"]))).toEqual({});
  });

  it("every read and write is kept no longer than it is on screen", () => {
    const hooks = createDailyChecksHooks(react, clientHolding(OPERATIONS)) as unknown as Record<
      string,
      (input?: unknown) => Asked
    >;
    const day = { template: "ckl_open", date: "2026-06-02" };
    const asked = {
      today: hooks.useToday?.(),
      day: hooks.useDay?.(day),
      tick: hooks.useTick?.(),
      done: hooks.useDone?.(),
      history: hooks.useHistory?.({ from: "2026-05-20", to: "2026-06-02" }),
    };
    for (const [name, options] of Object.entries(asked)) {
      expect(options?.gcTime, name).toBe(0);
    }
    expect(asked.today?.queryKey).toEqual(["x.dailychecks.today", {}]);
    expect(asked.day?.queryKey).toEqual(["x.dailychecks.day", day]);
    expect(asked.tick?.mutationKey).toEqual(["x.dailychecks.tick"]);
    expect(asked.done?.mutationKey).toEqual(["x.dailychecks.done"]);
    expect(asked.history?.queryKey).toEqual([
      "x.dailychecks.history",
      { from: "2026-05-20", to: "2026-06-02" },
    ]);
  });

  it("a day or a history with nothing chosen is not asked for", () => {
    const hooks = createDailyChecksHooks(react, clientHolding(OPERATIONS)) as unknown as Record<
      string,
      (input?: unknown) => Asked
    >;
    expect(hooks.useDay?.(null).enabled).toBe(false);
    expect(hooks.useHistory?.(null).enabled).toBe(false);
    expect(hooks.useDay?.({ template: "ckl_open", date: "2026-06-02" }).enabled).toBe(true);
    expect(hooks.useToday?.(false).enabled).toBe(false);
  });
});
