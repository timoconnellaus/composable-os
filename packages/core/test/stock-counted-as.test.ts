// A thing sold counted as one of Stock's parts (stage 78 step 15, ADR 1930): one number for a
// shop's variant and the part it is, whichever of the two moves it.
import type { ExtensionManifest } from "@composable-os/sdk";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ActingUser,
  applyPlan,
  createInvoker,
  movementStatements,
  planDropHidden,
  readStockLevels,
  refreshSchemaRegistry,
} from "../src/index.ts";
import { meterDatabase, rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, setPreset, unique } from "./helpers.ts";
import { CURRENCY, orderRegistry, outside, PUBLIC, refusal, run } from "./order-fixtures.ts";

const shop = extId("shp");
const store = extId("sto");
const VARIANT = `${shop}.variant`;
const PART = `${store}.part`;
const PLACE = `${store}.place`;

interface OrderOut {
  id: string;
  total: number;
}
interface Stock {
  onHand: number;
  held: number;
  available: number;
  status: string;
  places?: { place: string; onHand: number }[];
  countedAs?: { object: string; id: string; soldFrom: string };
  recent?: { kind: string; quantity: number; place: string }[];
}

let admin: ActingUser;
let member: ActingUser;
let here: { object: string; id: string };
let shelf: string;
let warehouse: string;
let van: string;

const name = { type: "text" as const, label: "Name", required: true };
const price = { type: "currency" as const, label: "Price", currency: CURRENCY };

const shopManifest = manifest(shop, {
  objects: {
    variant: {
      label: "Variant",
      plural: "Variants",
      titleField: "name",
      fields: { name, price, reorderLevel: { type: "number", label: "Reorder level" } },
      sellable: { price: "price", goods: {} },
      stock: { reorderAt: "reorderLevel", show: "exact" },
      public: { read: ["name", "price"] },
    },
    delivery: {
      label: "Delivery",
      plural: "Deliveries",
      titleField: "name",
      fields: {
        name,
        price,
        kind: { type: "select", label: "Kind", options: [{ value: "here", label: "Now" }] },
      },
      sellable: { price: "price", delivery: { kind: "kind" } },
      public: { read: ["name", "price", "kind"] },
    },
  },
});

const storeManifest = (id: string): ExtensionManifest =>
  manifest(id, {
    objects: {
      part: {
        label: "Part",
        plural: "Parts",
        titleField: "name",
        fields: { name, minimum: { type: "number", label: "Minimum" } },
        stock: { places: `${id}.place`, placesAt: "location", reorderAt: "minimum" },
      },
      place: {
        label: "Place",
        plural: "Places",
        titleField: "name",
        fields: { name, location: { type: "relation", label: "Location", to: "location" } },
      },
    },
  });

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
  await reconcile(shopManifest);
  await reconcile(storeManifest(store));
  await run("order.settings.update", { currency: CURRENCY }, context(admin));
  here = {
    object: `${shop}.delivery`,
    id: await create(`${shop}.delivery`, { name: "Take it now", price: 0, kind: "here" }),
  };
  shelf = await create(PLACE, { name: "Shop shelf" });
  warehouse = await create(PLACE, { name: "Warehouse" });
  van = await create(PLACE, { name: "Van" });
});

beforeEach(async () => {
  await setPreset("balanced");
});

const create = async (object: string, values: Record<string, unknown>) =>
  (await run<{ id: string }>("record.create", { object, values }, context(admin))).id;

const stockOf = (object: string, id: string, ctx: Parameters<typeof run>[2] = context(member)) =>
  run<Stock>("stock.get", { object, id }, ctx);

const movements = async (object: string, id: string) =>
  (
    await run<{ items: { kind: string; quantity: number; place: string }[] }>(
      "stock.movements",
      { object, id },
      context(member),
    )
  ).items.map((m) => ({ kind: m.kind, quantity: m.quantity, place: m.place }));

/** What the ledger adds up to: on hand always is, for a record that is counted for itself. */
const ledgerSum = async (object: string, id: string) =>
  Number(
    (
      await rawSql.first<{ n: unknown }>(
        "SELECT coalesce(sum(quantity), 0) AS n FROM core_stock_movement WHERE object_type = ? AND record_id = ?",
        object,
        id,
      )
    )?.n,
  );

