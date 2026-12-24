// Stage 59 step 3: the Equipment pack against @composable-os/sdk/testing's in-memory host. Its
// manifest passes the contract checks with the uniqueness, states and permissions the host
// enforces; nothing is opened to customers or the public; every tool composes the host's record
// operations and moves a record only from a current read. apps/runner/test/equipment.test.ts runs
// the same pack in the real host: the tag refused twice, the moves refused to everyone but their
// tools, a coach's grant, and what the assistant may and may not do.
import { createTestHost } from "@composable-os/sdk/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import extension from "../index.ts";

const ITEM = "equipment.item";
const FAULT = "equipment.fault";
const COACH = { kind: "staff" as const, userId: "usr_coach", name: "Coach Kim" };

type Rows = Record<string, ({ id: string } & Record<string, unknown>)[]>;

/** The Location field's options, as fieldOptions.list answers. */
const LOCATIONS = [{ value: "cardio_floor", label: "Cardio floor", fixed: false }];

function hostWith(
  records: Rows = {},
  sql: (input: Record<string, unknown>) => unknown = () => ({ rows: [] }),
  operations: NonNullable<Parameters<typeof createTestHost>[1]>["operations"] = {},
) {
  const calls: Record<string, unknown>[] = [];
  const host = createTestHost(extension, {
    records,
    operations: {
      "query.sql": (input) => {
        calls.push(input);
        return sql(input);
      },
      "fieldOptions.list": () => ({
        items: [{ object: ITEM, field: "location", options: LOCATIONS }],
      }),
      "settings.get": () => ({ timezone: "UTC" }),
      ...operations,
    },
  });
  return { host, calls };
}

/** A record as the in-memory host holds it. */
const rowOf = (
  host: ReturnType<typeof hostWith>["host"],
  object: string,
  id: string,
): Record<string, unknown> => host.records.get(object)?.get(id) ?? {};

const treadmill = (extra: Record<string, unknown> = {}) => ({
  id: "itm_1",
  name: "Treadmill 3",
  tag: "TM-03",
  category: "cardio",
  location: "cardio_floor",
  state: "in_service",
  warrantyUntil: "2999-01-01",
  cost: 4200,
  ...extra,
});

describe("the Equipment pack (test host)", () => {
  it("passes the contract checks, with the tag unique and the states declared for the host", () => {
    const { host } = hostWith();
    expect(host.issues).toEqual([]);
    const { item, fault } = host.manifest.objects;
    // Folded (case and outer spaces never count), among items in or out of service.
    expect(item?.unique).toEqual([
      { fields: ["tag"], states: ["in_service", "out_of_service"], fold: true },
    ]);
    // One open fault per report key: a retry makes no second.
    expect(fault?.unique).toEqual([
      { fields: ["reportKey"], states: ["reported", "acknowledged"] },
    ]);
    // Nobody reports a fault on a retired item.
    expect(fault?.states?.create).toEqual({ closed: "item.retiredFlag", requires: ["item"] });
    // An open fault holds its item out of the Trash; the item it is about is the report's.
    expect(fault?.states?.holds).toBe("item");
    expect(fault?.fields.item?.readOnly).toBe(true);
    // The sticker stays with an item out of service.
    expect(item?.fields.tag?.lockedIn).toEqual(["in_service", "out_of_service", "retired"]);
    // Out of service only through takeOut and reportFault, with why; back only through putBack;
    // retired only through retire, with why. No staff record write makes any of them.
    expect(item?.states?.moves).toEqual([
      {
        from: "in_service",
        to: "out_of_service",
        by: ["host"],
        tools: ["takeOut", "reportFault"],
        requires: ["outReason"],
      },
      { from: "out_of_service", to: "in_service", by: ["host"], tools: ["putBack"] },
      {
        from: ["in_service", "out_of_service"],
        to: "retired",
        by: ["host"],
        tools: ["retire"],
        requires: ["notes"],
        final: true,
      },
    ]);
    for (const move of fault?.states?.moves ?? []) {
      expect(move.by).toEqual(["host"]);
      expect(move.tools).toEqual(["triage"]);
      if (move.to !== "acknowledged") expect(move.requires).toEqual(["closedWhy"]);
    }
    // Written by the pack's tools only: why it is out, and the report's words and severity.
    for (const field of ["outSince", "outReason"]) {
      expect(item?.fields[field]?.readOnly, field).toBe(true);
    }
    for (const field of ["description", "severity", "reportKey", "reportedByName"]) {
      expect(fault?.fields[field]?.readOnly, field).toBe(true);
    }
    expect(item?.fields.listForMembers?.default).toBe("not_listed");
    // Where it is: a pick-or-add list (0.2.0), starting empty. The old free-text place is kept
    // out of every form and page, and written by nothing, until each client's values are carried
    // into Location (fieldOptions.carry, the Gym product's setup).
    expect(item?.fields.location).toMatchObject({
      type: "select",
      label: "Location",
      editableOptions: true,
      options: [],
    });
    expect(item?.fields.place).toMatchObject({ type: "text", internal: true, readOnly: true });
    expect(item?.byHand?.fields).toEqual(["name", "category", "location", "tag"]);
    expect(fault?.fields.reportedBy?.readOnly).toBe(true);
  });

  it("reports as every staff member's, manages as a restricted grant, and opens only the member's read and report", () => {
    const { host } = hostWith();
    const m = host.manifest;
    expect(m.grantable).toEqual(["equipment:report", "equipment:work", "equipment:manage"]);
    expect(m.restricted).toEqual(["equipment:manage"]);
    const tools = m.tools;
    const report = ["register", "item", "reportFault", "reportFaultOnly", "takeOut"];
    const manage = [
      "putBack",
      "retire",
      "triage",
      "correctFault",
      "correctOutReason",
      "correctTag",
      "setListed",
    ];
    for (const name of report) expect(tools[name]?.permission, name).toBe("equipment:report");
    for (const name of manage) expect(tools[name]?.permission, name).toBe("equipment:manage");
    // An AI asks and a person decides; putting back is a person's own act only.
    for (const name of [
      "reportFault",
      "takeOut",
      "retire",
      "triage",
      "correctFault",
      "correctOutReason",
      "correctTag",
      "setListed",
    ]) {
      expect(tools[name]?.personApproves, name).toBe(true);
    }
    // A report alone changes nothing for members: the assistant may make it as a write.
    expect(tools.reportFaultOnly?.personApproves).toBeFalsy();
    expect(tools.reportFaultOnly?.humanOnly).toBeFalsy();
    expect(tools.reportFaultOnly?.risk).toBe("write");
    expect(tools.putBack?.humanOnly).toBe(true);
    expect(tools.putBack?.personApproves).toBeFalsy();
    expect(tools.register?.risk).toBe("read");
    expect(tools.item?.risk).toBe("read");
    expect(tools.retire?.risk).toBe("destructive");
    // One tool is open outside the org: the member's report (reviewed, ADR 0402), a write.
    for (const [name, tool] of Object.entries(tools)) {
      expect(tool.audiences ?? ["staff"], name).toEqual(
        name === "reportFaultAsMember" ? ["customer"] : ["staff"],
      );
    }
    expect(tools.reportFaultAsMember?.risk).toBe("write");
    expect(tools.reportFaultAsMember?.permission).toBeUndefined();
    expect(tools.reportFaultAsMember?.customerFields).toEqual({
      [FAULT]: ["item", "description", "severity", "reportKey"],
    });
    // Members read the listed items (name, category, location, state, since), and their own reports.
    const { item, fault } = m.objects;
    expect(item?.signedIn).toEqual({
      read: ["name", "category", "location", "state", "outSince"],
      when: { field: "listForMembers", in: ["listed"] },
    });
    expect(item?.customer).toBeUndefined();
    expect(fault?.customer).toEqual({
      field: "reporter",
      read: ["item", "description", "severity", "state", "createdAt"],
      write: [],
    });
    expect(fault?.signedIn).toBeUndefined();
    expect(fault?.fields.reporter?.readOnly).toBe(true);
    for (const object of Object.values(m.objects)) expect(object.public).toBeUndefined();
    // Who may hide an item from members is a manager, once the item is added.
    expect(item?.fields.listForMembers?.lockedIn).toEqual([
      "in_service",
      "out_of_service",
      "retired",
    ]);
  });
});

