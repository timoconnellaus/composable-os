// Stage 132: a job and a visit brought in from another system by its key. The rules on a real
// host are in apps/runner/test/jobs.test.ts; here the tools run on the pack's test host.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import extension from "../index.ts";

const JOB = "jobs.job";
const VISIT = "jobs.visit";

const host = () =>
  createTestHost(extension, {
    records: {
      [JOB]: [{ id: "job_1", title: "Repaint", billing: "fixed" }],
      "jobs.visittype": [{ id: "vt_1", name: "Painting", defaultMinutes: 120 }],
    },
    operations: {
      "staffing.me": () => ({ zone: "Australia/Sydney", today: "2031-06-01", rosters: true }),
      "staffing.hours.list": () => ({ items: [] }),
    },
  });
const rows = (h: ReturnType<typeof host>, object: string) => [
  ...(h.records.get(object)?.values() ?? []),
];

describe("bringing in a job and a visit by key (stage 132)", () => {
  it("importJob makes a job once, and a second run with the same row writes nothing", async () => {
    const h = host();
    type Out = { jobId: string | null; outcome: string; fields: string[] };
    const row = { key: "J-1001", title: "Two power points", customerId: "per_1" };
    expect(await h.runTool<Out>("importJob", { ...row, dryRun: true })).toMatchObject({
      outcome: "created",
      jobId: null,
    });
    const made = await h.runTool<Out>("importJob", row);
    expect(made.outcome).toBe("created");
    expect(await h.runTool<Out>("importJob", row)).toMatchObject({
      outcome: "unchanged",
      jobId: made.jobId,
    });
    expect(await h.runTool<Out>("importJob", { ...row, title: "Three" })).toMatchObject({
      outcome: "updated",
      fields: ["title"],
    });
    expect(rows(h, JOB).filter((j) => j.requestKey === "import:J-1001")).toHaveLength(1);
    // Brought in for someone: a row naming nobody is refused.
    await expect(h.runTool("importJob", { key: "J-1002", title: "Nobody's" })).rejects.toThrow(
      /customer or a business/,
    );
  });

  it("importVisit books a later visit once and never changes it, and waits for a person when an assistant asks", async () => {
    const h = host();
    expect(h.manifest.tools.importVisit?.personApproves).toBe(true);
    expect(h.manifest.tools.importVisit?.permission).toBe(h.manifest.tools.bookVisit?.permission);
    type Out = { visitId: string | null; outcome: string; starts: string };
    const row = {
      key: "V-1",
      jobId: "job_1",
      visitTypeId: "vt_1",
      date: "2099-06-02",
      start: "07:30",
      minutes: 90,
      crew: [{ staffId: "usr_sam" }],
    };
    expect(await h.runTool<Out>("importVisit", { ...row, dryRun: true })).toMatchObject({
      outcome: "created",
      visitId: null,
    });
    expect(rows(h, VISIT)).toHaveLength(0);
    const made = await h.runTool<Out>("importVisit", row);
    expect(made.outcome).toBe("created");
    // 7:30 am in Sydney on 2 June is 9:30 pm the day before in UTC; 90 minutes long.
    expect(rows(h, VISIT)[0]).toMatchObject({
      starts: "2099-06-01T21:30:00.000Z",
      ends: "2099-06-01T23:00:00.000Z",
    });
    expect(await h.runTool<Out>("importVisit", row)).toMatchObject({
      outcome: "unchanged",
      visitId: made.visitId,
    });
    expect(await h.runTool<Out>("importVisit", { ...row, date: "2099-06-03" })).toMatchObject({
      outcome: "left",
      visitId: made.visitId,
    });
    expect(rows(h, VISIT)).toHaveLength(1);
    await expect(
      h.runTool("importVisit", { ...row, key: "V-2", date: "2020-06-02" }),
    ).rejects.toThrow(/later than now/);
    await expect(h.runTool("importVisit", { ...row, key: "V-3", crew: [] })).rejects.toThrow(
      /who goes/,
    );
  });
});
