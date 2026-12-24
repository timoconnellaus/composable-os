// Enquiries as a business meets them: the same call taken twice, an order from an agency, a job
// with no site, and who may take one. Beside jobs.test.ts and orders.test.ts, which cover the
// plain path.
import { ExtensionToolError } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import { behaviourHost, CREW, JOB, OFFICE, ORDER, SITE } from "./behaviour-host.ts";

interface Enquired {
  jobId: string;
  orderId: string | null;
  siteId: string | null;
  stageId: string | null;
  existing: boolean;
  open: { object: string; id: string };
}

describe("taking an enquiry", () => {
  it("a job at a site the business already knows makes no second site", async () => {
    const { host, row, rows } = behaviourHost({
      [SITE]: [{ id: "site_1", name: "1 Example St", line1: "1 Example St" }],
    });
    const out = await host.runTool<Enquired>("enquire", {
      title: "Fix the hot water",
      customerId: "per_1",
      siteId: "site_1",
    });
    expect(rows(SITE)).toHaveLength(1);
    expect(out.siteId).toBe("site_1");
    expect(row(JOB, out.jobId)).toMatchObject({ site: "site_1", customer: "per_1" });
    expect(out.open).toEqual({ object: JOB, id: out.jobId });
  });

  it("a plain project has no site, and goes on the pipeline named", async () => {
    const { host, row, rows } = behaviourHost();
    const out = await host.runTool<Enquired>("enquire", {
      title: "Fit out the new van",
      pipelineId: "pipe_projects",
    });
    expect(out.siteId).toBeNull();
    expect(out.orderId).toBeNull();
    expect(rows(SITE)).toHaveLength(0);
    const job = row(JOB, out.jobId);
    expect(job.pipeline).toBe("pipe_projects");
    expect(job).not.toHaveProperty("site");
    expect(job).not.toHaveProperty("customer");
  });

  it("a new site is known by its street address unless the office names it", async () => {
    const { host, row } = behaviourHost();
    const plain = await host.runTool<Enquired>("enquire", {
      title: "Leaking tap",
      site: { line1: "  4 Example Rd ", suburb: "", hazards: "Dog in the yard" },
    });
    const plainSite = row(SITE, plain.siteId as string);
    expect(plainSite).toMatchObject({
      name: "4 Example Rd",
      line1: "4 Example Rd",
      hazards: "Dog in the yard",
    });
    // A blank answer is no answer: nothing is written for it.
    expect(plainSite).not.toHaveProperty("suburb");
    // A site with no customer named belongs to nobody yet.
    expect(plainSite).not.toHaveProperty("customer");
    const named = await host.runTool<Enquired>("enquire", {
      title: "Switchboard",
      site: { name: "The corner shop", line1: "9 Example Rd" },
    });
    expect(row(SITE, named.siteId as string)).toMatchObject({
      name: "The corner shop",
      line1: "9 Example Rd",
    });
  });

  it("keeps how the job is charged and what was asked", async () => {
    const { host, row } = behaviourHost();
    const out = await host.runTool<Enquired>("enquire", {
      title: "Paint the fence",
      billing: "time_and_materials",
      description: "Both sides, two coats",
    });
    expect(row(JOB, out.jobId)).toMatchObject({
      billing: "time_and_materials",
      description: "Both sides, two coats",
    });
  });

  it("refuses a title of spaces, and writes nothing", async () => {
    const { host, rows } = behaviourHost();
    await expect(host.runTool("enquire", { title: "   " })).rejects.toThrow();
    expect(rows(JOB)).toHaveLength(0);
  });
});