describe("register", () => {
  it("reads the register in one statement, leaving retired items out by default", async () => {
    const { host, calls } = hostWith({}, () => ({
      rows: [
        {
          id: "itm_1",
          name: "Treadmill 3",
          tag: "TM-03",
          state: "out_of_service",
          out_since: "2026-11-26T01:00:00.000Z",
          out_reason: "Belt slips",
          supplier: "Gym Supply Co",
          open_faults: 2,
          safety_risks: 1,
        },
      ],
    }));
    const out = await host.runTool<{
      items: { id: string; openFaults: number; safetyRisks: number; supplier: string }[];
      truncated: boolean;
    }>("register", {}, { caller: COACH });
    expect(out.truncated).toBe(false);
    expect(out.items[0]).toMatchObject({
      id: "itm_1",
      state: "out_of_service",
      outReason: "Belt slips",
      supplier: "Gym Supply Co",
      openFaults: 2,
      safetyRisks: 1,
    });
    expect(calls).toHaveLength(1);
    expect(String(calls[0]?.sql)).toContain("i.state <> 'retired'");
    expect(calls[0]?.params).toEqual([]);
    expect(calls[0]?.maxRows).toBe(200);
  });

  it("binds every filter as a parameter", async () => {
    const { host, calls } = hostWith();
    await host.runTool("register", {
      state: "retired",
      category: "cardio",
      location: "cardio_floor",
      q: "TM-03",
    });
    expect(String(calls[0]?.sql)).toContain("i.state = ?");
    // A location is an option now: matched exactly, as the category is.
    expect(String(calls[0]?.sql)).toContain("i.location = ?");
    expect(String(calls[0]?.sql)).not.toContain("TM-03");
    expect(calls[0]?.params).toEqual([
      "retired",
      "cardio",
      "cardio_floor",
      "TM-03",
      "TM-03",
      "TM-03",
    ]);
  });

  it("says when the register is longer than one answer", async () => {
    const { host } = hostWith({}, () => ({
      rows: Array.from({ length: 200 }, (_, i) => ({ id: `itm_${i}`, name: `Item ${i}` })),
      truncated: true,
    }));
    const out = await host.runTool<{ items: unknown[]; truncated: boolean }>("register", {});
    expect(out.items).toHaveLength(200);
    expect(out.truncated).toBe(true);
  });
});

describe("item", () => {
  it("shows the item, its supplier, purchase cost and faults with whether each was under warranty", async () => {
    const { host } = hostWith(
      {
        [ITEM]: [treadmill({ supplier: "org_1", warrantyUntil: "2026-06-30" })],
        [FAULT]: [
          { id: "flt_1", item: "itm_1", description: "Belt slips", severity: "not_working" },
        ],
      },
      () => ({ rows: [{ name: "Gym Supply Co" }] }),
    );
    const out = await host.runTool<{
      supplier: string;
      costs: { purchase: number };
      faults: { id: string; state: string; underWarranty: boolean }[];
    }>("item", { itemId: "itm_1" }, { caller: COACH });
    expect(out).toMatchObject({
      name: "Treadmill 3",
      tag: "TM-03",
      supplier: "Gym Supply Co",
      costs: { purchase: 4200 },
    });
    expect(out.faults.map((f) => f.id)).toEqual(["flt_1"]);
    // The test host keeps no created time: a fault without one is not said to be under warranty.
    expect(out.faults[0]?.underWarranty).toBe(false);
  });
});

