// COS-21: a whole-day sale window and balance-due date start and end with that day in the
// business's time zone (General settings), not UTC. The box office fixture with its sale window as
// dates (no time), bought at fixed clocks; the receipt's "Still to pay … by" line.
import type { ExtensionManifest } from "@composable-os/sdk";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type ActingUser, loadOrderRow, memoryEventSink } from "../src/index.ts";
import { confirmationMessage } from "../src/orders/events.ts";
import { type OrderRow, windowMoment } from "../src/orders/orders.ts";
import { extId, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, setPreset, unique } from "./helpers.ts";
import { CURRENCY, outside, PUBLIC, refusal, run } from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";
import { boxOfficeManifest } from "./sellable-fixtures.ts";

const BOX = extId("wday");
const EVENT = `${BOX}.event`;
const TICKET_TYPE = `${BOX}.tickettype`;

let events: ReturnType<typeof memoryEventSink>;
const payments = paymentsDouble(
  () => events,
  () => db,
);
let admin: ActingUser;

/** The box office, with its sale window's ends as dates rather than datetimes. */
function datedBoxOffice(id: string): ExtensionManifest {
  const m = boxOfficeManifest(id) as ExtensionManifest & {
    objects: Record<string, { fields: Record<string, { type: string }> }>;
  };
  const fields = m.objects.tickettype?.fields;
  if (!fields?.onSaleFrom || !fields.onSaleUntil) throw new Error("fixture changed");
  fields.onSaleFrom.type = "date";
  fields.onSaleUntil.type = "date";
  return m;
}

async function setZone(timezone: string | null) {
  if (timezone === null) {
    await db.query.deleteFrom("core_settings").where("key", "=", "org_timezone").execute();
  } else {
    await run("settings.update", { timezone }, context(admin));
  }
}

async function ticketType(values: Record<string, unknown>) {
  const ctx = context(admin);
  const event = (
    await run<{ id: string }>(
      "record.create",
      { object: EVENT, values: { name: unique("Camp"), places: 100 } },
      ctx,
    )
  ).id;
  return (
    await run<{ id: string }>(
      "record.create",
      {
        object: TICKET_TYPE,
        values: { name: unique("Ticket"), price: 1000, places: 20, event, ...values },
      },
      ctx,
    )
  ).id;
}

function buy(id: string, at: string, pay: "full" | "deposit" = "full") {
  return run<{ id: string; state: string }>(
    "order.start",
    {
      lines: [{ object: TICKET_TYPE, id }],
      email: `${unique("guest")}@buyers.example`,
      pay,
    },
    outside(PUBLIC, { events, integrations: payments.runtime, clock: () => new Date(at) }),
  );
}

beforeAll(async () => {
  admin = await createUser("admin");
  await reconcile(datedBoxOffice(BOX));
  await run(
    "order.settings.update",
    { currency: CURRENCY, returnOrigins: ["https://shop.example.com"], minPartPayment: 1000 },
    context(admin),
  );
  await payments.connect(admin.id);
});

beforeEach(async () => {
  events = memoryEventSink();
  await setPreset("balanced");
});

