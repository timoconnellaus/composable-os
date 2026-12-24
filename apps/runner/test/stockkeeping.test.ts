// Stage 105 step 2: the Stock pack (packs/stockkeeping) in the real host, its tools run in the
// sandbox, installed the way a product that lists it alone installs it, with real Postgres.
//
// What it shows (the stage's acceptance criteria): the pack installs alone; a part's stock is
// recorded at two places and each number is its own; a second stocktake of a place is refused
// naming who started the first; finishing one with a part short and a part over writes two
// `counted` rows at that place and moves nothing else; a part used after it was counted ends
// right; undoing a finish puts the place back and carries the counts on; a count sent twice or
// out of order is one count; a place's holder who does not hold stockkeeping:count (an account held
// to another pack's role) counts their own place and neither starts nor finishes a stocktake nor reads another place; the stockroom role
// counts and reads no person; and the assistant's finish waits for a person.
import {
  type ActingUser,
  type ExtensionHost,
  type InvocationContext,
  invokeByName,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { createAdmin, db, host, unique } from "./helpers.ts";

const packFiles = (sources: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(sources)
      .map(([path, text]) => [path.split("/").pop() as string, text] as const)
      .filter(([name]) => name !== "vitest.config.ts"),
  );
const files: Record<string, Record<string, string>> = {
  stockkeeping: packFiles(
    import.meta.glob<string>("../../../packs/stockkeeping/*.ts", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  ),
  ticketing: packFiles(
    import.meta.glob<string>("../../../packs/ticketing/*.ts", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  ),
};
const OURS = new Set(Object.keys(files));

/** The extension host of a deployment whose product lists Stock (and Ticketing, for its role). */
const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => !OURS.has(s.id)),
    { id: "stockkeeping", version: "0.1.0" },
    { id: "ticketing", version: "0.1.0" },
  ],
  commitShipped: (id) =>
    files[id]
      ? host.commit({
          id,
          files: files[id] as Record<string, string>,
          message: `Shipped ${id}`,
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

const PLACE = "stockkeeping.place";
const PART = "stockkeeping.part";
const STOCKTAKE = "stockkeeping.stocktake";

let admin: ActingUser;
let storeperson: ActingUser;
let tradie: ActingUser;

const staff = (user: ActingUser, extra: Partial<InvocationContext> = {}): InvocationContext => ({
  actor: "human",
  user,
  origin: { surface: "ui" },
  db,
  extensionHost: shippedHost,
  ...extra,
});
const assistant = (user: ActingUser) =>
  staff(user, { actor: "assistant", origin: { surface: "assistant", sessionId: unique("s") } });

function run<T = Record<string, unknown>>(
  name: string,
  input: unknown,
  ctx: InvocationContext,
): Promise<T> {
  return invokeByName(name, input, ctx) as Promise<T>;
}

async function refusal(call: Promise<unknown>) {
  try {
    await call;
  } catch (error) {
    const e = error as { code?: string; message?: string; details?: Record<string, unknown> };
    const inner = (e.details?.details ?? e.details) as Record<string, unknown> | undefined;
    return { code: e.code, message: e.message, inner: e.details?.code, details: inner };
  }
  throw new Error("expected a refusal");
}

async function account(name: string, role: "member") {
  const id = `usr_${unique("i")}`;
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_user (id, name, email, email_verified, created_at, updated_at, role) VALUES (?, ?, ?, TRUE, ?, ?, ?)",
    id,
    name,
    `${unique("i")}@example.com`,
    now,
    now,
    role,
  );
  return { id, email: "", name, role } as ActingUser;
}

type Rec = { id: string; values: Record<string, unknown> };
const create = async (object: string, values: Record<string, unknown>) =>
  (await run<Rec>("record.create", { object, values }, staff(admin))).id;
const opening = (part: string, place: string, quantity: number) =>
  run("stock.opening", { object: PART, id: part, place, quantity }, staff(admin));
const adjust = (part: string, place: string, quantity: number) =>
  run(
    "stock.adjust",
    { object: PART, id: part, place, quantity, reason: "Used on a job" },
    staff(admin),
  );
type Levels = { onHand: number; places?: { place: string; onHand: number }[] };
const at = async (part: string, place: string) =>
  (await run<Levels>("stock.get", { object: PART, id: part }, staff(admin))).places?.find(
    (p) => p.place === place,
  )?.onHand ?? 0;
type Movement = { kind: string; quantity: number; place: string; sourceType: string };
const ledger = async (part: string, place: string) =>
  (
    await run<{ items: Movement[] }>(
      "stock.movements",
      { object: PART, id: part, place },
      staff(admin),
    )
  ).items;

interface Detail {
  id: string;
  state: string;
  undone: boolean;
  short: number;
  over: number;
  lines: { partId: string; counted: number; recorded: number; moved: number; final: number }[];
  notCounted: { partId: string; onHand: number }[];
}
const tool = <T = Record<string, unknown>>(name: string, input: unknown, user = storeperson) =>
  run<T>(`x.stockkeeping.${name}`, input, staff(user));
const start = (placeId: string, user = storeperson) =>
  tool<{ stocktakeId: string }>("startStocktake", { placeId }, user);
const count = (
  stocktakeId: string,
  partId: string,
  counted: number,
  extra: Record<string, unknown> = {},
  user = storeperson,
) =>
  tool<{ kept: string; line: { counted: number } }>(
    "count",
    { stocktakeId, partId, counted, countId: unique("count-"), ...extra },
    user,
  );

/** A warehouse and a van holding three parts: hose 10 and 6, tape 4 and 2, and a trap nowhere. */
async function stocked() {
  const [warehouse, van] = [
    await create(PLACE, { name: unique("Warehouse "), kind: "warehouse" }),
    await create(PLACE, { name: unique("Van "), kind: "vehicle" }),
  ];
  const [hose, tape, trap] = [
    await create(PART, { name: unique("Flexi hose ") }),
    await create(PART, { name: unique("PTFE tape "), unit: "Rolls" }),
    await create(PART, { name: unique("PVC trap ") }),
  ];
  await opening(hose, warehouse, 10);
  await opening(hose, van, 6);
  await opening(tape, warehouse, 4);
  await opening(tape, van, 2);
  return { warehouse, van, hose, tape, trap };
}

beforeAll(async () => {
  admin = await createAdmin();
  await run("extension.install", { id: "stockkeeping", shipped: true }, staff(admin));
  // Another pack, only for an account held to a role that is not Stock's (a tradie's crew role).
  await run("extension.install", { id: "ticketing", shipped: true }, staff(admin));
  await refreshSchemaRegistry(db.query);
  storeperson = await account("Sam Store", "member");
  await run(
    "user.setPackRole",
    { id: storeperson.id, role: "stockkeeping.stockroom" },
    staff(admin),
  );
  tradie = await account("Kim Tradie", "member");
  await run("user.setPackRole", { id: tradie.id, role: "ticketing.door" }, staff(admin));
}, 180_000);

afterAll(() => setPreset("balanced"));

describe("the pack in a product (AC 1, 2)", () => {
  it("installs alone", async () => {
    const row = await rawSql.first(
      "SELECT source, status FROM core_extensions WHERE id = ?",
      "stockkeeping",
    );
    expect(row).toEqual({ source: "shipped", status: "active" });
  });

  it("keeps a part's stock at two places, each its own number", async () => {
    const { warehouse, van, hose } = await stocked();
    expect([await at(hose, warehouse), await at(hose, van)]).toEqual([10, 6]);
    const seen = await tool<{ parts: { partId: string; onHand: number }[] }>("stockAt", {
      placeId: van,
    });
    expect(seen.parts.find((p) => p.partId === hose)?.onHand).toBe(6);
  });
});

describe("a stocktake (AC 3, 4, 5, 8)", () => {
  it("is one for a place at a time, the second refused naming who started the first", async () => {
    const { van, warehouse } = await stocked();
    const first = await start(van);
    const second = await refusal(start(van, admin));
    expect(second.details).toMatchObject({
      rule: "stocktake_open",
      stocktakeId: first.stocktakeId,
      startedByName: "Sam Store",
    });
    // The host holds it too: a record write cannot make a second.
    const written = await refusal(
      run("record.create", { object: STOCKTAKE, values: { place: van } }, staff(admin)),
    );
    // (A stocktake's place is the tools' to write, so the write is refused before the unique rule.)
    expect(written.code).toBe("invalid_input");
    await expect(start(warehouse, admin)).resolves.toBeTruthy();
  });

  it("finished with one part short and one over writes two counted rows there and nothing else", async () => {
    const { warehouse, van, hose, tape, trap } = await stocked();
    const { stocktakeId } = await start(van);
    await count(stocktakeId, hose, 5);
    await count(stocktakeId, trap, 1);
    const open = await tool<Detail>("stocktake", { stocktakeId });
    expect(open).toMatchObject({ state: "counting", short: 1, over: 1 });
    expect(open.notCounted).toMatchObject([{ partId: tape, onHand: 2 }]);
    // Counting moved nothing.
    expect(await at(hose, van)).toBe(6);

    const done = await tool<Detail>("finishStocktake", { stocktakeId });
    expect(done).toMatchObject({ state: "finished", short: 1, over: 1 });
    expect([await at(hose, van), await at(trap, van), await at(tape, van)]).toEqual([5, 1, 2]);
    expect([await at(hose, warehouse), await at(tape, warehouse)]).toEqual([10, 4]);
    expect((await ledger(hose, van)).map((m) => [m.kind, m.quantity])).toEqual([
      ["counted", -1],
      ["opening", 6],
    ]);
    expect((await ledger(trap, van)).map((m) => [m.kind, m.quantity])).toEqual([["counted", 1]]);
    expect(await ledger(tape, van)).toHaveLength(1);
    // A finished stocktake takes no more counts, and its counts cannot be rewritten.
    expect((await refusal(count(stocktakeId, tape, 2))).details).toMatchObject({
      rule: "stocktake_finished",
    });
  });

  it("ends a part used after it was counted at the right number", async () => {
    const { van, hose } = await stocked();
    const { stocktakeId } = await start(van);
    await count(stocktakeId, hose, 5);
    await adjust(hose, van, -2);
    const done = await tool<Detail>("finishStocktake", { stocktakeId });
    expect(done.lines[0]).toMatchObject({ counted: 5, recorded: 6, moved: -2, final: 3 });
    expect(await at(hose, van)).toBe(3);
  });

  it("keeps a count sent twice once, and the later of two whichever arrived first", async () => {
    const { van, hose } = await stocked();
    const { stocktakeId } = await start(van);
    const later = new Date(Date.now() - 30_000).toISOString();
    const earlier = new Date(Date.now() - 90_000).toISOString();
    const countId = unique("count-");
    expect((await count(stocktakeId, hose, 4, { countId, countedAt: later })).kept).toBe("this");
    expect((await count(stocktakeId, hose, 4, { countId, countedAt: later })).kept).toBe("same");
    const late = await count(stocktakeId, hose, 9, { countedAt: earlier }, admin);
    expect(late).toMatchObject({ kept: "later", line: { counted: 4 } });
    const detail = await tool<Detail>("stocktake", { stocktakeId });
    expect(detail.lines).toHaveLength(1);
  });

  it("is never moved to finished by a record write", async () => {
    const { van, hose } = await stocked();
    const { stocktakeId } = await start(van);
    await count(stocktakeId, hose, 1);
    await refusal(
      run(
        "record.update",
        { object: STOCKTAKE, id: stocktakeId, values: { state: "finished" } },
        staff(admin),
      ),
    );
    expect(await at(hose, van)).toBe(6);
  });
});

describe("undoing a finish (AC 6)", () => {
  it("puts the place back by rows of its own and carries the counts on", async () => {
    const { van, hose, trap } = await stocked();
    const { stocktakeId } = await start(van);
    await count(stocktakeId, hose, 5);
    await count(stocktakeId, trap, 1);
    await tool("finishStocktake", { stocktakeId });
    const { stocktakeId: next } = await tool<{ stocktakeId: string }>("undoFinish", {
      stocktakeId,
    });
    expect([await at(hose, van), await at(trap, van)]).toEqual([6, 0]);
    expect((await ledger(hose, van)).map((m) => [m.kind, m.quantity])).toEqual([
      ["counted", 1],
      ["counted", -1],
      ["opening", 6],
    ]);
    expect(await tool<Detail>("stocktake", { stocktakeId })).toMatchObject({ undone: true });
    const carried = await tool<Detail>("stocktake", { stocktakeId: next });
    expect(carried).toMatchObject({ state: "counting", short: 1, over: 1 });
    expect((await refusal(tool("undoFinish", { stocktakeId }))).details).toMatchObject({
      rule: "already_undone",
    });
  });
});

describe("an undo that died halfway (the review of stage 105)", () => {
  it("leaves the place free: its own stocktake is hidden, refused and cleared", async () => {
    const { van, hose } = await stocked();
    const { stocktakeId } = await start(van);
    await count(stocktakeId, hose, 5);
    await tool("finishStocktake", { stocktakeId });
    // As the undo leaves it when it dies after making its own stocktake: one being counted at
    // the place that names the finish it undoes, made a while ago.
    const { stocktakeId: dead } = await start(van);
    await rawSql.run(
      "UPDATE x_stockkeeping_stocktake SET undoes = ?, started_at = ? WHERE id = ?",
      stocktakeId,
      new Date(Date.now() - 5 * 60_000).toISOString(),
      dead,
    );
    const list = await tool<{ stocktakes: { id: string }[] }>("stocktakes", { placeId: van });
    expect(list.stocktakes.map((t) => t.id)).toEqual([stocktakeId]);
    expect((await refusal(tool("finishStocktake", { stocktakeId: dead }))).details).toMatchObject({
      rule: "undo_stocktake",
    });
    // The next undo clears it and undoes; the place is back and its counts carry on.
    const { stocktakeId: next } = await tool<{ stocktakeId: string }>("undoFinish", {
      stocktakeId,
    });
    expect(await at(hose, van)).toBe(6);
    expect(await tool<Detail>("stocktake", { stocktakeId: next })).toMatchObject({
      state: "counting",
    });
  });

  it("is cleared by the next stocktake of the place too", async () => {
    const { van, hose } = await stocked();
    const { stocktakeId } = await start(van);
    await count(stocktakeId, hose, 5);
    await tool("finishStocktake", { stocktakeId });
    const { stocktakeId: dead } = await start(van);
    await rawSql.run(
      "UPDATE x_stockkeeping_stocktake SET undoes = ?, started_at = ? WHERE id = ?",
      stocktakeId,
      new Date(Date.now() - 5 * 60_000).toISOString(),
      dead,
    );
    const { stocktakeId: fresh } = await start(van);
    expect(fresh).not.toBe(dead);
    expect(await tool<Detail>("stocktake", { stocktakeId: fresh })).toMatchObject({
      state: "counting",
    });
  });
});

describe("who can do what (AC 7, 10)", () => {
  it("a holder counts their own place and neither starts nor finishes a stocktake", async () => {
    const { van, warehouse, hose } = await stocked();
    await create("stockkeeping.holder", { place: van, staff: tradie.id, name: tradie.name });
    expect((await refusal(start(van, tradie))).code).toBe("forbidden");
    const { stocktakeId } = await start(van);
    const other = await start(warehouse);

    const places = await tool<{ places: { id: string; stocktakeId: string | null }[] }>(
      "myPlaces",
      {},
      tradie,
    );
    expect(places.places).toEqual([expect.objectContaining({ id: van, stocktakeId })]);
    const mine = (id: string) =>
      tool<{ kept: string }>(
        "countMine",
        { stocktakeId: id, partId: hose, counted: 6, countId: unique("count-") },
        tradie,
      );
    expect((await mine(stocktakeId)).kept).toBe("this");
    // The tool's own refusal: the host hands it on inside its own.
    expect((await refusal(mine(other.stocktakeId))).inner).toBe("forbidden");
    expect((await refusal(tool("myStockAt", { placeId: warehouse }, tradie))).inner).toBe(
      "forbidden",
    );
    expect((await refusal(tool("stockAt", { placeId: warehouse }, tradie))).code).toBe("forbidden");
    expect((await refusal(tool("finishStocktake", { stocktakeId }, tradie))).code).toBe(
      "forbidden",
    );
  });

  it("a holder granted stockkeeping:use takes a part off their van and puts it back", async () => {
    const { van, warehouse, hose } = await stocked();
    await create("stockkeeping.holder", { place: van, staff: tradie.id, name: tradie.name });
    const use = (input: Record<string, unknown> = {}) =>
      tool<{ useId: string; onHand: number }>(
        "useMine",
        { placeId: van, partId: hose, quantity: 2, usedOn: "12 Example Street", ...input },
        tradie,
      );
    // A crew account of another pack's role has no Stock permission until an admin ticks it.
    expect((await refusal(use({ requestId: unique("use-") }))).code).toBe("forbidden");
    await run(
      "user.setPermissions",
      { id: tradie.id, permissions: ["stockkeeping:use"] },
      staff(admin),
    );
    const requestId = unique("use-");
    const used = await use({ requestId });
    expect(used.onHand).toBe(4);
    expect(await at(hose, van)).toBe(4);
    // Sent again, nothing more is taken.
    expect((await use({ requestId })).useId).toBe(used.useId);
    expect(await at(hose, van)).toBe(4);
    expect((await ledger(hose, van))[0]).toMatchObject({ kind: "used", quantity: -2 });
    // More than the van has, and a place they do not hold: the tool's own refusals.
    const tooMany = await refusal(use({ quantity: 5, requestId: unique("use-") }));
    expect(tooMany.details).toMatchObject({ rule: "not_enough", onHand: 4 });
    expect((await refusal(use({ placeId: warehouse, requestId: unique("use-") }))).inner).toBe(
      "forbidden",
    );
    expect(await at(hose, warehouse)).toBe(10);
    // A record write never takes stock: nobody makes a use by hand.
    expect(
      (
        await refusal(
          run(
            "record.create",
            { object: "stockkeeping.use", values: { part: hose, place: van, quantity: 1 } },
            staff(admin),
          ),
        )
      ).code,
    ).toBe("invalid_input");
    expect(await at(hose, van)).toBe(4);

    const back = await tool<{ putBackId: string; onHand: number }>(
      "putBackMine",
      { useId: used.useId },
      tradie,
    );
    expect(back.onHand).toBe(6);
    expect((await ledger(hose, van))[0]).toMatchObject({ kind: "returned", quantity: 2 });
    // Once for a use.
    expect(
      (await tool<{ putBackId: string }>("putBackMine", { useId: used.useId }, tradie)).putBackId,
    ).toBe(back.putBackId);
    expect(await at(hose, van)).toBe(6);
  });

  it("the stockroom role counts and reads no person", async () => {
    expect((await refusal(run("person.list", {}, staff(storeperson)))).code).toBe("forbidden");
    expect(
      (
        await refusal(
          run("record.create", { object: PART, values: { name: "x" } }, staff(storeperson)),
        )
      ).code,
    ).toBe("forbidden");
  });

  it("an assistant's finish waits for a person", async () => {
    const { van, hose } = await stocked();
    const { stocktakeId } = await start(van);
    await count(stocktakeId, hose, 5);
    const asked = await run<{ status?: string }>(
      "x.stockkeeping.finishStocktake",
      { stocktakeId },
      assistant(admin),
    ).catch((error: { code?: string }) => ({ status: error.code }));
    expect(asked.status).not.toBe("ok");
    expect(await at(hose, van)).toBe(6);
  });
});

describe("a transfer between places (ADR 1890)", () => {
  interface Transfer {
    id: string;
    state: string;
    short: number;
    belowMinimum: boolean;
    sendBy: string[];
    lines: { partId: string; quantity: number; arrived: number | null; atFrom: number | null }[];
  }
  const ask = (input: Record<string, unknown>) =>
    tool<Transfer>("askTransfer", { requestId: unique("ask-"), ...input });
  interface Listed {
    parts: {
      partId: string;
      minimums: { placeId: string; minimum: number }[];
      moving: { placeId: string; in: number; out: number }[];
    }[];
  }
  const listed = async (part: string) =>
    (await tool<Listed>("stockList", {})).parts.find((p) => p.partId === part);

  it("moves stock only as it is sent and as it is received", async () => {
    const { warehouse, van, hose, tape } = await stocked();
    await create("stockkeeping.holder", { place: warehouse, staff: storeperson.id });
    const requestId = unique("ask-");
    const input = {
      fromId: warehouse,
      toId: van,
      lines: [
        { partId: hose, quantity: 3 },
        { partId: tape, quantity: 2 },
      ],
      requestId,
    };
    const asked = await tool<Transfer>("askTransfer", input);
    expect(asked).toMatchObject({ state: "asked", sendBy: [storeperson.id] });
    expect(asked.lines.find((l) => l.partId === hose)).toMatchObject({ quantity: 3, atFrom: 10 });
    // Asked twice (a press sent again): one transfer.
    expect((await tool<Transfer>("askTransfer", input)).id).toBe(asked.id);
    // Asking moves nothing; the list says what is asked to go and on its way.
    expect([await at(hose, warehouse), await at(hose, van)]).toEqual([10, 6]);
    expect((await listed(hose))?.moving).toEqual(
      expect.arrayContaining([
        { placeId: warehouse, in: 0, out: 3 },
        { placeId: van, in: 3, out: 0 },
      ]),
    );

    const sent = await tool<Transfer>("sendTransfer", { transferId: asked.id });
    expect(sent.state).toBe("sent");
    expect([await at(hose, warehouse), await at(hose, van)]).toEqual([7, 6]);
    expect([await at(tape, warehouse), await at(tape, van)]).toEqual([2, 2]);
    expect((await ledger(hose, warehouse))[0]).toMatchObject({ kind: "moved_out", quantity: -3 });
    // Sent again, nothing more leaves.
    await tool("sendTransfer", { transferId: asked.id });
    expect(await at(hose, warehouse)).toBe(7);
    expect((await listed(hose))?.moving).toEqual([{ placeId: van, in: 3, out: 0 }]);

    // One hose did not arrive: two are added, and the third is in neither place.
    const received = await tool<Transfer>("receiveTransfer", {
      transferId: asked.id,
      arrived: [{ partId: hose, quantity: 2 }],
    });
    expect(received).toMatchObject({ state: "received", short: 1 });
    expect([await at(hose, warehouse), await at(hose, van)]).toEqual([7, 8]);
    expect([await at(tape, warehouse), await at(tape, van)]).toEqual([2, 4]);
    expect((await ledger(hose, van))[0]).toMatchObject({ kind: "moved_in", quantity: 2 });
    // Received again, nothing more is added; and it can no longer be taken back.
    await tool("receiveTransfer", { transferId: asked.id });
    expect(await at(hose, van)).toBe(8);
    expect(
      (await refusal(tool("cancelTransfer", { transferId: asked.id, putBack: true }))).details,
    ).toMatchObject({ rule: "already_received" });
    expect((await listed(hose))?.moving).toEqual([]);
    const lists = await tool<{ open: Transfer[]; ended: Transfer[] }>("transfers", {});
    expect(lists.open.some((t) => t.id === asked.id)).toBe(false);
    expect(lists.ended.find((t) => t.id === asked.id)).toMatchObject({ state: "received" });
  });

  it("refuses more than the place has to give, and a minimum holds nothing up", async () => {
    const { warehouse, van, hose } = await stocked();
    await tool("setMinimum", { placeId: warehouse, partId: hose, minimum: 8 });
    await tool("setMinimum", { placeId: warehouse, partId: hose, minimum: 6 });
    expect((await listed(hose))?.minimums).toEqual([{ placeId: warehouse, minimum: 6 }]);
    const line = (quantity: number) => ({
      fromId: warehouse,
      toId: van,
      lines: [{ partId: hose, quantity }],
    });
    expect((await refusal(ask(line(11)))).details).toMatchObject({
      rule: "not_enough",
      canGive: 10,
    });
    // Five leaves the warehouse with 5, below its minimum of 6: asked for and sent all the same.
    const first = await ask(line(5));
    expect(first.belowMinimum).toBe(false);
    // What is already asked to leave counts: five are left to give.
    expect((await refusal(ask(line(6)))).details).toMatchObject({ rule: "not_enough", canGive: 5 });
    const sent = await tool<Transfer>("sendTransfer", { transferId: first.id });
    expect(sent).toMatchObject({ state: "sent", belowMinimum: true });
    expect(await at(hose, warehouse)).toBe(5);
  });

  it("is taken back before it is sent, and put back only on purpose after", async () => {
    const { warehouse, van, hose } = await stocked();
    const line = { fromId: warehouse, toId: van, lines: [{ partId: hose, quantity: 4 }] };
    const undone = await ask(line);
    expect(await tool<Transfer>("cancelTransfer", { transferId: undone.id })).toMatchObject({
      state: "cancelled",
    });
    expect((await refusal(tool("sendTransfer", { transferId: undone.id }))).details).toMatchObject({
      rule: "cancelled",
    });
    expect((await listed(hose))?.moving).toEqual([]);

    const sent = await ask(line);
    await tool("sendTransfer", { transferId: sent.id });
    expect(await at(hose, warehouse)).toBe(6);
    // Undo after it was sent: refused, and nothing moves.
    const late = await refusal(tool("cancelTransfer", { transferId: sent.id }));
    expect(late.details).toMatchObject({ rule: "already_sent", sentByName: "Sam Store" });
    expect([await at(hose, warehouse), await at(hose, van)]).toEqual([6, 6]);
    // Cancelled on purpose: every part goes back where it came from, by rows of its own.
    const back = await tool<Transfer>("cancelTransfer", { transferId: sent.id, putBack: true });
    expect(back.state).toBe("returned");
    expect([await at(hose, warehouse), await at(hose, van)]).toEqual([10, 6]);
    expect((await ledger(hose, warehouse))[0]).toMatchObject({ kind: "moved_in", quantity: 4 });
    await tool("cancelTransfer", { transferId: sent.id, putBack: true });
    expect(await at(hose, warehouse)).toBe(10);
    expect((await refusal(tool("receiveTransfer", { transferId: sent.id }))).details).toMatchObject(
      { rule: "already_returned" },
    );
    expect(await at(hose, van)).toBe(6);
  });

  it("sends what the place has when it has fewer, and the rest stays asked for", async () => {
    const { warehouse, van, hose, tape } = await stocked();
    const asked = await ask({
      fromId: warehouse,
      toId: van,
      lines: [
        { partId: hose, quantity: 8 },
        { partId: tape, quantity: 2 },
      ],
    });
    await adjust(hose, warehouse, -5);
    await adjust(tape, warehouse, -4);
    // Five hoses and no tape are left: the five go, and three hoses and the tape wait.
    const sent = await tool<Transfer & { restOf: string | null; items: number }>("sendTransfer", {
      transferId: asked.id,
    });
    expect(sent).toMatchObject({ state: "sent", items: 5 });
    expect(sent.lines).toMatchObject([{ partId: hose, quantity: 5 }]);
    expect([await at(hose, warehouse), await at(hose, van)]).toEqual([0, 6]);
    const lists = await tool<{ open: (Transfer & { restOf: string | null })[] }>("transfers", {});
    const rest = lists.open.find((t) => t.restOf === asked.id);
    expect(rest?.state).toBe("asked");
    expect(rest?.lines.map((l) => [l.partId, l.quantity]).sort()).toEqual(
      [
        [hose, 3],
        [tape, 2],
      ].sort(),
    );
    expect((await listed(hose))?.moving).toEqual(
      expect.arrayContaining([
        { placeId: warehouse, in: 0, out: 3 },
        { placeId: van, in: 8, out: 0 },
      ]),
    );
    // Sent again, nothing more leaves and there is still one rest.
    await tool("sendTransfer", { transferId: asked.id });
    expect((await tool<{ open: Transfer[] }>("transfers", {})).open).toHaveLength(
      lists.open.length,
    );
    // The rest cannot go while the warehouse has none of either.
    const none = await refusal(tool("sendTransfer", { transferId: rest?.id }));
    expect(none.details).toMatchObject({ rule: "not_enough" });
    // The five that went are received as any transfer is.
    await tool("receiveTransfer", { transferId: asked.id });
    expect(await at(hose, van)).toBe(11);
  });

  it("asks only for what its key was made for, and is received once", async () => {
    const { warehouse, van, hose } = await stocked();
    const line = (quantity: number) => ({
      fromId: warehouse,
      toId: van,
      lines: [{ partId: hose, quantity }],
    });
    const requestId = unique("ask-");
    const asked = await ask({ ...line(4), requestId });
    expect((await ask({ ...line(4), requestId })).id).toBe(asked.id);
    await expect(ask({ ...line(9), requestId })).rejects.toThrow(/another transfer/);
    await tool("sendTransfer", { transferId: asked.id });
    // Received once, whatever is asked after.
    await tool("receiveTransfer", { transferId: asked.id });
    await tool("receiveTransfer", { transferId: asked.id });
    expect(await at(hose, van)).toBe(10);
    const late = await refusal(tool("cancelTransfer", { transferId: asked.id, putBack: true }));
    expect(late.details).toMatchObject({ rule: "already_received" });
    expect([await at(hose, warehouse), await at(hose, van)]).toEqual([6, 10]);
  });

  it("is sent and received from the phone by whoever holds each place, with Undo", async () => {
    const { warehouse, van, hose } = await stocked();
    await create("stockkeeping.holder", { place: van, staff: tradie.id, name: tradie.name });
    await run(
      "user.setPermissions",
      { id: tradie.id, permissions: ["stockkeeping:use"] },
      staff(admin),
    );
    type Mine = { transfer: Transfer; undoUntil: string };
    const line = (fromId: string, toId: string, quantity: number) => ({
      fromId,
      toId,
      lines: [{ partId: hose, quantity }],
    });
    // The warehouse sends four to the van; the tradie holds the van, not the warehouse.
    const coming = await ask(line(warehouse, van, 4));
    expect((await refusal(tool("sendMine", { transferId: coming.id }, tradie))).inner).toBe(
      "forbidden",
    );
    await tool("sendTransfer", { transferId: coming.id });
    const mine = await tool<{ placeIds: string[]; open: Transfer[] }>("myTransfers", {}, tradie);
    expect(mine.placeIds).toContain(van);
    expect(mine.open.find((t) => t.id === coming.id)?.lines[0]).toMatchObject({ atFrom: null });

    // Three arrived: received, then undone, and the van is as it was with the transfer still sent.
    const got = await tool<Mine>(
      "receiveMine",
      { transferId: coming.id, arrived: [{ partId: hose, quantity: 3 }] },
      tradie,
    );
    expect(got.transfer).toMatchObject({ state: "received", short: 1 });
    expect(await at(hose, van)).toBe(9);
    const undone = await tool<Transfer>("undoReceiveMine", { transferId: coming.id }, tradie);
    expect(undone).toMatchObject({ state: "sent", short: 0 });
    expect(await at(hose, van)).toBe(6);
    expect((await ledger(hose, van))[0]).toMatchObject({ kind: "moved_out", quantity: -3 });
    expect((await listed(hose))?.moving).toEqual([{ placeId: van, in: 4, out: 0 }]);
    await tool("undoReceiveMine", { transferId: coming.id }, tradie);
    expect(await at(hose, van)).toBe(6);
    // Received again, all four this time.
    const again = await tool<Mine>("receiveMine", { transferId: coming.id }, tradie);
    expect(again.transfer).toMatchObject({ state: "received", short: 0 });
    expect(await at(hose, van)).toBe(10);

    // The van is asked to send two back. Sent, undone (asked for again), sent, then cancelled.
    const going = await ask(line(van, warehouse, 2));
    const sent = await tool<Mine>("sendMine", { transferId: going.id }, tradie);
    expect(sent.transfer.state).toBe("sent");
    expect(await at(hose, van)).toBe(8);
    const asked = await tool<Transfer>("undoSendMine", { transferId: going.id }, tradie);
    expect(asked.state).toBe("asked");
    expect(asked.id).not.toBe(going.id);
    expect(await at(hose, van)).toBe(10);
    expect((await tool<Transfer>("undoSendMine", { transferId: going.id }, tradie)).id).toBe(
      asked.id,
    );
    expect(await at(hose, van)).toBe(10);
    await tool("sendMine", { transferId: asked.id }, tradie);
    expect(await at(hose, van)).toBe(8);
    const back = await tool<Transfer>("cancelMine", { transferId: asked.id }, tradie);
    expect(back.state).toBe("returned");
    expect(await at(hose, van)).toBe(10);
    // A part used since a receipt: the van cannot give it back, so the undo is refused.
    const more = await ask(line(warehouse, van, 2));
    await tool("sendTransfer", { transferId: more.id });
    await tool("receiveMine", { transferId: more.id }, tradie);
    await adjust(hose, van, -11);
    const used = await refusal(tool("undoReceiveMine", { transferId: more.id }, tradie));
    expect(used.details).toMatchObject({ rule: "used_since" });
    expect(await at(hose, van)).toBe(1);
  }, 90_000);

  it("is asked for from the phone by whoever holds the van, and cancelled by them until it is sent", async () => {
    const { warehouse, van, hose, trap } = await stocked();
    await create("stockkeeping.holder", { place: van, staff: tradie.id, name: tradie.name });
    await run(
      "user.setPermissions",
      { id: tradie.id, permissions: ["stockkeeping:use"] },
      staff(admin),
    );
    const askMine = (partId: string, quantity: number, toId = van) =>
      tool<Transfer>(
        "askMine",
        { toId, fromId: warehouse, lines: [{ partId, quantity }], requestId: unique("mine-") },
        tradie,
      );
    // A place they do not hold is refused.
    expect((await refusal(askMine(hose, 1, warehouse))).inner).toBe("forbidden");

    // The warehouse has none of the trap: the request still goes through.
    const none = await askMine(trap, 3);
    expect(none).toMatchObject({ state: "asked", items: 3 });
    const made = await askMine(hose, 4);
    type ToAsk = { parts: { id: string; onHand: number; atFrom: number; asked: number }[] };
    const list = await tool<ToAsk>(
      "partsToAsk",
      { placeId: van, fromId: warehouse, search: "Flexi hose" },
      tradie,
    );
    expect(list.parts.find((p) => p.id === hose)).toMatchObject({
      onHand: 6,
      atFrom: 10,
      asked: 4,
    });
    const mine = await tool<{ askedByMe: string[] }>("myTransfers", {}, tradie);
    expect(mine.askedByMe).toEqual(expect.arrayContaining([none.id, made.id]));

    // Their own request is cancelled; the office's is not theirs to cancel.
    const office = await ask({
      fromId: warehouse,
      toId: van,
      lines: [{ partId: hose, quantity: 1 }],
    });
    expect((await refusal(tool("cancelAskMine", { transferId: office.id }, tradie))).inner).toBe(
      "forbidden",
    );
    expect((await tool<Transfer>("cancelAskMine", { transferId: none.id }, tradie)).state).toBe(
      "cancelled",
    );
    // Sent by the warehouse, it is too late.
    await tool("sendTransfer", { transferId: made.id });
    const late = await refusal(tool("cancelAskMine", { transferId: made.id }, tradie));
    expect(late.details).toMatchObject({ rule: "already_sent" });
    expect([await at(hose, warehouse), await at(hose, van)]).toEqual([6, 6]);
  }, 90_000);

  it("is never sent or received by a record write, and an assistant's send waits", async () => {
    const { warehouse, van, hose } = await stocked();
    const asked = await ask({
      fromId: warehouse,
      toId: van,
      lines: [{ partId: hose, quantity: 1 }],
    });
    expect(
      (
        await refusal(
          run(
            "record.update",
            { object: "stockkeeping.transfer", id: asked.id, values: { state: "sent" } },
            staff(admin),
          ),
        )
      ).code,
    ).toBe("invalid_input");
    expect(await at(hose, warehouse)).toBe(10);
    const waiting = await run<{ status?: string }>(
      "x.stockkeeping.sendTransfer",
      { transferId: asked.id },
      assistant(admin),
    ).catch((error: { code?: string }) => ({ status: error.code }));
    expect(waiting.status).toBe("pending_approval");
    expect(await at(hose, warehouse)).toBe(10);
  });
});
