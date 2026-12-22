// A job's lines (what is recorded, priced, corrected, approved and voided before invoicing) and who
// may see what: the crew's day holds no price and nobody else's visits. Beside jobs.test.ts, which
// covers the plain path. Pricing, time and quotes have their own tests.
import { ExtensionToolError } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import {
  base,
  behaviourHost,
  CREW,
  JOB,
  LINE,
  OFFICE,
  PLACE,
  SITE,
  VISIT,
} from "./behaviour-host.ts";

interface LineOut {
  id: string;
  job: string | null;
  kind: string | null;
  description: string | null;
  quantity: number | null;
  unit: string | null;
  unitPrice: number | null;
  cost: number | null;
  taxCode: string | null;
  state: string | null;
}

const draft = (over: Record<string, unknown> = {}) => ({
  id: "ln_1",
  job: "job_1",
  kind: "material",
  description: "Cable, 2.5mm",
  quantity: 30,
  unit: "m",
  state: "draft",
  recordedBy: "usr_crew",
  recordedByName: "Ari Crew",
  ...over,
});

describe("recording a material on site", () => {
  it("is a draft with no price, under the name of who recorded it", async () => {
    const { host, row } = behaviourHost(base());
    const out = await host.runTool<{ lineId: string }>(
      "addMaterial",
      { jobId: "job_1", description: "Cable, 2.5mm", quantity: 30, unit: "m", itemCode: "CAB-25" },
      { caller: CREW },
    );
    const line = row(LINE, out.lineId);
    expect(line).toMatchObject({
      job: "job_1",
      kind: "material",
      state: "draft",
      quantity: 30,
      unit: "m",
      itemCode: "CAB-25",
      recordedBy: "usr_crew",
      recordedByName: "Ari Crew",
    });
    expect(line).not.toHaveProperty("unitPrice");
    expect(line).not.toHaveProperty("cost");
  });

  it("a price sent with it is not written: the crew records, the office prices", async () => {
    const { host, row } = behaviourHost(base());
    const out = await host.runTool<{ lineId: string }>(
      "addMaterial",
      { jobId: "job_1", description: "Cable", quantity: 1, unitPrice: 999, cost: 1 },
      { caller: CREW },
    );
    expect(row(LINE, out.lineId)).not.toHaveProperty("unitPrice");
    expect(row(LINE, out.lineId)).not.toHaveProperty("cost");
  });

  it("sent twice from a phone it is one line; the same key on another job is another", async () => {
    const { host, rows } = behaviourHost(base());
    const input = { jobId: "job_1", description: "Cable", quantity: 2, requestId: "req-mat-0001" };
    const first = await host.runTool<{ lineId: string; existing: boolean }>("addMaterial", input);
    const second = await host.runTool<{ lineId: string; existing: boolean }>("addMaterial", input);
    expect(second).toEqual({ lineId: first.lineId, existing: true });
    const other = await host.runTool<{ existing: boolean }>("addMaterial", {
      ...input,
      jobId: "job_2",
    });
    expect(other.existing).toBe(false);
    expect(rows(LINE)).toHaveLength(2);
  });

  it("refuses a quantity below nothing, words of nothing, and a customer", async () => {
    const { host, rows } = behaviourHost(base());
    await expect(
      host.runTool("addMaterial", { jobId: "job_1", description: "Cable", quantity: -1 }),
    ).rejects.toThrow();
    await expect(
      host.runTool("addMaterial", { jobId: "job_1", description: "  ", quantity: 1 }),
    ).rejects.toThrow();
    await expect(
      host.runTool(
        "addMaterial",
        { jobId: "job_1", description: "Cable", quantity: 1 },
        { caller: { kind: "customer" } },
      ),
    ).rejects.toMatchObject({ code: "forbidden" });
    expect(rows(LINE)).toHaveLength(0);
  });
});

