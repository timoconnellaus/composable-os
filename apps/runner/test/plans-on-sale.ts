// Plans on sale in the real host with real Postgres, the real payments gatekeeper and its fake
// provider, and the Memberships pack as shipped: what plan-prices.test.ts and leaving.test.ts share.

import {
  type ActingUser,
  type CustomerPrincipal,
  type ExtensionHost,
  type InvocationContext,
  type OutsideInvocationContext,
  paymentsTarget,
  refreshSchemaRegistry,
  runPlanPriceSweep,
  stepPretendSubscription,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { expect } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import Runner from "../src/runner.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { executionContext } from "./execution-context.ts";
import { createAdmin, db, host, newCustomer, run, unique } from "./helpers.ts";
import { waitDelivered } from "./jobs.ts";
import { filesByName, packFiles } from "./pack-files.ts";

const files: Record<string, Record<string, string>> = {
  memberships: packFiles("memberships"),
  offers: packFiles("offers"),
  bookings: filesByName(
    import.meta.glob<string>("../../../packs/memberships/test/fixtures/bookings/*.ts", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  ),
};
const OURS = new Set(Object.keys(files));

let shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => !OURS.has(s.id)),
    { id: "memberships", version: "0.1.0" },
    { id: "offers", version: "0.1.0" },
    { id: "bookings", version: "0.0.1" },
  ],
  commitShipped: (id) =>
    OURS.has(id)
      ? host.commit({
          id,
          files: files[id] as Record<string, string>,
          message: `Shipped ${id}`,
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

export const integrations = integrationRuntime(env);
const runner = new Runner(executionContext(), env as unknown as Env);
export const RETURN = "https://gym.test/account";
export const PLAN = "memberships.plan";
export const DAY = 86_400_000;
export const WAIT = { timeout: 20_000 };

let admin: ActingUser;
/** The host's clock, moved by a test to a day it is about; null: now. */
let moment: string | null = null;
export const setClock = (iso: string | null) => {
  moment = iso;
};
export const clock = () => (moment ? new Date(moment) : new Date());
export const staff = (): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  integrations,
  extensionHost: shippedHost,
  clock,
});
export const outside = (
  principal: OutsideInvocationContext["principal"],
): OutsideInvocationContext => ({
  principal,
  db,
  integrations,
  extensionHost: shippedHost,
  clock,
});
export const guest = outside({ kind: "public" });

export interface PlanShown {
  id: string;
  prices: { id: string; amount: number; next: { amount: number } | null }[];
}
/** A plan saved and put on sale as the plan editor does, and its prices' ids in order. */
export async function savePlan(title: string, prices: Record<string, unknown>[]) {
  return run<{ planId: string; priceIds: string[] }>(
    "x.memberships.savePlan",
    { title: unique(title), status: "on_sale", prices },
    staff(),
  );
}

export async function pay(url: string) {
  const paid = await runner.gatekeeperFetch(
    "payments",
    new Request(url, {
      method: "POST",
      body: new URLSearchParams({ outcome: "pay" }),
      redirect: "manual",
    }),
  );
  expect(paid.status).toBe(303);
}

export const subscription = (id: string) =>
  rawSql.first<Record<string, unknown>>("SELECT * FROM core_subscription WHERE id = ?", id);

export const orders = (id: string) =>
  rawSql.all<{ total: number; period_flag: string | null; period_start: string }>(
    "SELECT total, period_flag, period_start FROM core_order WHERE subscription_id = ? ORDER BY period_start, created_at",
    id,
  );

/** A member who joined `plan` at `price` and paid on the provider's page. */
/** `family`: somebody already on file, who joins their child. */
export async function join(
  label: string,
  plan: string,
  priceId: string,
  family?: { member: CustomerPrincipal; holderPersonId: string },
) {
  const member = family?.member ?? (await newCustomer(staff(), label)).principal;
  const started = await run<{ subscriptionId: string; url: string }>(
    "subscription.start",
    {
      plan: { object: PLAN, id: plan },
      priceId,
      returnUrl: RETURN,
      ...(family ? { holderPersonId: family.holderPersonId } : {}),
    },
    outside(member),
  );
  await pay(started.url);
  await waitDelivered(
    async () => expect(await orders(started.subscriptionId)).toHaveLength(1),
    WAIT,
  );
  return { member, id: started.subscriptionId };
}

/** `count` periods end and the next is charged, with the host's minute step before each. */
export async function renew(id: string, count: number) {
  for (let n = 0; n < count; n += 1) {
    const before = (await orders(id)).length;
    await runPlanPriceSweep(db, { integrations, clock });
    const ref = (await subscription(id))?.provider_ref as string;
    expect(
      await stepPretendSubscription(integrations, await paymentsTarget(db.query), ref, "renew"),
    ).toBe(true);
    await waitDelivered(async () => expect(await orders(id)).toHaveLength(before + 1), WAIT);
  }
}

/** Days from the first period's start to each one's. */
export const daysOf = (all: { period_start: string }[]) =>
  all.map((o) =>
    Math.round((Date.parse(o.period_start) - Date.parse(all[0]?.period_start ?? "")) / DAY),
  );

export const holdings = async (member: CustomerPrincipal) =>
  (
    await run<{ holdings: { kind: string; until: string | null; live: boolean }[] }>(
      "x.memberships.mine",
      {},
      outside(member),
    )
  ).holdings;

/**
 * The business: the packs, the money and the pretend payment provider. Once, before the tests. With
 * `extensionHost`, the packs it ships (Bookings as a gym runs it) in place of the ones above.
 */
export async function openBusiness(
  packs = ["bookings", "memberships", "offers"],
  extensionHost = shippedHost,
) {
  shippedHost = extensionHost;
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of packs) {
    await run("extension.install", { id, shipped: true }, staff());
  }
  await refreshSchemaRegistry(db.query);
  await run(
    "order.settings.update",
    { currency: "AUD", returnOrigins: ["https://gym.test"] },
    staff(),
  );
  await run("integration.setVendor", { vendor: "payments", enabled: true }, staff());
  const payments = await run<{ connection: { id: string } }>(
    "connection.create",
    { vendor: "payments", scope: "org" },
    staff(),
  );
  await run(
    "connection.bindResource",
    { id: payments.connection.id, url: "payments://merchant/fake" },
    staff(),
  );
}

/** One step of the pretend provider's schedule: false when there is nothing left to step. */
export async function step(id: string, what: "renew" | "fail" | "recover" | "pause_ends") {
  return stepPretendSubscription(
    integrations,
    await paymentsTarget(db.query),
    (await subscription(id))?.provider_ref as string,
    what,
  );
}
