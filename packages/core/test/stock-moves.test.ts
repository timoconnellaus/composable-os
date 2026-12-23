// Stage 37 step 2: stockMoves and low-stock notices (ADR 0681). A receipt entering `received` adds
// its quantity with its unit cost, a quick stock-in made received adds too, a write-off removes,
// a count applied sets each of its lines' variants to the number counted with `counted`
// movements of the difference (judged at the commit, refused below what unpaid orders hold with
// the numbers), all in the batch of the move; what moved stock cannot change afterwards; the
// declaration's checks and the runtime refusal; the staff who keep stock told once per crossing
// of the reorder level, whatever the write (a sale, a receipt, a count, a write-off); and a
// count's apply costing the same statements for 2 lines as for the limit. Acceptance criteria
// 12 (receipts), 13, 14, 16 (the ledger, by step 1's triggers), 19 (stockMoves) and 20 (a count).
import {
  defineExtension,
  defineTool,
  type ExtensionManifest,
  toManifest,
  validateManifest,
  z,
} from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type ActingUser,
  checkManifest,
  createInvoker,
  LOW_STATEMENTS,
  STOCK_MOVES_MAX_LINES,
  STOCK_MOVES_STATEMENTS,
  stockMoveStatements,
} from "../src/index.ts";
import { meterDatabase, rawSql } from "./database.ts";
import { extId, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";
import { CURRENCY, orderRegistry, outside, PUBLIC, refusal, run } from "./order-fixtures.ts";
import { racingDatabase } from "./racing-database.ts";

const ext = extId("smv");
const VARIANT = `${ext}.variant`;
const RECEIPT = `${ext}.receipt`;
const WRITEOFF = `${ext}.writeoff`;
const COUNT = `${ext}.count`;
const LINE = `${ext}.countline`;
const KEEP = `${ext}:stock`;

const select = (...values: string[]) => ({
  type: "select" as const,
  label: "State",
  options: values.map((value) => ({ value, label: value })),
});

function shop(id: string): ExtensionManifest {
  return toManifest(
    defineExtension({
      id,
      version: "1.0.0",
      contractVersion: 1,
      permissions: { modules: ["ops"] },
      roles: {
        stockroom: {
          label: "Stockroom",
          description: "Fixture: receives and counts stock.",
          permissions: [`${id}:stock`],
          read: [`${id}.variant`],
        },
        door: {
          label: "Door",
          description: "Fixture: holds the stock permission and reads no variant.",
          permissions: [`${id}:stock`],
          read: [],
        },
      },
      tools: {
        receive: defineTool({
          description: "Fixture: receives a delivery (a person approves anyone else's call).",
          input: z.object({}),
          output: z.object({}),
          permission: `${id}:stock`,
          personApproves: true,
          handler: () => ({}),
        }),
        writeOff: defineTool({
          description: "Fixture: writes stock off, a person's own act.",
          input: z.object({}),
          output: z.object({}),
          permission: `${id}:stock`,
          humanOnly: true,
          handler: () => ({}),
        }),
        applyCount: defineTool({
          description: "Fixture: applies a count (a person approves anyone else's call).",
          input: z.object({}),
          output: z.object({}),
          permission: `${id}:stock`,
          personApproves: true,
          handler: () => ({}),
        }),
      },
      objects: {
        variant: {
          label: "Variant",
          plural: "Variants",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            price: { type: "currency", label: "Price", currency: CURRENCY },
            reorderLevel: { type: "number", label: "Reorder level" },
            reorderQty: { type: "number", label: "Reorder quantity" },
          },
          sellable: { price: "price", goods: {} },
          stock: { reorderAt: "reorderLevel", reorderQty: "reorderQty", notify: `${id}:stock` },
          public: { read: ["name", "price"] },
        },
        delivery: {
          label: "Delivery",
          plural: "Deliveries",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name", required: true },
            price: { type: "currency", label: "Price", currency: CURRENCY },
            kind: select("post", "collect", "here"),
          },
          // An order with goods needs a delivery (ADR 0682): these tests take them now.
          sellable: { price: "price", delivery: { kind: "kind" } },
          public: { read: ["name", "price", "kind"] },
        },
        receipt: {
          label: "Receipt",
          plural: "Receipts",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name" },
            variant: { type: "relation", label: "Variant", to: `${id}.variant` },
            quantity: { type: "number", label: "Quantity" },
            unitCost: { type: "number", label: "Unit cost" },
            note: { type: "text", label: "Note" },
            state: select("draft", "received", "cancelled"),
          },
          states: {
            field: "state",
            initial: "draft",
            moves: [
              { from: "draft", to: "received", by: ["host"], tools: ["receive"] },
              { from: "draft", to: "cancelled", by: ["staff"], final: true },
            ],
          },
          stockMoves: {
            move: "add",
            on: "variant",
            quantity: "quantity",
            when: "received",
            unitCost: "unitCost",
            note: "note",
          },
        },
        writeoff: {
          label: "Write-off",
          plural: "Write-offs",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name" },
            variant: { type: "relation", label: "Variant", to: `${id}.variant` },
            quantity: { type: "number", label: "Quantity" },
            state: select("draft", "done"),
          },
          states: {
            field: "state",
            initial: "draft",
            moves: [{ from: "draft", to: "done", by: ["host"], tools: ["writeOff"] }],
          },
          stockMoves: { move: "remove", on: "variant", quantity: "quantity", when: "done" },
        },
        count: {
          label: "Count",
          plural: "Counts",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name" },
            state: select("draft", "applied"),
          },
          states: {
            field: "state",
            initial: "draft",
            moves: [{ from: "draft", to: "applied", by: ["host"], tools: ["applyCount"] }],
          },
        },
        countline: {
          label: "Count line",
          plural: "Count lines",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name" },
            count: { type: "relation", label: "Count", to: `${id}.count` },
            variant: { type: "relation", label: "Variant", to: `${id}.variant` },
            counted: { type: "number", label: "Counted" },
          },
          stockMoves: {
            move: "set",
            on: "variant",
            quantity: "counted",
            when: "applied",
            through: "count",
          },
        },
        // Stock kept in several places (stage 105 step 1): a part nobody sells, the places that
        // hold it, and a stocktake of one place with a line for each part counted.
        place: {
          label: "Place",
          plural: "Places",
          titleField: "name",
          fields: { name: { type: "text", label: "Name", required: true } },
        },
        part: {
          label: "Part",
          plural: "Parts",
          titleField: "name",
          fields: { name: { type: "text", label: "Name", required: true } },
          stock: { places: `${id}.place` },
        },
        stocktake: {
          label: "Stocktake",
          plural: "Stocktakes",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name" },
            place: { type: "relation", label: "Place", to: `${id}.place` },
            state: select("counting", "finished"),
          },
          states: {
            field: "state",
            initial: "counting",
            moves: [{ from: "counting", to: "finished", by: ["host"], tools: ["applyCount"] }],
          },
        },
        partcount: {
          label: "Part count",
          plural: "Part counts",
          titleField: "name",
          fields: {
            name: { type: "text", label: "Name" },
            stocktake: { type: "relation", label: "Stocktake", to: `${id}.stocktake` },
            part: { type: "relation", label: "Part", to: `${id}.part` },
            counted: { type: "number", label: "Counted" },
          },
          stockMoves: {
            move: "set",
            on: "part",
            quantity: "counted",
            when: "finished",
            through: "stocktake",
            place: "place",
          },
        },
      },
    }),
  );
}

