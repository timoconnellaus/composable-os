// Counting switched on and off, and what somebody brings back (stage 185, ADR 2451): a new thing for
// sale starts uncounted, so it sells without limit and leaves its ledger at nothing; once counted,
// the last one is sold once however it is bought.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { ActingUser } from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, setPreset, unique } from "./helpers.ts";
import { CURRENCY, outside, PUBLIC, refusal, run } from "./order-fixtures.ts";

const ext = extId("cnt");
const THING = `${ext}.thing`;
const DELIVERY = `${ext}.delivery`;

interface OrderOut {
  id: string;
  total: number;
  lines: { id: string }[];
}

let admin: ActingUser;
let here: { object: string; id: string };

const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, context(admin))).id;
const thing = (values: Record<string, unknown> = {}) =>
  create(THING, { name: unique("Belt"), price: 20, ...values });
const count = (id: string, counted: boolean, onHand?: number) =>
  run<{ counted: boolean; onHand: number | null }>(
    "stock.count",
    { object: THING, id, counted, ...(onHand === undefined ? {} : { onHand }) },
    context(admin),
  );
const stockOf = (id: string) =>
  run<Record<string, unknown>>("stock.get", { object: THING, id }, context(admin));
const start = (id: string, quantity = 1, by: "desk" | "app" = "app") =>
  run<OrderOut>(
    "order.start",
    {
      lines: [{ object: THING, id, quantity }],
      email: `${unique("guest")}@buyers.example`,
      delivery: here,
    },
    by === "desk" ? context(admin) : outside(PUBLIC),
  );
const pay = (order: OrderOut) =>
  run(
    "fixture.verifiedPayment",
    { orderId: order.id, amount: order.total, eventId: unique("evt") },
    context(admin, { actor: "automation" }),
  );
const ledger = async (id: string) =>
  Number(
    (
      await rawSql.first(
        "SELECT coalesce(sum(quantity), 0) AS n FROM core_stock_movement WHERE record_id = ?",
        id,
      )
    )?.n,
  );
const lineOf = async (order: OrderOut) =>
  String(
    (
      await rawSql.first(
        "SELECT id FROM core_order_line WHERE order_id = ? AND object_type = ?",
        order.id,
        THING,
      )
    )?.id,
  );
const giveBack = (order: OrderOut, line: string, quantity = 1) =>
  run<{ returned: number; left: number }>(
    "stock.return",
    { order: order.id, line, quantity },
    context(admin),
  );

beforeAll(async () => {
  admin = await createUser("admin");
  await reconcile(
    manifest(ext, {
      objects: {
        thing: {
          label: "Thing",
          plural: "Things",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            price: { type: "currency", label: "Price", currency: CURRENCY },
            tellAt: { type: "number", label: "Tell us at" },
          },
          sellable: { price: "price", goods: {} },
          stock: { reorderAt: "tellAt", startsOff: true },
          public: { read: ["name", "price"] },
        },
        delivery: {
          label: "Delivery",
          plural: "Deliveries",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            price: { type: "currency", label: "Price", currency: CURRENCY },
            kind: {
              type: "select",
              label: "Kind",
              options: ["post", "collect", "here"].map((value) => ({ value, label: value })),
            },
          },
          sellable: { price: "price", delivery: { kind: "kind" } },
          public: { read: ["name", "price", "kind"] },
        },
      },
    }),
  );
  await run("order.settings.update", { currency: CURRENCY }, context(admin));
  here = {
    object: DELIVERY,
    id: await create(DELIVERY, { name: "Take it now", price: 0, kind: "here" }),
  };
}, 60_000);

beforeEach(async () => {
  await setPreset("balanced");
});

describe("a thing nobody counts", () => {
  it("is in stock with no numbers, sells any number and writes no movement", async () => {
    const id = await thing({ tellAt: 3 });
    const staff = await stockOf(id);
    expect(staff).toMatchObject({ status: "in_stock", counted: false, atReorderLevel: false });
    expect(staff).not.toHaveProperty("available");
    await pay(await start(id, 10));
    expect(await stockOf(id)).toMatchObject({ status: "in_stock", counted: false });
    expect(await ledger(id)).toBe(0);
    const { values } = await run<{ values: Record<string, unknown> }>(
      "record.get",
      { object: THING, id },
      context(admin),
    );
    expect(values.onHand).toBeNull();
    expect(values.available).toBeNull();
  });
});

