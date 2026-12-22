// Stage 104 step 3, the rules: a job another business ordered carries its work order (their
// number and their spending limit) as a record of its own, which the crew does not read.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import { ordersByJob } from "../client/index.ts";
import extension from "../index.ts";

const ORDER = "jobs.order";
const hostWith = () =>
  createTestHost(extension, {
    records: { "jobs.site": [{ id: "site_1", name: "4 Rose St", line1: "4 Rose St" }] },
  });
const rows = (host: ReturnType<typeof hostWith>, object: string) => [
  ...(host.records.get(object)?.values() ?? []),
];

describe("work orders (stage 104 step 3)", () => {
  it("is one record a job, with money the crew role does not read", () => {
    const host = hostWith();
    expect(host.issues).toEqual([]);
    const order = host.manifest.objects.order;
    expect(order?.unique).toEqual([{ fields: ["job"] }]);
    expect(order?.fields.spendingLimit?.type).toBe("currency");
    expect(order?.fields.job?.required).toBe(true);
    expect(host.manifest.roles.crew?.read).not.toContain(ORDER);
    // The job itself still holds no money: a crew account reads jobs.
    for (const field of Object.values(host.manifest.objects.job?.fields ?? {})) {
      expect(field.type).not.toBe("currency");
    }
  });

  it("enquire makes the job and its work order, once for the same request", async () => {
    const host = hostWith();
    const input = {
      title: "Leaking tap, unit 3",
      organisationId: "org_agency",
      siteId: "site_1",
      order: { number: "WO-20418", spendingLimit: 500, received: "phone" },
      requestId: "req-order-01",
    };
    const out = await host.runTool<{ jobId: string; orderId: string; existing: boolean }>(
      "enquire",
      input,
    );
    expect(out.existing).toBe(false);
    expect(rows(host, ORDER)).toEqual([
      expect.objectContaining({
        id: out.orderId,
        job: out.jobId,
        number: "WO-20418",
        spendingLimit: 500,
        received: "phone",
      }),
    ]);
    const again = await host.runTool<{ jobId: string; orderId: string; existing: boolean }>(
      "enquire",
      input,
    );
    expect(again).toMatchObject({ jobId: out.jobId, orderId: out.orderId, existing: true });
    expect(rows(host, ORDER)).toHaveLength(1);
    const listed = rows(host, ORDER).map(({ id, ...values }) => ({ id: String(id), values }));
    expect(ordersByJob(listed).get(out.jobId)).toMatchObject({
      number: "WO-20418",
      spendingLimit: 500,
    });
  });

  it("a customer's own job has no work order, and an order names who sent it", async () => {
    const host = hostWith();
    const out = await host.runTool<{ orderId: string | null }>("enquire", {
      title: "Blocked drain",
      siteId: "site_1",
    });
    expect(out.orderId).toBeNull();
    await expect(
      host.runTool("enquire", { title: "No sender", siteId: "site_1", order: { number: "1" } }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    expect(rows(host, ORDER)).toHaveLength(0);
  });
});