describe("a priced line", () => {
  it("keeps what it was given and nothing it was not", async () => {
    const { host, row } = behaviourHost(base());
    const out = await host.runTool<{ lineId: string }>(
      "addLine",
      { jobId: "job_1", kind: "estimate", description: "Rewire", quantity: 1, unitPrice: 1200 },
      { caller: OFFICE },
    );
    const line = row(LINE, out.lineId);
    expect(line).toMatchObject({
      kind: "estimate",
      state: "draft",
      unitPrice: 1200,
      recordedBy: "usr_office",
    });
    for (const absent of ["cost", "unit", "taxCode", "itemCode", "requestKey", "jobId"]) {
      expect(line, absent).not.toHaveProperty(absent);
    }
  });

  it("a price of nothing is a price: it is kept, not dropped", async () => {
    const { host, row } = behaviourHost(base());
    const out = await host.runTool<{ lineId: string }>("addLine", {
      jobId: "job_1",
      kind: "material",
      description: "Offcuts, no charge",
      quantity: 1,
      unitPrice: 0,
    });
    expect(row(LINE, out.lineId).unitPrice).toBe(0);
  });

  it("cannot be added as labour or as a variation's line", async () => {
    const { host, rows } = behaviourHost(base());
    for (const kind of ["labour", "variation"]) {
      await expect(
        host.runTool("addLine", { jobId: "job_1", kind, description: "x", quantity: 1 }),
      ).rejects.toThrow();
    }
    expect(rows(LINE)).toHaveLength(0);
  });

  it("refuses a price below nothing", async () => {
    const { host, rows } = behaviourHost(base());
    await expect(
      host.runTool("addLine", {
        jobId: "job_1",
        kind: "estimate",
        description: "Discount",
        quantity: 1,
        unitPrice: -50,
      }),
    ).rejects.toThrow();
    expect(rows(LINE)).toHaveLength(0);
  });
});

