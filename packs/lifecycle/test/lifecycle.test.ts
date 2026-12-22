// Stage 15 (local half): the lifecycle extension adds a person field tracked on the timeline, a
// read-only changed-on date its own automation keeps, and a board of people by stage.
// apps/runner/test/leads.test.ts installs it through the real runtime (opt-in).
import { createTestHost } from "@composable-os/sdk/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import extension, { LIFECYCLE_STAGES } from "../index.ts";

afterEach(() => {
  vi.useRealTimers();
});

describe("lifecycle extension (test host)", () => {
  it("passes the contract checks", () => {
    const host = createTestHost(extension);
    expect(host.issues).toEqual([]);
    expect(host.manifest.fields.person?.lifecycleStage).toMatchObject({
      type: "select",
      track: "timeline",
    });
    expect(host.manifest.fields.person?.lifecycleStage?.options?.map((o) => o.value)).toEqual(
      LIFECYCLE_STAGES.map((s) => s.value),
    );
    expect(host.manifest.fields.person?.lifecycleStageChangedAt).toMatchObject({
      type: "date",
      readOnly: true,
    });
    expect(host.manifest.views.peopleByStage).toMatchObject({
      type: "board",
      object: "person",
      groupBy: "lifecycle.lifecycleStage",
    });
  });

  it("dates a stage change", async () => {
    const host = createTestHost(extension, {
      records: { person: [{ id: "per_1", "lifecycle.lifecycleStage": "lead" }] },
      operations: { "settings.get": () => ({ timezone: "UTC" }) },
    });
    const run = await host.runAutomation("stageChangedOn", {
      record: { object: "person", id: "per_1" },
    });
    expect(run.error).toBeNull();
    expect(run.undeclared).toEqual([]);
    expect(host.records.get("person")?.get("per_1")?.["lifecycle.lifecycleStageChangedAt"]).toMatch(
      /^\d{4}-\d{2}-\d{2}$/,
    );
  });

  // 9am on 23 December in Sydney is still 22 December in UTC: the date is the business's day.
  it("dates a stage change by the organisation's day, not UTC's", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-22T22:00:00.000Z") });
    const host = createTestHost(extension, {
      records: { person: [{ id: "per_1", "lifecycle.lifecycleStage": "lead" }] },
      operations: { "settings.get": () => ({ timezone: "Australia/Sydney" }) },
    });
    const run = await host.runAutomation("stageChangedOn", {
      record: { object: "person", id: "per_1" },
    });
    expect(run.error).toBeNull();
    expect(run.undeclared).toEqual([]);
    expect(host.records.get("person")?.get("per_1")?.["lifecycle.lifecycleStageChangedAt"]).toBe(
      "2026-12-23",
    );
  });

  // West of UTC the same mistake dated a change tomorrow.
  it("dates an evening change in a zone behind UTC as that evening", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-23T02:00:00.000Z") });
    const host = createTestHost(extension, {
      records: { person: [{ id: "per_1", "lifecycle.lifecycleStage": "lead" }] },
      operations: { "settings.get": () => ({ timezone: "America/Los_Angeles" }) },
    });
    await host.runAutomation("stageChangedOn", { record: { object: "person", id: "per_1" } });
    expect(host.records.get("person")?.get("per_1")?.["lifecycle.lifecycleStageChangedAt"]).toBe(
      "2026-12-22",
    );
  });
});