const start = (...lines: { id: string; quantity?: number }[]) => startAt(undefined, ...lines);

const startAt = (location: string | undefined, ...lines: { id: string; quantity?: number }[]) =>
  run<OrderOut>(
    "order.start",
    {
      lines: lines.map((l) => ({ object: VARIANT, ...l })),
      email: `${unique("guest")}@buyers.example`,
      delivery: here,
      ...(location ? { location } : {}),
    },
    location ? context(admin) : outside(PUBLIC),
  );

const pay = (order: OrderOut) =>
  run(
    "fixture.verifiedPayment",
    { orderId: order.id, amount: order.total, eventId: unique("evt") },
    context(admin, { actor: "automation" }),
  );

const variant = async (quantity = 0, values: Record<string, unknown> = {}) => {
  const id = await create(VARIANT, { name: unique("Tap"), price: 60, ...values });
  if (quantity) {
    await run("stock.opening", { object: VARIANT, id, quantity }, context(admin));
  }
  return id;
};

const part = async (at: Record<string, number> = {}, values: Record<string, unknown> = {}) => {
  const id = await create(PART, { name: unique("Tap part"), ...values });
  for (const [place, quantity] of Object.entries(at)) {
    await run("stock.opening", { object: PART, id, place, quantity }, context(admin));
  }
  return id;
};

const countAs = (id: string, partId: string | null, place?: string, user = admin) =>
  run<{ countedAs: Stock["countedAs"] | null; moved: number }>(
    "stock.countAs",
    {
      object: VARIANT,
      id,
      as: partId ? { object: PART, id: partId } : null,
      ...(place ? { place } : {}),
    },
    context(user),
  );

const levels = async (id: string) =>
  Object.fromEntries((await readStockLevels(db.query, PART, id)).map((l) => [l.place, l.onHand]));