describe("warranty and dates in the business's own day", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  /** A host whose organisation is in `timezone`, listing `faults` as record.list answers them. */
  const hostIn = (timezone: string, faults: Record<string, unknown>[] = []) =>
    hostWith({ [ITEM]: [treadmill({ warrantyUntil: "2026-06-30", notes: null })] }, undefined, {
      "settings.get": () => ({ timezone }),
      ...(faults.length ? { "record.list": () => ({ items: faults }) } : {}),
    });
  const fault = (id: string, createdAt: string) => ({
    id,
    title: null,
    values: { item: "itm_1", description: "Belt slips", severity: "not_working" },
    createdAt,
  });
  const warranties = async (host: ReturnType<typeof hostWith>["host"]) =>
    (
      await host.runTool<{ faults: { id: string; underWarranty: boolean }[] }>(
        "item",
        { itemId: "itm_1" },
        { caller: COACH },
      )
    ).faults.map((f) => [f.id, f.underWarranty]);

  it("a fault reported the morning after the warranty ended is not under warranty (east of UTC)", async () => {
    // 08:00 on 1 July in Sydney is still 30 June in UTC; 23:30 on 30 June in Sydney is the last day.
    const { host } = hostIn("Australia/Sydney", [
      fault("flt_after", "2026-06-30T22:00:00.000Z"),
      fault("flt_last_day", "2026-06-30T13:30:00.000Z"),
    ]);
    expect(await warranties(host)).toEqual([
      ["flt_after", false],
      ["flt_last_day", true],
    ]);
  });

  it("a fault reported on the evening of the warranty's last day is under warranty (west of UTC)", async () => {
    // 20:00 on 30 June in Los Angeles is already 1 July in UTC.
    const { host } = hostIn("America/Los_Angeles", [
      fault("flt_evening", "2026-07-01T03:00:00.000Z"),
    ]);
    expect(await warranties(host)).toEqual([["flt_evening", true]]);
  });

  it("a report says whether the item is under warranty on the business's day", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-06-30T22:00:00.000Z"));
    const { host } = hostIn("Australia/Sydney");
    const out = await host.runTool<{ underWarranty: boolean; message: string }>(
      "reportFaultOnly",
      { itemId: "itm_1", description: "Belt slips", severity: "not_working" },
      { caller: COACH },
    );
    expect(out.underWarranty).toBe(false);
    expect(out.message).toBe("Fault reported.");
  });

  it("retiring writes the business's date in the notes, not the date in UTC", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // 09:00 on 23 December in Sydney.
    vi.setSystemTime(new Date("2026-12-22T22:00:00.000Z"));
    const { host } = hostIn("Australia/Sydney");
    await host.runTool("retire", { itemId: "itm_1", reason: "Worn out" });
    expect(rowOf(host, ITEM, "itm_1").notes).toBe("Retired 2026-12-23: Worn out");
  });

  it("falls back to UTC when the organisation has no timezone", async () => {
    const { host } = hostIn("", [fault("flt_1", "2026-06-30T22:00:00.000Z")]);
    expect(await warranties(host)).toEqual([["flt_1", true]]);
  });
});