interface Movement {
  quantity: number;
  kind: string;
  place: string;
  sourceType: string;
  sourceId: string;
  by: string | null;
  note: string | null;
  unitCost: number | null;
}

let admin: ActingUser;
let member: ActingUser;
let viewer: ActingUser;
let granted: ActingUser;
let stockroom: ActingUser;
let gone: ActingUser;
let door: ActingUser;
/** "Take it now", for the goods orders here (ADR 0682). */
let here: { object: string; id: string };

beforeAll(async () => {
  admin = await createUser("admin");
  member = await createUser("member");
  viewer = await createUser("viewer");
  granted = await createUser("viewer");
  stockroom = await createUser("viewer");
  gone = await createUser("member");
  door = await createUser("viewer");
  const m = shop(ext);
  await reconcile(m);
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    ext,
    JSON.stringify(m),
    admin.id,
    now,
    now,
  );
  await rawSql.run(
    "UPDATE core_user SET granted_permissions = ? WHERE id = ?",
    JSON.stringify([KEEP]),
    granted.id,
  );
  await rawSql.run(
    "UPDATE core_user SET pack_role = ? WHERE id = ?",
    `${ext}.stockroom`,
    stockroom.id,
  );
  await rawSql.run("UPDATE core_user SET pack_role = ? WHERE id = ?", `${ext}.door`, door.id);
  await rawSql.run("UPDATE core_user SET deactivated_at = ? WHERE id = ?", now, gone.id);
  await run("order.settings.update", { currency: CURRENCY }, context(admin));
  here = {
    object: `${ext}.delivery`,
    id: await create(`${ext}.delivery`, { name: "Take it now", price: 0, kind: "here" }),
  };
});

async function create(object: string, values: Record<string, unknown>): Promise<string> {
  return (await run<{ id: string }>("record.create", { object, values }, context(admin))).id;
}

const update = (object: string, id: string, values: Record<string, unknown>, user = admin) =>
  run("record.update", { object, id, values }, context(user));

/** The tool of the pack that makes a move into a stock-moving state (a person's, ADR 0513). */
const TOOL_OF: Record<string, string> = {
  [RECEIPT]: "receive",
  [WRITEOFF]: "writeOff",
  [COUNT]: "applyCount",
  [`${ext}.stocktake`]: "applyCount",
};

/** A call made from inside the pack's tool, run for a person who holds its permission. */
const asTool = (name: string, overrides: Record<string, unknown> = {}) =>
  context(admin, {
    actor: "extension",
    extension: {
      id: ext,
      permissions: { read: [], write: [], operations: [], modules: ["ops"] },
      tool: {
        name,
        humanOnly: name === "writeOff",
        ...(name === "writeOff" ? {} : { personApproves: true }),
        permission: KEEP,
        calledBy: { account: admin.id, actor: "human" },
      },
    },
    ...overrides,
  } as never);

/** Moves a record into its stock-moving state through the pack's tool. */
const moveIn = (object: string, id: string, state: string, overrides = {}) =>
  run(
    "record.update",
    { object, id, values: { state } },
    asTool(TOOL_OF[object] as string, overrides),
  );

/** A quick stock-in: a receipt made, then received through the tool. */
async function stockIn(variant: string, quantity: number, values: Record<string, unknown> = {}) {
  const id = await create(RECEIPT, { variant, quantity, ...values });
  await moveIn(RECEIPT, id, "received");
  return id;
}

async function variantWith(quantity: number, values: Record<string, unknown> = {}) {
  const id = await create(VARIANT, { name: unique("Hoodie"), price: 60, ...values });
  if (quantity > 0) {
    await run("stock.opening", { object: VARIANT, id, quantity }, context(admin));
  }
  return id;
}

const stockOf = (id: string) =>
  run<{ onHand: number; held: number; available: number }>(
    "stock.get",
    { object: VARIANT, id },
    context(admin),
  );

async function movements(id: string): Promise<Movement[]> {
  return (
    await run<{ items: Movement[] }>("stock.movements", { object: VARIANT, id }, context(admin))
  ).items;
}

async function stateOf(object: string, id: string): Promise<unknown> {
  const got = await run<{ values?: Record<string, unknown> } & Record<string, unknown>>(
    "record.get",
    { object, id },
    context(admin),
  );
  return (got.values ?? got).state;
}

