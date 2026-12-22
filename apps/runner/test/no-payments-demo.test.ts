// A demo on a host with no payment provider (the owner, 2026-12-15): no Stripe settings and no
// pretend provider. The fixture's small demo has the same paid part as the gym's (core's payments
// step, then subscriptions paid through it). It loads without its paid parts, logs no error, and
// leaves the business as it found it: no payments connection in use, the payments switch off.
import { env } from "@composable-os/db/testing/env";
import {
  type ProductHost,
  productHost,
  provideHarnessRuntime,
} from "@composable-os/products/testing";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { rawSql } from "./database.ts";

const vars = env as unknown as Record<string, unknown>;
for (const name of Object.keys(vars)) {
  if (name.startsWith("STRIPE_") || name.startsWith("PAYMENTS_")) delete vars[name];
}

provideHarnessRuntime(async () => (await import("./products/runtime.ts")).harnessRuntime());

let host: ProductHost;
const errors = vi.spyOn(console, "error");

beforeAll(async () => {
  host = await productHost("fixture", { demo: true });
}, 600_000);

afterAll(() => errors.mockRestore());

describe("a demo with no payment provider", () => {
  it("loads, without its paid parts, and logs no error", async () => {
    expect(host.demo?.state).toBe("loaded");
    expect(errors.mock.calls.map((c: unknown[]) => c.map(String).join(" "))).toEqual([]);
    const subscriptions = await host.admin.call<{ items: unknown[] }>("subscription.list", {});
    expect(subscriptions.items).toEqual([]);
  });

  it("leaves no payments connection in use, and the payments switch off", async () => {
    const live = await rawSql.all<{ status: string }>(
      "SELECT status FROM core_integration_connection WHERE vendor = 'payments' AND status <> 'disconnected'",
    );
    expect(live).toEqual([]);
    const listed = await host.admin.call<{ items: { vendor: string }[] }>("connection.list", {
      scope: "all",
    });
    expect(listed.items.filter((c) => c.vendor === "payments")).toEqual([]);
    const catalogue = await host.admin.call<{ items: { vendor: string; enabled: boolean }[] }>(
      "integration.catalogue",
      {},
    );
    expect(catalogue.items.find((i) => i.vendor === "payments")).toMatchObject({ enabled: false });
    const state = await host.admin.call<{ payments: string }>("demo.status", {});
    expect(state.payments).toBe("none");
  });
});