describe("reportFault", () => {
  it("records the report as the caller's, and leaves the item in service without takeOut", async () => {
    const { host } = hostWith({ [ITEM]: [treadmill()] });
    const out = await host.runTool<{ faultId: string; takenOut: boolean; underWarranty: boolean }>(
      "reportFault",
      { itemId: "itm_1", description: "The belt slips at speed", severity: "not_working" },
      { caller: COACH },
    );
    expect(out).toMatchObject({ takenOut: false, itemState: "in_service", underWarranty: true });
    const fault = { values: rowOf(host, FAULT, out.faultId) };
    expect(fault.values).toMatchObject({
      item: "itm_1",
      severity: "not_working",
      state: "reported",
      reportedBy: "usr_coach",
      reportedByName: "Coach Kim",
    });
  });

  it("with takeOut, takes the item out of service from in service, with why and since when", async () => {
    const { host } = hostWith({ [ITEM]: [treadmill()] });
    const out = await host.runTool<{ takenOut: boolean; message: string }>(
      "reportFault",
      {
        itemId: "itm_1",
        description: "A cable is fraying",
        severity: "safety_risk",
        takeOut: { reason: "Fraying cable: do not use" },
      },
      { caller: COACH },
    );
    expect(out).toMatchObject({ takenOut: true, itemState: "out_of_service" });
    expect(out.message).toContain("out of service");
    const update = host.calls.find((c) => c.operation === "record.update");
    expect(update?.input).toMatchObject({
      object: ITEM,
      id: "itm_1",
      from: "in_service",
      values: { state: "out_of_service", outReason: "Fraying cable: do not use" },
    });
    const after = { values: rowOf(host, ITEM, "itm_1") };
    expect(typeof after.values.outSince).toBe("string");
  });

  it("keeps the report when the item was already out of service, and says so", async () => {
    const { host } = hostWith({ [ITEM]: [treadmill({ state: "out_of_service" })] });
    const out = await host.runTool<{ faultId: string; takenOut: boolean; message: string }>(
      "reportFault",
      {
        itemId: "itm_1",
        description: "Still broken",
        severity: "safety_risk",
        takeOut: { reason: "Unsafe: do not use" },
      },
    );
    expect(out.takenOut).toBe(false);
    expect(out.faultId).toMatch(/^rec_/);
    expect(out.message).toContain("is out of service");
  });

  it("makes no second fault when the same report comes again, or a retry with its requestId", async () => {
    const { host } = hostWith({ [ITEM]: [treadmill()] });
    const report = { itemId: "itm_1", description: "Belt slips", severity: "not_working" };
    const first = await host.runTool<{ faultId: string; alreadyReported: boolean }>(
      "reportFaultOnly",
      report,
      { caller: COACH },
    );
    const again = await host.runTool<{
      faultId: string;
      alreadyReported: boolean;
      message: string;
    }>("reportFault", { ...report, description: "belt slips" }, { caller: COACH });
    expect(first.alreadyReported).toBe(false);
    expect(again).toMatchObject({ faultId: first.faultId, alreadyReported: true });
    expect(again.message).toMatch(/^Already reported/);
    // By request id: the same call retried finds it; the same id with other words is refused.
    const a = await host.runTool<{ faultId: string }>(
      "reportFaultOnly",
      { ...report, description: "Squeaks", requestId: "req-1" },
      { caller: COACH },
    );
    const b = await host.runTool<{ faultId: string; alreadyReported: boolean }>(
      "reportFaultOnly",
      { ...report, description: "Squeaks", requestId: "req-1" },
      { caller: COACH },
    );
    expect(b).toMatchObject({ faultId: a.faultId, alreadyReported: true });
    await expect(
      host.runTool(
        "reportFaultOnly",
        { ...report, description: "Squeaks loudly", requestId: "req-1" },
        { caller: COACH },
      ),
    ).rejects.toMatchObject({ code: "conflict" });
    // Another person's same words are their own report.
    const other = await host.runTool<{ faultId: string; alreadyReported: boolean }>(
      "reportFaultOnly",
      report,
    );
    expect(other.alreadyReported).toBe(false);
    expect([...(host.records.get(FAULT)?.values() ?? [])]).toHaveLength(3);
  });

  it("says truthfully when the fault was recorded but the take-out failed", async () => {
    const host = createTestHost(extension, {
      records: { [ITEM]: [treadmill()] },
      operations: {
        "record.update": () => {
          throw Object.assign(new Error("The host is busy"), { code: "internal" });
        },
      },
    });
    const out = await host.runTool<{
      faultId: string;
      takenOut: boolean;
      takeOutFailed: string | null;
      message: string;
    }>("reportFault", {
      itemId: "itm_1",
      description: "Sparks from the motor",
      severity: "safety_risk",
      takeOut: { reason: "Sparks: do not use" },
    });
    expect(out.takenOut).toBe(false);
    expect(out.takeOutFailed).toContain("could not be taken out of service");
    expect(out.message).toContain("The fault is recorded, but");
    expect(host.records.get(FAULT)?.get(out.faultId)).toBeTruthy();
  });
});

describe("reportFaultOnly", () => {
  it("records the fault and changes nothing else", async () => {
    const { host } = hostWith({ [ITEM]: [treadmill()] });
    const out = await host.runTool<{ faultId: string; takenOut: boolean; takeOutFailed: null }>(
      "reportFaultOnly",
      { itemId: "itm_1", description: "Display flickers", severity: "worn" },
      { caller: COACH },
    );
    expect(out).toMatchObject({ takenOut: false, takeOutFailed: null, itemState: "in_service" });
    expect(host.calls.some((c) => c.operation === "record.update")).toBe(false);
    expect(rowOf(host, FAULT, out.faultId)).toMatchObject({ severity: "worn", state: "reported" });
  });
});

describe("takeOut", () => {
  it("moves the item out from in service", async () => {
    const { host } = hostWith({ [ITEM]: [treadmill()] });
    const out = await host.runTool<{ state: string; outSince: string }>(
      "takeOut",
      { itemId: "itm_1", reason: "Being serviced or repaired" },
      { caller: COACH },
    );
    expect(out.state).toBe("out_of_service");
    expect(out.outSince).not.toBe("");
  });

  it("is refused with the item's state when it is not in service", async () => {
    const { host } = hostWith({ [ITEM]: [treadmill({ state: "retired" })] });
    await expect(
      host.runTool("takeOut", { itemId: "itm_1", reason: "Broken: do not use" }),
    ).rejects.toMatchObject({ code: "conflict" });
  });
});

describe("putBack", () => {
  it("puts an item out of service back, clearing why and since when", async () => {
    const { host } = hostWith({
      [ITEM]: [
        treadmill({ state: "out_of_service", outReason: "Belt", outSince: "2026-11-26T00:00Z" }),
      ],
    });
    expect(await host.runTool("putBack", { itemId: "itm_1" })).toEqual({
      itemId: "itm_1",
      state: "in_service",
    });
    const after = { values: rowOf(host, ITEM, "itm_1") };
    expect(after.values).toMatchObject({ state: "in_service", outReason: null, outSince: null });
  });

  it("is refused when the item is not out of service", async () => {
    const { host } = hostWith({ [ITEM]: [treadmill()] });
    await expect(host.runTool("putBack", { itemId: "itm_1" })).rejects.toMatchObject({
      code: "conflict",
    });
  });
});

describe("retire", () => {
  it("retires from the state just read, unlists it and keeps why in its notes", async () => {
    const { host } = hostWith({
      [ITEM]: [treadmill({ state: "out_of_service", listForMembers: "listed", notes: "Old" })],
    });
    expect(await host.runTool("retire", { itemId: "itm_1", reason: "Worn out" })).toEqual({
      itemId: "itm_1",
      state: "retired",
    });
    const update = host.calls.find((c) => c.operation === "record.update");
    expect(update?.input).toMatchObject({ from: "out_of_service" });
    const after = { values: rowOf(host, ITEM, "itm_1") };
    expect(after.values.listForMembers).toBe("not_listed");
    expect(after.values).toMatchObject({ outReason: null, outSince: null });
    expect(String(after.values.notes)).toMatch(/^Old\n\nRetired \d{4}-\d{2}-\d{2}: Worn out$/);
  });

  it("says so when the item is already retired", async () => {
    const { host } = hostWith({ [ITEM]: [treadmill({ state: "retired" })] });
    await expect(
      host.runTool("retire", { itemId: "itm_1", reason: "Worn out" }),
    ).rejects.toMatchObject({ code: "conflict", message: "The item is already retired" });
    expect(host.calls.some((c) => c.operation === "record.update")).toBe(false);
  });
});