/** Who has been told a variant is low, by account, and how many times each. */
async function toldOf(variant: string): Promise<Record<string, number>> {
  const results = await rawSql.all<{ user_id: string; n: number }>(
    "SELECT user_id, count(*) AS n FROM core_notifications WHERE dedupe_key LIKE 'stock_low:%' AND link LIKE '%\"id\":\"' || ? || '\"%' GROUP BY user_id",
    variant,
  );
  return Object.fromEntries(results.map((r) => [r.user_id, Number(r.n)]));
}

const startAsGuest = (lines: { object: string; id: string; quantity?: number }[]) =>
  run<{ id: string; total: number }>(
    "order.start",
    { lines, email: `${unique("guest")}@buyers.example`, delivery: here },
    outside(PUBLIC),
  );

const pay = (order: { id: string; total: number }) =>
  run(
    "fixture.verifiedPayment",
    { orderId: order.id, amount: order.total, eventId: unique("evt") },
    context(admin, { actor: "automation" }),
  );

async function countOf(lines: { variant: string; counted: number }[]): Promise<string> {
  const count = await create(COUNT, { name: unique("Count") });
  for (const line of lines) await create(LINE, { count, ...line });
  return count;
}

// --- Stock kept in several places (stage 105 step 1) -------------------------------------------

const PLACE = `${ext}.place`;
const PART = `${ext}.part`;
const STOCKTAKE = `${ext}.stocktake`;
const PARTCOUNT = `${ext}.partcount`;

describe("stock kept in several places", () => {
  type Levels = { onHand: number; places?: { place: string; onHand: number }[] };
  const partStock = (id: string) => run<Levels>("stock.get", { object: PART, id }, context(admin));
  const opening = (id: string, place: string | undefined, quantity: number, object = PART) =>
    run("stock.opening", { object, id, quantity, ...(place ? { place } : {}) }, context(admin));
  const adjust = (id: string, place: string, quantity: number) =>
    run("stock.adjust", { object: PART, id, place, quantity, reason: "Fixture" }, context(admin));
  const ledger = async (id: string, place?: string) =>
    (
      await run<{ items: Movement[] }>(
        "stock.movements",
        { object: PART, id, ...(place ? { place } : {}) },
        context(admin),
      )
    ).items;

  it("opening stock is recorded at each place, and each place holds its own number", async () => {
    const [warehouse, van] = [
      await create(PLACE, { name: unique("Warehouse") }),
      await create(PLACE, { name: unique("Van") }),
    ];
    const part = await create(PART, { name: unique("Flexi hose") });
    await opening(part, warehouse, 10);
    await opening(part, van, 6);
    const stock = await partStock(part);
    expect(stock.onHand).toBe(16);
    expect([...(stock.places ?? [])].sort((a, b) => b.onHand - a.onHand)).toEqual([
      { place: warehouse, onHand: 10 },
      { place: van, onHand: 6 },
    ]);
    // Once at each place.
    expect(await refusal(opening(part, van, 1))).toMatchObject({
      code: "conflict",
      details: { rule: "stock", reason: "opening_exists" },
    });
    expect((await ledger(part, van)).map((m) => [m.kind, m.quantity, m.place])).toEqual([
      ["opening", 6, van],
    ]);
    // What one place holds, across the parts: only what it holds any of.
    const other = await create(PART, { name: unique("Basin mixer") });
    await opening(other, warehouse, 3);
    const held = (place: string, ids?: string[]) =>
      run<{ items: { id: string; onHand: number }[]; nextCursor: string | null }>(
        "stock.levels",
        { object: PART, place, ...(ids ? { ids } : {}) },
        context(admin),
      );
    expect((await held(van, [part, other])).items).toEqual([{ id: part, onHand: 6 }]);
    expect(
      (await held(warehouse, [part, other])).items.sort((a, b) => b.onHand - a.onHand),
    ).toEqual([
      { id: part, onHand: 10 },
      { id: other, onHand: 3 },
    ]);
    expect(await refusal(held("rec_nowhere"))).toMatchObject({ code: "not_found" });
  });

  it("a movement names a real place where there are several, and none where there is one", async () => {
    const van = await create(PLACE, { name: unique("Van") });
    const part = await create(PART, { name: unique("PTFE tape") });
    expect(await refusal(opening(part, undefined, 3))).toMatchObject({
      code: "invalid_input",
      details: { rule: "stock", field: "place" },
    });
    expect(await refusal(opening(part, "rec_nowhere", 3))).toMatchObject({ code: "not_found" });
    // A record that is not a place is no place.
    expect(await refusal(opening(part, part, 3))).toMatchObject({ code: "not_found" });
    const variant = await variantWith(2);
    expect(
      await refusal(
        run(
          "stock.adjust",
          { object: VARIANT, id: variant, place: van, quantity: 1, reason: "Fixture" },
          context(admin),
        ),
      ),
    ).toMatchObject({ code: "invalid_input", details: { rule: "stock", field: "place" } });
  });

  it("a correction held to the number its caller saw is refused once that number has changed", async () => {
    const van = await create(PLACE, { name: unique("Van") });
    const part = await create(PART, { name: unique("Cable ties") });
    const held = (quantity: number, expected: number) =>
      run(
        "stock.adjust",
        { object: PART, id: part, place: van, quantity, reason: "Fixture", expected },
        context(admin),
      );
    // Opening stock typed over a place that looked empty and no longer is.
    await adjust(part, van, 3);
    expect(
      await refusal(
        run(
          "stock.opening",
          { object: PART, id: part, place: van, quantity: 10, expected: 0 },
          context(admin),
        ),
      ),
    ).toMatchObject({
      code: "conflict",
      details: { rule: "stock", reason: "stock_changed", onHand: 3, expected: 0 },
    });
    await run(
      "stock.opening",
      { object: PART, id: part, place: van, quantity: 7, expected: 3 },
      context(admin),
    );
    // The screen showed 10; two were used; 12 typed over the 10 does not become 10.
    await adjust(part, van, -2);
    expect(await refusal(held(2, 10))).toMatchObject({
      code: "conflict",
      details: { rule: "stock", reason: "stock_changed", onHand: 8, expected: 10 },
    });
    expect((await partStock(part)).places).toEqual([{ place: van, onHand: 8 }]);
    await held(4, 8);
    expect((await partStock(part)).places).toEqual([{ place: van, onHand: 12 }]);
  });

  it("a place cannot give more than it holds, whatever the others hold", async () => {
    const [warehouse, van] = [
      await create(PLACE, { name: unique("Warehouse") }),
      await create(PLACE, { name: unique("Van") }),
    ];
    const part = await create(PART, { name: unique("Tap washers") });
    await opening(part, warehouse, 10);
    await opening(part, van, 2);
    expect(await refusal(adjust(part, van, -3))).toMatchObject({
      code: "invalid_input",
      details: { rule: "stock", reason: "place_short", onHand: 2, quantity: -3 },
    });
    await adjust(part, van, -2);
    expect((await partStock(part)).places).toEqual([{ place: warehouse, onHand: 10 }]);
  });

  it("a stocktake finished sets its place to what was counted and leaves every other place", async () => {
    const [warehouse, van] = [
      await create(PLACE, { name: unique("Warehouse") }),
      await create(PLACE, { name: unique("Van") }),
    ];
    const [tape, trap, valve] = [
      await create(PART, { name: unique("PTFE tape") }),
      await create(PART, { name: unique("PVC trap") }),
      await create(PART, { name: unique("Cistern valve") }),
    ];
    await opening(tape, warehouse, 10);
    await opening(tape, van, 6);
    await opening(valve, van, 2);
    const stocktake = await create(STOCKTAKE, { name: unique("Van stocktake"), place: van });
    // One short, one found where none was recorded, one as recorded.
    await create(PARTCOUNT, { stocktake, part: tape, counted: 5 });
    await create(PARTCOUNT, { stocktake, part: trap, counted: 1 });
    await create(PARTCOUNT, { stocktake, part: valve, counted: 2 });
    await moveIn(STOCKTAKE, stocktake, "finished");

    const byPlace = async (part: string) =>
      Object.fromEntries(((await partStock(part)).places ?? []).map((l) => [l.place, l.onHand]));
    expect(await byPlace(tape)).toEqual({ [warehouse]: 10, [van]: 5 });
    expect(await byPlace(trap)).toEqual({ [van]: 1 });
    expect(await byPlace(valve)).toEqual({ [van]: 2 });
    expect((await partStock(tape)).onHand).toBe(15);
    expect((await partStock(trap)).onHand).toBe(1);
    // A counted row for each part that differs, at the place counted; none for the one as recorded.
    expect((await ledger(tape))[0]).toMatchObject({
      kind: "counted",
      quantity: -1,
      place: van,
      sourceType: PARTCOUNT,
    });
    expect((await ledger(trap)).map((m) => [m.kind, m.quantity, m.place])).toEqual([
      ["counted", 1, van],
    ]);
    expect((await ledger(valve)).map((m) => m.kind)).toEqual(["opening"]);
  });

  it("a stocktake with no place moves nothing", async () => {
    const part = await create(PART, { name: unique("Mini cock") });
    const stocktake = await create(STOCKTAKE, { name: unique("No place") });
    await create(PARTCOUNT, { stocktake, part, counted: 4 });
    expect(await refusal(moveIn(STOCKTAKE, stocktake, "finished"))).toMatchObject({
      code: "invalid_input",
      details: { rule: "stock_moves" },
    });
    expect((await partStock(part)).onHand).toBe(0);
  });
});