describe("counting switched on and off", () => {
  it("starts from what is there, sells out, and forgets when it stops", async () => {
    const id = await thing();
    await pay(await start(id, 2));
    expect(await count(id, true, 3)).toMatchObject({ counted: true, onHand: 3 });
    expect(await stockOf(id)).toMatchObject({ counted: true, onHand: 3, available: 3 });
    expect(await ledger(id)).toBe(3);
    await pay(await start(id, 3));
    expect(await stockOf(id)).toMatchObject({ status: "sold_out", onHand: 0 });
    expect((await refusal(start(id))).details).toMatchObject({ rule: "stock" });
    // Pressed twice, it changes nothing.
    expect(await count(id, true, 9)).toMatchObject({ onHand: 0 });

    await count(id, false);
    expect(await stockOf(id)).toMatchObject({ status: "in_stock", counted: false });
    await pay(await start(id));
    expect(await ledger(id)).toBe(0);
    await count(id, true, 1);
    expect(await stockOf(id)).toMatchObject({ onHand: 1 });
    expect(await ledger(id)).toBe(1);
  });

  it("starts at none, and counts what somebody is paying for", async () => {
    const none = await thing();
    await count(none, true);
    expect(await stockOf(none)).toMatchObject({ status: "sold_out", onHand: 0 });

    const id = await thing();
    const order = await start(id, 2);
    expect((await refusal(count(id, true, 1))).details).toMatchObject({ reason: "held", held: 2 });
    await count(id, true, 5);
    await pay(order);
    expect(await stockOf(id)).toMatchObject({ onHand: 3, available: 3 });
    expect(await ledger(id)).toBe(3);
  });

  it("a movement by hand starts it too", async () => {
    const id = await thing();
    await pay(await start(id));
    await run("stock.opening", { object: THING, id, quantity: 4 }, context(admin));
    expect(await stockOf(id)).toMatchObject({ counted: true, onHand: 4 });
  });

  it("sells the last one once, from the desk and the app at the same moment", async () => {
    const id = await thing();
    await count(id, true, 1);
    const tries = await Promise.allSettled([
      start(id, 1, "desk"),
      start(id, 1, "app"),
      start(id, 1, "app"),
    ]);
    expect(tries.filter((t) => t.status === "fulfilled")).toHaveLength(1);
    expect(await stockOf(id)).toMatchObject({ onHand: 1, held: 1, available: 0 });
  });
});

describe("two people counting at once", () => {
  it("keeps what each of them changed", async () => {
    const id = await thing();
    await count(id, true, 10);
    const change = (quantity: number) =>
      run("stock.adjust", { object: THING, id, quantity, reason: "Counted" }, context(admin));
    await Promise.all([change(-3), change(5), change(-1)]);
    expect(await stockOf(id)).toMatchObject({ onHand: 11 });
  });
});

describe("what somebody brings back", () => {
  it("goes back on the shelf, up to what the line sold, and once from two presses", async () => {
    const id = await thing();
    await count(id, true, 3);
    const order = await start(id, 3);
    await pay(order);
    const line = await lineOf(order);
    expect(await giveBack(order, line)).toMatchObject({ returned: 1, left: 2 });
    expect(await stockOf(id)).toMatchObject({ status: "in_stock", onHand: 1 });
    const both = await Promise.allSettled([giveBack(order, line, 2), giveBack(order, line, 2)]);
    expect(both.filter((t) => t.status === "fulfilled")).toHaveLength(1);
    expect(await stockOf(id)).toMatchObject({ onHand: 3 });
    expect((await refusal(giveBack(order, line))).details).toMatchObject({ left: 0 });
    expect(await ledger(id)).toBe(3);
  });

  it("has nothing to add to for a sale nobody counted, and is nobody else's to do", async () => {
    const id = await thing();
    const order = await start(id);
    await pay(order);
    const line = await lineOf(order);
    expect((await refusal(giveBack(order, line))).details).toMatchObject({ reason: "not_counted" });
    const viewer = await createUser("viewer");
    const no = await refusal(run("stock.return", { order: order.id, line }, context(viewer)));
    expect(no.code).toBe("forbidden");
  });
});