describe("correctFault and correctOutReason", () => {
  it("a manager corrects a fault's severity and words", async () => {
    const { host } = hostWith({
      [FAULT]: [
        {
          id: "flt_1",
          item: "itm_1",
          description: "Belt",
          severity: "safety_risk",
          state: "reported",
        },
        { id: "flt_2", item: "itm_1", description: "Old", severity: "worn", state: "fixed" },
      ],
    });
    expect(
      await host.runTool("correctFault", {
        faultId: "flt_1",
        severity: "worn",
        description: "Belt worn at the edge, safe to use",
      }),
    ).toEqual({
      faultId: "flt_1",
      severity: "worn",
      description: "Belt worn at the edge, safe to use",
    });
    await expect(host.runTool("correctFault", { faultId: "flt_1" })).rejects.toBeTruthy();
    // A closed fault is kept as it was closed.
    await expect(
      host.runTool("correctFault", { faultId: "flt_2", severity: "safety_risk" }),
    ).rejects.toMatchObject({ code: "conflict" });
    expect(rowOf(host, FAULT, "flt_2").severity).toBe("worn");
  });

  it("a manager corrects why an item is out, only while it is out", async () => {
    const { host } = hostWith({
      [ITEM]: [treadmill({ state: "out_of_service", outReason: "Broken" })],
    });
    expect(
      await host.runTool("correctOutReason", { itemId: "itm_1", reason: "Motor burnt out" }),
    ).toEqual({ itemId: "itm_1", outReason: "Motor burnt out" });
    const { host: inService } = hostWith({ [ITEM]: [treadmill()] });
    await expect(
      inService.runTool("correctOutReason", { itemId: "itm_1", reason: "Motor burnt out" }),
    ).rejects.toMatchObject({ code: "conflict" });
  });
});

describe("triage", () => {
  it("acknowledges and closes a fault from its current state, with why", async () => {
    const { host } = hostWith({
      [FAULT]: [{ id: "flt_1", item: "itm_1", description: "Belt", state: "reported" }],
    });
    expect(await host.runTool("triage", { faultId: "flt_1", action: "acknowledge" })).toEqual({
      faultId: "flt_1",
      state: "acknowledged",
    });
    expect(
      await host.runTool("triage", {
        faultId: "flt_1",
        action: "fixed",
        why: "New belt fitted by the supplier",
      }),
    ).toEqual({ faultId: "flt_1", state: "fixed" });
    const updates = host.calls.filter((c) => c.operation === "record.update");
    expect(updates.map((c) => (c.input as { from: string }).from)).toEqual([
      "reported",
      "acknowledged",
    ]);
    expect(updates[1]?.input).toMatchObject({
      values: { state: "fixed", closedWhy: "New belt fitted by the supplier" },
    });
  });
});