describe("counting a thing sold as a part", () => {
  it("moves what it has to the part's place, and both then say one number", async () => {
    const v = await variant(3);
    const p = await part({ [warehouse]: 10, [van]: 2 });
    expect(await countAs(v, p, shelf)).toMatchObject({
      countedAs: { object: PART, id: p, soldFrom: shelf },
      moved: 3,
    });
    expect(await levels(p)).toEqual({ [shelf]: 3, [warehouse]: 10, [van]: 2 });
    const numbers = { onHand: 15, held: 0, available: 15 };
    expect(await stockOf(PART, p)).toMatchObject(numbers);
    const sold = await stockOf(VARIANT, v);
    expect(sold).toMatchObject({
      ...numbers,
      countedAs: { object: PART, id: p, soldFrom: shelf },
    });
    expect(sold.places).toHaveLength(3);
    // The variant's own ledger ends at nothing; the part's adds up to what there is.
    expect(await movements(VARIANT, v)).toEqual([
      { kind: "moved_out", quantity: -3, place: "default" },
      { kind: "opening", quantity: 3, place: "default" },
    ]);
    expect(await ledgerSum(PART, p)).toBe(15);
    // The record itself, a list of it, and what a buyer is told.
    const row = await run<{ values: Record<string, unknown> }>(
      "record.get",
      { object: VARIANT, id: v },
      context(member),
    );
    expect(row.values).toMatchObject({ onHand: 15, held: 0, available: 15 });
    expect(await stockOf(VARIANT, v, outside(PUBLIC))).toEqual({
      object: VARIANT,
      id: v,
      status: "in_stock",
      available: 15,
    });
  });

  it("a sale comes off its own place first, then off the place that holds most", async () => {
    const v = await variant(2);
    const p = await part({ [warehouse]: 5, [van]: 3 });
    await countAs(v, p, shelf);
    const order = await start({ id: v, quantity: 8 });
    expect(await stockOf(PART, p)).toMatchObject({ onHand: 10, held: 8, available: 2 });
    expect(await stockOf(VARIANT, v)).toMatchObject({ onHand: 10, held: 8, available: 2 });
    await pay(order);
    expect(await levels(p)).toEqual({ [van]: 2 });
    expect(await stockOf(PART, p)).toMatchObject({ onHand: 2, held: 0, available: 2 });
    expect((await movements(PART, p)).filter((m) => m.kind === "sold")).toEqual(
      expect.arrayContaining([
        { kind: "sold", quantity: -2, place: shelf },
        { kind: "sold", quantity: -5, place: warehouse },
        { kind: "sold", quantity: -1, place: van },
      ]),
    );
    const ids = await rawSql.all<{ id: string }>(
      "SELECT id FROM core_stock_movement WHERE record_id = ? AND kind = 'sold'",
      p,
    );
    for (const { id } of ids) expect(id).toMatch(/^stm_[0-9A-HJKMNP-TV-Z]{26}$/);
    expect(await ledgerSum(PART, p)).toBe(2);
    expect(await ledgerSum(VARIANT, v)).toBe(0);
  });

  it("a sale at a location comes off that location's own place, which says what it has", async () => {
    const locations = await run<{ items: { id: string }[] }>("location.list", {}, context(admin));
    const main = locations.items[0]?.id as string;
    const annexe = (
      await run<{ id: string }>("location.create", { name: unique("Annexe") }, context(admin))
    ).id;
    const mainDesk = await create(PLACE, { name: unique("Main desk"), location: main });
    const annexeDesk = await create(PLACE, { name: unique("Annexe desk"), location: annexe });
    const v = await variant();
    const p = await part({ [mainDesk]: 4, [annexeDesk]: 1, [van]: 9 });
    await countAs(v, p, mainDesk);
    const at = (location: string) =>
      run<Stock>("stock.get", { object: VARIANT, id: v, location }, context(member));
    expect(await at(main)).toMatchObject({ available: 4, onHand: 14 });
    await pay(await startAt(annexe, { id: v }));
    expect(await levels(p)).toEqual({ [mainDesk]: 4, [van]: 9 });
    expect(await at(annexe)).toMatchObject({ status: "sold_out", available: 0 });
    // Sold there all the same, it comes off the place its sales come off first.
    await pay(await startAt(annexe, { id: v }));
    expect(await levels(p)).toEqual({ [mainDesk]: 3, [van]: 9 });
    await pay(await start({ id: v }));
    expect(await levels(p)).toEqual({ [mainDesk]: 2, [van]: 9 });
    expect(await ledgerSum(PART, p)).toBe(11);
    // Somebody whose home is the annexe buys at the main desk: the bottle leaves the main desk.
    await run(
      "stock.adjust",
      { object: PART, id: p, place: annexeDesk, quantity: 2, reason: "Count" },
      context(admin),
    );
    const person = await run<{ id: string }>("person.create", { givenName: "Ann" }, context(admin));
    const sold = await run<OrderOut & { personId: string }>(
      "order.start",
      {
        lines: [{ object: VARIANT, id: v }],
        personId: person.id,
        location: annexe,
        soldAt: main,
        delivery: here,
      },
      context(member),
    );
    expect(sold.personId).toBe(person.id);
    await pay(sold);
    expect(await levels(p)).toEqual({ [mainDesk]: 1, [annexeDesk]: 2, [van]: 9 });
    expect(
      (
        await refusal(
          startAt(annexe, { id: v }).then(() =>
            run(
              "order.start",
              {
                lines: [{ object: VARIANT, id: v }],
                personId: person.id,
                soldAt: "loc_none",
                delivery: here,
              },
              context(member),
            ),
          ),
        )
      ).code,
    ).toBe("invalid_input");
  });

  it("starts counting a thing at each location, with a place made where there is none", async () => {
    const [first, second] = await Promise.all(
      ["Old hall", "New hall"].map(
        async (label) =>
          (await run<{ id: string }>("location.create", { name: unique(label) }, context(admin)))
            .id,
      ),
    );
    const v = await variant(7);
    const count = (at: { location: string; onHand: number }[]) =>
      run<{ onHand: number }>(
        "stock.count",
        { object: VARIANT, id: v, counted: true, at },
        context(admin),
      );
    const at = [
      { location: first as string, onHand: 2 },
      { location: second as string, onHand: 0 },
    ];
    expect(await count(at)).toMatchObject({ counted: true, onHand: 2 });
    const stock = await stockOf(VARIANT, v);
    expect(stock).toMatchObject({ onHand: 2, available: 2 });
    expect(await ledgerSum(VARIANT, v)).toBe(0);
    expect(await ledgerSum(PART, stock.countedAs?.id as string)).toBe(2);
    expect((await refusal(count(at))).details).toMatchObject({ reason: "tied" });
    // What each location has is corrected there, on the thing it is counted as.
    const here = (location: string) =>
      run<{ here?: unknown }>(
        "stock.get",
        { object: VARIANT, id: v, location },
        context(admin),
      ).then((s) => s.here);
    expect(await here(second as string)).toMatchObject({
      object: PART,
      id: stock.countedAs?.id,
      place: expect.any(String),
      onHand: 0,
    });
    // One opened since has no place yet: it joins with its first count.
    const third = (
      await run<{ id: string }>("location.create", { name: unique("Third") }, context(admin))
    ).id;
    expect(await here(third)).toBeUndefined();
    expect(await count([{ location: third, onHand: 3 }])).toMatchObject({ onHand: 5 });
    expect(await here(third)).toMatchObject({ onHand: 3 });
    // Stopped, it is nobody's to count again.
    await run("stock.count", { object: VARIANT, id: v, counted: false }, context(admin));
    expect(await stockOf(VARIANT, v)).toMatchObject({ status: "in_stock", counted: false });
  });

  it("two things counted as one part share it, in one order and between two", async () => {
    const [a, b] = [await variant(), await variant()];
    const p = await part({ [shelf]: 3, [warehouse]: 2 });
    await countAs(a, p, shelf);
    await countAs(b, p, shelf);
    await pay(await start({ id: a, quantity: 2 }, { id: b, quantity: 2 }));
    expect(await levels(p)).toEqual({ [warehouse]: 1 });
    expect(await refusal(start({ id: a }, { id: b }))).toMatchObject({
      details: { rule: "stock" },
    });
    const settled = await Promise.allSettled([start({ id: a }), start({ id: b })]);
    expect(settled.filter((s) => s.status === "fulfilled")).toHaveLength(1);
    expect(await stockOf(PART, p)).toMatchObject({ onHand: 1, held: 1, available: 0 });
  });

  it("orders paid at the same moment each take what is there", async () => {
    const [a, b] = [await variant(), await variant()];
    const p = await part({ [shelf]: 4, [warehouse]: 4 });
    await countAs(a, p, shelf);
    await countAs(b, p, shelf);
    const orders = await Promise.all([a, b, a, b].map((id) => start({ id, quantity: 2 })));
    await Promise.all(orders.map(pay));
    expect(await levels(p)).toEqual({});
    expect(await stockOf(PART, p)).toMatchObject({ onHand: 0, held: 0 });
    expect(await ledgerSum(PART, p)).toBe(0);
  });

  it("an order beside things counted for themselves writes each on its own ledger", async () => {
    const [tied, own] = [await variant(1), await variant(4)];
    const p = await part({ [warehouse]: 1 });
    await countAs(tied, p, shelf);
    await pay(await start({ id: tied, quantity: 2 }, { id: own, quantity: 3 }));
    expect(await stockOf(PART, p)).toMatchObject({ onHand: 0 });
    expect(await stockOf(VARIANT, own)).toMatchObject({ onHand: 1 });
    expect((await movements(VARIANT, own))[0]).toEqual({
      kind: "sold",
      quantity: -3,
      place: "default",
    });
  });

  it("holds go back to the part, and a part used elsewhere is gone from the shop", async () => {
    const v = await variant();
    const p = await part({ [van]: 3 });
    await countAs(v, p, shelf);
    const order = await start({ id: v, quantity: 2 });
    // The van cannot use what a buyer holds.
    expect(
      await refusal(
        run(
          "stock.adjust",
          { object: PART, id: p, place: van, quantity: -2, reason: "Fitted" },
          context(admin),
        ),
      ),
    ).toMatchObject({ details: { rule: "stock", held: 2 } });
    await run("fixture.moveOrderAs", { id: order.id, to: "expired", by: "host" }, context(admin));
    await run(
      "stock.adjust",
      { object: PART, id: p, place: van, quantity: -2, reason: "Fitted" },
      context(admin),
    );
    expect(await stockOf(VARIANT, v)).toMatchObject({ onHand: 1, held: 0, available: 1 });
    // Honoured late, there is only one left.
    await pay(order);
    expect(await refusal(run("order.honourLate", { id: order.id }, context(admin)))).toMatchObject({
      details: { rule: "stock" },
    });
  });

  it("a quote says what the part has", async () => {
    const v = await variant();
    const p = await part({ [van]: 1 });
    await countAs(v, p, van);
    const quote = await run<{ problems: { rule: string }[]; lines: { availability: unknown }[] }>(
      "order.quote",
      { lines: [{ object: VARIANT, id: v, quantity: 2 }], delivery: here },
      context(member),
    );
    expect(quote.lines[0]?.availability).toMatchObject({ onHand: 1, available: 1 });
    expect(quote.problems.map((x) => x.rule)).toContain("not_enough");
  });
});