// --- The declaration --------------------------------------------------------------------------

describe("the stockMoves declaration", () => {
  const issuesOf = (change: (m: ExtensionManifest) => void) => {
    const m = structuredClone(shop("decl"));
    change(m);
    return validateManifest(m).issues.map((i) => `${i.path}: ${i.message}`);
  };
  type Objects = Record<string, Record<string, unknown>>;
  const objects = (m: ExtensionManifest) => m.objects as unknown as Objects;
  const object = (m: ExtensionManifest, name: string) =>
    objects(m)[name] as Record<string, unknown>;

  it("accepts the fixture", () => {
    expect(issuesOf(() => {})).toEqual([]);
  });

  it("a move of stock kept in several places names the place, and no other move does", () => {
    expect(
      issuesOf((m) => {
        delete (object(m, "partcount").stockMoves as Record<string, unknown>).place;
      }),
    ).toEqual([
      "objects.partcount.stockMoves.place: decl.part is kept in several places: name the field that says which (place)",
    ]);
    expect(
      issuesOf((m) => {
        (object(m, "countline").stockMoves as Record<string, unknown>).place = "name";
      }),
    ).toEqual([
      "objects.countline.stockMoves.place: Only stock kept in several places is moved at a place",
    ]);
    expect(
      issuesOf((m) => {
        (object(m, "partcount").stockMoves as Record<string, unknown>).place = "name";
      }),
    ).toEqual([
      'objects.partcount.stockMoves.place: "name" must be a relation field (one record) of stocktake to decl.place',
    ]);
    expect(
      issuesOf((m) => {
        (object(m, "part").stock as Record<string, unknown>).places = "decl.nowhere";
      }),
    ).toContain(
      'objects.part.stock.places: "decl.nowhere" must be another object of this extension (decl.<object>): its records are the places',
    );
    expect(
      issuesOf((m) => {
        (object(m, "variant").stock as Record<string, unknown>).places = "decl.place";
      }),
    ).toContain(
      "objects.variant.stock.places: A thing sold on an order is kept in one place: selling from a named place is not built",
    );
  });

  it("refuses a target without stock, a quantity that is not a number, and a cost on a removal", () => {
    expect(
      issuesOf((m) => {
        object(m, "writeoff").stockMoves = {
          move: "remove",
          on: "name",
          quantity: "name",
          when: "done",
          unitCost: "quantity",
          kind: "received",
        };
      }),
    ).toEqual(
      expect.arrayContaining([
        'objects.writeoff.stockMoves.on: "name" must be a relation field (one record) to an object of this extension with stock',
        'objects.writeoff.stockMoves.quantity: "name" must be a number field of writeoff',
        "objects.writeoff.stockMoves.unitCost: Only what comes in (add) has a unit cost",
        'objects.writeoff.stockMoves.kind: A remove writes "written_off", "used", "moved_out", not "received"',
      ]),
    );
  });

  it("refuses a state that is not one, a state something leaves, and a lifecycle missing", () => {
    expect(
      issuesOf((m) => {
        (object(m, "receipt").stockMoves as Record<string, unknown>).when = "nowhere";
        (object(m, "writeoff").stockMoves as Record<string, unknown>).when = "draft";
        delete object(m, "count").states;
      }),
    ).toEqual(
      expect.arrayContaining([
        'objects.receipt.stockMoves.when: "nowhere" is not a state of receipt',
        'objects.writeoff.stockMoves.when: No move may leave "draft": stock moves once, when a record enters it',
        'objects.countline.stockMoves.through: count must declare states: entering "applied" moves the stock',
      ]),
    );
  });

  it("refuses notify that names no tool's permission, and stock nobody sells or moves", () => {
    expect(
      issuesOf((m) => {
        (object(m, "variant").stock as Record<string, unknown>).notify = "decl:nobody";
        // Not the fixture's own part, which a stocktake moves.
        objects(m).spare = {
          label: "Spare",
          plural: "Spares",
          titleField: "name",
          fields: { name: { type: "text", label: "Name" } },
          stock: {},
        };
      }),
    ).toEqual(
      expect.arrayContaining([
        'objects.variant.stock.notify: "decl:nobody" is not the permission of any of this extension\'s tools (tools.<name>.permission)',
        "objects.spare.stock: spare has stock but is neither sellable goods nor moved by a stockMoves of this extension",
      ]),
    );
  });

  it("a runtime extension cannot declare it; a shipped one can", async () => {
    const id = extId("rt");
    const now = new Date().toISOString();
    const runtime = await checkManifest(db.query, id, shop(id), now, { source: "runtime" });
    expect(runtime.issues).toContainEqual(
      expect.objectContaining({
        code: "outside_audience",
        path: "objects.receipt.stockMoves",
        message: expect.stringMatching(
          /^A runtime extension cannot make receipt's states move stock/,
        ),
      }),
    );
    const shipped = await checkManifest(db.query, id, shop(id), now, { source: "shipped" });
    expect(shipped.issues).toEqual([]);
  });
});

