// Stage 104 step 10 (ADR 1384): time on a job. Starting and finishing are the caller's own act
// through stage 58's time operations (faked here; the host's own tests hold an entry's rules),
// a job's time is read through the Jobs seam, and approved time becomes labour lines, a person
// each at their rate, with every entry on one live line only.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import extension from "../index.ts";

const JOB = "jobs.job";
const PLACE = "jobs.assignment";
const LINE = "jobs.line";
const TIME = "jobs.labourtime";

interface Entry {
  id: string;
  account: string;
  name: string;
  localDate: string;
  minutes: number | null;
  state: "open" | "waiting" | "approved" | "rejected";
  against: { object: string; id: string };
}
const entry = (
  id: string,
  account: string,
  name: string,
  minutes: number | null,
  state: Entry["state"] = "approved",
  against = { object: PLACE, id: "pl_dale" },
): Entry => ({ id, account, name, localDate: "2031-06-02", minutes, state, against });

const ENTRIES: Entry[] = [
  entry("te_1", "usr_dale", "Dale", 150),
  entry("te_2", "usr_dale", "Dale", 100),
  entry("te_3", "usr_liam", "Liam", 250, "approved", { object: PLACE, id: "pl_liam" }),
  entry("te_4", "usr_liam", "Liam", 60, "waiting", { object: JOB, id: "job_1" }),
  entry("te_5", "usr_sam", "Sam", 45, "approved", { object: JOB, id: "job_1" }),
];

const records = () => ({
  [JOB]: [
    { id: "job_1", title: "Hot water", billing: "time_and_materials", defaultRate: "rate_std" },
    { id: "job_2", title: "Workshop", billing: "time_and_materials" },
  ],
  "jobs.visit": [{ id: "vis_1", job: "job_1", state: "booked" }],
  [PLACE]: [
    { id: "pl_dale", visit: "vis_1", staff: "usr_dale", state: "booked" },
    { id: "pl_gone", visit: "vis_1", staff: "usr_sam", state: "cancelled" },
  ],
  "jobs.rate": [
    { id: "rate_std", name: "Standard", perHour: 120 },
    { id: "rate_app", name: "Apprentice", perHour: 65 },
    { id: "rate_ah", name: "After hours", perHour: 180 },
  ],
  "jobs.crewteam": [{ id: "crew_1", name: "Van 1" }],
  "jobs.crewmember": [{ id: "cm_1", crew: "crew_1", staff: "usr_liam", rate: "rate_app" }],
});

function hostWith(entries: Entry[] = ENTRIES) {
  const started: Record<string, unknown>[] = [];
  const host = createTestHost(extension, {
    records: records(),
    operations: {
      "staffing.time.clockIn": (input) => {
        const replayed = started.some((s) => s.key !== undefined && s.key === input.key);
        if (!replayed) started.push(input);
        return { id: "te_new", entry: {}, proposed: false, replayed };
      },
      "staffing.time.clockOut": () => ({ id: "te_new", entry: {} }),
      "staffing.time.forRecord": (input) => ({
        object: input.object,
        id: input.id,
        items: input.id === "job_1" ? entries : [],
        approvedMinutes: entries.reduce(
          (sum, e) => sum + (e.state === "approved" ? (e.minutes ?? 0) : 0),
          0,
        ),
      }),
    },
  });
  return { host, started };
}
const rows = (host: ReturnType<typeof hostWith>["host"], object: string) => [
  ...(host.records.get(object)?.values() ?? []),
];
const as = (userId: string, name: string) => ({
  caller: { kind: "staff" as const, userId, name },
});

interface Drafted {
  lines: {
    lineId: string;
    staff: string;
    minutes: number;
    hours: number;
    rate: string | null;
    priced: boolean;
    existing: boolean;
  }[];
  minutes: number;
}