describe("triage: every close says why", () => {
  it("refuses a close without why, also after an acknowledgement that left a note", async () => {
    const { host } = hostWith({
      [FAULT]: [{ id: "flt_1", item: "itm_1", description: "Belt", state: "reported" }],
    });
    await host.runTool("triage", {
      faultId: "flt_1",
      action: "acknowledge",
      why: "Looking at it on Tuesday",
    });
    // The note is on the fault, so the host's rule (a close has closedWhy) is already met: the
    // tool must still ask for this close's own why.
    await expect(
      host.runTool("triage", { faultId: "flt_1", action: "fixed" }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    expect(rowOf(host, FAULT, "flt_1").state).toBe("acknowledged");
  });
});

describe("correctTag", () => {
  it("a manager changes the tag while the item is in service, never while it is out", async () => {
    const { host } = hostWith({ [ITEM]: [treadmill()] });
    expect(await host.runTool("correctTag", { itemId: "itm_1", tag: "TM-03B" })).toEqual({
      itemId: "itm_1",
      tag: "TM-03B",
    });
    const update = host.calls.find((c) => c.operation === "record.update");
    expect(update?.input).toMatchObject({ while: "in_service", values: { tag: "TM-03B" } });
    const { host: out } = hostWith({ [ITEM]: [treadmill({ state: "out_of_service" })] });
    await expect(out.runTool("correctTag", { itemId: "itm_1", tag: "X-1" })).rejects.toMatchObject({
      code: "conflict",
    });
    expect(rowOf(out, ITEM, "itm_1").tag).toBe("TM-03");
  });
});

describe("setListed", () => {
  it("lists and unlists an item from the state just read", async () => {
    const { host } = hostWith({ [ITEM]: [treadmill({ listForMembers: "not_listed" })] });
    const out = await host.runTool("setListed", { itemId: "itm_1", listed: true });
    expect(out).toEqual({ itemId: "itm_1", listForMembers: "listed" });
    expect(rowOf(host, ITEM, "itm_1").listForMembers).toBe("listed");
    await host.runTool("setListed", { itemId: "itm_1", listed: false });
    expect(rowOf(host, ITEM, "itm_1").listForMembers).toBe("not_listed");
  });

  it("never lists a retired item", async () => {
    const { host } = hostWith({ [ITEM]: [treadmill({ state: "retired" })] });
    await expect(host.runTool("setListed", { itemId: "itm_1", listed: true })).rejects.toThrow(
      /retired/,
    );
  });
});

describe("memberReport (automation)", () => {
  const withFault = (item: Record<string, unknown>, fault: Record<string, unknown>) =>
    hostWith({
      [ITEM]: [treadmill(item)],
      [FAULT]: [
        {
          id: "flt_1",
          item: "itm_1",
          description: "Cable frayed",
          severity: "safety_risk",
          state: "reported",
          ...fault,
        },
      ],
    }).host;

  it("tells the item's keeper of a member's report", async () => {
    const host = withFault({ keeper: "usr_keeper" }, { reporter: "per_alex" });
    const run = await host.runAutomation("memberReport", {
      record: { object: FAULT, id: "flt_1" },
    });
    expect(run.matched).toBe(true);
    expect(run.error).toBeNull();
    expect(run.notifications).toHaveLength(1);
    expect(run.notifications[0]?.userIds).toEqual(["usr_keeper"]);
    expect(run.notifications[0]?.title).toMatch(/Safety risk/);
    // Where it is, by the location's name, not its value.
    expect(run.notifications[0]?.body).toContain("Safety risk, Cardio floor: Cable frayed");
  });

  it("tells the admins when the item has no keeper", async () => {
    const host = withFault({}, { reporter: "per_alex", severity: "not_working" });
    const run = await host.runAutomation("memberReport", {
      record: { object: FAULT, id: "flt_1" },
    });
    expect(run.notifications).toHaveLength(1);
    expect(run.notifications[0]?.title).toMatch(/A customer reported a fault/);
  });

  it("does not run for a staff member's report", async () => {
    const host = withFault({}, { reportedBy: "usr_coach" });
    const run = await host.runAutomation("memberReport", {
      record: { object: FAULT, id: "flt_1" },
    });
    expect(run.matched).toBe(false);
  });
});

const MEMBER = { kind: "customer", customerId: "cus_1", personId: "per_alex" } as const;
type Mine = { id: string; item: string; state: string };
function memberHost(mine: Mine[] = []) {
  const created: Record<string, unknown>[] = [];
  const at = { same: false };
  const host = createTestHost(extension, {
    records: { [ITEM]: [treadmill({ listForMembers: "listed" })] },
    operations: {
      "me.family": () => ({ self: { personId: "per_alex", name: "Alex" }, dependants: [] }),
      "my.list": (input) => {
        const asked = JSON.stringify(input.filter);
        return {
          items: mine
            .filter((f) => asked.includes(f.item))
            .map((f) => ({ id: f.id, values: { item: f.item, state: f.state } })),
          nextCursor: null,
        };
      },
      "my.create": (input) => {
        const values = input.values as Record<string, unknown>;
        if (values.item !== "itm_1") {
          throw Object.assign(new Error("not found"), { code: "not_found" });
        }
        if (at.same) {
          mine.push({ id: "flt_twin", item: "itm_1", state: "reported" });
          throw Object.assign(new Error("conflict"), { code: "conflict" });
        }
        created.push(values);
        return { object: FAULT, id: "flt_new", values: { ...values, state: "reported" } };
      },
    },
  });
  return { host, created, at };
}

describe("reportFaultAsMember", () => {
  it("makes the member's report through my.create, keyed one open report per member per item", async () => {
    const { host, created } = memberHost();
    const out = await host.runTool(
      "reportFaultAsMember",
      { itemId: "itm_1", description: "The pedal clicks", severity: "safety_risk" },
      { caller: MEMBER },
    );
    expect(out).toMatchObject({ faultId: "flt_new", alreadyReported: false, state: "reported" });
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      item: "itm_1",
      description: "The pedal clicks",
      severity: "safety_risk",
      reportKey: "m:per_alex:itm_1",
    });
    // Whose it is is the host's: never given by the tool.
    expect(created[0]).not.toHaveProperty("reporter");
    // A member's report never moves the item.
    expect(host.calls.some((c) => c.operation === "record.update")).toBe(false);
  });

  it("answers with the member's open report on the item rather than making a second", async () => {
    const { host, created } = memberHost([{ id: "flt_1", item: "itm_1", state: "acknowledged" }]);
    const out = await host.runTool(
      "reportFaultAsMember",
      { itemId: "itm_1", description: "Still clicks", severity: "worn" },
      { caller: MEMBER },
    );
    expect(out).toMatchObject({ faultId: "flt_1", alreadyReported: true, state: "acknowledged" });
    expect(created).toEqual([]);
  });

  it("finds the report another call made at the same moment", async () => {
    const { host, at } = memberHost();
    at.same = true;
    const out = await host.runTool(
      "reportFaultAsMember",
      { itemId: "itm_1", description: "Clicks", severity: "worn" },
      { caller: MEMBER },
    );
    expect(out).toMatchObject({ faultId: "flt_twin", alreadyReported: true });
  });

  it("passes on the host's refusal of an item the member cannot read", async () => {
    const { host } = memberHost();
    await expect(
      host.runTool(
        "reportFaultAsMember",
        { itemId: "itm_unlisted", description: "Broken", severity: "worn" },
        { caller: MEMBER },
      ),
    ).rejects.toThrow();
  });
});

// --- Step 4: service plans, maintenance and inspections --------------------------------------------

const MAINTENANCE = "equipment.maintenance";
const TECH = { kind: "staff" as const, userId: "usr_tech", name: "Tech Sam" };

const service = (extra: Record<string, unknown> = {}) => ({
  id: "mnt_1",
  title: "Quarterly service",
  item: "itm_1",
  kind: "service",
  startsAt: "2026-12-01T22:00:00.000Z",
  dueBy: "2026-12-08T22:00:00.000Z",
  zone: "Australia/Sydney",
  assignee: "usr_tech",
  state: "due",
  ...extra,
});