// --- Receipts and write-offs --------------------------------------------------------------------

describe("a record's state moves its stock", () => {
  it("a receipt received adds its quantity with its unit cost, in the move's batch", async () => {
    const variant = await variantWith(0);
    const receipt = await create(RECEIPT, {
      variant,
      quantity: 24,
      unitCost: 1250,
      note: "Delivery 18",
    });
    expect(await stockOf(variant)).toMatchObject({ onHand: 0 });
    await moveIn(RECEIPT, receipt, "received");
    expect(await stockOf(variant)).toMatchObject({ onHand: 24, held: 0, available: 24 });
    expect(await movements(variant)).toEqual([
      expect.objectContaining({
        quantity: 24,
        kind: "received",
        place: "default",
        sourceType: RECEIPT,
        sourceId: receipt,
        by: admin.id,
        note: "Delivery 18",
        unitCost: 1250,
      }),
    ]);
  });

  it("a quick stock-in made received adds at once; a cancelled receipt adds nothing", async () => {
    const variant = await variantWith(2);
    await stockIn(variant, 6);
    const cancelled = await create(RECEIPT, { variant, quantity: 50 });
    await update(RECEIPT, cancelled, { state: "cancelled" });
    expect(await stockOf(variant)).toMatchObject({ onHand: 8 });
    expect((await movements(variant)).map((m) => [m.kind, m.quantity])).toEqual([
      ["received", 6],
      ["opening", 2],
    ]);
  });

  it("refuses a receipt with no quantity or no variant, and changing one once received", async () => {
    const variant = await variantWith(0);
    const none = await create(RECEIPT, { variant });
    expect(await refusal(moveIn(RECEIPT, none, "received"))).toMatchObject({
      code: "invalid_input",
      details: { rule: "stock_moves", field: "quantity" },
    });
    const nowhere = await create(RECEIPT, { quantity: 3 });
    expect(await refusal(moveIn(RECEIPT, nowhere, "received"))).toMatchObject({
      details: { rule: "stock_moves", field: "variant" },
    });
    expect(await stateOf(RECEIPT, none)).toBe("draft");
    const done = await stockIn(variant, 4);
    expect(await refusal(update(RECEIPT, done, { quantity: 40 }))).toMatchObject({
      code: "invalid_input",
      details: { rule: "stock_moves", field: "quantity" },
    });
    // Its name is not what moved stock.
    await update(RECEIPT, done, { name: "Corner shop" });
    expect(await stockOf(variant)).toMatchObject({ onHand: 4 });
  });

  it("a write-off removes; more than is on hand fails its batch and leaves it a draft", async () => {
    const variant = await variantWith(5);
    const broken = await create(WRITEOFF, { variant, quantity: 2 });
    await moveIn(WRITEOFF, broken, "done");
    expect(await stockOf(variant)).toMatchObject({ onHand: 3 });
    expect((await movements(variant))[0]).toMatchObject({
      quantity: -2,
      kind: "written_off",
      sourceId: broken,
    });
    const tooMany = await create(WRITEOFF, { variant, quantity: 4 });
    expect(await refusal(moveIn(WRITEOFF, tooMany, "done"))).toMatchObject({
      code: "invalid_input",
      details: { rule: "stock", onHand: -1, held: 0 },
    });
    expect(await stateOf(WRITEOFF, tooMany)).toBe("draft");
    expect(await stockOf(variant)).toMatchObject({ onHand: 3 });
  });
});

