// Stage 104 steps 2 and 10 joined (the owner, 2026-12-22): on a job priced by call-out, the fee
// includes each person's first minutes on the job, by the business's own number. Labour drafted
// from time leaves those minutes out, each person at their own rate.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import extension from "../index.ts";
import { chargeableMinutes, coveredMinutes, labourWords } from "../pricing.ts";

const JOB = "jobs.job";
const LINE = "jobs.line";

interface Entry {
  id: string;
  account: string;
  name: string;
  minutes: number;
}
const entry = (id: string, account: string, name: string, minutes: number): Entry => ({
  id,
  account,
  name,
  minutes,
});

function hostWith(
  entries: Entry[],
  settings: Record<string, unknown> = { callOutFee: 120, callOutIncludesMinutes: 30 },
  job: Record<string, unknown> = {},
) {
  return createTestHost(extension, {
    records: {
      [JOB]: [
        {
          id: "job_1",
          title: "No hot water",
          pricing: "callout",
          billing: "time_and_materials",
          defaultRate: "rate_std",
          ...job,
        },
      ],
      "jobs.rate": [
        { id: "rate_std", name: "Standard", perHour: 120 },
        { id: "rate_app", name: "Apprentice", perHour: 60 },
      ],
      "jobs.crewteam": [{ id: "crew_1", name: "Van 2" }],
      "jobs.crewmember": [{ id: "cm_1", crew: "crew_1", staff: "usr_liam", rate: "rate_app" }],
    },
    operations: {
      "extensionSettings.list": () => ({ items: [{ extension: "jobs", values: settings }] }),
      "staffing.time.forRecord": (input) => ({
        object: input.object,
        id: input.id,
        items: entries.map((e) => ({
          ...e,
          localDate: "2031-06-02",
          state: "approved",
          against: { object: JOB, id: "job_1" },
        })),
        approvedMinutes: entries.reduce((sum, e) => sum + e.minutes, 0),
      }),
    },
  });
}
const office = { caller: { kind: "staff" as const, userId: "usr_office", name: "Grace" } };
type Drafted = {
  lines: { staff: string; minutes: number; coveredMinutes: number; hours: number }[];
};
const lines = (host: ReturnType<typeof hostWith>) =>
  [...(host.records.get(LINE)?.values() ?? [])].filter((l) => l.kind === "labour");

describe("a call-out covers each person's first minutes on the job", () => {
  it("works the covered minutes out for one person, never more than they worked", () => {
    expect(coveredMinutes(95, 30)).toBe(30);
    expect(coveredMinutes(20, 30)).toBe(20);
    expect(coveredMinutes(95, 30, 20)).toBe(10);
    expect(coveredMinutes(95, 30, 30)).toBe(0);
    expect(chargeableMinutes(95, 30)).toBe(65);
    expect(chargeableMinutes(20, 30)).toBe(0);
    expect(labourWords("Standard", 30)).toBe(
      "Labour (Standard), after the first half hour the call-out includes",
    );
    expect(labourWords(null, 0)).toBe("Labour");
  });

  it("two people at different rates each have their own first half hour left out", async () => {
    const host = hostWith([
      entry("te_1", "usr_dale", "Dale", 90),
      entry("te_2", "usr_liam", "Liam", 90),
    ]);
    const out = await host.runTool<Drafted>("draftLabour", { jobId: "job_1" }, office);
    expect(out.lines.map((l) => [l.staff, l.minutes, l.coveredMinutes, l.hours])).toEqual([
      ["usr_dale", 90, 30, 1],
      ["usr_liam", 90, 30, 1],
    ]);
    // An hour each is charged: Dale at the standard rate, Liam at the apprentice's.
    expect(
      lines(host).map((l) => [l.worker, l.quantity, l.unitPrice, l.minutes, l.coveredMinutes]),
    ).toEqual([
      ["usr_dale", 1, 120, 90, 30],
      ["usr_liam", 1, 60, 90, 30],
    ]);
    expect(lines(host)[0]?.description).toBe(
      "Labour (Standard), after the first half hour the call-out includes",
    );
  });

  it("someone there less than the covered time is charged nothing, and their time is kept", async () => {
    const host = hostWith([
      entry("te_1", "usr_dale", "Dale", 120),
      entry("te_2", "usr_liam", "Liam", 20),
    ]);
    const out = await host.runTool<Drafted>("draftLabour", { jobId: "job_1" }, office);
    const liam = out.lines.find((l) => l.staff === "usr_liam");
    expect(liam).toMatchObject({ minutes: 20, coveredMinutes: 20, hours: 0 });
    const line = lines(host).find((l) => l.worker === "usr_liam");
    expect(line).toMatchObject({ quantity: 0, minutes: 20, coveredMinutes: 20 });
    expect(line?.description).toBe(
      "Labour (Apprentice), after the first 20 minutes the call-out includes",
    );
  });

  it("time drafted later is covered only by what is left of the person's first minutes", async () => {
    const entries = [entry("te_1", "usr_dale", "Dale", 20)];
    const host = hostWith(entries);
    await host.runTool<Drafted>("draftLabour", { jobId: "job_1" }, office);
    // Dale comes back for an hour: ten of his thirty minutes are left.
    entries.push(entry("te_2", "usr_dale", "Dale", 60));
    const out = await host.runTool<Drafted>("draftLabour", { jobId: "job_1" }, office);
    expect(out.lines).toHaveLength(1);
    expect(out.lines[0]).toMatchObject({ minutes: 60, coveredMinutes: 10 });
    expect(out.lines[0]?.hours).toBeCloseTo(50 / 60, 5);
  });

  it("leaves nothing out on a job not priced by call-out, or with no call-out fee", async () => {
    const one = [entry("te_1", "usr_dale", "Dale", 90)];
    const quoted = hostWith(one, undefined, { pricing: "quote", billing: "time_and_materials" });
    expect(
      (await quoted.runTool<Drafted>("draftLabour", { jobId: "job_1" }, office)).lines[0],
    ).toMatchObject({ coveredMinutes: 0, hours: 1.5 });
    const noFee = hostWith(one, { callOutFee: 0, callOutIncludesMinutes: 30 });
    expect(
      (await noFee.runTool<Drafted>("draftLabour", { jobId: "job_1" }, office)).lines[0],
    ).toMatchObject({ coveredMinutes: 0, hours: 1.5 });
  });
});