describe("service plans and maintenance (the declaration)", () => {
  it("a plan makes maintenance on fixed dates, and an inspection's checklist is the managers'", () => {
    const { host } = hostWith();
    expect(host.issues).toEqual([]);
    const { plan, maintenance } = host.manifest.objects;
    expect(plan?.recurring).toMatchObject({
      generates: "maintenance",
      link: "plan",
      rule: { unit: "unit", every: "every", lengthDays: "windowDays", from: "firstDate" },
      copy: { item: "item", assignee: "assignee", checklist: "checklist", kind: "kind" },
      cancel: "cancelled",
    });
    expect(maintenance?.checklists).toEqual({
      template: "checklist",
      who: "assignee",
      opens: "startsAt",
      closes: "dueBy",
      live: ["due"],
      oversees: "equipment:manage",
      requiredFor: ["done"],
      onMissed: "missed",
    });
    // Every move out of due is a tool's: no record write finishes or closes a maintenance.
    for (const move of maintenance?.states?.moves ?? []) {
      expect(move.by).toEqual(["host"]);
      expect(move.tools?.length).toBeGreaterThan(0);
    }
    expect(host.manifest.restricted).toEqual(["equipment:manage"]);
    expect(host.manifest.grantable).toContain("equipment:work");
    for (const name of ["inspection", "tick", "inspectionDone", "inspectionRuns"]) {
      expect(host.manifest.tools?.[name]?.humanOnly).toBe(true);
    }
  });
});

describe("myMaintenance and maintenance", () => {
  it("lists what is due for the caller, the due day in the record's own zone", async () => {
    const { host } = hostWith({
      [ITEM]: [treadmill()],
      [MAINTENANCE]: [
        service(),
        service({ id: "mnt_2", assignee: "usr_other" }),
        service({ id: "mnt_3", state: "done" }),
      ],
    });
    const out = await host.runTool<{
      items: { id: string; dueOn: string; overdue: boolean; hasChecklist: boolean }[];
    }>("myMaintenance", {}, { caller: TECH });
    expect(out.items.map((m) => m.id)).toEqual(["mnt_1"]);
    // 22:00 UTC on the 8th is the 9th in Sydney.
    expect(out.items[0]?.dueOn).toBe("2026-12-09");
    expect(out.items[0]?.hasChecklist).toBe(false);
  });

  it("says a maintenance still due after its due-by time is overdue", async () => {
    const { host } = hostWith({
      [MAINTENANCE]: [service({ dueBy: "2020-01-01T00:00:00.000Z", zone: null })],
    });
    const out = await host.runTool<{ overdue: boolean; zone: string }>(
      "maintenance",
      { maintenanceId: "mnt_1" },
      { caller: TECH },
    );
    expect(out.overdue).toBe(true);
    // No zone of its own: the business's.
    expect(out.zone).toBe("UTC");
  });
});

describe("finishMaintenance", () => {
  it("finishes the caller's own, with how it went, the cost and the reference", async () => {
    const { host } = hostWith({ [MAINTENANCE]: [service()] });
    const out = await host.runTool(
      "finishMaintenance",
      { maintenanceId: "mnt_1", outcome: "passed", cost: 180.5, reference: "INV-77" },
      { caller: TECH },
    );
    expect(out).toEqual({ maintenanceId: "mnt_1", state: "done", outcome: "passed" });
    expect(rowOf(host, MAINTENANCE, "mnt_1")).toMatchObject({
      state: "done",
      outcome: "passed",
      cost: 180.5,
      reference: "INV-77",
    });
  });

  it("is refused to someone it is not assigned to, and nothing is written", async () => {
    const { host } = hostWith({ [MAINTENANCE]: [service()] });
    await expect(
      host.runTool(
        "finishMaintenance",
        { maintenanceId: "mnt_1", outcome: "passed" },
        { caller: COACH },
      ),
    ).rejects.toMatchObject({ code: "forbidden" });
    expect(rowOf(host, MAINTENANCE, "mnt_1").state).toBe("due");
  });

  it("is refused with its state when it is not due", async () => {
    const { host } = hostWith({ [MAINTENANCE]: [service({ state: "missed" })] });
    await expect(
      host.runTool(
        "finishMaintenance",
        { maintenanceId: "mnt_1", outcome: "failed" },
        { caller: TECH },
      ),
    ).rejects.toMatchObject({ code: "conflict", message: expect.stringMatching(/missed/) });
  });

  it("a manager finishes anyone's (finishMaintenanceFor)", async () => {
    const { host } = hostWith({ [MAINTENANCE]: [service()] });
    await host.runTool("finishMaintenanceFor", {
      maintenanceId: "mnt_1",
      outcome: "passed_with_faults",
      notes: "Belt worn",
    });
    expect(rowOf(host, MAINTENANCE, "mnt_1")).toMatchObject({
      state: "done",
      outcome: "passed_with_faults",
      notes: "Belt worn",
    });
  });
});

describe("closeMaintenance", () => {
  it("closes a due one as missed, with why and the business's day kept in its notes", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-21T20:00:00Z"), toFake: ["Date"] });
    const { host } = hostWith({ [MAINTENANCE]: [service({ notes: "Booked" })] }, undefined, {
      "settings.get": () => ({ timezone: "Australia/Sydney" }),
    });
    const out = await host.runTool("closeMaintenance", {
      maintenanceId: "mnt_1",
      as: "missed",
      why: "Technician did not come",
    });
    expect(out).toEqual({ maintenanceId: "mnt_1", state: "missed" });
    // 20:00 UTC on the 21st is the 22nd in Sydney.
    expect(rowOf(host, MAINTENANCE, "mnt_1").notes).toBe(
      "Booked\n\nMissed 2026-12-22: Technician did not come",
    );
    vi.useRealTimers();
  });

  it("is refused once it is done", async () => {
    const { host } = hostWith({ [MAINTENANCE]: [service({ state: "done", outcome: "passed" })] });
    await expect(
      host.runTool("closeMaintenance", {
        maintenanceId: "mnt_1",
        as: "cancelled",
        why: "Not needed",
      }),
    ).rejects.toMatchObject({ code: "conflict" });
  });
});

