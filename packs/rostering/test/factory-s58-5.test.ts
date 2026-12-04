// Stage 58 step 5: Rostering's tools, settings, labels and words for timesheets and leave, on the
// SDK's test host. The manifest passes the contract; the settings the host reads are declared and
// mapped in `staffing.settings`; each new tool has the permission and AI limits the spec gives,
// asks the host's tool-only `staffing.time.*` / `staffing.leave.*` operation it should (allowed by
// the pack's declared operations) and passes on what it was given; the grantable labels and the
// team role say what they now open; what the audit log must never keep is redacted.
import { createTestHost, type TestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import rostering from "../index.ts";

const ME = { kind: "staff", userId: "usr_sam", name: "Sam" } as const;
const TEAM_PERMISSION = ["rostering:team", "rostering:roster"];

const TEAM_TOOLS = [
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
const MANAGE_TOOLS = [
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
const PAY_TOOLS = ["saveLeaveType", "leaveBalances", "setBalance", "adjustBalance"];

/** Each tool, the host operation it asks, and an input it passes on as given. */
const ASKS: [tool: string, operation: string, input: Record<string, unknown>][] = [
  [
    "clockIn",
    "staffing.time.clockIn",
    { against: null, key: "start-key-0123456789", note: "Late bus" },
  ],
  ["clockOut", "staffing.time.clockOut", { breakMinutes: 30, note: "Done" }],
  [
    "enterTime",
    "staffing.time.enter",
    { startsAt: "2026-06-02T08:00", endsAt: "2026-06-02T12:00", breakMinutes: 15, against: null },
  ],
  ["editTime", "staffing.time.edit", { id: "tme_1", endsAt: "2026-06-02T12:30" }],
  ["withdrawTime", "staffing.time.withdraw", { id: "tme_1" }],
  ["myTime", "staffing.time.mine", { from: "2026-06-01", to: "2026-06-14" }],
  ["leaveTypes", "staffing.leave.types", {}],
  [
    "requestLeave",
    "staffing.leave.request",
    { type: "lvt_1", startDate: "2026-07-01", endDate: "2026-07-03", note: "Family" },
  ],
  ["cancelLeave", "staffing.leave.cancel", { id: "lvr_1" }],
  ["myLeave", "staffing.leave.mine", {}],
  ["myBalances", "staffing.leave.balances", {}],
  ["timeWaiting", "staffing.time.waiting", { from: "2026-06-01", to: "2026-06-14" }],
  ["differences", "staffing.time.differences", { from: "2026-06-01", to: "2026-06-14" }],
  ["approveTime", "staffing.time.approve", { ids: ["tme_1", "tme_2"] }],
  ["rejectTime", "staffing.time.reject", { id: "tme_1", why: "Wrong day" }],
  ["reopenTime", "staffing.time.reopen", { id: "tme_1", why: "Missed a break" }],
  [
    "enterTimeFor",
    "staffing.time.enterFor",
    {
      account: "usr_jo",
      startsAt: "2026-06-02T08:00",
      endsAt: "2026-06-02T12:00",
      against: null,
      why: "No phone on site",
    },
  ],
  ["leavePending", "staffing.leave.pending", {}],
  ["approveLeave", "staffing.leave.approve", { id: "lvr_1" }],
  ["declineLeave", "staffing.leave.decline", { id: "lvr_1", why: "Short staffed" }],
  ["cancelApprovedLeave", "staffing.leave.cancelApproved", { id: "lvr_1", why: "Changed plans" }],
  [
    "requestLeaveFor",
    "staffing.leave.requestFor",
    { account: "usr_jo", type: "lvt_1", startDate: "2026-07-01" },
  ],
  [
    "saveLeaveType",
    "staffing.leave.saveType",
    { name: "Annual", unit: "days", keepsBalance: true, belowZero: "warn", paid: true },
  ],
  ["leaveBalances", "staffing.leave.balances", { account: "usr_jo" }],
  [
    "setBalance",
    "staffing.leave.setBalance",
    { account: "usr_jo", type: "lvt_1", amount: 1000, note: "Opening balance" },
  ],
  [
    "adjustBalance",
    "staffing.leave.adjust",
    { account: "usr_jo", type: "lvt_1", amount: -100, note: "Correction" },
  ],
];

const hostWith = (): TestHost => createTestHost(rostering, { operations: {} });

describe("Rostering's timesheet and leave additions (stage 58 step 5)", () => {
  it("the manifest with the new tools and settings passes the contract", () => {
    const host = hostWith();
    expect(host.issues).toEqual([]);
    expect(Object.keys(host.manifest.tools)).toEqual(
      expect.arrayContaining([...TEAM_TOOLS, ...MANAGE_TOOLS, ...PAY_TOOLS]),
    );
  });

  it("declares the four time settings, off and at the spec's defaults, each a person's to change, and maps them for the host", () => {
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
    // The host reads them through the pack's staffing declaration, beside the roster's own.
    expect(m.staffing?.settings).toMatchObject({
      offerCutoffMinutes: "offerCutoffMinutes",
      recordsTime: "recordsTime",
      matchMinutes: "matchMinutes",
      enterDays: "enterDays",
      finishMissingHours: "finishMissingHours",
    });
  });

  it("gives the team's, the approvers' and pay's tools their permissions", () => {
    const tools = hostWith().manifest.tools;
    for (const name of TEAM_TOOLS) {
      expect([name, tools[name]?.permission]).toEqual([name, TEAM_PERMISSION]);
    }
    for (const name of MANAGE_TOOLS) {
      expect([name, tools[name]?.permission]).toEqual([name, "rostering:manage"]);
    }
    for (const name of PAY_TOOLS) {
      expect([name, tools[name]?.permission]).toEqual([name, "rostering:pay"]);
    }
  });

  it("every time and leave tool is a person's at the screen, except reading the leave types and drafting one", () => {
    const tools = hostWith().manifest.tools;
    for (const name of [...TEAM_TOOLS, ...MANAGE_TOOLS, ...PAY_TOOLS]) {
      if (name === "leaveTypes" || name === "saveLeaveType") continue;
      expect([name, tools[name]?.humanOnly]).toEqual([name, true]);
    }
    // An assistant may draft a leave type; it waits for a pay holder (personApproves).
    expect(tools.saveLeaveType?.personApproves).toBe(true);
    expect(tools.saveLeaveType?.humanOnly).not.toBe(true);
  });

  it("each tool asks the host's operation it should, allowed by the pack, passing what it was given", async () => {
    for (const [tool, operation, input] of ASKS) {
      const host = hostWith();
      // The test host answers nothing for these operations: only the call is checked here.
      await host.runTool(tool, input, { caller: ME }).catch(() => undefined);
      const calls = host.calls.filter((c) => c.operation === operation);
      expect([tool, calls.length]).toEqual([tool, 1]);
      expect([tool, calls[0]?.allowed]).toEqual([tool, true]);
      expect([tool, calls[0]?.input]).toMatchObject([tool, input]);
    }
  });

  it("a person's own tools never take an account from their input", async () => {
    // What a person's own tool reads or records is the host-verified caller's own: its input has no
    // account, and any account it passes the host is the caller's, even when one is smuggled in.
    const tools = hostWith().manifest.tools;
    for (const [tool, operation] of [
      ["clockIn", "staffing.time.clockIn"],
      ["myTime", "staffing.time.mine"],
      ["myBalances", "staffing.leave.balances"],
      ["myLeave", "staffing.leave.mine"],
    ] as const) {
      const schema = tools[tool]?.inputSchema as
        | { properties?: Record<string, unknown> }
        | undefined;
      expect([tool, Object.keys(schema?.properties ?? {}).includes("account")]).toEqual([
        tool,
        false,
      ]);

      const host = hostWith();
      await host.runTool(tool, {}, { caller: ME }).catch(() => undefined);
      const calls = host.calls.filter((x) => x.operation === operation);
      expect([tool, calls.length]).toEqual([tool, 1]);

      // An account slipped into the input is refused or ignored, never passed on.
      const smuggled = hostWith();
      await smuggled.runTool(tool, { account: "usr_jo" }, { caller: ME }).catch(() => undefined);
      const all = [...calls, ...smuggled.calls.filter((x) => x.operation === operation)];
      for (const c of all) {
        const passed = (c.input as Record<string, unknown>).account;
        if (passed !== undefined) expect([tool, passed]).toEqual([tool, ME.userId]);
      }
    }
  });

  it("the grants and the team role say what they now open", () => {
    const m = hostWith().manifest;
    expect(m.grantableLabels?.["rostering:manage"]?.toLowerCase()).toContain(
      "approve time and leave",
    );
    expect(m.grantableLabels?.["rostering:pay"]?.toLowerCase()).toContain(
      "leave types and balances",
    );
    expect(m.roles.team?.description?.toLowerCase()).toContain(
      "records their time and asks for leave",
    );
  });

  it("never sends a note, a reason or an amount to the audit log", () => {
    const tools = hostWith().manifest.tools;
    const kept: [string, string[]][] = [
      ["clockIn", ["note"]],
      ["clockOut", ["note"]],
      ["enterTime", ["note"]],
      ["editTime", ["note"]],
      ["enterTimeFor", ["why", "note"]],
      ["requestLeave", ["note"]],
      ["rejectTime", ["why"]],
      ["reopenTime", ["why"]],
      ["declineLeave", ["why"]],
      ["cancelApprovedLeave", ["why"]],
      ["setBalance", ["amount", "note"]],
      ["adjustBalance", ["amount", "note"]],
    ];
    for (const [name, fields] of kept) {
      for (const field of fields) {
        expect([name, tools[name]?.redact ?? []]).toEqual([name, expect.arrayContaining([field])]);
      }
    }
  });
});
