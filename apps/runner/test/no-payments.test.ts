// A gym with no payment provider at all (the owner, 2026-12-15): no Stripe keys on the host or the
// connections process, no pretend provider, and no payments connection. The gym product installs
// and sets up; the owner, the front desk and a coach run the timetable, passes, the shop's items,
// events, rosters and the Payments slice's lists; a member books on a pass the desk gave. What
// takes money online refuses as not on sale, with the rule a buyer's screen already words,
// and nothing logs an error or leaves a payments connection behind. The minute's orders and
// payouts steps are quiet.
import { env } from "@composable-os/db/testing/env";
import {
  type Customer,
  type ProductHost,
  productHost,
  provideHarnessRuntime,
} from "@composable-os/products/testing";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { minuteTick } from "../src/runner.ts";
import { rawSql } from "./database.ts";

// No provider: the suite's pretend payments are off for this file, and no Stripe setting is here.
const vars = env as unknown as Record<string, unknown>;
for (const name of Object.keys(vars)) {
  if (name.startsWith("STRIPE_") || name.startsWith("PAYMENTS_")) delete vars[name];
}

provideHarnessRuntime(async () => (await import("./products/runtime.ts")).harnessRuntime());

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const ZONE = "Australia/Sydney";
const SITE = "https://gym.test";
const RETURN = `${SITE}/thanks`;

interface Rec {
  id: string;
  title: string;
  values: Record<string, unknown>;
}

let gym: ProductHost;
let member: Customer;
let errors: ReturnType<typeof vi.spyOn>;

beforeAll(async () => {
  gym = await productHost("gym");
  member = await gym.customer("member");
}, 600_000);

beforeEach(() => {
  errors = vi.spyOn(console, "error");
});

afterEach(() => {
  // Nothing here is an error for the host's logs: the gym simply takes no money online.
  expect(errors.mock.calls.map((c: unknown[]) => c.map(String).join(" "))).toEqual([]);
  errors.mockRestore();
});

async function paymentsConnections(): Promise<number> {
  const row = await rawSql.first<{ n: number }>(
    "SELECT COUNT(*)::int AS n FROM core_integration_connection WHERE vendor = 'payments'",
  );
  return row?.n ?? 0;
}