describe("inspections", () => {
  it("read, tick and mark done through the host's checklist operations, by the maintenance", async () => {
    const seen: [string, unknown][] = [];
    const { host } = hostWith({ [MAINTENANCE]: [service()] }, undefined, {
      "checklist.forRecord": (input) => {
        seen.push(["forRecord", input]);
        return { run: null, canTick: true };
      },
      "checklist.tick": (input) => {
        seen.push(["tick", input]);
        return { run: "run_1", step: 0, state: "done" };
      },
      "checklist.complete": (input) => {
        seen.push(["complete", input]);
        return { run: "run_1", state: "done" };
      },
    });
    const ref = { object: MAINTENANCE, id: "mnt_1" };
    await host.runTool("inspection", { maintenanceId: "mnt_1" }, { caller: TECH });
    await host.runTool(
      "tick",
      { maintenanceId: "mnt_1", step: 0, state: "done" },
      { caller: TECH },
    );
    await host.runTool("inspectionDone", { maintenanceId: "mnt_1" }, { caller: TECH });
    expect(seen).toEqual([
      ["forRecord", ref],
      ["tick", { ...ref, step: 0, state: "done" }],
      ["complete", ref],
    ]);
  });
});

describe("step 6's notices", () => {
  it("tells its person and the admins of a maintenance a day overdue", async () => {
    const { host } = hostWith({ [MAINTENANCE]: [service()] });
    const run = await host.runAutomation("maintenanceOverdue", {
      record: { object: MAINTENANCE, id: "mnt_1" },
    });
    expect(run.matched).toBe(true);
    expect(run.error).toBeNull();
    expect(run.notifications).toHaveLength(2);
  });

  it("says nothing once it is done", async () => {
    const { host } = hostWith({ [MAINTENANCE]: [service({ state: "done" })] });
    const run = await host.runAutomation("maintenanceOverdue", {
      record: { object: MAINTENANCE, id: "mnt_1" },
    });
    expect(run.matched).toBe(false);
  });

  it("tells the admins of a warranty ending, but not for a retired item", async () => {
    const { host } = hostWith({
      [ITEM]: [treadmill(), treadmill({ id: "itm_2", tag: "X", state: "retired" })],
    });
    const run = await host.runAutomation("warrantyEnding", {
      record: { object: ITEM, id: "itm_1" },
    });
    expect(run.notifications).toHaveLength(1);
    expect(run.notifications[0]?.title).toMatch(/Warranty ends in 30 days/);
    const retired = await host.runAutomation("warrantyEnding", {
      record: { object: ITEM, id: "itm_2" },
    });
    expect(retired.matched).toBe(false);
  });

  it("tells the keeper of a renewal due, or the admins when there is none", async () => {
    const { host } = hostWith({ [ITEM]: [treadmill({ keeper: "usr_keeper" })] });
    const run = await host.runAutomation("renewalDue", { record: { object: ITEM, id: "itm_1" } });
    expect(run.notifications).toHaveLength(1);
    expect(run.notifications[0]?.userIds).toEqual(["usr_keeper"]);
  });
});

describe("triage: the repair that fixed it", () => {
  const withRepair = (repairItem: string) =>
    hostWith({
      [ITEM]: [treadmill()],
      [FAULT]: [{ id: "flt_1", item: "itm_1", description: "Belt slips", state: "acknowledged" }],
      [MAINTENANCE]: [service({ id: "mnt_9", kind: "repair", item: repairItem, state: "done" })],
    }).host;

  it("links a repair on the same item when it closes as fixed", async () => {
    const host = withRepair("itm_1");
    await host.runTool("triage", {
      faultId: "flt_1",
      action: "fixed",
      why: "New belt fitted",
      maintenanceId: "mnt_9",
    });
    expect(rowOf(host, FAULT, "flt_1")).toMatchObject({
      state: "fixed",
      maintenance: "mnt_9",
      closedWhy: "New belt fitted",
    });
  });

  it("refuses a repair on another item, or with any other close", async () => {
    await expect(
      withRepair("itm_2").runTool("triage", {
        faultId: "flt_1",
        action: "fixed",
        why: "New belt fitted",
        maintenanceId: "mnt_9",
      }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    await expect(
      withRepair("itm_1").runTool("triage", {
        faultId: "flt_1",
        action: "duplicate",
        why: "Same as the last one",
        maintenanceId: "mnt_9",
      }),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });
});

describe("costs", () => {
  it("totals finished maintenance per item in one statement, rounded once", async () => {
    const { host, calls } = hostWith({}, () => ({
      rows: [
        {
          id: "itm_1",
          name: "Treadmill 3",
          tag: "TM-03",
          purchase_cost: 4200,
          done: 3,
          cost: 300.305,
        },
        { id: "itm_2", name: "Rower", tag: null, purchase_cost: null, done: 1, cost: "99.9" },
      ],
    }));
    const out = await host.runTool<{
      items: { maintenanceCost: number; purchaseCost: number | null }[];
      total: number;
    }>("costs", { from: "2026-01-01", to: "2026-12-31", itemId: "itm_1" }, { caller: COACH });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.params).toEqual([
      "2026-01-01T00:00:00.000Z",
      "2026-12-31T23:59:59.999Z",
      "itm_1",
    ]);
    expect(out.items.map((i) => i.maintenanceCost)).toEqual([300.31, 99.9]);
    expect(out.total).toBe(400.21);
  });
});
