// What a roster tool refuses before the host is asked at all. The host holds the rules; the
// tools hold the shape of what may be asked, and a few of those shapes are what a business relies
// on: a decision that goes against someone always carries its reason (a reopened pay period, a
// rejected timesheet, declined leave), a change to a leave balance always carries a note and is
// never nothing, and a time is a local time the host can place in the business's zone. Each case
// here is refused as invalid input and the host hears nothing of it.
import { createTestHost, type TestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import rostering from "../index.ts";

const ME = { kind: "staff", userId: "usr_sam", name: "Sam" } as const;

/** A host whose every operation says it was reached: none should be. */
function host(): TestHost {
  const reached = () => {
    throw new Error("the host was asked");
  };
  return createTestHost(rostering, {
    operations: Object.fromEntries(
      (rostering.permissions?.operations ?? []).map((name) => [name, reached]),
    ),
  });
}

/** The tool refuses the input as invalid, and asks the host nothing. */
async function refused(tool: string, input: unknown): Promise<void> {
  const h = host();
  await expect(
    h.runTool(tool, input, { caller: ME }),
    `${tool} ${JSON.stringify(input)}`,
  ).rejects.toMatchObject({ code: "invalid_input" });
  expect(h.calls, `${tool} ${JSON.stringify(input)}`).toEqual([]);
}

describe("a decision against someone always says why", () => {
  it("a pay period is not reopened without a reason", async () => {
    await refused("reopen", { start: "2026-06-01" });
    await refused("reopen", { start: "2026-06-01", reason: "" });
    await refused("reopen", { start: "2026-06-01", reason: "   " });
  });

  it("a timesheet is not sent back or reopened without a reason", async () => {
    await refused("rejectTime", { id: "ste_1" });
    await refused("rejectTime", { id: "ste_1", why: "  " });
    await refused("reopenTime", { id: "ste_1" });
    await refused("reopenTime", { id: "ste_1", why: "" });
  });

  it("leave is not declined, and approved leave not cancelled, without a reason", async () => {
    await refused("declineLeave", { id: "slr_1" });
    await refused("declineLeave", { id: "slr_1", why: " " });
    await refused("cancelApprovedLeave", { id: "slr_1" });
    await refused("cancelApprovedLeave", { id: "slr_1", why: "" });
  });

  it("a reason is short enough to read in a notice", async () => {
    await refused("rejectTime", { id: "ste_1", why: "x".repeat(201) });
    await refused("reopen", { start: "2026-06-01", reason: "x".repeat(501) });
  });

  it("a mark of not worked has a real reason or none, never a blank one", async () => {
    await refused("markNotWorked", { object: "rostering.shift", id: "shf_1", reason: "  " });
  });

  it("a correction on a finished checklist says something", async () => {
    await refused("checklistCorrect", { run: "ckr_1", text: "   " });
  });
});

describe("a leave balance's ledger", () => {
  const entry = { account: "usr_ann", type: "slt_1", note: "Opening balance" };

  it("every entry carries a note saying what it is", async () => {
    await refused("setBalance", { account: "usr_ann", type: "slt_1", amount: 10 });
    await refused("setBalance", { ...entry, note: "  ", amount: 10 });
    await refused("adjustBalance", { account: "usr_ann", type: "slt_1", amount: 2 });
  });

  it("an adjustment of nothing is not an entry", async () => {
    await refused("adjustBalance", { ...entry, amount: 0 });
  });

  it("amounts are whole units of the leave type: no fractions slip in", async () => {
    await refused("setBalance", { ...entry, amount: 7.5 });
    await refused("adjustBalance", { ...entry, amount: -0.5 });
  });

  it("names whose balance and which leave type", async () => {
    await refused("setBalance", { type: "slt_1", note: "Opening balance", amount: 10 });
    await refused("adjustBalance", { account: "usr_ann", note: "Fortnight", amount: 3 });
  });

  it("a leave type has a name and a unit of hours or days", async () => {
    const type = { name: "Annual leave", unit: "days", keepsBalance: true, paid: true };
    await refused("saveLeaveType", { ...type, name: "  " });
    await refused("saveLeaveType", { ...type, unit: "weeks" });
    await refused("saveLeaveType", { ...type, belowZero: "allow" });
  });
});

describe("dates and times are the business's local ones", () => {
  it("a date is YYYY-MM-DD, never a day-first or short one", async () => {
    await refused("week", { from: "2/6/2026", to: "8/6/2026" });
    await refused("mine", { from: "2026-6-2" });
    await refused("lock", { start: "1 June 2026" });
    await refused("requestLeave", { type: "slt_1", startDate: "02-06-2026" });
  });

  it("time worked is entered as a local date and time, never an instant in another zone", async () => {
    const entered = { startsAt: "2026-06-02T08:00", endsAt: "2026-06-02T16:00" };
    await refused("enterTime", { ...entered, startsAt: "2026-06-02T08:00:00.000Z" });
    await refused("enterTime", { ...entered, endsAt: "2026-06-02T16:00+10:00" });
    await refused("enterTime", { startsAt: "2026-06-02T08:00" });
    await refused("enterTimeFor", { account: "usr_ann", ...entered, endsAt: "4pm" });
  });

  it("a break is whole minutes, none or more, and under ten hours", async () => {
    const entered = { startsAt: "2026-06-02T08:00", endsAt: "2026-06-02T16:00" };
    await refused("enterTime", { ...entered, breakMinutes: -30 });
    await refused("enterTime", { ...entered, breakMinutes: 601 });
    await refused("enterTime", { ...entered, breakMinutes: 22.5 });
  });

  it("a start that is retried carries a key long enough never to match another's", async () => {
    await refused("clockIn", { key: "short" });
    await refused("clockIn", { key: "has spaces in it, sixteen long" });
  });

  it("time off is leave, another one-off or a regular time, on named weekdays", async () => {
    await refused("away", {
      kind: "holiday",
      startsAt: "2026-06-10T00:00",
      endsAt: "2026-06-14T00:00",
    });
    await refused("away", { kind: "regular", weekdays: [], startTime: "06:00", endTime: "12:00" });
    await refused("away", {
      kind: "regular",
      weekdays: ["monday"],
      startTime: "06:00",
      endTime: "12:00",
    });
    await refused("away", {
      kind: "regular",
      weekdays: ["mon"],
      startTime: "6am",
      endTime: "12:00",
    });
    await refused("awayFor", {
      account: "usr_ann",
      kind: "leave",
      startsAt: "10 June",
      endsAt: "14 June",
    });
  });

  it("leave is asked in amounts of none or more", async () => {
    await refused("requestLeave", {
      type: "slt_1",
      startDate: "2026-06-10",
      amounts: [{ date: "2026-06-10", amount: -1 }],
    });
    await refused("requestLeave", { startDate: "2026-06-10" });
  });
});

describe("how much is asked for at once", () => {
  it("the shifts with nobody on them are read for 1 to 62 days ahead", async () => {
    await refused("uncovered", { days: 0 });
    await refused("uncovered", { days: 63 });
    await refused("uncovered", { days: 1.5 });
  });

  it("time is approved for at least one entry and at most a hundred", async () => {
    await refused("approveTime", { ids: [] });
    await refused("approveTime", { ids: Array.from({ length: 101 }, (_, i) => `ste_${i}`) });
  });
});