describe("two things counted as one part", () => {
  it("each line of an order comes off its own place first, then what is left of the others", async () => {
    const p = await part({ [shelf]: 5, [van]: 3 });
    const [a, b] = [await variant(), await variant()];
    await countAs(a, p, shelf);
    await countAs(b, p, van);
    await pay(await start({ id: a, quantity: 2 }, { id: b, quantity: 2 }));
    expect(await levels(p)).toEqual({ [shelf]: 3, [van]: 1 });
    // 3 and 1 left: the van's line needs one of the shelf's, once the shelf's own line has had its.
    await pay(await start({ id: a, quantity: 2 }, { id: b, quantity: 2 }));
    expect(await levels(p)).toEqual({});
    expect(await stockOf(PART, p)).toMatchObject({ onHand: 0, held: 0 });
    expect(await ledgerSum(PART, p)).toBe(0);
  });

  it("a quote adds up what the lines ask of the one number", async () => {
    const p = await part({ [shelf]: 3 });
    const [a, b] = [await variant(), await variant()];
    await countAs(a, p, shelf);
    await countAs(b, p, shelf);
    const quote = (quantity: number) =>
      run<{ ready: boolean; problems: { rule: string; message: string; line?: number }[] }>(
        "order.quote",
        {
          lines: [a, b].map((id) => ({ object: VARIANT, id, quantity })),
          delivery: here,
        },
        outside(PUBLIC),
      );
    expect(await quote(1)).toMatchObject({ ready: true, problems: [] });
    const short = await quote(2);
    expect(short.ready).toBe(false);
    expect(short.problems).toHaveLength(1);
    expect(short.problems[0]).toMatchObject({ rule: "not_enough" });
    expect(short.problems[0]?.message).toMatch(/^Only 3 left between Tap.* and Tap/);
  });
});

