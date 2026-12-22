// Stage 104 step 2: the three ways a job is priced and an urgent job. The sums are pricing.ts's
// and the tools'; the client only words a way and orders a list.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import { pricingWords, workOrderGroups } from "../client/index.ts";
import extension from "../index.ts";
import {
  BILLING_OF,
  CALL_OUT_ITEM,
  callOutOf,
  callOutWords,
  chargeableMinutes,
  FIXED_PRICE_ITEM,
  jobSums,
  labourAmount,
  minor,
  outOfHoursAt,
  urgentFirst,
} from "../pricing.ts";

const JOB = "jobs.job";
const LINE = "jobs.line";
const TYPE = "jobs.visittype";
const PRICE = "jobs.price";

type Rows = Record<string, ({ id: string } & Record<string, unknown>)[]>;

const records = (): Rows => ({
  [JOB]: [
    { id: "job_1", title: "No hot water", billing: "fixed", stage: "stg_1" },
    { id: "job_2", title: "Fan in the lounge", billing: "fixed", stage: "stg_1" },
  ],
  [TYPE]: [
    { id: "vt_fault", name: "Hot water unit repair", pricing: "callout" },
    { id: "vt_fan", name: "Ceiling fan install", pricing: "fixed" },
    { id: "vt_board", name: "Switchboard upgrade", pricing: "quote" },
    { id: "vt_tap", name: "Tap washer", pricing: "fixed" },
  ],
  [PRICE]: [{ id: "pr_1", name: "Ceiling fan install", visitType: "vt_fan", amount: 285 }],
});

function hostWith(settings: Record<string, unknown> = {}, rows: Rows = records()) {
  return createTestHost(extension, {
    records: rows,
    operations: {
      "extensionSettings.list": () => ({ items: [{ extension: "jobs", values: settings }] }),
    },
  });
}
type Host = ReturnType<typeof hostWith>;
const row = (host: Host, object: string, id: string): Record<string, unknown> =>
  host.records.get(object)?.get(id) ?? {};
const rows = (host: Host, object: string) => [...(host.records.get(object)?.values() ?? [])];
const refused = async (run: Promise<unknown>) => {
  try {
    await run;
  } catch (error) {
    const e = error as { code?: string; details?: { rule?: string } };
    return e.details?.rule ?? e.code ?? "error";
  }
  return null;
};

