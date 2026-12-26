// Stage 179 (ADRs 2390 and 2392): what a booking needs, on a fixture class and booking. The host asks,
// prices and refuses, whatever a caller sends; a booking joined from home needs nothing; it closes
// when the class starts; nobody learns what somebody else said. And a paper that states a setting's
// number says it as it was when published. The real packs (web, app, desk, plans, the shop, the
// reminder) are in apps/runner/test/bookings-bring.test.ts. Every clock is injected.
import { GEAR, GEAR_CHOICES, gearChoiceFields, gearFields, knowField } from "@composable-os/sdk";
import { beforeAll, describe, expect, it } from "vitest";
import { numbersChanged, withNumbers } from "../src/agreements/numbers.ts";
import {
  type ActingUser,
  type CustomerPrincipal,
  invoke,
  type OutsideInvocationContext,
} from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, refusal, unique } from "./helpers.ts";

const ext = extId("br");
const [THING, KLASS, BOOKING] = [`${ext}.thing`, `${ext}.klass`, `${ext}.booking`];
const NOW = "2026-03-05T00:00:00.000Z";
const STARTS = "2026-03-10T08:00:00.000Z";
const AFTER = "2026-03-10T08:01:00.000Z";

const fixture = manifest(ext, {
  objects: {
    thing: {
      label: "Thing",
      plural: "Things",
      titleField: "name",
      fields: { name: { type: "text", label: "Name", required: true }, ...gearFields() },
      gear: GEAR,
    },
    klass: {
      label: "Class",
      plural: "Classes",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name", required: true },
        startsAt: { type: "datetime", label: "Starts at" },
        needs: { type: "relation", label: "Gear", to: THING, many: true },
        know: knowField(),
      },
      bring: { gear: "needs", know: "know" },
      public: { read: ["name", "startsAt"] },
    },
    booking: {
      label: "Booking",
      plural: "Bookings",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name" },
        klass: { type: "relation", label: "Class", to: KLASS },
        person: { type: "relation", label: "Person", to: "person" },
        madeBy: { type: "relation", label: "Made by", to: "person", readOnly: true },
        online: { type: "boolean", label: "From home" },
        state: {
          type: "select",
          label: "State",
          options: ["booked", "cancelled"].map((value) => ({ value, label: value })),
        },
        ...gearChoiceFields(),
      },
      states: {
        field: "state",
        initial: "booked",
        moves: [{ from: "booked", to: "cancelled", by: ["customer", "staff"] }],
      },
      customer: {
        field: "person",
        read: ["person", "klass", "state", "online", "gear", "gearDue", "gearPaid"],
        write: ["klass", "online", "gear"],
        createOnly: ["klass", "online"],
        guardians: { write: true, madeBy: "madeBy" },
      },
      bringOf: {
        person: "person",
        of: ["klass"],
        at: "klass.startsAt",
        ...GEAR_CHOICES,
        enter: ["booked"],
        unless: "online",
      },
    },
  },
} as never);

let admin: ActingUser;
let socks: string;
let towel: string;
let klass: string;

const staff = (name: string, input: unknown, now = NOW) =>
  invoke(name as never, input as never, context(admin, { clock: () => new Date(now) })) as Promise<
    Record<string, unknown> & { id: string; values: Record<string, unknown> }
  >;
const create = async (object: string, values: Record<string, unknown>) =>
  (await staff("record.create", { object, values })).id;

/** As a pack's tool calls the host for this customer, or for a visitor. */
const asks =
  (principal: CustomerPrincipal | { kind: "public" }) =>
  (name: string, input: unknown, now = NOW) =>
    invoke(
      name as never,
      input as never,
      {
        principal,
        db,
        origin: { surface: "client" },
        clock: () => new Date(now),
        tool: { extension: ext, tool: "make" },
      } as unknown as OutsideInvocationContext,
    ) as Promise<Record<string, unknown> & { id: string; values: Record<string, unknown> }>;

const someone = async (name: string) => {
  const { id: personId } = await staff("person.create", { givenName: unique(name) });
  const customerId = `cus_${unique("c")}`;
  return { personId, call: asks({ kind: "customer", customerId, personId }) };
};

const said = (...items: [string, string][]) => ({
  items: items.map(([item, way]) => ({ item, way })),
});
const kept = async (id: string) => (await staff("record.get", { object: BOOKING, id })).values;
const options = (values: Record<string, unknown>, more = {}) => ({
  object: BOOKING,
  values,
  ...more,
});

