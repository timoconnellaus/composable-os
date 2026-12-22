// The Daily checklists tools at the edge of the sandbox (ADR 0651): what a tool refuses before the
// host is ever asked (a date that is not a date, a step that cannot exist, words longer than the
// host keeps), what it sends on exactly as a person gave it, that the host's refusal reaches the
// screen with its rule, that an answer the screens could not draw is refused, and that the pack
// asks the host for nothing it did not declare. The host's own rules are tested against the real
// host in apps/runner/test/checklists-standalone.test.ts.
import { createTestHost, ExtensionToolError, type TestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import { dayRefusal } from "../client/index.ts";
import dailychecks from "../index.ts";
import { ANN, DATE, historyDay, itemOf, openItem, tickOf, ZONE } from "./fixtures.ts";

const SAM = { kind: "staff", userId: "usr_sam", name: "Sam" } as const;
const DAY = { template: "ckl_open", date: DATE };

type Fakes = Record<string, (input: Record<string, unknown>) => unknown>;

function hostWith(over: Fakes = {}): TestHost {
  return createTestHost(dailychecks, {
    operations: {
      "checklist.today": () => ({
        zone: ZONE,
        date: DATE,
        items: [itemOf()],
        you: "usr_sam",
        youManage: false,
      }),
      "checklist.day": () => ({
        item: itemOf(),
        zone: ZONE,
        doers: null,
        you: "usr_sam",
        youManage: false,
      }),
      "checklist.dayTick": (input) => ({
        run: "ckr_1",
        step: input.step,
        state: input.state,
        ticked: 1,
        of: 3,
        finished: false,
      }),
      "checklist.dayDone": () => ({ run: "ckr_1", state: "done" }),
      "checklist.days": () => ({ zone: ZONE, days: [historyDay()], truncated: false }),
      ...over,
    },
  });
}

/** The error a tool call ended in. */
async function refused(run: Promise<unknown>): Promise<ExtensionToolError> {
  try {
    await run;
  } catch (error) {
    expect(error).toBeInstanceOf(ExtensionToolError);
    return error as ExtensionToolError;
  }
  throw new Error("the tool answered, where a refusal was expected");
}

const asked = (host: TestHost, operation: string) =>
  host.calls.filter((c) => c.operation === operation);

describe("what a tool refuses before the host is asked", () => {
  it("a day that is not a calendar date, for every tool that names one", async () => {
    const host = hostWith();
    for (const date of ["2 June 2026", "2026-6-2", "02/06/2026", "2026-06-02T00:00:00Z", ""]) {
      await refused(host.runTool("day", { template: "ckl_open", date }, { caller: SAM }));
      await refused(
        host.runTool(
          "tick",
          { template: "ckl_open", date, step: 0, state: "done" },
          { caller: SAM },
        ),
      );
      await refused(host.runTool("done", { template: "ckl_open", date }, { caller: SAM }));
      await refused(host.runTool("history", { from: date, to: DATE }, { caller: SAM }));
      await refused(host.runTool("history", { from: DATE, to: date }, { caller: SAM }));
    }
    expect(host.calls).toEqual([]);
  });

  it("a checklist with no id, or an id longer than the host's", async () => {
    const host = hostWith();
    for (const template of ["", "x".repeat(65)]) {
      await refused(host.runTool("day", { template, date: DATE }, { caller: SAM }));
      await refused(
        host.runTool("tick", { template, date: DATE, step: 0, state: "done" }, { caller: SAM }),
      );
      await refused(host.runTool("done", { template, date: DATE }, { caller: SAM }));
    }
    expect(host.calls).toEqual([]);
  });

  it("a step that no checklist has: below the first, past the fiftieth, or not a whole number", async () => {
    const host = hostWith();
    for (const step of [-1, 50, 1.5, "0", null]) {
      await refused(host.runTool("tick", { ...DAY, step, state: "done" }, { caller: SAM }));
    }
    expect(host.calls).toEqual([]);
    // The first and the fiftieth are steps.
    await host.runTool("tick", { ...DAY, step: 0, state: "done" }, { caller: SAM });
    await host.runTool("tick", { ...DAY, step: 49, state: "done" }, { caller: SAM });
    expect(asked(host, "checklist.dayTick").map((c) => (c.input as { step: number }).step)).toEqual(
      [0, 49],
    );
  });

  it("a tick that is neither done, not done nor a clearing", async () => {
    const host = hostWith();
    for (const state of ["cleared", "missed", "skip", "", undefined]) {
      await refused(host.runTool("tick", { ...DAY, step: 0, state }, { caller: SAM }));
    }
    expect(host.calls).toEqual([]);
  });

  it("words longer than the host keeps: a note over 1000, a why over 500", async () => {
    const host = hostWith();
    const tick = { ...DAY, step: 0 };
    await refused(
      host.runTool("tick", { ...tick, state: "done", note: "n".repeat(1001) }, { caller: SAM }),
    );
    await refused(
      host.runTool("tick", { ...tick, state: "not_done", why: "w".repeat(501) }, { caller: SAM }),
    );
    await refused(
      host.runTool(
        "tick",
        { ...tick, state: "done", for: ANN, forWhy: "w".repeat(501) },
        { caller: SAM },
      ),
    );
    await refused(
      host.runTool("done", { ...DAY, for: ANN, forWhy: "w".repeat(501) }, { caller: SAM }),
    );
    expect(host.calls).toEqual([]);
    // Exactly as long as the host keeps is sent.
    await host.runTool("tick", { ...tick, state: "done", note: "n".repeat(1000) }, { caller: SAM });
    await host.runTool(
      "tick",
      { ...tick, state: "not_done", why: "w".repeat(500) },
      { caller: SAM },
    );
    expect(asked(host, "checklist.dayTick")).toHaveLength(2);
  });
});

describe("what a tool sends on", () => {
  it("a note, a why and a reason without the spaces around them", async () => {
    const host = hostWith();
    await host.runTool(
      "tick",
      { ...DAY, step: 1, state: "done", note: "  3 degrees \n" },
      { caller: SAM },
    );
    await host.runTool(
      "tick",
      {
        ...DAY,
        step: 0,
        state: "not_done",
        why: "\tGlobe blown  ",
        for: ANN,
        forWhy: " She rang ",
      },
      { caller: SAM },
    );
    await host.runTool("done", { ...DAY, for: ANN, forWhy: "  She rang  " }, { caller: SAM });
    expect(asked(host, "checklist.dayTick").map((c) => c.input)).toEqual([
      { ...DAY, step: 1, state: "done", note: "3 degrees" },
      { ...DAY, step: 0, state: "not_done", why: "Globe blown", for: ANN, forWhy: "She rang" },
    ]);
    expect(asked(host, "checklist.dayDone")[0]?.input).toEqual({
      ...DAY,
      for: ANN,
      forWhy: "She rang",
    });
  });

  it("nothing a person did not give: no one to tick for, no words, no caller", async () => {
    const host = hostWith();
    await host.runTool("tick", { ...DAY, step: 2, state: "clear" }, { caller: SAM });
    await host.runTool("done", DAY, { caller: SAM });
    await host.runTool("today", {}, { caller: SAM });
    expect(asked(host, "checklist.dayTick")[0]?.input).toEqual({ ...DAY, step: 2, state: "clear" });
    expect(asked(host, "checklist.dayDone")[0]?.input).toEqual(DAY);
    expect(asked(host, "checklist.today")[0]?.input).toEqual({});
  });

  it("the history's days and, when one is chosen, its checklist", async () => {
    const host = hostWith();
    await host.runTool("history", { from: "2026-05-01", to: "2026-06-02" }, { caller: SAM });
    await host.runTool(
      "history",
      { from: "2026-05-01", to: "2026-06-02", template: "ckl_open" },
      { caller: SAM },
    );
    expect(asked(host, "checklist.days").map((c) => c.input)).toEqual([
      { from: "2026-05-01", to: "2026-06-02" },
      { from: "2026-05-01", to: "2026-06-02", template: "ckl_open" },
    ]);
  });

  it("asks the host once for each thing a person does, and only for what the pack declared", async () => {
    const host = hostWith();
    await host.runTool("today", {}, { caller: SAM });
    await host.runTool("day", DAY, { caller: SAM });
    await host.runTool("tick", { ...DAY, step: 0, state: "done" }, { caller: SAM });
    await host.runTool("done", DAY, { caller: SAM });
    await host.runTool("history", { from: DATE, to: DATE }, { caller: SAM });
    expect(host.calls.map((c) => c.operation)).toEqual([
      "checklist.today",
      "checklist.day",
      "checklist.dayTick",
      "checklist.dayDone",
      "checklist.days",
    ]);
    expect(host.calls.every((c) => c.allowed)).toBe(true);
    expect([...host.manifest.permissions.operations].sort()).toEqual(
      [...new Set(host.calls.map((c) => c.operation))].sort(),
    );
  });
});

describe("what a tool answers", () => {
  it("the host's count after a tick, and that the last tick finished it", async () => {
    const host = hostWith({
      "checklist.dayTick": (input) => ({
        run: "ckr_1",
        step: input.step,
        state: input.state,
        ticked: 3,
        of: 3,
        finished: true,
      }),
    });
    expect(await host.runTool("tick", { ...DAY, step: 2, state: "done" }, { caller: SAM })).toEqual(
      { run: "ckr_1", step: 2, state: "done", ticked: 3, of: 3, finished: true },
    );
  });

  it("a day under way whole: each step's tick, who ticked it and for whom", async () => {
    const forAnn = tickOf({
      by: "usr_sam",
      byName: "Sam",
      for: ANN,
      forName: "Ann",
      onBehalf: true,
      onBehalfWhy: "She rang from the car",
      label: "Ticked by Sam for Ann",
    });
    const item = openItem([forAnn, tickOf({ note: "3 degrees" }), null]);
    const host = hostWith({
      "checklist.day": () => ({
        item,
        zone: ZONE,
        doers: [
          { id: ANN, name: "Ann" },
          { id: "usr_sam", name: "Sam" },
        ],
        you: "usr_sam",
        youManage: true,
      }),
    });
    const answer = await host.runTool<{ item: typeof item; doers: unknown[] }>("day", DAY, {
      caller: SAM,
    });
    expect(answer.item).toEqual(item);
    expect(answer.doers).toHaveLength(2);
  });

  it("the history's days as the host counted them", async () => {
    const missed = historyDay({
      run: "ckr_2",
      date: "2026-06-01",
      state: "missed",
      finishedAt: null,
      finishedBy: null,
      ticked: 1,
      missed: ["Note the fridge's temperature", "Water the plants"],
    });
    const host = hostWith({
      "checklist.days": () => ({ zone: ZONE, days: [historyDay(), missed], truncated: true }),
    });
    expect(
      await host.runTool("history", { from: "2026-06-01", to: DATE }, { caller: SAM }),
    ).toEqual({ zone: ZONE, days: [historyDay(), missed], truncated: true });
  });

  it("refuses an answer the screens could not draw, where a host and a pack disagree", async () => {
    const stateUnknown = hostWith({
      "checklist.today": () => ({
        zone: ZONE,
        date: DATE,
        items: [{ ...itemOf(), state: "paused" }],
        you: "usr_sam",
        youManage: false,
      }),
    });
    expect((await refused(stateUnknown.runTool("today", {}, { caller: SAM }))).code).toBe(
      "invalid_output",
    );
    const noCount = hostWith({
      "checklist.dayTick": () => ({ run: "ckr_1", step: 0, state: "done", finished: false }),
    });
    expect(
      (await refused(noCount.runTool("tick", { ...DAY, step: 0, state: "done" }, { caller: SAM })))
        .code,
    ).toBe("invalid_output");
    const notDone = hostWith({ "checklist.dayDone": () => ({ run: "ckr_1", state: "open" }) });
    expect((await refused(notDone.runTool("done", DAY, { caller: SAM }))).code).toBe(
      "invalid_output",
    );
  });
});

describe("the host's refusals", () => {
  const RULES: [tool: string, input: Record<string, unknown>, operation: string, rule: string][] = [
    ["tick", { ...DAY, step: 1, state: "done" }, "checklist.dayTick", "checklist_note_needed"],
    ["tick", { ...DAY, step: 0, state: "not_done" }, "checklist.dayTick", "checklist_why"],
    ["tick", { ...DAY, step: 0, state: "done" }, "checklist.dayTick", "checklist_closed"],
    ["tick", { ...DAY, step: 0, state: "done" }, "checklist.dayTick", "checklist_window"],
    ["tick", { ...DAY, step: 0, state: "clear" }, "checklist.dayTick", "checklist_not_your_tick"],
    [
      "tick",
      { ...DAY, step: 0, state: "done", for: ANN },
      "checklist.dayTick",
      "checklist_for_why",
    ],
    ["done", DAY, "checklist.dayDone", "checklist_incomplete"],
    [
      "done",
      { ...DAY, for: ANN, forWhy: "She rang" },
      "checklist.dayDone",
      "checklist_for_someone",
    ],
    ["history", { from: DATE, to: DATE }, "checklist.days", "checklists_manage"],
  ];

  it.each(RULES)(
    "%s: the host's rule and words reach the screen (%s refusing with %s)",
    async (tool, input, operation, rule) => {
      const words = `The host's words for ${rule}.`;
      const host = hostWith({
        [operation]: () => {
          throw Object.assign(new Error(words), { code: "conflict", details: { rule } });
        },
      });
      const error = await refused(host.runTool(tool, input, { caller: SAM }));
      // As the screens read it (the staff client keeps the tool's inner details).
      const shown = dayRefusal({
        code: error.code,
        message: error.message,
        details: error.details,
      });
      expect(shown.kind).toBe(rule);
      expect(shown.message).toContain(words);
    },
  );

  it("a checklist that is not there for the caller is said as that", async () => {
    const host = hostWith({
      "checklist.day": () => {
        throw Object.assign(new Error("No such checklist"), { code: "not_found" });
      },
    });
    const error = await refused(host.runTool("day", DAY, { caller: SAM }));
    const shown = dayRefusal({ code: error.code, message: error.message, details: error.details });
    expect(shown.kind).toBe("not_found");
  });
});