describe("the sums (pricing.ts)", () => {
  it("gives each way to price its billing basis", () => {
    expect(BILLING_OF).toEqual({
      callout: "time_and_materials",
      fixed: "fixed",
      quote: "fixed",
    });
  });

  it("rounds an amount once, half away from zero, to minor units", () => {
    expect(minor(285)).toBe(28500);
    expect(minor(1.005)).toBe(101);
    expect(minor(0.125)).toBe(13);
    expect(minor(Number.NaN)).toBe(0);
  });

  it("takes the out-of-hours call-out only where the business has out-of-hours prices", () => {
    const settings = { callOutFee: 120, callOutIncludesMinutes: 30, afterHoursCallOutFee: 220 };
    expect(callOutOf(settings, false)).toEqual({
      fee: 120,
      includesMinutes: 30,
      outOfHours: false,
    });
    expect(callOutOf(settings, true)).toEqual({ fee: 120, includesMinutes: 30, outOfHours: false });
    expect(callOutOf({ ...settings, afterHours: true }, true)).toEqual({
      fee: 220,
      includesMinutes: 30,
      outOfHours: true,
    });
    // Nothing saved yet: no fee, and the default half hour.
    expect(callOutOf({})).toEqual({ fee: 0, includesMinutes: 30, outOfHours: false });
  });

  it("words a call-out line with what it includes", () => {
    const line = (includesMinutes: number, outOfHours = false) =>
      callOutWords({ fee: 1, includesMinutes, outOfHours });
    expect(line(30)).toBe("Call-out. Includes the first half hour for each tradie");
    expect(line(60)).toBe("Call-out. Includes the first hour for each tradie");
    expect(line(15)).toBe("Call-out. Includes the first 15 minutes for each tradie");
    expect(line(0)).toBe("Call-out");
    expect(line(30, true)).toBe(
      "Out-of-hours call-out. Includes the first half hour for each tradie",
    );
  });

  it("charges by the hour only the minutes the call-out does not include", () => {
    expect(chargeableMinutes(20, 30)).toBe(0);
    expect(chargeableMinutes(95, 30)).toBe(65);
    expect(chargeableMinutes(95, 0)).toBe(95);
    expect(labourAmount(65, 110)).toBe(11917);
    expect(labourAmount(0, 110)).toBe(0);
  });

  it("says when a time is out of hours by the business's rule", () => {
    const zone = "Australia/Sydney";
    // Wednesday 4 June 2031 in Sydney (UTC+10): 10 am, 5:30 pm, 6:30 am.
    const at = (hour: string) => `2031-06-04T${hour}:00+10:00`;
    expect(outOfHoursAt("17wh", at("10:00"), zone)).toBe(false);
    expect(outOfHoursAt("17wh", at("17:30"), zone)).toBe(true);
    expect(outOfHoursAt("18", at("17:30"), zone)).toBe(false);
    expect(outOfHoursAt("18", at("06:30"), zone)).toBe(true);
    // Saturday 7 June 2031 at 10 am: only a rule that counts weekends.
    expect(outOfHoursAt("17w", "2031-06-07T10:00:00+10:00", zone)).toBe(true);
    expect(outOfHoursAt("17", "2031-06-07T10:00:00+10:00", zone)).toBe(false);
    // A public holiday is the caller's to say, and counts only under a rule that names them.
    expect(outOfHoursAt("17wh", at("10:00"), zone, true)).toBe(true);
    expect(outOfHoursAt("17w", at("10:00"), zone, true)).toBe(false);
    // The same instant read in the business's zone, not the server's.
    expect(outOfHoursAt("17", "2031-06-04T07:30:00Z", zone)).toBe(true);
    expect(outOfHoursAt("17", "2031-06-04T07:30:00Z", "Australia/Perth")).toBe(false);
  });

  it("sums a job's lines by its billing basis, leaving void lines out", () => {
    const lines = [
      { kind: "labour", state: "approved", quantity: 1, unitPrice: 120 },
      { kind: "labour", state: "draft", quantity: 1.5, unitPrice: 110 },
      { kind: "material", state: "draft", quantity: 2, unitPrice: null },
      { kind: "material", state: "void", quantity: 9, unitPrice: 50 },
      { kind: "estimate", state: "approved", quantity: 1, unitPrice: 285 },
      { kind: "variation", state: "billed", quantity: 1, unitPrice: 90 },
    ];
    expect(jobSums("time_and_materials", lines)).toEqual({
      agreed: 12000,
      draft: 16500,
      unpriced: 1,
    });
    expect(jobSums("fixed", lines)).toEqual({ agreed: 37500, draft: 0, unpriced: 0 });
  });
});