// --- Counts ---------------------------------------------------------------------------------------

describe("a count applied", () => {
  it("sets each variant to its counted number with counted movements of the difference", async () => {
    const [a, b, c] = [await variantWith(10), await variantWith(5), await variantWith(0)];
    const count = await countOf([
      { variant: a as string, counted: 8 },
      { variant: b as string, counted: 5 },
      { variant: c as string, counted: 3 },
    ]);
    await moveIn(COUNT, count, "applied");
    expect((await stockOf(a as string)).onHand).toBe(8);
    expect((await stockOf(b as string)).onHand).toBe(5);
    expect((await stockOf(c as string)).onHand).toBe(3);
    expect((await movements(a as string))[0]).toMatchObject({
      quantity: -2,
      kind: "counted",
      sourceType: LINE,
      by: admin.id,
    });
    // No difference, no movement.
    expect((await movements(b as string)).map((m) => m.kind)).toEqual(["opening"]);
    expect((await movements(c as string))[0]).toMatchObject({ quantity: 3, kind: "counted" });
  });

  it("is refused below what unpaid orders hold, with the numbers, and nothing moves", async () => {
    const held = await variantWith(3);
    const other = await variantWith(4);
    await startAsGuest([{ object: VARIANT, id: held, quantity: 2 }]);
    const count = await countOf([
      { variant: other, counted: 1 },
      { variant: held, counted: 1 },
    ]);
    const refused = await refusal(moveIn(COUNT, count, "applied"));
    expect(refused).toMatchObject({
      code: "invalid_input",
      details: { rule: "stock", record: held, onHand: 1, held: 2 },
    });
    expect(refused.message).toMatch(/2 held\. Count again in a few minutes/);
    expect(await stateOf(COUNT, count)).toBe("draft");
    expect((await stockOf(other)).onHand).toBe(4);
    expect((await stockOf(held)).onHand).toBe(3);
  });

  it("works out the difference when the batch commits, not when the lines were read", async () => {
    const variant = await variantWith(10);
    const statements = stockMoveStatements({
      db: db.query,
      object: VARIANT,
      source: LINE,
      move: "set",
      kind: "counted",
      lines: [{ source: "line_x", record: variant, quantity: 7, unitCost: null, note: null }],
      by: admin.id,
      now: new Date().toISOString(),
    });
    expect(statements).toHaveLength(STOCK_MOVES_STATEMENTS);
    // A sale (a correction here) lands between the count's read and its commit.
    await run(
      "stock.adjust",
      { object: VARIANT, id: variant, quantity: -4, reason: "Sold at the desk" },
      context(admin),
    );
    await db.batch(statements);
    expect((await stockOf(variant)).onHand).toBe(7);
    expect((await movements(variant)).find((m) => m.kind === "counted")).toMatchObject({
      quantity: 1,
    });
  });

  it("refuses a variant counted twice, and a line added or changed once applied", async () => {
    const variant = await variantWith(2);
    const twice = await countOf([
      { variant, counted: 1 },
      { variant, counted: 2 },
    ]);
    expect(await refusal(moveIn(COUNT, twice, "applied"))).toMatchObject({
      details: { rule: "stock_moves", field: "variant" },
    });
    const count = await countOf([{ variant, counted: 1 }]);
    await moveIn(COUNT, count, "applied");
    expect(
      await refusal(
        run(
          "record.create",
          { object: LINE, values: { count, variant, counted: 9 } },
          context(admin),
        ),
      ),
    ).toMatchObject({ code: "invalid_input", details: { rule: "stock_moves", field: "count" } });
    const { items } = await run<{ items: { id: string }[] }>(
      "record.list",
      { object: LINE, filter: { field: "count", op: "eq", value: count } },
      context(admin),
    );
    const line = items[0]?.id as string;
    expect(await refusal(update(LINE, line, { counted: 9 }))).toMatchObject({
      details: { rule: "stock_moves" },
    });
    await update(LINE, line, { name: "Shelf 2" });
    expect((await stockOf(variant)).onHand).toBe(1);
  });
});

// --- Low stock ------------------------------------------------------------------------------------