describe("correcting a line", () => {
  it("how the office prices what the crew recorded: the old draft is void, the copy has the price", async () => {
    const { host, row, rows } = behaviourHost({ ...base(), [LINE]: [draft()] });
    const out = await host.runTool<LineOut>(
      "editLine",
      { lineId: "ln_1", unitPrice: 2.5, cost: 1.1 },
      { caller: OFFICE },
    );
    expect(row(LINE, "ln_1")).toMatchObject({ state: "void", voidReason: "replaced" });
    expect(out).toMatchObject({
      job: "job_1",
      kind: "material",
      description: "Cable, 2.5mm",
      quantity: 30,
      unit: "m",
      unitPrice: 2.5,
      cost: 1.1,
      state: "draft",
    });
    expect(row(LINE, out.id)).toMatchObject({ replaces: "ln_1", recordedBy: "usr_office" });
    // One line counts on the job, not two.
    expect(rows(LINE).filter((l) => l.state !== "void")).toHaveLength(1);
  });

  it("with nothing to change, changes nothing", async () => {
    const { host, rows, updates } = behaviourHost({ ...base(), [LINE]: [draft()] });
    const out = await host.runTool<LineOut>("editLine", { lineId: "ln_1" });
    expect(out).toMatchObject({ id: "ln_1", state: "draft" });
    expect(rows(LINE)).toHaveLength(1);
    expect(updates()).toHaveLength(0);
  });

  it("sent again after the first went through, answers the same copy", async () => {
    const { host, rows } = behaviourHost({ ...base(), [LINE]: [draft()] });
    const first = await host.runTool<LineOut>("editLine", { lineId: "ln_1", quantity: 35 });
    const second = await host.runTool<LineOut>("editLine", { lineId: "ln_1", quantity: 35 });
    expect(second.id).toBe(first.id);
    expect(rows(LINE)).toHaveLength(2);
  });

  it("a retry after the old line was voided, but before its copy was made, makes the copy", async () => {
    const { host, rows } = behaviourHost({
      ...base(),
      [LINE]: [draft({ state: "void", voidReason: "replaced" })],
    });
    const out = await host.runTool<LineOut>("editLine", { lineId: "ln_1", quantity: 35 });
    expect(out).toMatchObject({ quantity: 35, state: "draft", description: "Cable, 2.5mm" });
    expect(rows(LINE)).toHaveLength(2);
  });

  it.each(["approved", "billed"])(
    "an %s line is never changed, and no copy is made",
    async (state) => {
      const { host, row, rows } = behaviourHost({
        ...base(),
        [LINE]: [draft({ state, unitPrice: 2.5 })],
      });
      await expect(
        host.runTool("editLine", { lineId: "ln_1", unitPrice: 99 }),
      ).rejects.toMatchObject({ code: "conflict" });
      expect(row(LINE, "ln_1")).toMatchObject({ state, unitPrice: 2.5 });
      expect(rows(LINE)).toHaveLength(1);
    },
  );

  it("a line someone voided is not brought back by a correction", async () => {
    const { host, rows } = behaviourHost({
      ...base(),
      [LINE]: [draft({ state: "void", voidReason: "voided" })],
    });
    await expect(host.runTool("editLine", { lineId: "ln_1", quantity: 1 })).rejects.toMatchObject({
      code: "conflict",
    });
    expect(rows(LINE)).toHaveLength(1);
  });

  it("taking the price off leaves the copy unpriced; the rest is kept", async () => {
    const { host, row } = behaviourHost({
      ...base(),
      [LINE]: [draft({ unitPrice: 2.5, cost: 1.1, taxCode: "GST", variation: "var_1" })],
    });
    const out = await host.runTool<LineOut>("editLine", { lineId: "ln_1", unitPrice: null });
    expect(out.unitPrice).toBeNull();
    expect(out).toMatchObject({ cost: 1.1, taxCode: "GST" });
    const copy = row(LINE, out.id);
    expect(copy).not.toHaveProperty("unitPrice");
    expect(copy.variation).toBe("var_1");
  });

  it("a line that does not exist is not found", async () => {
    const { host } = behaviourHost(base());
    await expect(
      host.runTool("editLine", { lineId: "ln_none", quantity: 1 }),
    ).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("approving and voiding", () => {
  it("a labour line is approved like a material one", async () => {
    const { host } = behaviourHost({ ...base(), [LINE]: [draft({ kind: "labour" })] });
    const out = await host.runTool<LineOut>("approveLine", { lineId: "ln_1" });
    expect(out.state).toBe("approved");
  });

  it("a variation's line is approved with its variation, not alone", async () => {
    const { host, row } = behaviourHost({ ...base(), [LINE]: [draft({ kind: "variation" })] });
    await expect(host.runTool("approveLine", { lineId: "ln_1" })).rejects.toThrow(/variation/);
    expect(row(LINE, "ln_1").state).toBe("draft");
  });

  it.each(["approved", "billed", "void"])(
    "a line already %s is not approved again",
    async (state) => {
      const { host, row } = behaviourHost({ ...base(), [LINE]: [draft({ state })] });
      await expect(host.runTool("approveLine", { lineId: "ln_1" })).rejects.toMatchObject({
        code: "conflict",
      });
      expect(row(LINE, "ln_1").state).toBe(state);
    },
  );

  it("voiding an approved line takes it from approved, and says it was voided", async () => {
    const { host, row, updates } = behaviourHost({
      ...base(),
      [LINE]: [draft({ state: "approved", unitPrice: 2.5 })],
    });
    const out = await host.runTool<LineOut>("voidLine", { lineId: "ln_1" });
    expect(out.state).toBe("void");
    expect(row(LINE, "ln_1")).toMatchObject({ voidReason: "voided", unitPrice: 2.5 });
    expect(updates()[0]).toMatchObject({ from: "approved" });
  });

  it("voiding a line already void changes nothing, and keeps why it was voided", async () => {
    const { host, row, updates } = behaviourHost({
      ...base(),
      [LINE]: [draft({ state: "void", voidReason: "replaced" })],
    });
    const out = await host.runTool<LineOut>("voidLine", { lineId: "ln_1" });
    expect(out.state).toBe("void");
    expect(row(LINE, "ln_1").voidReason).toBe("replaced");
    expect(updates()).toHaveLength(0);
  });

  it("what the host refuses of a line on an invoice reaches the caller, and the line stands", async () => {
    const { host, row } = behaviourHost(
      { ...base(), [LINE]: [draft({ state: "approved" })] },
      {
        operations: {
          "record.update": () => {
            throw new ExtensionToolError("conflict", "This line is on invoice INV-TEST-1", {
              rule: "on_invoice",
            });
          },
        },
      },
    );
    await expect(host.runTool("voidLine", { lineId: "ln_1" })).rejects.toThrow(/INV-TEST-1/);
    expect(row(LINE, "ln_1").state).toBe("approved");
  });
});

describe("who may do what", () => {
  const permissionOf = (name: string) => {
    const p = behaviourHost().host.manifest.tools[name]?.permission;
    return p === undefined ? [] : Array.isArray(p) ? p : [p];
  };
  const tools = () => Object.keys(behaviourHost().host.manifest.tools);

  it("a crew account may use only the tools of its own day", () => {
    const crew = tools().filter((name) => permissionOf(name).includes("jobs:crew"));
    expect(crew.sort()).toEqual(
      [
        "addMaterial",
        // Their own time on a job (stage 104 step 10).
        "clockIn",
        "clockOut",
        "markDone",
        "markMissed",
        "markOnSite",
        "markOnTheWay",
        "myJob",
        "myVisits",
        "proposeVariation",
        "startApproval",
        "startSignOff",
        "writeWorkDone",
      ].sort(),
    );
  });

  it("booking, moving, cancelling and crewing a visit need the schedule permission alone", () => {
    for (const name of [
      "bookVisit",
      "bookDays",
      "moveVisit",
      "cancelVisit",
      "assignCrew",
      "removeCrew",
      "visitsToArrange",
    ]) {
      expect(permissionOf(name), name).toEqual(["jobs:schedule"]);
    }
  });

  it("every tool that writes or answers a price needs the prices permission alone", () => {
    for (const name of [
      "addLine",
      "editLine",
      "approveLine",
      "voidLine",
      "unbilled",
      "exportUnbilled",
    ]) {
      expect(permissionOf(name), name).toEqual(["jobs:prices"]);
    }
  });

  it("no tool is left without a permission, and none is open beyond staff", () => {
    const m = behaviourHost().host.manifest;
    for (const [name, tool] of Object.entries(m.tools)) {
      expect(permissionOf(name).length, name).toBeGreaterThan(0);
      expect(tool.audiences ?? ["staff"], name).toEqual(["staff"]);
    }
  });

  it("the crew role reads no lines, prices, rates, orders or variations", () => {
    const crew = behaviourHost().host.manifest.roles?.crew;
    for (const object of ["jobs.line", "jobs.price", "jobs.rate", "jobs.order", "jobs.variation"]) {
      expect(crew?.read, object).not.toContain(object);
      expect(Object.keys(crew?.mine ?? {}), object).not.toContain(object);
    }
    expect(crew?.permissions).not.toContain("jobs:prices");
    expect(crew?.permissions).not.toContain("jobs:schedule");
    expect(crew?.permissions).not.toContain("jobs:manage");
  });
});

describe("what the crew sees", () => {
  const at = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
  const day = () => ({
    [JOB]: [
      {
        id: "job_1",
        title: "Rewire",
        site: "site_1",
        customer: "per_1",
        billing: "fixed",
        fixedPrice: 4800,
        defaultRate: 95,
      },
      { id: "job_2", title: "Someone else's job", site: "site_2", fixedPrice: 900 },
    ],
    [SITE]: [
      { id: "site_1", name: "1 Example St", line1: "1 Example St", hazards: "Asbestos in eaves" },
      { id: "site_2", name: "2 Example St", line1: "2 Example St" },
    ],
    [VISIT]: [
      { id: "vis_mine", job: "job_1", starts: at(2), ends: at(4), state: "booked" },
      { id: "vis_theirs", job: "job_2", starts: at(2), ends: at(4), state: "booked" },
      { id: "vis_off", job: "job_2", starts: at(5), ends: at(6), state: "booked" },
      { id: "vis_far", job: "job_2", starts: at(24 * 20), ends: at(24 * 20 + 2), state: "booked" },
    ],
    [PLACE]: [
      {
        id: "pl_mine",
        visit: "vis_mine",
        staff: "usr_crew",
        state: "booked",
        starts: at(2),
        ends: at(4),
      },
      {
        id: "pl_theirs",
        visit: "vis_theirs",
        staff: "usr_other",
        state: "booked",
        starts: at(2),
        ends: at(4),
      },
      {
        id: "pl_off",
        visit: "vis_off",
        staff: "usr_crew",
        state: "cancelled",
        starts: at(5),
        ends: at(6),
      },
      {
        id: "pl_far",
        visit: "vis_far",
        staff: "usr_crew",
        state: "booked",
        starts: at(24 * 20),
        ends: at(24 * 20 + 2),
      },
    ],
  });
  const contacts = (list: { as: string; label: string; name: string; phone: string }[]) => ({
    operations: { "record.contacts": () => ({ contacts: list }) },
  });
  const customer = { as: "customer", label: "Customer", name: "Sam Sample", phone: "0400 000 001" };
  const tenant = { as: "tenant", label: "Tenant", name: "Tia Tenant", phone: "0400 000 002" };

  it("their day holds only their own places: not a workmate's, not one they were taken off, not one beyond the days asked", async () => {
    const { host } = behaviourHost(day(), contacts([customer]));
    const out = await host.runTool<{
      visits: { id: string; placeId: string }[];
      truncated: boolean;
    }>("myVisits", {}, { caller: CREW });
    expect(out.visits.map((v) => v.id)).toEqual(["vis_mine"]);
    expect(out.visits[0]?.placeId).toBe("pl_mine");
    expect(out.truncated).toBe(false);
    const long = await host.runTool<{ visits: { id: string }[] }>(
      "myVisits",
      { days: 14 },
      { caller: CREW },
    );
    expect(long.visits.map((v) => v.id)).toEqual(["vis_mine"]);
  });

  it("their day says the site's hazards and who lets them in, and no price of the job", async () => {
    const { host } = behaviourHost(day(), contacts([customer]));
    const out = await host.runTool<{ visits: Record<string, unknown>[] }>(
      "myVisits",
      {},
      { caller: CREW },
    );
    expect(out.visits[0]).toMatchObject({
      job: { id: "job_1", title: "Rewire" },
      site: { id: "site_1", hazards: "Asbestos in eaves" },
      client: { as: "customer", name: "Sam Sample", phone: "0400 000 001" },
    });
    const said = JSON.stringify(out);
    for (const secret of ["4800", "fixedPrice", "defaultRate", "billing", "per_1"]) {
      expect(said, secret).not.toContain(secret);
    }
  });

  it("the tenant is who lets them in when the job has one; nobody when the host answers nobody", async () => {
    const withTenant = behaviourHost(day(), contacts([customer, tenant]));
    const a = await withTenant.host.runTool<{ visits: { client: unknown }[] }>(
      "myVisits",
      {},
      { caller: CREW },
    );
    expect(a.visits[0]?.client).toMatchObject({ as: "tenant", name: "Tia Tenant" });
    const withNobody = behaviourHost(day(), contacts([]));
    const b = await withNobody.host.runTool<{ visits: { client: unknown }[] }>(
      "myVisits",
      {},
      { caller: CREW },
    );
    expect(b.visits[0]?.client).toBeNull();
  });

  it("a day of more than 50 visits says it was cut short", async () => {
    const records = day();
    for (let i = 0; i < 55; i += 1) {
      records[VISIT].push({
        id: `vis_${i}`,
        job: "job_1",
        starts: at(3),
        ends: at(4),
        state: "booked",
      });
      records[PLACE].push({
        id: `pl_${i}`,
        visit: `vis_${i}`,
        staff: "usr_crew",
        state: "booked",
        starts: at(3),
        ends: at(4),
      });
    }
    const { host } = behaviourHost(records, contacts([customer]));
    const out = await host.runTool<{ visits: unknown[]; truncated: boolean }>(
      "myVisits",
      {},
      { caller: CREW },
    );
    expect(out.visits).toHaveLength(50);
    expect(out.truncated).toBe(true);
  });

  it("a job as the crew sees it lists the materials by quantity, and none of what is quoted", async () => {
    const { host } = behaviourHost({
      ...day(),
      [LINE]: [
        draft({ id: "ln_m", unitPrice: 2.5, cost: 1.1 }),
        draft({ id: "ln_e", kind: "estimate", description: "Rewire, as quoted", unitPrice: 4800 }),
        draft({ id: "ln_l", kind: "labour", description: "Labour (Standard)", unitPrice: 95 }),
        draft({ id: "ln_x", job: "job_2", description: "Another job's cable", unitPrice: 7 }),
      ],
    });
    const out = await host.runTool<{ materials: { id: string }[] }>(
      "myJob",
      { jobId: "job_1" },
      { caller: CREW },
    );
    expect(out.materials.map((m) => m.id)).toEqual(["ln_m"]);
    const said = JSON.stringify(out);
    for (const secret of [
      "unitPrice",
      "cost",
      "4800",
      "as quoted",
      "Labour (Standard)",
      "Another job",
    ]) {
      expect(said, secret).not.toContain(secret);
    }
  });

  it("a job that does not exist is not found, for the crew as for anyone", async () => {
    const { host } = behaviourHost(day());
    await expect(
      host.runTool("myJob", { jobId: "job_none" }, { caller: CREW }),
    ).rejects.toMatchObject({ code: "not_found" });
  });
});