describe("the ways to price a job (stage 104 step 2)", () => {
  it("passes the contract checks, with the way to price set only by the pack's tools", () => {
    const host = hostWith();
    expect(host.issues).toEqual([]);
    const { job } = host.manifest.objects;
    expect(job?.fields.pricing?.readOnly).toBe(true);
    expect(job?.fields.workType?.readOnly).toBe(true);
    expect(job?.fields.outOfHours?.readOnly).toBe(true);
    // Urgent is the office's to set on the job itself.
    expect(job?.fields.urgent?.readOnly).toBeUndefined();
    // The way is the office's; the money is for those who see prices.
    expect(host.manifest.tools.setPricing?.permission).toBe("jobs:manage");
    expect(host.manifest.tools.priceJob?.permission).toBe("jobs:prices");
    expect(host.manifest.tools.jobPrice?.permission).toBe("jobs:prices");
    // A crew account still reads no price and no line.
    expect(host.manifest.roles.crew?.read).not.toContain(PRICE);
    expect(host.manifest.roles.crew?.read).not.toContain(LINE);
  });

  it("enquire takes the type of work's own way, keeps billing in step and marks urgent", async () => {
    const host = hostWith();
    const fault = await host.runTool<{ jobId: string }>("enquire", {
      title: "No hot water",
      workTypeId: "vt_fault",
      urgent: true,
    });
    expect(row(host, JOB, fault.jobId)).toMatchObject({
      pricing: "callout",
      billing: "time_and_materials",
      workType: "vt_fault",
      urgent: true,
    });
    // The office changes the way on this one job.
    const board = await host.runTool<{ jobId: string }>("enquire", {
      title: "Switchboard",
      workTypeId: "vt_board",
      pricing: "fixed",
    });
    expect(row(host, JOB, board.jobId)).toMatchObject({ pricing: "fixed", billing: "fixed" });
    // A plain project names neither, and is as it was.
    const plain = await host.runTool<{ jobId: string }>("enquire", { title: "Website" });
    expect(row(host, JOB, plain.jobId).pricing).toBeUndefined();
  });

  it("enquire refuses a billing basis that disagrees with the way, and makes nothing", async () => {
    const host = hostWith();
    const before = rows(host, JOB).length;
    expect(
      await refused(
        host.runTool("enquire", {
          title: "Fan",
          workTypeId: "vt_fan",
          billing: "time_and_materials",
        }),
      ),
    ).toBe("invalid_input");
    expect(rows(host, JOB)).toHaveLength(before);
  });

  it("setPricing sets the way from the type of work or by name, and is safe to send again", async () => {
    const host = hostWith();
    const out = await host.runTool("setPricing", { jobId: "job_1", workTypeId: "vt_fault" });
    expect(out).toEqual({
      jobId: "job_1",
      pricing: "callout",
      billing: "time_and_materials",
      workType: "vt_fault",
      outOfHours: false,
    });
    const writes = () => host.calls.filter((c) => c.operation === "record.update").length;
    const before = writes();
    await host.runTool("setPricing", { jobId: "job_1", workTypeId: "vt_fault" });
    expect(writes()).toBe(before);
    // Out of hours alone keeps the way the job has.
    const late = await host.runTool<{ pricing: string; outOfHours: boolean }>("setPricing", {
      jobId: "job_1",
      outOfHours: true,
    });
    expect(late).toMatchObject({ pricing: "callout", outOfHours: true });
    // A job with no way yet needs one named.
    expect(await refused(host.runTool("setPricing", { jobId: "job_2", outOfHours: true }))).toBe(
      "invalid_input",
    );
  });

  it("setPricing refuses a new way once the customer has accepted the job", async () => {
    const data = records();
    data[JOB] = [
      {
        id: "job_1",
        title: "Fan",
        billing: "fixed",
        pricing: "fixed",
        acceptedAt: "2031-06-01T00:00:00.000Z",
      },
    ];
    const host = hostWith({}, data);
    expect(await refused(host.runTool("setPricing", { jobId: "job_1", pricing: "callout" }))).toBe(
      "accepted",
    );
    expect(row(host, JOB, "job_1").billing).toBe("fixed");
    // What does not change the way is still the office's to say.
    await host.runTool("setPricing", { jobId: "job_1", workTypeId: "vt_fan" });
    expect(row(host, JOB, "job_1").workType).toBe("vt_fan");
  });

  it("priceJob writes the call-out as one draft labour line, the out-of-hours one out of hours", async () => {
    const settings = {
      callOutFee: 120,
      callOutIncludesMinutes: 60,
      afterHours: true,
      afterHoursCallOutFee: 220,
    };
    const host = hostWith(settings);
    await host.runTool("setPricing", { jobId: "job_1", workTypeId: "vt_fault" });
    const out = await host.runTool<{ lineId: string }>("priceJob", { jobId: "job_1" });
    expect(out).toMatchObject({
      pricing: "callout",
      existing: false,
      amount: 12000,
      includesMinutes: 60,
      outOfHours: false,
    });
    expect(row(host, LINE, out.lineId)).toMatchObject({
      job: "job_1",
      kind: "labour",
      description: "Call-out. Includes the first hour for each tradie",
      quantity: 1,
      unitPrice: 120,
      itemCode: CALL_OUT_ITEM,
      state: "draft",
    });
    // Sent again: the same line, and no second one.
    const again = await host.runTool("priceJob", { jobId: "job_1" });
    expect(again).toMatchObject({ lineId: out.lineId, existing: true, amount: 12000 });
    expect(rows(host, LINE)).toHaveLength(1);

    const late = hostWith(settings);
    await late.runTool("setPricing", { jobId: "job_1", workTypeId: "vt_fault", outOfHours: true });
    const lateOut = await late.runTool<{ lineId: string }>("priceJob", { jobId: "job_1" });
    expect(lateOut).toMatchObject({ amount: 22000, outOfHours: true });
    expect(row(late, LINE, lateOut.lineId).description).toBe(
      "Out-of-hours call-out. Includes the first hour for each tradie",
    );
  });

  it("priceJob writes no line for a business that charges no call-out", async () => {
    const host = hostWith();
    await host.runTool("setPricing", { jobId: "job_1", pricing: "callout" });
    const out = await host.runTool("priceJob", { jobId: "job_1" });
    expect(out).toMatchObject({ lineId: null, amount: 0, includesMinutes: 30 });
    expect(rows(host, LINE)).toHaveLength(0);
  });

  it("priceJob writes a fixed price from the price list, or the amount given for this job", async () => {
    const host = hostWith();
    await host.runTool("setPricing", { jobId: "job_2", workTypeId: "vt_fan" });
    const out = await host.runTool<{ lineId: string }>("priceJob", { jobId: "job_2" });
    expect(out).toMatchObject({ pricing: "fixed", amount: 28500, includesMinutes: null });
    expect(row(host, LINE, out.lineId)).toMatchObject({
      kind: "estimate",
      description: "Ceiling fan install",
      unitPrice: 285,
      itemCode: FIXED_PRICE_ITEM,
      state: "draft",
    });
    // A type of work with no price in the list asks for one.
    await host.runTool("setPricing", { jobId: "job_1", workTypeId: "vt_tap" });
    expect(await refused(host.runTool("priceJob", { jobId: "job_1" }))).toBe("fixed_price_needed");
    const given = await host.runTool<{ lineId: string }>("priceJob", {
      jobId: "job_1",
      amount: 95.5,
    });
    expect(given).toMatchObject({ amount: 9550, existing: false });
    expect(row(host, LINE, given.lineId)).toMatchObject({
      description: "Tap washer",
      unitPrice: 95.5,
    });
  });

  it("priceJob writes nothing for a quote, and refuses a job with no way to price", async () => {
    const host = hostWith();
    expect(await refused(host.runTool("priceJob", { jobId: "job_1" }))).toBe("not_priced");
    await host.runTool("setPricing", { jobId: "job_1", workTypeId: "vt_board" });
    const out = await host.runTool("priceJob", { jobId: "job_1" });
    expect(out).toMatchObject({ pricing: "quote", lineId: null, amount: null });
    expect(rows(host, LINE)).toHaveLength(0);
  });

  it("priceJob writes a new line once the first was voided", async () => {
    const host = hostWith();
    await host.runTool("setPricing", { jobId: "job_2", workTypeId: "vt_fan" });
    const first = await host.runTool<{ lineId: string }>("priceJob", { jobId: "job_2" });
    await host.runTool("voidLine", { lineId: first.lineId });
    const second = await host.runTool<{ lineId: string; existing: boolean }>("priceJob", {
      jobId: "job_2",
      amount: 300,
    });
    expect(second.existing).toBe(false);
    expect(second.lineId).not.toBe(first.lineId);
    expect(row(host, LINE, second.lineId).unitPrice).toBe(300);
  });

  it("jobPrice says what a call-out job comes to, and what the call-out includes", async () => {
    const host = hostWith({ callOutFee: 120 });
    await host.runTool("setPricing", { jobId: "job_1", workTypeId: "vt_fault" });
    const price = await host.runTool<{ lineId: string }>("priceJob", { jobId: "job_1" });
    await host.runTool("approveLine", { lineId: price.lineId });
    await host.runTool("addLine", {
      jobId: "job_1",
      kind: "material",
      description: "Thermostat",
      quantity: 1,
      unitPrice: 64.9,
    });
    await host.runTool("addMaterial", { jobId: "job_1", description: "Tape", quantity: 1 });
    expect(await host.runTool("jobPrice", { jobId: "job_1" })).toEqual({
      jobId: "job_1",
      pricing: "callout",
      billing: "time_and_materials",
      outOfHours: false,
      callOut: { fee: 12000, includesMinutes: 30, outOfHours: false, lineId: price.lineId },
      fixed: null,
      agreed: 12000,
      draft: 6490,
      total: 18490,
      unpriced: 1,
      truncated: false,
    });
  });

  it("jobPrice says a fixed job's price, and the price list's", async () => {
    const host = hostWith();
    await host.runTool("setPricing", { jobId: "job_2", workTypeId: "vt_fan" });
    const before = await host.runTool("jobPrice", { jobId: "job_2" });
    expect(before).toMatchObject({ fixed: { priceList: 28500, lineId: null }, total: 0 });
    const price = await host.runTool<{ lineId: string }>("priceJob", { jobId: "job_2" });
    expect(await host.runTool("jobPrice", { jobId: "job_2" })).toMatchObject({
      pricing: "fixed",
      billing: "fixed",
      callOut: null,
      fixed: { priceList: 28500, lineId: price.lineId },
      agreed: 0,
      draft: 28500,
      total: 28500,
    });
  });
});

