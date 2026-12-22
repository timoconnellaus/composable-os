// The draft from a brief, as pure functions over a bank and as a tool on the SDK's test host. The
// real host (refs checked, never published) is apps/runner/test.
import { validateDocument } from "@composable-os/sdk";
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import { draftLayout, pickExercises, readBrief } from "../draft.ts";
import programs from "../index.ts";
import { classProblems, LAYOUT_SCHEMA, type Layout } from "../layout.ts";
import { BANK } from "./program.ts";

const bank = BANK.map((e) => ({ ...e }));

describe("drafting", () => {
  it("reads a brief, picks only bank exercises, and lays out every week", () => {
    const plan = readBrief("12 weeks of planche and pike work, 3 sessions a week");
    expect(plan).toMatchObject({ weeks: 12, sessionsPerWeek: 3 });
    const chosen = pickExercises(bank, plan.focus);
    expect(chosen.map((e) => e.name).slice(0, 3)).toEqual([
      "Pike push throughs",
      "Planche lean",
      "Straddle planche",
    ]);
    const layout = draftLayout(plan, chosen);
    expect(layout.weeks).toHaveLength(12);
    expect(layout.weeks[0]?.sessions.map((s) => s.day)).toEqual([1, 3, 5]);
    const refs = JSON.stringify(layout).match(/rec_ex\d+/g) ?? [];
    expect(refs.every((r) => bank.some((e) => e.id === r))).toBe(true);
    expect(validateDocument(LAYOUT_SCHEMA, layout, { maxBytes: 524_288 })).toMatchObject({
      ok: true,
    });
  });
});

describe("the draft tool on the test host", () => {
  it("draft makes an unpublished working copy from the bank, reading the brief with the model role", async () => {
    const h = createTestHost(programs, {
      validate: { knownObjects: ["bookings.classtype"] },
      records: { "programs.exercise": bank.map((e) => ({ ...e })) },
      ai: { extract: async () => ({ weeks: 6, sessionsPerWeek: 2, focus: "planche" }) },
    });
    const out = await h.runTool<{
      programId: string;
      weeks: number;
      sessions: number;
      published: boolean;
    }>("draft", { brief: "Something for planche" });
    expect(out).toMatchObject({ weeks: 6, sessions: 12, published: false });
    const program = h.records.get("programs.program")?.get(out.programId) as unknown as {
      layout: Layout;
      publishedVersion?: number;
    };
    expect(program.publishedVersion).toBeUndefined();
    expect(h.calls.map((c) => c.operation)).not.toContain("record.publish");
  });
});

describe("a class program drafted (issue #907)", () => {
  it("has numbered sessions with no weekday, which a class program may not hold", async () => {
    const h = createTestHost(programs, {
      validate: { knownObjects: ["bookings.classtype"] },
      records: { "programs.exercise": bank.map((e) => ({ ...e })) },
      ai: { extract: async () => ({ weeks: 4, sessionsPerWeek: 3, focus: "planche" }) },
    });
    const out = await h.runTool<{ programId: string }>("draft", {
      brief: "Planche for the class",
      kind: "class",
    });
    const program = h.records.get("programs.program")?.get(out.programId) as unknown as {
      layout: Layout;
    };
    expect(program.layout.weeks[0]?.sessions.map((s) => s.day)).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
    expect(classProblems(program.layout)).toEqual([]);
  });
});