describe("low stock", () => {
  it("tells those who keep stock once per crossing of the reorder level, whatever the write", async () => {
    const variant = await variantWith(7, { reorderLevel: 5, reorderQty: 12 });
    const keepers = [admin.id, member.id, stockroom.id].sort();
    const told = async () => toldOf(variant);
    expect(await told()).toEqual({});
    // A sale to the level tells each of them once.
    const first = await startAsGuest([{ object: VARIANT, id: variant, quantity: 2 }]);
    await pay(first);
    expect((await stockOf(variant)).onHand).toBe(5);
    expect(Object.keys(await told()).sort()).toEqual(keepers);
    const [notice] = await rawSql.all<{ title: string; body: string; type: string }>(
      "SELECT title, body, type FROM core_notifications WHERE user_id = ? AND link LIKE '%\"id\":\"' || ? || '\"%'",
      member.id,
      variant,
    );
    expect(notice).toMatchObject({ type: "system.message" });
    expect(notice?.title).toMatch(/ is low: 5 on hand$/);
    expect(notice?.body).toBe("At or below its reorder level of 5. Reorder quantity: 12.");
    // Another sale below it tells nobody again.
    await pay(await startAsGuest([{ object: VARIANT, id: variant, quantity: 1 }]));
    expect(Object.values(await told())).toEqual([1, 1, 1]);
    // A receipt above, then a write-off to below: told again.
    await stockIn(variant, 10);
    expect(Object.values(await told())).toEqual([1, 1, 1]);
    const writeoff = await create(WRITEOFF, { variant, quantity: 11 });
    await moveIn(WRITEOFF, writeoff, "done");
    expect((await stockOf(variant)).onHand).toBe(3);
    expect(Object.values(await told())).toEqual([2, 2, 2]);
    // Nobody else: not a viewer without the permission, nor one granted it while the pack does
    // not declare it grantable, nor an account that left.
    const all = await told();
    expect(all[viewer.id]).toBeUndefined();
    expect(all[granted.id]).toBeUndefined();
    expect(all[gone.id]).toBeUndefined();
    // Nor a fixed role holding the permission whose role does not read variants (the review of
    // #422): the notice names the record and its numbers.
    expect(all[door.id]).toBeUndefined();
  });

  it("a count, and a raised level, tell once each crossing", async () => {
    const counted = await variantWith(20, { reorderLevel: 4 });
    await moveIn(COUNT, await countOf([{ variant: counted, counted: 4 }]), "applied");
    expect(Object.keys(await toldOf(counted))).toHaveLength(3);
    const raised = await variantWith(8, { reorderLevel: 2 });
    await update(VARIANT, raised, { reorderLevel: 8 });
    expect(Object.keys(await toldOf(raised))).toHaveLength(3);
    await update(VARIANT, raised, { reorderLevel: 9 });
    expect(Object.values(await toldOf(raised))).toEqual([1, 1, 1]);
  });

  it("tells nobody about an object without a reorder level, or above it", async () => {
    const variant = await variantWith(9, { reorderLevel: 3 });
    await pay(await startAsGuest([{ object: VARIANT, id: variant, quantity: 1 }]));
    const none = await variantWith(1);
    await pay(await startAsGuest([{ object: VARIANT, id: none, quantity: 1 }]));
    expect(await toldOf(variant)).toEqual({});
    expect(await toldOf(none)).toEqual({});
  });
});

// --- After the review of #422 ----------------------------------------------------------------

/** A database whose first batch (the call's commit) waits for `first` to run and commit. */
function beforeCommitOf(first: () => Promise<unknown>) {
  return racingDatabase(db, { beforeBatch: first }).db;
}

async function linesOf(count: string): Promise<{ id: string }[]> {
  return (
    await run<{ items: { id: string }[] }>(
      "record.list",
      { object: LINE, filter: { field: "count", op: "eq", value: count } },
      context(admin),
    )
  ).items;
}

describe("moving stock is a person's act", () => {
  const issuesOf = (change: (m: ExtensionManifest) => void) => {
    const m = structuredClone(shop("decl"));
    change(m);
    return validateManifest(m).issues.map((i) => `${i.path}: ${i.message}`);
  };
  type Writable = Record<string, Record<string, unknown> & { states: Record<string, unknown> }>;

  it("the contract refuses a stock-moving state that staff or customers enter, or are made in", () => {
    const issues = issuesOf((m) => {
      const objects = m.objects as unknown as Writable;
      const receipt = objects.receipt as Writable[string];
      const count = objects.count as Writable[string];
      receipt.states.moves = [{ from: "draft", to: "received", by: ["staff"] }];
      receipt.states.create = { in: { received: ["staff"] } };
      count.states.moves = [{ from: "draft", to: "applied", by: ["customer", "host"] }];
    });
    expect(issues).toEqual(
      expect.arrayContaining([
        'objects.receipt.states.moves.0.by: Entering "received" moves stock: declare it by ["host"] with the tools a person makes it through (states.moves.<n>.tools)',
        'objects.receipt.states.create.in.received: Creating a record in "received" moves stock: only the host may; create it in another state and move it through a tool',
        'objects.count.states.moves.0.by: Entering "applied" moves stock: declare it by ["host"] with the tools a person makes it through (states.moves.<n>.tools)',
      ]),
    );
  });

  it("an assistant, an MCP client or a member moves no stock by moving or making a record", async () => {
    const variant = await variantWith(3);
    const count = await countOf([{ variant, counted: 1_000_000 }]);
    const receipt = await create(RECEIPT, { variant, quantity: 500 });
    for (const ctx of [
      context(admin, { actor: "assistant" }),
      context(admin, { actor: "mcp" }),
      context(member),
      context(admin),
    ]) {
      await expect(
        run("record.update", { object: COUNT, id: count, values: { state: "applied" } }, ctx),
      ).rejects.toBeTruthy();
      await expect(
        run("record.update", { object: RECEIPT, id: receipt, values: { state: "received" } }, ctx),
      ).rejects.toBeTruthy();
      await expect(
        run(
          "record.create",
          { object: RECEIPT, values: { variant, quantity: 500, state: "received" } },
          ctx,
        ),
      ).rejects.toBeTruthy();
    }
    expect((await stockOf(variant)).onHand).toBe(3);
    expect(await stateOf(COUNT, count)).toBe("draft");
    // A person's call of the pack's tool moves it.
    await moveIn(COUNT, count, "applied");
    expect((await stockOf(variant)).onHand).toBe(1_000_000);
  });
});