describe("a gym with no payment provider", () => {
  let passTypeId: string;
  let planId: string;
  let classId: string;
  let startsAt: Date;

  it("installs the gym product and runs its setup, with no Stripe setting and no payments connection", async () => {
    expect(Object.keys(vars).filter((n) => /STRIPE|PAYMENTS_FAKE/.test(n))).toEqual([]);
    expect(gym.setup.run.every((r) => r.outcome === "applied")).toBe(true);
    expect(gym.setup.again.every((r) => r.outcome === "unchanged")).toBe(true);
    expect(await gym.setupId("knowledge:section:safety")).toBeTruthy();
    expect(await paymentsConnections()).toBe(0);
    // The integrations list still names payments, for the day the gym connects an account.
    const catalogue = await gym.admin.call<{ items: { vendor: string; enabled: boolean }[] }>(
      "integration.catalogue",
      {},
    );
    expect(catalogue.items.find((i) => i.vendor === "payments")).toMatchObject({ enabled: false });
  });

  it("lets the owner set up the timetable, a pass, a plan, the shop and an event", async () => {
    const { admin } = gym;
    const type = await admin.call<Rec>("record.create", {
      object: "bookings.classtype",
      values: { name: "Strength" },
    });
    startsAt = new Date(Date.now() + 5 * MINUTE);
    classId = (
      await admin.call<Rec>("record.create", {
        object: "bookings.class",
        values: {
          classType: type.id,
          startsAt: startsAt.toISOString(),
          endsAt: new Date(startsAt.getTime() + HOUR).toISOString(),
          timezone: ZONE,
          places: 12,
        },
      })
    ).id;
    passTypeId = (
      await admin.call<Rec>("record.create", {
        object: "memberships.passtype",
        values: { title: "Ten classes", price: 180, uses: 10, validDays: 90, status: "on_sale" },
      })
    ).id;
    planId = (
      await admin.call<Rec>("record.create", {
        object: "memberships.plan",
        values: { title: "Unlimited", status: "on_sale" },
      })
    ).id;
    await admin.call("record.create", {
      object: "memberships.price",
      values: { plan: planId, amount: 60, unit: "month", count: 1 },
    });
    const item = await admin.call<Rec>("record.create", {
      object: "shop.item",
      values: { name: "Chalk", whereSold: "both", category: "Equipment" },
    });
    await admin.call("record.publish", { object: "shop.item", id: item.id });
    const variant = await admin.call<Rec>("record.create", {
      object: "shop.variant",
      values: { item: item.id, name: "Chalk, single", price: 8, reorderAt: 1 },
    });
    await admin.call("stock.opening", { object: "shop.variant", id: variant.id, quantity: 20 });
    const event = await admin.call<Rec>("record.create", {
      object: "ticketing.event",
      values: { name: "Handstand workshop", places: 20 },
    });
    await admin.call("record.update", {
      object: "ticketing.event",
      id: event.id,
      values: { status: "on_sale" },
    });
    await admin.call("record.create", {
      object: "ticketing.tickettype",
      values: { event: event.id, name: "Entry", price: 45 },
    });
  });

  it("refuses a pass bought online before the gym set a currency, as not on sale", async () => {
    const refused = await member.refused("x.memberships.buy", { passTypeId });
    expect(refused).toMatchObject({
      code: "extension_error",
      details: { code: "conflict", details: { rule: "not_for_sale", reason: "no_currency" } },
    });
    // The order settings a sale online would need: set, so only the provider is missing.
    await gym.admin.call("order.settings.update", { currency: "AUD", returnOrigins: [SITE] });
  });

  it("lets the desk give a pass, the member book on it, and the coach mark them in", async () => {
    const passId = (
      await gym.staff.call<{ passId: string }>("x.memberships.givePass", {
        personId: member.personId,
        passTypeId,
        reason: "Paid cash at the desk",
      })
    ).passId;
    const booked = await member.call<{ result: string; bookingId: string; holderId: string }>(
      "x.bookings.book",
      { classId },
    );
    expect(booked).toMatchObject({ result: "booked", holderId: passId });
    const coach = gym.roles.staffmember;
    if (!coach) throw new Error("the gym has a coach role");
    const at = { at: startsAt };
    const roster = await coach.call<{ bookings: { id: string }[] }>(
      "x.bookings.roster",
      { classId },
      at,
    );
    expect(roster.bookings.map((b) => b.id)).toEqual([booked.bookingId]);
    expect(
      await coach.call<{ result: string }>(
        "x.bookings.markAttended",
        { bookingId: booked.bookingId },
        at,
      ),
    ).toMatchObject({ result: "attended" });
  });

  it("opens the owner's Today, members, and the Payments slice's lists, empty of money", async () => {
    const { admin } = gym;
    await admin.call("today.get", {});
    const people = await admin.call<{ items: unknown[] }>("person.list", {});
    expect(people.items.length).toBeGreaterThan(0);
    expect(await admin.call<{ items: unknown[] }>("order.list", {})).toMatchObject({ items: [] });
    expect(await admin.call<{ items: unknown[] }>("subscription.list", {})).toMatchObject({
      items: [],
    });
    const holdings = await admin.call<{ holdings: unknown[] }>("x.memberships.holdings", {
      personId: member.personId,
    });
    expect(holdings.holdings).toHaveLength(1);
  });

  it("refuses a pass bought online as not on sale, with no error logged", async () => {
    const order = await member.call<{ id: string }>("x.memberships.buy", { passTypeId });
    const refused = await member.refused("order.checkout", { id: order.id, returnUrl: RETURN });
    expect(refused).toMatchObject({
      code: "conflict",
      details: { rule: "not_for_sale", reason: "payments_not_connected" },
    });
    expect(refused.message).not.toMatch(/internal/i);
  });

  it("refuses a membership started online as not on sale", async () => {
    const refused = await member.refused("subscription.start", {
      plan: { object: "memberships.plan", id: planId },
      returnUrl: RETURN,
    });
    expect(refused).toMatchObject({
      code: "conflict",
      details: { rule: "not_for_sale", reason: "payments_not_connected" },
    });
  });

  it("runs the minute's orders and payouts quietly, and connects no payments", async () => {
    const tick = (await minuteTick(env as unknown as Env, new Date())) as Record<string, unknown>;
    expect(tick.orders).not.toBeNull();
    // No payouts to read: nothing is due, and no provider is asked.
    expect(tick.payouts).toBeNull();
    expect(await paymentsConnections()).toBe(0);
  });
});