describe("time on a job (stage 104 step 10)", () => {
  it("passes the contract checks and declares time through the Jobs seam", () => {
    const { host } = hostWith();
    expect(host.issues).toEqual([]);
    const { job, assignment, labourtime } = host.manifest.objects;
    expect(job?.workedOn).toEqual({ live: ["open"], title: "title", readers: "jobs:manage" });
    expect(assignment?.workedOn).toMatchObject({ partOf: "visit.job", readers: "jobs:manage" });
    // An entry is on one live labour line: the database refuses a second.
    expect(labourtime?.unique).toEqual([{ fields: ["entry"], states: ["counted"] }]);
    const { tools } = host.manifest;
    // Time is a person's own act and a person's read, never an assistant's.
    for (const name of ["clockIn", "clockOut", "jobTime", "draftLabour"]) {
      expect(tools[name]?.humanOnly).toBe(true);
    }
    expect(tools.draftLabour?.permission).toBe("jobs:prices");
    expect(tools.jobTime?.auditReads).toBe(true);
  });

  it("clockIn on a visit records against the caller's own place, once for one request", async () => {
    const { host, started } = hostWith();
    const input = { visitId: "vis_1", requestId: "req-start-1" };
    const out = await host.runTool("clockIn", input, as("usr_dale", "Dale"));
    expect(out).toEqual({ entryId: "te_new", existing: false });
    expect(started).toEqual([
      { against: { object: PLACE, id: "pl_dale" }, key: "jobs.clockIn:req-start-1" },
    ]);
    const again = await host.runTool("clockIn", input, as("usr_dale", "Dale"));
    expect(again).toEqual({ entryId: "te_new", existing: true });
    expect(started).toHaveLength(1);
  });

  it("clockIn refuses a visit the caller has no booked place on, and both or neither named", async () => {
    const { host, started } = hostWith();
    await expect(
      host.runTool("clockIn", { visitId: "vis_1" }, as("usr_sam", "Sam")),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      host.runTool("clockIn", { visitId: "vis_1" }, as("usr_liam", "Liam")),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(host.runTool("clockIn", {})).rejects.toBeTruthy();
    await expect(
      host.runTool("clockIn", { visitId: "vis_1", jobId: "job_1" }),
    ).rejects.toBeTruthy();
    expect(started).toEqual([]);
  });

  it("clockIn on a job records against the job; clockOut passes the break on", async () => {
    const { host, started } = hostWith();
    await host.runTool("clockIn", { jobId: "job_2" }, as("usr_sam", "Sam"));
    expect(started).toEqual([{ against: { object: JOB, id: "job_2" } }]);
    await host.runTool("clockOut", { breakMinutes: 30 }, as("usr_sam", "Sam"));
    expect(host.calls.at(-1)).toMatchObject({
      operation: "staffing.time.clockOut",
      input: { breakMinutes: 30 },
    });
  });

  it("draftLabour makes one line a person from approved time, each at their rate", async () => {
    const { host } = hostWith();
    const out = await host.runTool<Drafted>("draftLabour", { jobId: "job_1" });
    expect(out.minutes).toBe(545);
    expect(out.lines.map((l) => [l.staff, l.minutes, l.rate, l.priced])).toEqual([
      ["usr_dale", 250, "Standard", true],
      // His usual rate, on his crew member record, before the job's default.
      ["usr_liam", 250, "Apprentice", true],
      ["usr_sam", 45, "Standard", true],
    ]);
    const lines = rows(host, LINE);
    expect(lines).toHaveLength(3);
    const dale = lines.find((l) => l.worker === "usr_dale");
    expect(dale).toMatchObject({
      job: "job_1",
      kind: "labour",
      description: "Labour (Standard)",
      unit: "hours",
      unitPrice: 120,
      minutes: 250,
      rate: "rate_std",
      state: "draft",
    });
    // 250 minutes at 120 an hour is 500.00: the hours keep enough places to round once.
    expect(Math.round(Number(dale?.quantity) * 120 * 100)).toBe(50000);
    expect(lines.find((l) => l.worker === "usr_liam")).toMatchObject({ unitPrice: 65 });
    // Waiting time is not drafted; every approved entry is on a line once.
    const time = rows(host, TIME);
    expect(time.map((t) => t.entry).sort()).toEqual(["te_1", "te_2", "te_3", "te_5"]);
    expect(time.every((t) => t.state === "counted")).toBe(true);
  });

  it("draftLabour again drafts nothing, and one request sent twice makes its lines once", async () => {
    const { host } = hostWith();
    const input = { jobId: "job_1", requestId: "req-labour-1" };
    const first = await host.runTool<Drafted>("draftLabour", input);
    expect(first.lines).toHaveLength(3);
    const again = await host.runTool<Drafted>("draftLabour", { jobId: "job_1" });
    expect(again).toEqual({ lines: [], minutes: 0 });
    expect(rows(host, LINE)).toHaveLength(3);
    expect(rows(host, TIME)).toHaveLength(4);
  });

  it("a rate named for a person wins, and notCharged drafts the time at zero", async () => {
    const { host } = hostWith();
    const out = await host.runTool<Drafted>("draftLabour", {
      jobId: "job_1",
      staffIds: ["usr_dale"],
      rates: [{ staffId: "usr_dale", rateId: "rate_ah" }],
    });
    expect(out.lines).toHaveLength(1);
    expect(rows(host, LINE)[0]).toMatchObject({
      description: "Labour (After hours)",
      unitPrice: 180,
      rate: "rate_ah",
    });
    const free = await host.runTool<Drafted>("draftLabour", {
      jobId: "job_1",
      staffIds: ["usr_sam"],
      notCharged: true,
    });
    expect(free.lines[0]).toMatchObject({ staff: "usr_sam", priced: true });
    expect(rows(host, LINE).find((l) => l.worker === "usr_sam")).toMatchObject({
      description: "Labour, not charged",
      unitPrice: 0,
    });
    await expect(
      host.runTool("draftLabour", {
        jobId: "job_1",
        rates: [{ staffId: "usr_liam", rateId: "rate_none" }],
      }),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("with no rate anywhere the line is drafted without a price", async () => {
    const { host } = hostWith([entry("te_9", "usr_kim", "Kim", 90)]);
    host.records.get(JOB)?.set("job_1", {
      id: "job_1",
      title: "Hot water",
      billing: "time_and_materials",
    });
    const out = await host.runTool<Drafted>("draftLabour", { jobId: "job_1" });
    expect(out.lines[0]).toMatchObject({ rate: null, priced: false, hours: 1.5 });
    expect(rows(host, LINE)[0]?.unitPrice).toBeUndefined();
  });

  it("voiding a labour line frees its time to be drafted again", async () => {
    const { host } = hostWith();
    const first = await host.runTool<Drafted>("draftLabour", { jobId: "job_1" });
    const dale = first.lines.find((l) => l.staff === "usr_dale");
    await host.runTool("voidLine", { lineId: dale?.lineId });
    const released = rows(host, TIME).filter((t) => t.state === "released");
    expect(released.map((t) => t.entry).sort()).toEqual(["te_1", "te_2"]);
    const again = await host.runTool<Drafted>("draftLabour", {
      jobId: "job_1",
      rates: [{ staffId: "usr_dale", rateId: "rate_ah" }],
    });
    expect(again.lines.map((l) => [l.staff, l.minutes, l.rate])).toEqual([
      ["usr_dale", 250, "After hours"],
    ]);
  });

  it("time left on a voided line (a void that stopped half way) is freed by the next draft", async () => {
    const { host } = hostWith();
    const first = await host.runTool<Drafted>("draftLabour", { jobId: "job_1" });
    const sam = first.lines.find((l) => l.staff === "usr_sam");
    const line = host.records.get(LINE)?.get(sam?.lineId ?? "");
    if (line) line.state = "void";
    const again = await host.runTool<Drafted>("draftLabour", { jobId: "job_1" });
    expect(again.lines.map((l) => l.staff)).toEqual(["usr_sam"]);
    expect(rows(host, TIME).filter((t) => t.state === "counted")).toHaveLength(4);
  });

  it("a labour line made from time is not rewritten, and is approved only while it holds it all", async () => {
    const { host } = hostWith();
    const first = await host.runTool<Drafted>("draftLabour", { jobId: "job_1" });
    const [dale, liam] = first.lines;
    await expect(
      host.runTool("editLine", { lineId: dale?.lineId, unitPrice: 1 }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    const approved = await host.runTool<{ state: string }>("approveLine", {
      lineId: dale?.lineId,
    });
    expect(approved.state).toBe("approved");
    const one = rows(host, TIME).find((t) => t.line === liam?.lineId);
    if (one) one.state = "released";
    await expect(host.runTool("approveLine", { lineId: liam?.lineId })).rejects.toMatchObject({
      code: "conflict",
    });
  });

  it("jobTime lists each entry with the line it is on, and what is not on a line yet", async () => {
    const { host } = hostWith();
    await host.runTool("draftLabour", { jobId: "job_1", staffIds: ["usr_dale"] });
    const out = await host.runTool<{
      entries: { id: string; lineId: string | null; visitPlace: string | null }[];
      approvedMinutes: number;
      notOnALineMinutes: number;
    }>("jobTime", { jobId: "job_1" });
    expect(out.approvedMinutes).toBe(545);
    expect(out.notOnALineMinutes).toBe(295);
    expect(out.entries.filter((e) => e.lineId).map((e) => e.id)).toEqual(["te_1", "te_2"]);
    expect(out.entries.find((e) => e.id === "te_5")?.visitPlace).toBeNull();
    expect(JSON.stringify(out)).not.toMatch(/unitPrice|perHour/);
  });
});