describe("a count and its lines never race", () => {
  it("a line added after the count's lines were read fails the apply; applied again, it counts", async () => {
    const [a, b] = [await variantWith(10), await variantWith(10)];
    const count = await countOf([{ variant: a, counted: 4 }]);
    const added = beforeCommitOf(() => create(LINE, { count, variant: b, counted: 2 }));
    expect(await refusal(moveIn(COUNT, count, "applied", { db: added }))).toMatchObject({
      code: "conflict",
      details: { reason: "moved_meanwhile" },
    });
    expect(await stateOf(COUNT, count)).toBe("draft");
    expect((await stockOf(a)).onHand).toBe(10);
    await moveIn(COUNT, count, "applied");
    expect((await stockOf(a)).onHand).toBe(4);
    expect((await stockOf(b)).onHand).toBe(2);
  });

  it("a line edited after the read fails the apply; it is applied as it stands", async () => {
    const a = await variantWith(10);
    const count = await countOf([{ variant: a, counted: 4 }]);
    const line = (await linesOf(count))[0]?.id as string;
    const edited = beforeCommitOf(() => update(LINE, line, { counted: 7 }));
    expect(await refusal(moveIn(COUNT, count, "applied", { db: edited }))).toMatchObject({
      code: "conflict",
    });
    expect((await stockOf(a)).onHand).toBe(10);
    await moveIn(COUNT, count, "applied");
    expect((await stockOf(a)).onHand).toBe(7);
  });

  it("a line added or edited while the count is applied fails the line's write", async () => {
    const [a, b] = [await variantWith(10), await variantWith(10)];
    const count = await countOf([{ variant: a, counted: 4 }]);
    const line = (await linesOf(count))[0]?.id as string;
    const applied = beforeCommitOf(() => moveIn(COUNT, count, "applied"));
    expect(
      await refusal(
        run(
          "record.create",
          { object: LINE, values: { count, variant: b, counted: 2 } },
          context(admin, { db: applied }),
        ),
      ),
    ).toMatchObject({ code: "conflict", details: { reason: "moved_meanwhile" } });
    expect(await linesOf(count)).toHaveLength(1);
    expect((await stockOf(a)).onHand).toBe(4);
    expect((await stockOf(b)).onHand).toBe(10);
    // An edit read before the apply and committed after it: refused too, so the line says 4.
    const other = await countOf([{ variant: b, counted: 3 }]);
    const otherLine = (await linesOf(other))[0]?.id as string;
    const appliedToo = beforeCommitOf(() => moveIn(COUNT, other, "applied"));
    expect(
      await refusal(
        run(
          "record.update",
          { object: LINE, id: otherLine, values: { counted: 9 } },
          context(admin, { db: appliedToo }),
        ),
      ),
    ).toMatchObject({ code: "conflict" });
    expect((await stockOf(b)).onHand).toBe(3);
    expect(line).toBeTruthy();
  });

  it("a line cannot come back from the Trash under a count applied meanwhile", async () => {
    const [a, b] = [await variantWith(10), await variantWith(10)];
    const count = await countOf([
      { variant: a, counted: 4 },
      { variant: b, counted: 1 },
    ]);
    const lines = await linesOf(count);
    const trashed = lines[1]?.id as string;
    await run("record.delete", { object: LINE, id: trashed }, context(admin));
    await moveIn(COUNT, count, "applied");
    expect(
      await refusal(run("record.restore", { object: LINE, id: trashed }, context(admin))),
    ).toMatchObject({ code: "invalid_input", details: { rule: "stock_moves", field: "count" } });
    expect(await linesOf(count)).toHaveLength(1);
    expect((await stockOf(b)).onHand).toBe(10);
  });
});

describe("a crossing is told once, however long it lasts", () => {
  it("purging the notices does not tell a record still low again", async () => {
    const variant = await variantWith(6, { reorderLevel: 5 });
    await pay(await startAsGuest([{ object: VARIANT, id: variant, quantity: 1 }]));
    expect(Object.keys(await toldOf(variant))).toHaveLength(3);
    // As notifications/purge.ts does after 90 days.
    await rawSql.run(
      "DELETE FROM core_notifications WHERE dedupe_key LIKE 'stock_low:%' AND link LIKE '%\"id\":\"' || ? || '\"%'",
      variant,
    );
    await pay(await startAsGuest([{ object: VARIANT, id: variant, quantity: 1 }]));
    expect(await toldOf(variant)).toEqual({});
    // A rise and a fall is a new crossing.
    await stockIn(variant, 10);
    const writeoff = await create(WRITEOFF, { variant, quantity: 12 });
    await moveIn(WRITEOFF, writeoff, "done");
    expect(Object.keys(await toldOf(variant))).toHaveLength(3);
  });
});

// --- Cost -------------------------------------------------------------------------------------------

describe("what a count's apply costs", () => {
  // What the call runs, counted the same on either database (./database-meter.ts).
  const meter = meterDatabase();
  const { invokeByName } = createInvoker(orderRegistry);

  async function applyCost(lines: number): Promise<number> {
    const count = await create(COUNT, { name: unique("Count") });
    const variants: string[] = [];
    for (let i = 0; i < lines; i += 50) {
      const made = await run<{ ids?: string[]; records?: { id: string }[] }>(
        "record.createMany",
        {
          object: VARIANT,
          records: Array.from({ length: Math.min(50, lines - i) }, (_, k) => ({
            name: `Bulk ${i + k}`,
            price: 5,
            reorderLevel: 1,
          })),
        },
        context(admin),
      );
      variants.push(...(made.ids ?? (made.records ?? []).map((r) => r.id)));
    }
    for (let i = 0; i < variants.length; i += 50) {
      await run(
        "record.createMany",
        {
          object: LINE,
          records: variants.slice(i, i + 50).map((variant) => ({ count, variant, counted: 1 })),
        },
        context(admin),
      );
    }
    meter.reset();
    await invokeByName(
      "record.update",
      { object: COUNT, id: count, values: { state: "applied" } },
      asTool("applyCount", { db: meter.db }),
    );
    for (const id of [variants[0], variants.at(-1)]) {
      expect((await stockOf(id as string)).onHand).toBe(1);
      // At its level of 1: every keeper told.
      expect(Object.keys(await toldOf(id as string))).toHaveLength(3);
    }
    return meter.statements;
  }

  it("is the same number of statements for 2 lines as for the limit, well under the limit", async () => {
    const two = await applyCost(2);
    const most = await applyCost(STOCK_MOVES_MAX_LINES);
    expect(most).toBe(two);
    expect(most).toBeLessThan(100);
    expect(LOW_STATEMENTS + STOCK_MOVES_STATEMENTS).toBe(7);
  }, 120_000);
});
