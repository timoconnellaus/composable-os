// Rostering's time and leave tools (stage 58 step 5, ADRs 0850, 0851 and 0853) against the SDK's
// test host: each tool has the permission and the AI limits the spec gives it, keeps notes, whys,
// amounts and changed times out of the audit log, asks the host's tool-only operation it should
// with only what it was given, and passes on what the host answered. The settings and their
// declaration for the host are checked here too. The host's rules (who may record, approve and
// read; the match; the ledger) are tested against the real host in
// apps/runner/test/rostering-time-tools.test.ts and packages/core/test/staffing-time*.test.ts and
// staffing-leave*.test.ts.
import { createTestHost, type TestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import rostering from "../index.ts";

const ME = { kind: "staff", userId: "usr_sam", name: "Sam" } as const;

const ENTRY = {
  id: "tme_1",
  account: "usr_sam",
  state: "waiting",
  how: "entered",
  startsAt: "2026-06-02T08:07:00.000Z",
  endsAt: "2026-06-02T09:00:00.000Z",
  breakMinutes: 0,
  minutes: 53,
  zone: "Australia/Sydney",
  localDate: "2026-06-02",
  against: { object: "rostering.shift", id: "shf_1", title: "Close-down clean", shift: true },
  finishMissing: false,
  note: "Traffic",
  rejectedWhy: null,
  approval: null,
  recorded: null,
  reopenedWhy: null,
};
const SHIFT = {
  object: "rostering.shift",
  id: "shf_1",
  title: "Close-down clean",
  startsAt: "2026-06-02T08:00:00.000Z",
  endsAt: "2026-06-02T09:00:00.000Z",
};
const DIFFERENCE = {
  account: "usr_sam",
  name: "Sam",
  shift: SHIFT,
  startMinutes: 7,
  finishMinutes: 0,
  matches: false,
  notRecorded: false,
  unrostered: false,
  long: false,
};
const TYPE = {
  id: "lvt_1",
  name: "Annual",
  unit: "hours",
  keepsBalance: true,
  belowZero: "warn",
  paid: true,
  active: true,
  position: 0,
};
const REQUEST = {
  id: "lvr_1",
  account: "usr_sam",
  name: "Sam",
  type: { id: "lvt_1", name: "Annual", unit: "hours" },
  startDate: "2026-06-10",
  endDate: "2026-06-10",
  startTime: null,
  endTime: null,
  zone: "Australia/Sydney",
  startsAt: "2026-06-09T14:00:00.000Z",
  endsAt: "2026-06-10T14:00:00.000Z",
  state: "requested",
  note: "A wedding",
  askedBy: "usr_sam",
  askedAt: "2026-06-01T00:00:00.000Z",
  decidedBy: null,
  decidedByName: null,
  decidedAt: null,
  why: null,
  days: [{ date: "2026-06-10", asked: 456, approved: null }],
  total: 456,
};
const COVERED = {
  object: "rostering.shift",
  id: "shf_2",
  title: "Open up",
  startsAt: SHIFT.startsAt,
};
const ASKED = {
  request: REQUEST,
  proposed: [{ date: "2026-06-10", amount: 456 }],
  balance: 4560,
  balanceAfter: 4104,
  shifts: [COVERED],
  shiftCount: 1,
  warnings: [],
};

function hostWith(): TestHost {
  return createTestHost(rostering, {
    operations: {
      "staffing.time.clockIn": () => ({
        id: "tme_1",
        entry: { ...ENTRY, state: "open", how: "clocked", endsAt: null, minutes: null },
        proposed: true,
        replayed: false,
      }),
      "staffing.time.clockOut": () => ({ id: "tme_1", entry: ENTRY }),
      "staffing.time.enter": () => ({ id: "tme_1", entry: ENTRY }),
      "staffing.time.edit": () => ({ id: "tme_1", entry: ENTRY }),
      "staffing.time.withdraw": (input) => ({ id: input.id }),
      "staffing.time.mine": () => ({ open: null, proposed: SHIFT, items: [ENTRY] }),
      "staffing.time.waiting": () => ({
        from: "2026-04-01",
        to: "2026-06-01",
        tolerance: 5,
        items: [{ ...DIFFERENCE, entry: ENTRY }],
      }),
      "staffing.time.differences": () => {
        const { note: _n, rejectedWhy: _r, reopenedWhy: _o, ...entry } = ENTRY;
        return {
          from: "2026-06-01",
          to: "2026-06-14",
          tolerance: 5,
          items: [
            { ...DIFFERENCE, entry },
            {
              ...DIFFERENCE,
              entry: null,
              startMinutes: null,
              finishMinutes: null,
              notRecorded: true,
            },
          ],
        };
      },
      "staffing.time.approve": () => ({
        approved: [
          {
            ...ENTRY,
            state: "approved",
            approval: { by: "approver", at: "2026-06-03T00:00:00.000Z" },
            recorded: { startsAt: ENTRY.startsAt, endsAt: ENTRY.endsAt, breakMinutes: 0 },
          },
        ],
      }),
      "staffing.time.reject": () => ({
        entry: { ...ENTRY, state: "rejected", rejectedWhy: "Wrong shift" },
      }),
      "staffing.time.reopen": () => ({ entry: { ...ENTRY, reopenedWhy: "Check the break" } }),
      "staffing.time.enterFor": () => ({
        id: "tme_2",
        entry: { ...ENTRY, id: "tme_2", how: "by_approver" },
      }),
      "staffing.leave.types": () => ({ items: [TYPE] }),
      "staffing.leave.saveType": () => ({ type: TYPE, created: true }),
      "staffing.leave.request": () => ASKED,
      "staffing.leave.requestFor": () => ({ ...ASKED, offered: [], uncovered: [] }),
      "staffing.leave.cancel": () => ({ request: { ...REQUEST, state: "cancelled" } }),
      "staffing.leave.mine": () => ({ items: [REQUEST] }),
      "staffing.leave.pending": () => ({
        items: [{ ...REQUEST, balanceAfter: 4104, shifts: [COVERED], shiftCount: 1 }],
      }),
      "staffing.leave.approve": () => ({
        request: { ...REQUEST, state: "approved" },
        warnings: [],
        offered: [{ ...COVERED, told: 3 }],
        uncovered: [],
      }),
      "staffing.leave.decline": () => ({ request: { ...REQUEST, state: "declined" } }),
      "staffing.leave.cancelApproved": () => ({ request: { ...REQUEST, state: "cancelled" } }),
      "staffing.leave.balances": (input) => ({
        items: [
          {
            account: (input as { account?: string }).account ?? "usr_sam",
            name: "Sam",
            type: { id: "lvt_1", name: "Annual", unit: "hours" },
            balance: 4560,
          },
        ],
        history: null,
      }),
      "staffing.leave.setBalance": (input) => ({
        account: input.account,
        type: input.type,
        entry: "lbe_1",
      }),
      "staffing.leave.adjust": (input) => ({
        account: input.account,
        type: input.type,
        entry: "lbe_2",
      }),
    },
  });
}

const callsTo = (host: TestHost, operation: string) =>
  host.calls.filter((c) => c.operation === operation);

const TEAM = [
  "clockIn",
  "clockOut",
  "enterTime",
  "editTime",
  "withdrawTime",
  "myTime",
  "leaveTypes",
  "requestLeave",
  "cancelLeave",
  "myLeave",
  "myBalances",
];
const MANAGE = [
  "timeWaiting",
  "differences",
  "approveTime",
  "rejectTime",
  "reopenTime",
  "enterTimeFor",
  "leavePending",
  "approveLeave",
  "declineLeave",
  "requestLeaveFor",
  "cancelApprovedLeave",
];
const PAY = ["saveLeaveType", "leaveBalances", "setBalance", "adjustBalance"];

describe("the time and leave tools' declarations", () => {
  it("passes the contract", () => {
    expect(hostWith().issues).toEqual([]);
  });

  it("gives the team, the rosterers and pay their tools", () => {
    const tools = hostWith().manifest.tools;
    for (const name of TEAM) {
      expect(tools[name]?.permission, name).toEqual(["rostering:team", "rostering:roster"]);
    }
    for (const name of MANAGE) expect(tools[name]?.permission, name).toBe("rostering:manage");
    for (const name of PAY) expect(tools[name]?.permission, name).toBe("rostering:pay");
  });

  it("are a person's at the screen, but for the list of leave types and an AI's draft of one", () => {
    const tools = hostWith().manifest.tools;
    for (const name of [...TEAM, ...MANAGE, ...PAY]) {
      if (name === "leaveTypes" || name === "saveLeaveType") continue;
      expect(tools[name]?.humanOnly, name).toBe(true);
    }
    // Everyone on the team reads the types; an assistant may draft one, which a pay holder applies.
    expect(tools.leaveTypes?.humanOnly).toBeUndefined();
    expect(tools.leaveTypes?.risk).toBe("read");
    expect(tools.saveLeaveType?.humanOnly).toBeUndefined();
    expect(tools.saveLeaveType?.personApproves).toBe(true);
    // Every write is a write; every read a read.
    for (const name of ["myTime", "timeWaiting", "differences", "myLeave", "myBalances"]) {
      expect(tools[name]?.risk, name).toBe("read");
    }
    for (const name of ["leavePending", "leaveBalances"]) expect(tools[name]?.risk).toBe("read");
    for (const name of ["clockIn", "approveTime", "approveLeave", "setBalance", "adjustBalance"]) {
      expect(tools[name]?.risk, name).toBe("write");
    }
  });

  it("keeps notes, whys, amounts and changed times out of the audit log; audits reads of others", () => {
    const tools = hostWith().manifest.tools;
    for (const name of ["clockIn", "clockOut", "enterTime", "editTime"]) {
      expect(tools[name]?.redact, name).toEqual(["note"]);
    }
    expect(tools.enterTimeFor?.redact).toEqual(["note", "why"]);
    for (const name of ["rejectTime", "reopenTime", "declineLeave", "cancelApprovedLeave"]) {
      expect(tools[name]?.redact, name).toEqual(["why"]);
    }
    expect(tools.approveTime?.redact).toEqual(["changes"]);
    expect(tools.requestLeave?.redact).toEqual(["note", "amounts"]);
    expect(tools.requestLeaveFor?.redact).toEqual(["note", "amounts"]);
    expect(tools.approveLeave?.redact).toEqual(["amounts"]);
    for (const name of ["setBalance", "adjustBalance"]) {
      expect(tools[name]?.redact, name).toEqual(["amount", "note"]);
    }
    for (const name of [
      "timeWaiting",
      "differences",
      "leavePending",
      "leaveBalances",
      "myBalances",
    ]) {
      expect(tools[name]?.auditReads, name).toBe(true);
    }
  });

  it("no team tool can name another person", () => {
    const tools = hostWith().manifest.tools;
    for (const name of TEAM) {
      expect(Object.keys(tools[name]?.inputSchema.properties ?? {}), name).not.toContain("account");
    }
  });

  it("declares the time settings, each a person's to change, for the host to read", () => {
    const m = hostWith().manifest;
    expect(m.settings.recordsTime).toMatchObject({
      type: "boolean",
      default: false,
      personApproves: true,
    });
    expect(m.settings.matchMinutes).toMatchObject({
      type: "number",
      default: 5,
      min: 0,
      max: 30,
      personApproves: true,
    });
    expect(m.settings.enterDays).toMatchObject({
      type: "number",
      default: 14,
      personApproves: true,
    });
    expect(m.settings.finishMissingHours).toMatchObject({
      type: "number",
      default: 4,
      personApproves: true,
    });
    expect(m.staffing?.settings).toMatchObject({
      recordsTime: "recordsTime",
      matchMinutes: "matchMinutes",
      enterDays: "enterDays",
      finishMissingHours: "finishMissingHours",
    });
    // Pay from recorded hours is step 3's switch.
    expect(m.settings.recordedFrom).toBeUndefined();
  });

  it("says what each grant and the team role now give", () => {
    const m = hostWith().manifest;
    expect(m.grantableLabels?.["rostering:manage"]).toContain("approve time and leave");
    expect(m.grantableLabels?.["rostering:pay"]).toContain("leave types and balances");
    expect(m.roles.team?.description).toContain("records their time and asks for leave");
    expect(m.roles.staffmember?.description).toContain("records their time and asks for leave");
  });
});

describe("the team's time tools", () => {
  it("start, finish, enter, correct and withdraw pass only what they were given", async () => {
    const host = hostWith();
    const started = await host.runTool<{ proposed: boolean }>(
      "clockIn",
      { key: "k-0123456789abcdef" },
      { caller: ME },
    );
    expect(started.proposed).toBe(true);
    await host.runTool("clockOut", { breakMinutes: 10 }, { caller: ME });
    await host.runTool(
      "enterTime",
      { startsAt: "2026-06-02T18:07", endsAt: "2026-06-02T19:00", against: null },
      { caller: ME },
    );
    await host.runTool("editTime", { id: "tme_1", breakMinutes: 5 }, { caller: ME });
    await host.runTool("withdrawTime", { id: "tme_1" }, { caller: ME });
    expect(callsTo(host, "staffing.time.clockIn")[0]?.input).toEqual({ key: "k-0123456789abcdef" });
    expect(callsTo(host, "staffing.time.clockOut")[0]?.input).toEqual({ breakMinutes: 10 });
    expect(callsTo(host, "staffing.time.enter")[0]?.input).toEqual({
      startsAt: "2026-06-02T18:07",
      endsAt: "2026-06-02T19:00",
      against: null,
    });
    expect(callsTo(host, "staffing.time.edit")[0]?.input).toEqual({ id: "tme_1", breakMinutes: 5 });
    expect(callsTo(host, "staffing.time.withdraw")[0]?.input).toEqual({ id: "tme_1" });
  });

  it("myTime passes on the caller's own time from the host", async () => {
    const host = hostWith();
    const out = await host.runTool<{ items: unknown[]; proposed: unknown }>(
      "myTime",
      { from: "2026-06-01" },
      { caller: ME },
    );
    expect(out.items).toEqual([ENTRY]);
    expect(out.proposed).toEqual(SHIFT);
    expect(callsTo(host, "staffing.time.mine")[0]?.input).toEqual({ from: "2026-06-01" });
  });

  it("a start never sends a time of its own", async () => {
    const host = hostWith();
    await host.runTool("clockIn", {}, { caller: ME });
    expect(callsTo(host, "staffing.time.clockIn")[0]?.input).toEqual({});
  });
});

describe("the rosterers' time tools", () => {
  it("waiting and differences pass the range and the person", async () => {
    const host = hostWith();
    const waiting = await host.runTool<{ items: { entry: { note: string } }[] }>(
      "timeWaiting",
      {},
      { caller: ME },
    );
    expect(waiting.items[0]?.entry.note).toBe("Traffic");
    const diff = await host.runTool<{ items: { notRecorded: boolean; entry: unknown }[] }>(
      "differences",
      { from: "2026-06-01", to: "2026-06-14", account: "usr_ann" },
      { caller: ME },
    );
    expect(diff.items.map((i) => i.notRecorded)).toEqual([false, true]);
    expect(diff.items[0]?.entry).not.toHaveProperty("note");
    expect(callsTo(host, "staffing.time.waiting")[0]?.input).toEqual({});
    expect(callsTo(host, "staffing.time.differences")[0]?.input).toEqual({
      from: "2026-06-01",
      to: "2026-06-14",
      account: "usr_ann",
    });
  });

  it("approve (changed), reject, reopen and enter for someone pass what they were given", async () => {
    const host = hostWith();
    const changes = [{ id: "tme_1", startsAt: "2026-06-02T18:05", breakMinutes: 0 }];
    const out = await host.runTool<{ approved: { recorded: unknown }[] }>(
      "approveTime",
      { ids: ["tme_1"], changes },
      { caller: ME },
    );
    expect(out.approved[0]?.recorded).not.toBeNull();
    await host.runTool("rejectTime", { id: "tme_1", why: "Wrong shift" }, { caller: ME });
    await host.runTool("reopenTime", { id: "tme_1", why: "Check the break" }, { caller: ME });
    await host.runTool(
      "enterTimeFor",
      {
        account: "usr_ann",
        startsAt: "2026-06-02T18:00",
        endsAt: "2026-06-02T19:00",
        why: "No phone",
      },
      { caller: ME },
    );
    expect(callsTo(host, "staffing.time.approve")[0]?.input).toEqual({ ids: ["tme_1"], changes });
    expect(callsTo(host, "staffing.time.reject")[0]?.input).toEqual({
      id: "tme_1",
      why: "Wrong shift",
    });
    expect(callsTo(host, "staffing.time.reopen")[0]?.input).toEqual({
      id: "tme_1",
      why: "Check the break",
    });
    expect(callsTo(host, "staffing.time.enterFor")[0]?.input).toEqual({
      account: "usr_ann",
      startsAt: "2026-06-02T18:00",
      endsAt: "2026-06-02T19:00",
      why: "No phone",
    });
  });
});

describe("the leave tools", () => {
  it("the team read the types, ask, cancel and read their own", async () => {
    const host = hostWith();
    const types = await host.runTool<{ items: unknown[] }>("leaveTypes", {}, { caller: ME });
    expect(types.items).toEqual([TYPE]);
    const asked = await host.runTool<{ balanceAfter: number }>(
      "requestLeave",
      { type: "lvt_1", startDate: "2026-06-10", note: "A wedding" },
      { caller: ME },
    );
    expect(asked.balanceAfter).toBe(4104);
    await host.runTool("cancelLeave", { id: "lvr_1" }, { caller: ME });
    await host.runTool("myLeave", {}, { caller: ME });
    expect(callsTo(host, "staffing.leave.types")[0]?.input).toEqual({});
    expect(callsTo(host, "staffing.leave.request")[0]?.input).toEqual({
      type: "lvt_1",
      startDate: "2026-06-10",
      note: "A wedding",
    });
    expect(callsTo(host, "staffing.leave.cancel")[0]?.input).toEqual({ id: "lvr_1" });
    expect(callsTo(host, "staffing.leave.mine")[0]?.input).toEqual({});
  });

  it("myBalances reads the host-verified caller's own, never an account the input names", async () => {
    const host = hostWith();
    await host.runTool("myBalances", { type: "lvt_1" }, { caller: ME });
    expect(callsTo(host, "staffing.leave.balances")[0]?.input).toEqual({
      type: "lvt_1",
      account: "usr_sam",
    });
    // A run not started by a member of staff reads nobody's.
    const none = await host.runTool<{ items: unknown[] }>(
      "myBalances",
      {},
      { caller: { kind: "automation", automation: "nightly" } as never },
    );
    expect(none.items).toEqual([]);
  });

  it("the rosterers read what waits, approve, decline, ask for someone and cancel approved", async () => {
    const host = hostWith();
    const pending = await host.runTool<{ items: { shiftCount: number }[] }>(
      "leavePending",
      {},
      { caller: ME },
    );
    expect(pending.items[0]?.shiftCount).toBe(1);
    const approved = await host.runTool<{ offered: { told: number }[] }>(
      "approveLeave",
      { id: "lvr_1", amounts: [{ date: "2026-06-10", amount: 300 }] },
      { caller: ME },
    );
    expect(approved.offered[0]?.told).toBe(3);
    await host.runTool("declineLeave", { id: "lvr_1", why: "Short-staffed" }, { caller: ME });
    await host.runTool(
      "requestLeaveFor",
      { account: "usr_ann", type: "lvt_1", startDate: "2026-06-03", approve: true },
      { caller: ME },
    );
    await host.runTool(
      "cancelApprovedLeave",
      { id: "lvr_1", why: "Plans changed" },
      { caller: ME },
    );
    expect(callsTo(host, "staffing.leave.pending")[0]?.input).toEqual({});
    expect(callsTo(host, "staffing.leave.approve")[0]?.input).toEqual({
      id: "lvr_1",
      amounts: [{ date: "2026-06-10", amount: 300 }],
    });
    expect(callsTo(host, "staffing.leave.decline")[0]?.input).toEqual({
      id: "lvr_1",
      why: "Short-staffed",
    });
    expect(callsTo(host, "staffing.leave.requestFor")[0]?.input).toEqual({
      account: "usr_ann",
      type: "lvt_1",
      startDate: "2026-06-03",
      approve: true,
    });
    expect(callsTo(host, "staffing.leave.cancelApproved")[0]?.input).toEqual({
      id: "lvr_1",
      why: "Plans changed",
    });
  });

  it("pay saves types and sets, adjusts and reads balances", async () => {
    const host = hostWith();
    await host.runTool(
      "saveLeaveType",
      { name: "Annual", unit: "hours", keepsBalance: true, paid: true },
      { caller: ME },
    );
    await host.runTool("leaveBalances", {}, { caller: ME });
    await host.runTool(
      "setBalance",
      { account: "usr_ann", type: "lvt_1", amount: 4560, note: "Opening balance" },
      { caller: ME },
    );
    await host.runTool(
      "adjustBalance",
      { account: "usr_ann", type: "lvt_1", amount: 174, note: "This fortnight" },
      { caller: ME },
    );
    expect(callsTo(host, "staffing.leave.saveType")[0]?.input).toEqual({
      name: "Annual",
      unit: "hours",
      keepsBalance: true,
      paid: true,
    });
    expect(callsTo(host, "staffing.leave.balances")[0]?.input).toEqual({});
    expect(callsTo(host, "staffing.leave.setBalance")[0]?.input).toEqual({
      account: "usr_ann",
      type: "lvt_1",
      amount: 4560,
      note: "Opening balance",
    });
    expect(callsTo(host, "staffing.leave.adjust")[0]?.input).toEqual({
      account: "usr_ann",
      type: "lvt_1",
      amount: 174,
      note: "This fortnight",
    });
  });
});