describe("a whole-day sale window is the business's day", () => {
  it("Sydney, until 2026-12-10: 23:30 local on the 10th buys, midnight is refused (ex. 1, 5)", async () => {
    await setZone("Australia/Sydney");
    const id = await ticketType({ onSaleUntil: "2026-12-10" });
    expect((await buy(id, "2026-12-10T12:30:00Z")).state).toBe("pending");
    const refused = await refusal(buy(id, "2026-12-10T13:00:00Z"));
    expect(refused.message).toBe("This is no longer on sale");
    expect(refused.details).toMatchObject({
      rule: "sale_window",
      from: null,
      until: "2026-12-10T12:59:59.999Z",
    });
  });

  it("Sydney, from 2026-12-10: 23:59 local on the 9th is refused, midnight buys (ex. 2)", async () => {
    await setZone("Australia/Sydney");
    const id = await ticketType({ onSaleFrom: "2026-12-10" });
    const refused = await refusal(buy(id, "2026-12-09T12:59:00Z"));
    expect(refused.message).toBe("This is not on sale yet");
    expect(refused.details).toMatchObject({
      rule: "sale_window",
      from: "2026-12-09T13:00:00.000Z",
    });
    expect((await buy(id, "2026-12-09T13:00:00Z")).state).toBe("pending");
  });

  it("Los Angeles, until 2026-12-10: 23:30 local on the 10th buys, midnight is refused (ex. 3)", async () => {
    await setZone("America/Los_Angeles");
    const id = await ticketType({ onSaleUntil: "2026-12-10" });
    expect((await buy(id, "2026-12-11T07:30:00Z")).state).toBe("pending");
    const refused = await refusal(buy(id, "2026-12-11T08:00:00Z"));
    expect(refused.details).toMatchObject({
      rule: "sale_window",
      until: "2026-12-11T07:59:59.999Z",
    });
  });

  it("a business in UTC, or with no zone set, keeps the UTC day (ex. 4)", async () => {
    for (const zone of ["UTC", null]) {
      await setZone(zone);
      const id = await ticketType({ onSaleFrom: "2026-12-10", onSaleUntil: "2026-12-10" });
      expect((await refusal(buy(id, "2026-12-09T23:59:59Z"))).details).toMatchObject({
        rule: "sale_window",
        from: "2026-12-10T00:00:00.000Z",
        until: "2026-12-10T23:59:59.999Z",
      });
      expect((await buy(id, "2026-12-10T00:00:00Z")).state).toBe("pending");
      expect((await buy(id, "2026-12-10T23:59:59Z")).state).toBe("pending");
      expect((await refusal(buy(id, "2026-12-11T00:00:00Z"))).details).toMatchObject({
        rule: "sale_window",
      });
    }
  });

  it("follows a later change to the business's zone: nothing is stored (ex. 10)", async () => {
    await setZone("UTC");
    const id = await ticketType({ onSaleUntil: "2026-12-10" });
    expect((await buy(id, "2026-12-10T20:00:00Z")).state).toBe("pending");
    await setZone("Australia/Sydney");
    expect((await refusal(buy(id, "2026-12-10T20:00:00Z"))).details).toMatchObject({
      rule: "sale_window",
      until: "2026-12-10T12:59:59.999Z",
    });
  });
});

describe("windowMoment", () => {
  it("a day across a change of clocks starts and ends with the business's day (ex. 6)", () => {
    expect(windowMoment("2027-04-04", "end", "Australia/Sydney")).toBe("2027-04-04T13:59:59.999Z");
    expect(windowMoment("2026-10-04", "start", "Australia/Sydney")).toBe(
      "2026-10-03T14:00:00.000Z",
    );
  });

  it("a value with a time is used as it is (ex. 7)", () => {
    for (const end of ["start", "end"] as const) {
      expect(windowMoment("2026-12-10T05:00:00.000Z", end, "Australia/Sydney")).toBe(
        "2026-12-10T05:00:00.000Z",
      );
    }
  });
});

describe("a deposit's balance falls due at the end of the business's day", () => {
  it("Sydney, balance due 2026-12-10: the order stores 2026-12-10T12:59:59.999Z (ex. 8)", async () => {
    await setZone("Australia/Sydney");
    const id = await ticketType({ depositAmount: 200, balanceDue: "2026-12-10" });
    const order = await buy(id, "2026-12-01T00:00:00Z", "deposit");
    expect((await loadOrderRow(db.query, order.id)).balance_due_at).toBe(
      "2026-12-10T12:59:59.999Z",
    );
  });

  it("an order already stored keeps its balance_due_at (ex. 9)", async () => {
    await setZone("UTC");
    const id = await ticketType({ depositAmount: 200, balanceDue: "2026-12-10" });
    const order = await buy(id, "2026-12-01T00:00:00Z", "deposit");
    await setZone("Australia/Sydney");
    expect((await loadOrderRow(db.query, order.id)).balance_due_at).toBe(
      "2026-12-10T23:59:59.999Z",
    );
  });
});

describe("the receipt's due date", () => {
  it("shows the date in the business's zone (ex. 11)", () => {
    const row = {
      id: "ord_x",
      state: "part_paid",
      currency: "AUD",
      total: 100000,
      paid: 20000,
      tax_amount: 0,
      balance_due_at: "2026-12-11T07:59:59.999Z",
    } as OrderRow;
    const text = confirmationMessage(row, "t", null, "America/Los_Angeles").text;
    expect(text).toMatch(/Still to pay: .+ by 2026-12-10$/m);
  });
});