beforeAll(async () => {
  admin = await createUser("admin");
  await reconcile(fixture);
  // The pack as a shipped one, with a tool open to customers and visitors.
  const tools = {
    make: { description: "Book", risk: "write", audiences: ["customer", "public"] },
  };
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    ext,
    JSON.stringify({
      ...fixture,
      tools,
      permissions: { ...fixture.permissions, operations: ["bring.options"] },
    }),
    admin.id,
    NOW,
    NOW,
  );
  socks = await create(THING, { name: "Grip socks", must: true, borrow: true, borrowPrice: 3.5 });
  towel = await create(THING, { name: "Towel", must: false, borrow: true });
  klass = await create(KLASS, {
    name: "Reformer",
    startsAt: STARTS,
    needs: [towel, socks],
    know: { lines: [{ text: "Bring water" }] },
  });
}, 60_000);

describe("what a class needs", () => {
  it("is refused a customer until each must-have is said, and priced by the host", async () => {
    const { call } = await someone("Priya");
    const nothing = await refusal(call("my.create", { object: BOOKING, values: { klass } }));
    expect(nothing).toMatchObject({ code: "invalid_input", details: { rule: "gear" } });
    expect(nothing.message).toBe("Choose an option for grip socks first.");
    const sent = {
      items: [{ item: socks, way: "borrow", price: 0, name: "Mine", must: false }],
    };
    const { id } = await call("my.create", { object: BOOKING, values: { klass, gear: sent } });
    expect(await kept(id)).toMatchObject({
      gear: {
        items: [
          { item: socks, way: "borrow", price: 3.5, name: "Grip socks", must: true },
          { item: towel, name: "Towel" },
        ],
      },
      gearDue: 3.5,
      gearPaid: null,
    });
    // What it comes to is nobody's to write.
    const due = call("my.update", { object: BOOKING, id, values: { gearDue: 0 } });
    expect((await refusal(due)).code).toBe("invalid_input");
  });

  it("asks nothing of one joined from home, whatever was sent with it", async () => {
    const { call } = await someone("Priya");
    const values = { klass, online: true, gear: said([socks, "borrow"]) };
    const { id } = await call("my.create", { object: BOOKING, values });
    const now = await kept(id);
    expect([now.gear, now.gearDue]).toEqual([null, null]);
    expect(await call("bring.options", options({}, { id }))).toMatchObject({ gear: [], due: 0 });
  });

  it("refuses a way that is not offered, and one that is offered no more", async () => {
    const { call } = await someone("Priya");
    const buy = call("my.create", {
      object: BOOKING,
      values: { klass, gear: said([socks, "buy"]) },
    });
    expect((await refusal(buy)).details).toMatchObject({ rule: "gear", changed: true });
  });

  it("never refuses staff: it is kept as not said", async () => {
    const { personId } = await someone("Priya");
    const id = await create(BOOKING, { klass, person: personId });
    expect(await kept(id)).toMatchObject({ gear: { items: [{ item: socks }, { item: towel }] } });
  });

  it("changes until the class starts, never after", async () => {
    const { call } = await someone("Priya");
    const { id } = await call("my.create", {
      object: BOOKING,
      values: { klass, gear: said([socks, "borrow"]) },
    });
    const change = (now?: string) =>
      call("my.update", { object: BOOKING, id, values: { gear: said([socks, "own"]) } }, now);
    expect((await refusal(change(AFTER))).details).toMatchObject({ rule: "gear_closed" });
    await change();
    expect((await kept(id)).gearDue).toBe(0);
  });

  it("keeps the price it was agreed at when the price goes up", async () => {
    const { call } = await someone("Priya");
    const mat = await create(THING, { name: "Mat", must: true, borrow: true, borrowPrice: 2 });
    const own = await create(KLASS, { name: "Mats", startsAt: STARTS, needs: [mat] });
    const { id } = await call("my.create", {
      object: BOOKING,
      values: { klass: own, gear: said([mat, "borrow"]) },
    });
    await staff("record.update", { object: THING, id: mat, values: { borrowPrice: 9 } });
    const price = async (input: object) =>
      ((await call("bring.options", input)).gear as { ways: { way: string; price: number }[] }[])
        .flatMap((g) => g.ways)
        .find((w) => w.way === "borrow")?.price;
    expect(await price(options({}, { id }))).toBe(2);
    expect(await price(options({ klass: own }))).toBe(9);
  });
});