describe("what is refused", () => {
  it("opening stock and corrections on it, by the operation and by the database", async () => {
    const v = await variant();
    const p = await part({ [shelf]: 1 });
    await countAs(v, p, shelf);
    for (const call of [
      () => run("stock.opening", { object: VARIANT, id: v, quantity: 2 }, context(admin)),
      () =>
        run("stock.adjust", { object: VARIANT, id: v, quantity: 2, reason: "x" }, context(admin)),
    ]) {
      expect(await refusal(call())).toMatchObject({
        message: "This variant is counted as a part: change the stock there",
        details: { rule: "stock", reason: "counted_as" },
      });
    }
    const straight = movementStatements(
      {
        object: VARIANT,
        record: v,
        quantity: 1,
        kind: "received",
        source: { type: "test", id: "t" },
        by: null,
      },
      new Date().toISOString(),
    );
    await expect(db.batch(straight.statements)).rejects.toThrow(/sold_from_uncounted/);
    // Nor may the part's counter go from under it.
    await expect(
      rawSql.run("DELETE FROM core_capacity WHERE object_type = ? AND record_id = ?", PART, p),
    ).rejects.toThrow(/sold_from_tied/);
  });

  it("a tie to another part, while an order holds some, or of the wrong kind of thing", async () => {
    const v = await variant(2);
    const [p, other] = [await part(), await part()];
    const order = await start({ id: v });
    expect(await refusal(countAs(v, p, shelf))).toMatchObject({
      code: "conflict",
      details: { reason: "held", held: 1 },
    });
    await run("fixture.moveOrderAs", { id: order.id, to: "cancelled", by: "host" }, context(admin));
    await countAs(v, p, shelf);
    expect(await refusal(countAs(v, other, shelf))).toMatchObject({
      code: "conflict",
      details: { reason: "counted_as" },
    });
    const held = await start({ id: v });
    expect(await refusal(countAs(v, null))).toMatchObject({ details: { reason: "held" } });
    await run("fixture.moveOrderAs", { id: held.id, to: "cancelled", by: "host" }, context(admin));

    const as = (object: string, id: string, to: { object: string; id: string }, place = shelf) =>
      run("stock.countAs", { object, id, as: to, place }, context(admin));
    const spare = await variant();
    // A part is kept at places itself; a variant is no part; a place is no stock; no such place.
    expect(await refusal(as(PART, p, { object: PART, id: other }))).toMatchObject({
      details: { field: "object" },
    });
    expect(await refusal(as(VARIANT, spare, { object: VARIANT, id: v }))).toMatchObject({
      details: { field: "as" },
    });
    expect(await refusal(as(VARIANT, spare, { object: PART, id: p }, p))).toMatchObject({
      code: "not_found",
    });
    expect(await refusal(countAs(spare, p))).toMatchObject({ details: { field: "place" } });
  });

  it("anyone without stock:adjust, and an AI's call waits for a person", async () => {
    const v = await variant();
    const p = await part();
    expect(await refusal(countAs(v, p, shelf, member))).toMatchObject({
      code: "forbidden",
    });
    const waits = await refusal(
      run(
        "stock.countAs",
        { object: VARIANT, id: v, as: { object: PART, id: p }, place: shelf },
        context(admin, { actor: "assistant" }),
      ),
    );
    expect(waits).toMatchObject({ code: "pending_approval" });
  });

  it("a tie to a part that goes to the Trash at the same moment", async () => {
    for (let i = 0; i < 6; i++) {
      const [v, p] = [await variant(), await part()];
      const [tie, bin] = await Promise.allSettled([
        countAs(v, p, shelf),
        run("record.delete", { object: PART, id: p }, context(admin)),
      ]);
      expect([tie.status, bin.status].sort()).toEqual(["fulfilled", "rejected"]);
      expect(Boolean((await stockOf(VARIANT, v)).countedAs)).toBe(tie.status === "fulfilled");
    }
  });

  it("a pack that stops keeping a tied part in places", async () => {
    const id = extId("flat");
    await reconcile(storeManifest(id));
    const place = await create(`${id}.place`, { name: "Store" });
    const p = await create(`${id}.part`, { name: "Flat" });
    const v = await variant();
    await run(
      "stock.countAs",
      { object: VARIANT, id: v, as: { object: `${id}.part`, id: p }, place },
      context(admin),
    );
    const next = storeManifest(id);
    const flat = { ...next, version: "1.1.0", objects: { ...next.objects } };
    flat.objects.part = { ...flat.objects.part, stock: { reorderAt: "minimum" } } as never;
    await expect(reconcile(flat)).rejects.toThrow(/stock counted with another record's/);
    await countAs(v, null);
    await reconcile(flat);
  });

  it("stock that moves while it is being tied: nothing is changed", async () => {
    const v = await variant(1);
    const p = await part();
    // A buyer and the tie at once: whichever is first, no unit is lost or sold twice.
    const [tie, order] = await Promise.allSettled([countAs(v, p, shelf), start({ id: v })]);
    if (order.status === "fulfilled") await pay(order.value);
    const now = await stockOf(VARIANT, v);
    expect(now.held).toBe(0);
    expect(now.onHand).toBe(order.status === "fulfilled" ? 0 : 1);
    expect(Boolean(now.countedAs)).toBe(tie.status === "fulfilled");
    expect((await ledgerSum(VARIANT, v)) + (await ledgerSum(PART, p))).toBe(now.onHand);
  });
});

describe("changing and ending it", () => {
  it("the place its sales come off first can change; the same call twice changes nothing", async () => {
    const v = await variant();
    const p = await part({ [van]: 2, [warehouse]: 5 });
    await countAs(v, p, shelf);
    expect(await countAs(v, p, shelf)).toMatchObject({ moved: 0 });
    expect(await countAs(v, p, van)).toMatchObject({ countedAs: { soldFrom: van }, moved: 0 });
    await pay(await start({ id: v }));
    expect(await levels(p)).toEqual({ [van]: 1, [warehouse]: 5 });
  });

  it("counted by itself again it starts at none, and what was there stays with the part", async () => {
    const v = await variant(4);
    const p = await part();
    await countAs(v, p, shelf);
    await pay(await start({ id: v }));
    expect(await countAs(v, null)).toEqual({
      object: VARIANT,
      id: v,
      countedAs: null,
      moved: 0,
    });
    expect(await stockOf(PART, p)).toMatchObject({ onHand: 3 });
    const now = await stockOf(VARIANT, v);
    expect(now).toMatchObject({ onHand: 0, available: 0, status: "sold_out" });
    expect(now.countedAs).toBeUndefined();
    await run(
      "stock.adjust",
      { object: VARIANT, id: v, quantity: 2, reason: "Counted" },
      context(admin),
    );
    await pay(await start({ id: v }));
    expect(await stockOf(VARIANT, v)).toMatchObject({ onHand: 1 });
    expect(await ledgerSum(VARIANT, v)).toBe(1);
    expect(await stockOf(PART, p)).toMatchObject({ onHand: 3 });
    // And again, with the units it then has.
    expect(await countAs(v, p, shelf)).toMatchObject({ moved: 1 });
    expect(await stockOf(VARIANT, v)).toMatchObject({ onHand: 4 });
  });

  it("a part stays out of the Trash until nothing is counted as it, even something in the Trash", async () => {
    const v = await variant();
    const p = await part({ [shelf]: 1 });
    await countAs(v, p, shelf);
    const bin = (object: string, id: string) =>
      run("record.delete", { object, id }, context(admin));
    expect(await refusal(bin(PART, p))).toMatchObject({
      message: "1 variant is counted as this part: stop that first",
      details: { reason: "counted_as" },
    });
    await bin(VARIANT, v);
    expect(await refusal(bin(PART, p))).toMatchObject({ details: { reason: "counted_as" } });
    await countAs(v, null);
    await bin(PART, p);
  });

  it("when the parts are dropped for good, it counts for itself, and a sale held goes through", async () => {
    const id = extId("gone");
    await reconcile(storeManifest(id));
    const place = await create(`${id}.place`, { name: "Store" });
    const p = await create(`${id}.part`, { name: "Going" });
    await run("stock.opening", { object: `${id}.part`, id: p, place, quantity: 5 }, context(admin));
    const v = await variant();
    await run(
      "stock.countAs",
      { object: VARIANT, id: v, as: { object: `${id}.part`, id: p }, place },
      context(admin),
    );
    const order = await start({ id: v, quantity: 2 });
    await reconcile(manifest(id, { version: "1.1.0" }));
    // Hidden, its numbers still stand, and staff are not shown what they cannot open.
    const hidden = await stockOf(VARIANT, v);
    expect(hidden).toMatchObject({ onHand: 5, held: 2, available: 3 });
    expect(hidden.countedAs).toBeUndefined();
    const drop = await planDropHidden(db.query, id, {
      now: new Date().toISOString(),
      minAgeDays: 0,
    });
    await applyPlan((statements) => db.batch(statements), drop);
    await refreshSchemaRegistry(db.query);
    expect(await stockOf(VARIANT, v)).toMatchObject({ onHand: 2, held: 2, available: 0 });
    // What it keeps for the order is on its own ledger, so the two agree whatever the order does.
    expect(await ledgerSum(VARIANT, v)).toBe(2);
    await pay(order);
    expect(await stockOf(VARIANT, v)).toMatchObject({ onHand: 0, held: 0 });
    expect(await ledgerSum(VARIANT, v)).toBe(0);
  });

  it("when what is sold is hidden it can still be counted for itself, and dropped it lets go of the part", async () => {
    const id = extId("sold");
    const sold = `${id}.variant`;
    const next = { ...shopManifest, id };
    await reconcile(next);
    const p = await part({ [shelf]: 5 });
    const make = async () => {
      const v = await create(sold, { name: "Tap", price: 60 });
      await run(
        "stock.countAs",
        { object: sold, id: v, as: { object: PART, id: p }, place: shelf },
        context(admin),
      );
      return v;
    };
    const [v, idle] = [await make(), await make()];
    await run(
      "order.start",
      {
        lines: [{ object: sold, id: v, quantity: 2 }],
        email: `${unique("guest")}@buyers.example`,
        delivery: here,
      },
      outside(PUBLIC),
    );
    await reconcile(manifest(id, { version: "1.1.0" }));
    expect(
      await run("stock.countAs", { object: sold, id: idle, as: null }, context(admin)),
    ).toMatchObject({ countedAs: null });
    expect(await stockOf(PART, p)).toMatchObject({ onHand: 5, held: 2, available: 3 });
    const drop = await planDropHidden(db.query, id, {
      now: new Date().toISOString(),
      minAgeDays: 0,
    });
    await applyPlan((statements) => db.batch(statements), drop);
    await refreshSchemaRegistry(db.query);
    expect(await stockOf(PART, p)).toMatchObject({ onHand: 5, held: 0, available: 5 });
    await run("record.delete", { object: PART, id: p }, context(admin));
  });
});

describe("an order whose shop is hidden by the time it is paid", () => {
  it("still takes its units off the part, and a refund puts none back", async () => {
    const id = extId("hid");
    const sold = `${id}.variant`;
    await reconcile({ ...shopManifest, id });
    const p = await part({ [shelf]: 1, [warehouse]: 4 });
    const v = await create(sold, { name: "Tap", price: 60 });
    await run(
      "stock.countAs",
      { object: sold, id: v, as: { object: PART, id: p }, place: shelf },
      context(admin),
    );
    const order = await run<OrderOut>(
      "order.start",
      {
        lines: [{ object: sold, id: v, quantity: 2 }],
        email: `${unique("guest")}@buyers.example`,
        delivery: here,
      },
      outside(PUBLIC),
    );
    await reconcile(manifest(id, { version: "1.1.0" }));
    await pay(order);
    const left = { onHand: 3, held: 0, available: 3 };
    expect(await stockOf(PART, p)).toMatchObject(left);
    expect(await ledgerSum(PART, p)).toBe(3);
    expect(await levels(p)).toEqual({ [warehouse]: 3 });
    await run("fixture.moveOrderAs", { id: order.id, to: "refunded", by: "host" }, context(admin));
    expect(await stockOf(PART, p)).toMatchObject(left);
    expect(await ledgerSum(PART, p)).toBe(3);
  });
});

describe("low stock", () => {
  const told = async (object: string, id: string) =>
    Number(
      (
        await rawSql.first<{ n: unknown }>(
          "SELECT count(*) AS n FROM core_notifications WHERE user_id = ? AND dedupe_key LIKE 'stock_low:%' AND link LIKE '%\"object\":\"' || ? || '\",\"id\":\"' || ? || '\"%'",
          admin.id,
          object,
          id,
        )
      )?.n,
    );

  it("a thing sold is low when the part is, whatever took it there, and the part by a sale", async () => {
    const v = await variant(0, { reorderLevel: 4 });
    const p = await part({ [shelf]: 6 }, { minimum: 2 });
    await countAs(v, p, shelf);
    expect(await told(VARIANT, v)).toBe(0);
    await run(
      "stock.adjust",
      { object: PART, id: p, place: shelf, quantity: -2, reason: "Fitted" },
      context(admin),
    );
    expect(await told(VARIANT, v)).toBe(1);
    expect(await told(PART, p)).toBe(0);
    expect(await stockOf(VARIANT, v)).toMatchObject({ onHand: 4, atReorderLevel: true });
    await pay(await start({ id: v, quantity: 2 }));
    expect(await told(PART, p)).toBe(1);
    expect(await told(VARIANT, v)).toBe(1);
  });
});

describe("what it costs", () => {
  const meter = meterDatabase();
  const { invokeByName } = createInvoker(orderRegistry);

  async function paidCost(lines: number): Promise<number> {
    const ids: { id: string; quantity: number }[] = [];
    for (let i = 0; i < lines; i++) {
      const v = await variant();
      await countAs(v, await part({ [shelf]: 1, [van]: 1 }), shelf);
      ids.push({ id: v, quantity: 2 });
    }
    const order = await start(...ids);
    meter.reset();
    await invokeByName(
      "fixture.verifiedPayment",
      { orderId: order.id, amount: order.total, eventId: unique("evt") },
      context(admin, { actor: "automation", db: meter.db }),
    );
    for (const { id } of ids) expect((await stockOf(VARIANT, id)).onHand).toBe(0);
    return meter.statements;
  }

  it("paying for things counted as parts is the same for 1 line as for 20", async () => {
    expect(await paidCost(20)).toBe(await paidCost(1));
  });
});