describe("the same enquiry sent twice", () => {
  const input = {
    title: "Rewire the kitchen",
    customerId: "per_1",
    site: { line1: "2 Example St" },
    requestId: "req-00000001",
  };

  it("makes one job and one site, however often the same person sends it", async () => {
    const { host, rows } = behaviourHost();
    const first = await host.runTool<Enquired>("enquire", input, { caller: OFFICE });
    const second = await host.runTool<Enquired>("enquire", input, { caller: OFFICE });
    const third = await host.runTool<Enquired>("enquire", input, { caller: OFFICE });
    expect(first.existing).toBe(false);
    expect([second.existing, third.existing]).toEqual([true, true]);
    expect([second.jobId, third.jobId]).toEqual([first.jobId, first.jobId]);
    expect(second.siteId).toBe(first.siteId);
    expect(rows(JOB)).toHaveLength(1);
    expect(rows(SITE)).toHaveLength(1);
  });

  it("another person using the same request id takes their own enquiry", async () => {
    const { host, rows } = behaviourHost();
    const mine = await host.runTool<Enquired>("enquire", input, { caller: OFFICE });
    const theirs = await host.runTool<Enquired>("enquire", input, { caller: CREW });
    expect(theirs.existing).toBe(false);
    expect(theirs.jobId).not.toBe(mine.jobId);
    expect(rows(JOB)).toHaveLength(2);
  });

  it("with no request id, each call is a new job", async () => {
    const { host, rows } = behaviourHost();
    const { requestId: _, ...bare } = input;
    await host.runTool("enquire", bare);
    await host.runTool("enquire", bare);
    expect(rows(JOB)).toHaveLength(2);
  });

  it("when the same request lands at once, the one that lost answers the other's job", async () => {
    // The host refuses the second job of one key as a conflict; the first list finds nothing
    // because the other call had not written yet.
    let lists = 0;
    const made = {
      object: JOB,
      id: "job_other",
      title: "Rewire the kitchen",
      values: { title: "Rewire the kitchen", site: "site_other", stage: "stg_new" },
    };
    const racing = behaviourHost(
      {},
      {
        operations: {
          "record.list": (list) => {
            if (list.object !== JOB) return { items: [], nextCursor: null };
            lists += 1;
            return { items: lists === 1 ? [] : [made], nextCursor: null };
          },
          "record.create": (create) => {
            if (create.object === JOB) {
              throw new ExtensionToolError("conflict", "requestKey is taken", { rule: "unique" });
            }
            return { object: SITE, id: "site_other", title: null, values: {} };
          },
        },
      },
    );
    const out = await racing.host.runTool<Enquired>("enquire", input);
    expect(out).toMatchObject({
      jobId: "job_other",
      existing: true,
      siteId: "site_other",
      stageId: "stg_new",
    });
    expect(racing.rows(JOB)).toHaveLength(0);
  });
});

describe("work ordered by another business", () => {
  const ordered = {
    title: "Replace the stove element",
    organisationId: "org_agency",
    site: { line1: "7 Example Ave" },
    order: { number: "WO-1001", spendingLimit: 350, received: "email" },
    requestId: "req-order-01",
  };

  it("refuses an order with no business named, before anything is written", async () => {
    const { host, rows } = behaviourHost();
    const { organisationId: _, ...nobody } = ordered;
    await expect(host.runTool("enquire", nobody)).rejects.toMatchObject({
      code: "invalid_input",
    });
    expect(rows(JOB)).toHaveLength(0);
    expect(rows(SITE)).toHaveLength(0);
    expect(rows(ORDER)).toHaveLength(0);
  });

  it("keeps the order's number, limit and how it came, on the job it is for", async () => {
    const { host, row } = behaviourHost();
    const out = await host.runTool<Enquired>("enquire", ordered);
    expect(row(JOB, out.jobId).organisation).toBe("org_agency");
    expect(row(ORDER, out.orderId as string)).toMatchObject({
      job: out.jobId,
      number: "WO-1001",
      spendingLimit: 350,
      received: "email",
    });
  });

  it("an order with a limit of nothing keeps the nothing: it is not the same as no limit", async () => {
    const { host, row } = behaviourHost();
    const out = await host.runTool<Enquired>("enquire", {
      ...ordered,
      order: { spendingLimit: 0 },
    });
    const order = row(ORDER, out.orderId as string);
    expect(order.spendingLimit).toBe(0);
    expect(order).not.toHaveProperty("number");
  });

  it("a retry after the job was made, but before its order, still gives it one order", async () => {
    // The first call made the job and then lost its connection: no order yet.
    const { host, rows } = behaviourHost({
      [JOB]: [
        {
          id: "job_half",
          title: ordered.title,
          organisation: "org_agency",
          requestKey: "enquire:usr_admin:req-order-01",
        },
      ],
    });
    const out = await host.runTool<Enquired>("enquire", ordered);
    expect(out).toMatchObject({ jobId: "job_half", existing: true });
    expect(rows(ORDER)).toHaveLength(1);
    expect(rows(ORDER)[0]).toMatchObject({ id: out.orderId, job: "job_half", number: "WO-1001" });
    const again = await host.runTool<Enquired>("enquire", ordered);
    expect(again.orderId).toBe(out.orderId);
    expect(rows(ORDER)).toHaveLength(1);
    // No second site for a job that was already made.
    expect(rows(SITE)).toHaveLength(0);
  });

  it("refuses a spending limit below nothing", async () => {
    const { host, rows } = behaviourHost();
    await expect(
      host.runTool("enquire", { ...ordered, order: { spendingLimit: -1 } }),
    ).rejects.toThrow();
    expect(rows(JOB)).toHaveLength(0);
  });
});

describe("who may take an enquiry", () => {
  it.each([
    ["a customer", { kind: "customer" as const }],
    ["someone not signed in", { kind: "public" as const }],
    ["a device", { kind: "device" as const, deviceId: "dev_1", name: "Front desk" }],
  ])("%s is refused, and nothing is written", async (_who, caller) => {
    const { host, rows } = behaviourHost();
    await expect(
      host.runTool("enquire", { title: "Fix my tap", site: { line1: "3 Example St" } }, { caller }),
    ).rejects.toMatchObject({ code: "forbidden" });
    expect(rows(JOB)).toHaveLength(0);
    expect(rows(SITE)).toHaveLength(0);
  });
});