describe("who learns what", () => {
  it("somebody else's booking and answers are not found, by them, a visitor or a stranger's parent", async () => {
    const mine = await someone("Priya");
    const other = await someone("Sam");
    const { id } = await mine.call("my.create", {
      object: BOOKING,
      values: { klass, gear: said([socks, "borrow"], [towel, "own"]) },
    });
    for (const call of [other.call, asks({ kind: "public" })]) {
      for (const more of [{ id }, { personId: mine.personId }]) {
        const values = "id" in more ? {} : { klass };
        const e = await refusal(call("bring.options", options(values, more)));
        expect(e.code).toBe("not_found");
        // As one that does not exist.
        const guess = { [Object.keys(more)[0] as string]: "rec_01GUESSED00000000000000000" };
        expect((await refusal(call("bring.options", options(values, guess)))).code).toBe(
          "not_found",
        );
      }
    }
    // Last time's answer is offered to its own person alone.
    const start = async (call: typeof mine.call) =>
      (
        (await call("bring.options", options({ klass }))).gear as {
          start: string | null;
          last: boolean;
        }[]
      ).map((g) => [g.start, g.last]);
    expect(await start(mine.call)).toEqual([
      ["borrow", true],
      ["own", true],
    ]);
    expect(await start(other.call)).toEqual([
      [null, false],
      [null, false],
    ]);
    expect(await start(asks({ kind: "public" }))).toEqual([
      [null, false],
      [null, false],
    ]);
  });

  it("a parent asks for the child staff linked to them, and the answer is the child's own", async () => {
    const parent = await someone("Priya");
    const child = (await staff("person.create", { givenName: unique("Leo") })).id;
    await staff("person.link.add", { guardianId: parent.personId, dependantId: child });
    const values = { klass, gear: said([socks, "own"], [towel, "borrow"]) };
    await parent.call("my.create", { object: BOOKING, values, forPersonId: child });
    const answer = await parent.call("bring.options", options({ klass }, { personId: child }));
    expect(answer).toMatchObject({
      gear: [{ start: "own" }, { start: "borrow" }],
      know: ["Bring water"],
    });
    expect(await parent.call("bring.options", options({ klass }))).toMatchObject({
      gear: [{ start: null }, { start: null }],
    });
  });

  it("is a pack's tool's to ask, never a caller's own", async () => {
    const input = { object: BOOKING, values: { klass } };
    const direct = invoke("bring.options", input, {
      principal: { kind: "public" },
      db,
      origin: { surface: "client" },
      clock: () => new Date(NOW),
    } as OutsideInvocationContext);
    expect((await refusal(direct)).code).toBe("unknown_operation");
  });
});

describe("a paper that states a number", () => {
  const paper = {
    title: "Terms",
    body: { blocks: [{ content: [{ text: "Cancel {free cancel time} before, {club hours}." }] }] },
    tickLabel: "I agree",
    childTickLabel: null,
    questions: null,
  };
  const at = (words: string) => [{ name: "free cancel time", words, label: "Late cancel from" }];

  it("is published with the words of the day, and is behind once they change", () => {
    const version = withNumbers(paper, at("4 hours"));
    expect(JSON.stringify(version.body)).toContain("Cancel 4 hours before, {club hours}.");
    expect(numbersChanged(paper, version, at("4 hours"))).toEqual([]);
    expect(numbersChanged(paper, version, at("6 hours"))).toEqual(at("6 hours"));
    // One that states none is never behind.
    expect(numbersChanged(version, version, at("6 hours"))).toEqual([]);
  });

  it("is behind when 24 hours becomes 4, or 1.5 becomes 5", () => {
    for (const [before, now] of [
      ["24 hours", "4 hours"],
      ["1.5 hours", "5 hours"],
      ["1 hour 30 minutes", "30 minutes"],
    ] as const) {
      const version = withNumbers(paper, at(before));
      expect(numbersChanged(paper, version, at(now))).toEqual(at(now));
      // The same when the working copy has gained a line since.
      const longer = { ...paper, body: { blocks: [...paper.body.blocks, { content: [] }, "New"] } };
      expect(numbersChanged(longer, version, at(before))).toEqual([]);
    }
    const version = withNumbers(paper, at("24 hours"));
    const longer = { ...paper, body: { blocks: [...paper.body.blocks, "New"] } };
    expect(numbersChanged(longer, version, at("4 hours"))).toEqual(at("4 hours"));
  });

  it("is behind when one of its numbers becomes what another says", () => {
    const two = {
      ...paper,
      body: { blocks: ["Cancel {free cancel time} before.", "Book {booking opens} before."] },
      tickLabel: "I may cancel {free cancel time} before, and book {booking opens} before",
    };
    const say = (cancel: string, opens: string) => [
      ...at(cancel),
      { name: "booking opens", words: opens, label: "Booking opens" },
    ];
    const version = withNumbers(two, say("4 hours", "2 days"));
    expect(numbersChanged(two, version, say("4 hours", "2 days"))).toEqual([]);
    expect(numbersChanged(two, version, say("2 days", "2 days"))).toEqual(at("2 days"));
    // Asked of the one that changed alone, as when staff are told.
    expect(numbersChanged(two, version, at("2 days"))).toEqual(at("2 days"));
    expect(numbersChanged(two, version, at("4 hours"))).toEqual([]);
  });
});