describe("an urgent job (stage 104 step 2)", () => {
  const job = (id: string, stage: string, urgent?: boolean, pricing?: string) => ({
    id,
    title: id,
    values: { title: id, stage, status: "open", urgent, pricing },
  });
  const stage = (id: string, name: string) => ({ id, title: name, values: { name } });

  it("is first in its group, the rest in the order the host gave", () => {
    expect(
      urgentFirst([
        { id: "a", urgent: false },
        { id: "b", urgent: true },
        { id: "c", urgent: false },
        { id: "d", urgent: true },
      ]).map((r) => r.id),
    ).toEqual(["b", "d", "a", "c"]);
    const groups = workOrderGroups(
      [job("j1", "s1"), job("j2", "s2"), job("j3", "s1", true), job("j4", "gone", false)],
      [stage("s1", "Order received"), stage("s2", "Ready to book")],
    );
    expect(groups.map((g) => g.jobs.map((j) => j.id))).toEqual([["j3", "j1"], ["j2"], ["j4"]]);
    expect(groups[0]?.jobs[0]?.urgent).toBe(true);
  });

  it("reaches the office's summary and the crew's day", async () => {
    const data = records();
    data[JOB] = [
      { id: "job_1", title: "Burst pipe", billing: "fixed", urgent: true, pricing: "callout" },
    ];
    data["jobs.visit"] = [
      {
        id: "vis_1",
        job: "job_1",
        state: "booked",
        starts: new Date(Date.now() + 3_600_000).toISOString(),
        ends: new Date(Date.now() + 7_200_000).toISOString(),
      },
    ];
    data["jobs.assignment"] = [
      {
        id: "pl_1",
        visit: "vis_1",
        staff: "usr_admin",
        state: "booked",
        starts: new Date(Date.now() + 3_600_000).toISOString(),
        ends: new Date(Date.now() + 7_200_000).toISOString(),
      },
    ];
    const host = createTestHost(extension, {
      records: data,
      operations: { "record.contacts": () => ({ contacts: [] }) },
    });
    const summary = await host.runTool("jobSummary", { jobId: "job_1" });
    expect(summary).toMatchObject({ urgent: true, pricing: "callout", outOfHours: false });
    const day = await host.runTool<{ visits: { job: { urgent: boolean } | null }[] }>(
      "myVisits",
      {},
    );
    expect(day.visits.map((v) => v.job?.urgent)).toEqual([true]);
  });

  it("words a job's way to price for its row", () => {
    expect(pricingWords("callout")).toBe("Call-out, then by the hour");
    expect(pricingWords("fixed")).toBe("Fixed price");
    expect(pricingWords("quote")).toBe("Quote to write");
    expect(pricingWords(null)).toBe("");
    const [group] = workOrderGroups([job("j1", "s1", false, "quote")], [stage("s1", "To quote")]);
    expect(group?.jobs[0]?.pricing).toBe("quote");
  });
});
