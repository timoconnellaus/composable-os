// Stage 183 (ADRs 2431 to 2434): the Ticketing pack's own events in the host, with real Postgres.
//
//   1  a free ticket takes a place, is given with no payment, and can be given up
//   2  who is coming: the buyer, their children and named guests; the price each of them pays
//   3  the most one person, one booking and one group may have, for two orders at once too
//   4  a group of six: one payment, six people, six waivers, each guest by their own link
//   5  giving a place up: money, credit, nothing, exactly as it was shown; the rest keep theirs
//   6  pay what you like, and a gift to a cause on its own line
import { jsonColumn } from "@composable-os/db";
import { toManifest, validateManifest } from "@composable-os/sdk";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import ticketing from "../../../packs/ticketing/index.ts";
import {
  type ActingUser,
  loadOrderRow,
  memoryEventSink,
  newId,
  runRefundsDue,
  sendFamilyMail,
} from "../src/index.ts";
import { publishAgreement } from "./agreement-fixtures.ts";
import { connectMail, mailDouble } from "./agreement-mail-double.ts";
import { rawSql } from "./database.ts";
import { extId, reconcile } from "./extension-helpers.ts";
import { context, createUser, db, unique } from "./helpers.ts";
import {
  type Buyer,
  CURRENCY,
  createBuyer,
  outside,
  PUBLIC,
  refusal,
  run,
} from "./order-fixtures.ts";
import { paymentsDouble } from "./payments-double.ts";
import { planPricesFixture } from "./plan-prices-fixture.ts";
import { schedules } from "./plan-schedule.ts";

const GYM = extId("evt");
const PLAN = `${GYM}.plan`;
const PRICE = `${GYM}.price`;
const EVENT = "ticketing.event";
const TYPE = "ticketing.tickettype";
const TICKET = "ticketing.ticket";
const RETURN = "https://gym.example.com/account";
const HOUR = 3_600_000;

let events: ReturnType<typeof memoryEventSink>;
const START = new Date().toISOString();
let now = START;
const clock = () => new Date(now);
const payments = paymentsDouble(() => events);
const mail = mailDouble(payments.runtime);
const runtime = { ...mail.runtime, appOrigin: async () => "https://gym.example.com" };
const with_ = () => ({ integrations: runtime, events, clock });
const Schedule = schedules({
  get now() {
    return now;
  },
  set now(at) {
    now = at;
  },
  payments,
  events: () => events,
});
let admin: ActingUser;
let member: Buyer;
let other: Buyer;

const staff = () => context(admin, with_());
const as = (buyer: Buyer) => outside(buyer.principal, with_());
const visitor = () => outside(PUBLIC, with_());
type Ctx = Parameters<typeof run>[2];
const create = async (object: string, values: Record<string, unknown>) =>
  ((await run("record.create", { object, values }, staff())) as { id: string }).id;
const inHours = (hours: number) => new Date(Date.parse(now) + hours * HOUR).toISOString();

/** An event on sale with one ticket type. */
async function onSale(
  type: Record<string, unknown> = {},
  event: Record<string, unknown> = {},
): Promise<{ event: string; type: string }> {
  const id = await create(EVENT, {
    name: unique("Open day"),
    timezone: "Australia/Sydney",
    startsAt: inHours(24 * 30),
    ...event,
  });
  const typeId = await create(TYPE, {
    event: id,
    name: "Entry",
    price: 15,
    memberPrice: 0,
    ...type,
  });
  await run("record.update", { object: EVENT, id, values: { status: "on_sale" } }, staff());
  return { event: id, type: typeId };
}
interface Started {
  id: string;
  total: number;
  lines: { title: string; object: string; quantity: number; unitPrice: number }[];
}
const start = (ctx: Ctx, id: string, line: Record<string, unknown> = {}, more = {}) =>
  run<Started>("order.start", { lines: [{ object: TYPE, id, ...line }], ...more }, ctx);
async function pay(ctx: Ctx, order: Started): Promise<void> {
  await run("order.checkout", { id: order.id, returnUrl: RETURN }, ctx);
  if (order.total) await payments.providerPays(order.id);
}
/** Books and pays. */
async function book(who: Buyer, id: string, line: Record<string, unknown> = {}) {
  const order = await start(as(who), id, line);
  await pay(as(who), order);
  return order;
}
const taken = async (id: string) =>
  Number(
    (
      await rawSql.first<{ taken: number }>(
        "SELECT taken FROM core_capacity WHERE object_type = ? AND record_id = ?",
        TYPE,
        id,
      )
    )?.taken,
  );
interface Coming {
  id: string;
  kind: string;
  name: string | null;
  record: { object: string; id: string } | null;
  link: string;
}
const coming = async (ctx: Ctx, orderId: string) =>
  (await run<{ people: Coming[] }>("order.people", { orderId }, ctx)).people;
const state = async (id: string) =>
  (await run<{ values: Record<string, unknown> }>("record.get", { object: TICKET, id }, staff()))
    .values;
interface Quote {
  gives: "money" | "credit" | "nothing" | null;
  amount: number;
  paid: number;
  reason: string | null;
  steps: { gives: string; amount: number }[];
}
const quote = (ctx: Ctx, id: string) =>
  run<Quote>("order.pullOutQuote", { object: TICKET, id }, ctx);
const giveUp = async (who: Buyer, id: string) => {
  const { gives, amount } = await quote(as(who), id);
  return run<{ gives: string; amount: number; byHand: number }>(
    "order.pullOut",
    { object: TICKET, id, expect: { gives, amount } },
    as(who),
  );
};
const credit = async (who: Buyer) =>
  Number(
    (
      await rawSql.first<{ balance: number }>(
        "SELECT coalesce(sum(balance), 0) AS balance FROM core_stored_value WHERE person_id = ?",
        who.principal.personId,
      )
    )?.balance,
  );
const ticketsOf = async (ctx: Ctx, orderId: string) =>
  (await coming(ctx, orderId)).map((p) => p.record?.id as string);

/** A child of somebody's, `age` years old. */
async function childOf(parent: Buyer, age: number): Promise<string> {
  const person = (await run(
    "person.create",
    { givenName: "Leo", familyName: unique("Fixture") },
    staff(),
  )) as { id: string };
  await run(
    "person.birthDate.set",
    { personId: person.id, birthDate: `${Number(START.slice(0, 4)) - age}-01-01` },
    staff(),
  );
  await run(
    "person.link.add",
    { guardianId: parent.principal.personId, dependantId: person.id },
    staff(),
  );
  return person.id;
}

beforeAll(async () => {
  events = memoryEventSink();
  admin = await createUser("admin");
  for (const m of [planPricesFixture(GYM), toManifest(ticketing)]) {
    expect(validateManifest(m).issues).toEqual([]);
    await reconcile(m);
    await rawSql.run(
      "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'runtime', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
      m.id,
      jsonColumn(m),
      admin.id,
      START,
      START,
    );
  }
  await run(
    "order.settings.update",
    { currency: CURRENCY, returnOrigins: ["https://gym.example.com"] },
    context(admin),
  );
  await payments.connect(admin.id);
  await connectMail(admin);
  const plan = await create(PLAN, { title: "Weekly", status: "on_sale", uses: 3 });
  const priceId = await create(PRICE, {
    title: "Weekly",
    plan,
    amount: 50,
    unit: "week",
    count: 52,
    lengthUnit: "none",
    shown: "shown",
  });
  member = await createBuyer(admin, unique("member"));
  other = await createBuyer(admin, unique("other"));
  const started = await run<{ subscriptionId: string }>(
    "subscription.start",
    { plan: { object: PLAN, id: plan }, priceId, returnUrl: RETURN },
    as(member),
  );
  await new Schedule(started.subscriptionId).paid();
}, 60_000);

beforeEach(() => {
  events = memoryEventSink();
  now = START;
});

describe("a free ticket", () => {
  it("takes a place, is given with no payment, and can be given up until it starts", async () => {
    const { type } = await onSale({ places: 10 });
    const order = await book(member, type);
    expect(order.total).toBe(0);
    const [ticket] = await ticketsOf(as(member), order.id);
    expect(await state(ticket as string)).toMatchObject({
      state: "valid",
      holder: member.principal.personId,
    });
    expect(await taken(type)).toBe(1);
    const paid = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_order_payment WHERE order_id = ?",
      order.id,
    );
    expect(Number(paid?.n)).toBe(0);
    expect(await giveUp(member, ticket as string)).toEqual({
      gives: "nothing",
      amount: 0,
      byHand: 0,
    });
    expect(await state(ticket as string)).toMatchObject({ state: "void" });
    expect(await taken(type)).toBe(0);
    // Given up, they may have one again; and nobody gives up the same one twice.
    expect(await refusal(giveUp(member, ticket as string))).toMatchObject({
      code: "invalid_input",
    });
    await book(member, type);
    expect(await taken(type)).toBe(1);
  });
});

describe("who is coming", () => {
  it("prices each: a member's own is free, their child's and a guest's are not", async () => {
    const { type } = await onSale();
    const leo = await childOf(member, 9);
    const order = await start(as(member), type, {
      people: [{}, { personId: leo }, { name: "Sam Example" }],
    });
    expect(order.total).toBe(3000);
    expect(order.lines.map((l) => [l.quantity, l.unitPrice])).toEqual([
      [1, 0],
      [2, 1500],
    ]);
    await pay(as(member), order);
    const people = await coming(as(member), order.id);
    expect(people.map((p) => [p.kind, p.name !== null, p.link])).toEqual([
      ["self", true, "none"],
      ["child", true, "none"],
      ["guest", true, "to_share"],
    ]);
    const holders = await Promise.all(
      people.map(async (p) => (await state(p.record?.id as string)).holder),
    );
    expect(holders.slice(0, 2)).toEqual([member.principal.personId, leo]);
    expect(new Set(holders).size).toBe(3);
  });

  it("refuses somebody else's child, one person twice, and a guest's web address", async () => {
    const { type } = await onSale();
    const theirs = await childOf(other, 9);
    const asked = (people: unknown[]) => refusal(start(as(member), type, { people }));
    expect(await asked([{ personId: theirs }])).toMatchObject({ code: "not_found" });
    expect(await asked([{}, {}])).toMatchObject({ details: { rule: "people_twice" } });
    expect(await asked([{ name: "win.example/prize" }])).toMatchObject({
      details: { rule: "name_web_address" },
    });
    const same = { name: "Sam", email: "sam@visitors.example" };
    expect(await asked([same, { ...same, name: "Kim" }])).toMatchObject({
      details: { rule: "people_twice" },
    });
  });

  it("asks each child's age, and nothing of a guest", async () => {
    const { type } = await onSale({ agesFrom: 12 });
    const leo = await childOf(other, 9);
    expect(await refusal(start(as(other), type, { people: [{ personId: leo }] }))).toMatchObject({
      details: { rule: "ages" },
    });
    await run(
      "person.birthDate.set",
      { personId: other.principal.personId, birthDate: "1990-01-01" },
      staff(),
    );
    expect((await start(as(other), type, { people: [{}, { name: "Sam" }] })).total).toBe(3000);
  });
});

describe("what is asked of each person", () => {
  const rule = async (going: Promise<unknown>) => (await refusal(going)).details;
  const guest = { name: "Sam" };

  it("refuses the buyer, or the child, who is suspended, and lets staff past with a reason", async () => {
    const { type } = await onSale();
    const buyer = await createBuyer(admin, unique("held"));
    const leo = await childOf(buyer, 9);
    const day = inHours(240).slice(0, 10);
    const suspend = (personId: string) =>
      run(
        "warning.give",
        { personId, does: "suspend", about: "Fixture reason", until: day, message: "Told." },
        staff(),
      );
    await suspend(leo);
    expect(await rule(start(as(buyer), type, { people: [{}, { personId: leo }] }))).toMatchObject({
      rule: "person_on_hold",
    });
    // Nobody else on the same booking is.
    expect((await start(as(buyer), type, { people: [{}, guest] })).total).toBe(3000);
    const other_ = await onSale();
    const past = (reason?: string) =>
      start(
        staff(),
        other_.type,
        { people: [{ personId: leo }] },
        {
          email: buyer.email,
          anyway: { rules: ["person_on_hold"], ...(reason ? { reason } : {}) },
        },
      );
    expect(await rule(past())).toMatchObject({ rule: "anyway_reason" });
    expect((await past("Their parent rang")).lines).toHaveLength(1);
    await suspend(buyer.principal.personId);
    const third = await onSale();
    expect(await rule(start(as(buyer), third.type, { people: [{}] }))).toMatchObject({
      rule: "person_on_hold",
    });
  });

  it("holds the one with a health answer to sort out, not who books for others", async () => {
    const buyer = await createBuyer(admin, unique("health"));
    const leo = await childOf(buyer, 9);
    const { type } = await onSale();
    await run("health.settings.set", { on: true }, staff());
    try {
      await rawSql.run(
        `INSERT INTO core_health_check (id, person_id, source, need, state, opened_at)
         VALUES (?, ?, 'hurt', 'letter', 'open', ?)`,
        newId("healthCheck"),
        leo,
        START,
      );
      expect(
        (await refusal(start(as(buyer), type, { people: [{ personId: leo }] }))).details.rule,
      ).toBe("person_on_hold");
      expect((await start(as(buyer), type, { people: [{}] })).total).toBe(1500);
    } finally {
      await run("health.settings.set", { on: false }, staff());
    }
  });

  it("asks an adult with a young child: who stays, who needs a place, and how many", async () => {
    const buyer = await createBuyer(admin, unique("adult"));
    const [leo, ava, kit] = [
      await childOf(buyer, 9),
      await childOf(buyer, 6),
      await childOf(buyer, 7),
    ];
    const of = (...ids: string[]) => ids.map((personId) => ({ personId }));
    const stays = await onSale({ adultUnder: 13, adultMost: 2 });
    expect(await rule(start(as(buyer), stays.type, { people: of(leo, ava, kit) }))).toMatchObject({
      rule: "adult_full",
      most: 2,
    });
    await start(as(buyer), stays.type, { people: of(leo, ava) });
    // Over every booking they have at it.
    expect(await rule(start(as(buyer), stays.type, { people: of(kit) }))).toMatchObject({
      rule: "adult_full",
    });
    // Another adult comes too.
    await start(as(buyer), stays.type, { people: [...of(kit), guest] });

    const place = await onSale({ adultUnder: 13, adultPlace: "place" });
    const said = await refusal(start(as(buyer), place.type, { people: of(leo) }));
    expect(said.details).toMatchObject({ rule: "adult_place" });
    expect(said.message).toBe("Leo is 9. An adult must come with them. Add one to this booking.");
    const order = await book(buyer, place.type, { people: [{}, ...of(leo)] });
    const [mine, leos] = await ticketsOf(as(buyer), order.id);
    // The adult's place isn't given up while the child has theirs.
    expect(await rule(giveUp(buyer, mine as string))).toMatchObject({
      rule: "adult_has_children",
    });
    await giveUp(buyer, leos as string);
    await giveUp(buyer, mine as string);
  });

  it("two children booked at once never pass what one adult can bring", async () => {
    const buyer = await createBuyer(admin, unique("adult"));
    const children = [await childOf(buyer, 9), await childOf(buyer, 6)];
    const { type } = await onSale({ adultUnder: 13, adultMost: 1, places: 9 });
    const both = await Promise.allSettled(
      children.map((personId) => start(as(buyer), type, { people: [{ personId }] })),
    );
    expect(both.filter((one) => one.status === "fulfilled")).toHaveLength(1);
  });

  it("asks who to call for the buyer and each child, and nothing of a guest", async () => {
    const buyer = await createBuyer(admin, unique("contact"));
    const { type } = await onSale();
    await run("care.updateSettings", { emergency: "needed" }, staff());
    try {
      expect(await rule(start(as(buyer), type, { people: [{}] }))).toMatchObject({
        rule: "emergency_contact_needed",
      });
      expect((await start(as(buyer), type, { people: [guest] })).total).toBe(1500);
    } finally {
      await run("care.updateSettings", { emergency: "off" }, staff());
    }
  });
});

describe("the most there may be", () => {
  it("for one person, one booking and one group, over every order", async () => {
    const { type } = await onSale({}, { mostFamily: 4, mostGuests: 2 });
    const guest = (name: string) => ({ name });
    const limit = async (people: unknown[], who = other) =>
      (await refusal(start(as(who), type, { people }))).details.limit;
    await book(other, type, { people: [{}, guest("Ana")] });
    expect(await limit([{}])).toBe("people_each");
    expect(await limit([guest("Bo"), guest("Cy")])).toBe("people_others");
    const leo = await childOf(other, 9);
    const kit = await childOf(other, 7);
    const ivy = await childOf(other, 5);
    expect(await limit([leo, kit, ivy].map((personId) => ({ personId })))).toBe("people_family");
    await start(as(other), type, { people: [{ personId: leo }, guest("Bo")] });
    expect(await limit([{ personId: kit }])).toBe("people_family");
    const said = await refusal(start(as(other), type, { people: [{ personId: kit }] }));
    expect(said.message).toBe("For more than 4, message us");
    // Staff may let them past, having been shown the rule.
    const past = await start(
      staff(),
      type,
      { people: [{}] },
      { email: other.email, anyway: { rules: ["people_limit"] } },
    );
    expect(past.total).toBe(1500);
  });

  it("two orders at once for the last one: one of them", async () => {
    const { type } = await onSale();
    const both = await Promise.allSettled([start(as(other), type), start(as(other), type)]);
    expect(both.filter((one) => one.status === "fulfilled")).toHaveLength(1);
  });

  it("lets an unpaid one go when its time is over", async () => {
    const { type } = await onSale();
    const order = await start(as(other), type);
    await run("order.cancel", { id: order.id }, as(other));
    expect((await start(as(other), type)).total).toBe(1500);
  });
});

describe("two kinds of ticket with nobody named", () => {
  it("are one for the buyer and one for somebody else, but each event is its own", async () => {
    const { event, type } = await onSale();
    const second = await create(TYPE, { event, name: "Dinner", price: 20 });
    const elsewhere = await onSale();
    const buyer = await createBuyer(admin, unique("kinds"));
    const order = await run<{ id: string }>(
      "order.start",
      { lines: [type, second, elsewhere.type].map((id) => ({ object: TYPE, id, quantity: 1 })) },
      as(buyer),
    );
    const rows = await rawSql.all<{ kind: string }>(
      "SELECT p.kind FROM core_order_person p JOIN core_order_line l ON l.id = p.line_id " +
        "WHERE p.order_id = ? ORDER BY l.position",
      order.id,
    );
    expect(rows.map((row) => row.kind)).toEqual(["self", "guest", "self"]);
  });
});

describe("a group of six", () => {
  it("is one payment and six people, and each guest signs for themselves", async () => {
    const waiver = await publishAgreement((name, input) => run(name, input, staff()), "waiver", {
      points: ["event"],
    });
    try {
      const { type } = await onSale();
      const people = [
        {},
        { name: "Ana Example", email: "ana@visitors.example" },
        ...["Bo", "Cy", "Di", "Ed"].map((name) => ({ name })),
      ];
      expect(await refusal(start(as(other), type, { people }))).toMatchObject({
        details: { rule: "agreements_due" },
      });
      await run(
        "me.agreements.accept",
        { versionId: waiver.versionId, typedName: "Other Example" },
        as(other),
      );
      const order = await book(other, type, { people });
      expect(order.total).toBe(9000);
      const list = await coming(as(other), order.id);
      expect(list.map((p) => p.link)).toEqual([
        "none",
        "emailed",
        ...Array.from({ length: 4 }, () => "to_share"),
      ]);
      await sendFamilyMail({ db: db.query, integrations: runtime });
      const sent = mail.delivered.filter((m) => m.to.includes("ana@visitors.example"));
      expect(sent).toHaveLength(1);
      const links = [
        /https:\S+/.exec(sent[0]?.text ?? "")?.[0] as string,
        ...(await Promise.all(
          list
            .slice(2)
            .map(async (p) =>
              String((await run<{ url: string }>("order.guestLink", { id: p.id }, as(other))).url),
            ),
        )),
      ];
      for (const link of links) {
        const url = new URL(link);
        const open = {
          id: url.pathname.split("/").at(-1) as string,
          token: url.searchParams.get("token") as string,
        };
        const page = await run<{ name: string; signed: boolean; documents: { id: string }[] }>(
          "guest.view",
          open,
          visitor(),
        );
        // One page signs for every kind of link (ADRs 2381 and 2433).
        expect(url.pathname).toBe(`/waiver/${open.id}`);
        expect(page.documents.map((d) => d.id)).toEqual([waiver.versionId]);
        await run(
          "guest.sign",
          {
            ...open,
            adult: true,
            typedName: page.name,
            agreements: [{ versionId: waiver.versionId }],
          },
          visitor(),
        );
        expect(await run("guest.view", open, visitor())).toMatchObject({
          signed: true,
          documents: [],
        });
      }
      const signed = await rawSql.first<{ n: number }>(
        "SELECT count(DISTINCT person_id) AS n FROM core_agreement_acceptance WHERE document_id = ?",
        waiver.id,
      );
      expect(Number(signed?.n)).toBe(6);
      // Whether the one with an address had signed is theirs, not the buyer's.
      expect((await coming(as(other), order.id)).map((p) => p.link)).toEqual([
        "none",
        "emailed",
        ...Array.from({ length: 4 }, () => "signed"),
      ]);
      // A link stops with the place, and a wrong one is not found.
      const url = new URL(links[1] as string);
      const open = { id: url.pathname.split("/").at(-1), token: url.searchParams.get("token") };
      // A child never signs for themselves, on any link.
      const { person_id: bo } = (await rawSql.first<{ person_id: string }>(
        "SELECT person_id FROM core_order_person WHERE id = ?",
        list[2]?.id as string,
      )) as { person_id: string };
      await run(
        "person.birthDate.set",
        { personId: bo, birthDate: `${Number(START.slice(0, 4)) - 12}-01-01` },
        staff(),
      );
      expect(await refusal(run("guest.view", open, visitor()))).toMatchObject({
        details: { rule: "agreement_minor" },
      });
      await giveUp(other, list[2]?.record?.id as string);
      expect(await refusal(run("guest.view", open, visitor()))).toMatchObject({
        code: "not_found",
      });
    } finally {
      await run("agreement.detach", { documentId: waiver.id, points: ["event"] }, staff());
    }
  });
});

describe("giving a place up", () => {
  const steps = { moneyPart: 90 };

  it("money until 7 days before: what was shown is asked for, once, and the rest stay", async () => {
    const { type } = await onSale({ places: 10 }, steps);
    const order = await book(member, type, { people: [{}, { name: "Sam" }] });
    const [mine, sams] = await ticketsOf(as(member), order.id);
    const shown = await quote(as(member), sams as string);
    expect(shown).toMatchObject({ gives: "money", paid: 1500, amount: 1350 });
    expect(shown.steps.map((s) => [s.gives, s.amount])).toEqual([
      ["money", 1350],
      ["credit", 1500],
      ["nothing", 0],
    ]);
    await runRefundsDue(db, with_()); // What other tests left to send back.
    const before = payments.gw.refunds.size;
    expect(await giveUp(member, sams as string)).toMatchObject({ gives: "money", amount: 1350 });
    await runRefundsDue(db, with_());
    const asked = [...payments.gw.refunds.values()].slice(before);
    expect(asked.map((r) => r.amount)).toEqual([1350]);
    await payments.providerRefunds([...payments.gw.refunds.keys()].at(-1) as number);
    expect(await loadOrderRow(db.query, order.id)).toMatchObject({ state: "paid", refunded: 1350 });
    expect(await state(mine as string)).toMatchObject({ state: "valid" });
    expect(await taken(type)).toBe(1);
  });

  it("keeps the free place when all the money has gone back for the paid one", async () => {
    const { type } = await onSale();
    const order = await book(member, type, { people: [{}, { name: "Sam" }] });
    const [mine, sams] = await ticketsOf(as(member), order.id);
    await giveUp(member, sams as string);
    await runRefundsDue(db, with_());
    await payments.providerRefunds([...payments.gw.refunds.keys()].at(-1) as number);
    expect(await loadOrderRow(db.query, order.id)).toMatchObject({ state: "paid", refunded: 1500 });
    expect(await state(mine as string)).toMatchObject({ state: "valid" });
  });

  it("credit until 48 hours before, at once; then nothing; and no more once it starts", async () => {
    const { type } = await onSale({ price: 40, places: 10 });
    const order = await book(other, type, { people: [{}, { name: "Sam" }, { name: "Kim" }] });
    const [first, second, third] = await ticketsOf(as(other), order.id);
    now = inHours(24 * 25);
    const had = await credit(other);
    expect(await quote(as(other), first as string)).toMatchObject({
      gives: "credit",
      amount: 4000,
    });
    // Shown one thing and another by now: refused, and nothing is given up.
    expect(
      await refusal(
        run(
          "order.pullOut",
          { object: TICKET, id: first, expect: { gives: "money", amount: 4000 } },
          as(other),
        ),
      ),
    ).toMatchObject({ details: { rule: "pull_out_changed", gives: "credit", amount: 4000 } });
    await giveUp(other, first as string);
    expect(await credit(other)).toBe(had + 4000);
    expect(await taken(type)).toBe(2);
    now = START;
    now = inHours(24 * 29);
    expect(await giveUp(other, second as string)).toMatchObject({ gives: "nothing", amount: 0 });
    expect(await credit(other)).toBe(had + 4000);
    now = START;
    now = inHours(24 * 31);
    expect(await quote(as(other), third as string)).toMatchObject({
      gives: null,
      reason: "started",
    });
  });

  it("is its buyer's to give up, and staff may give more, or call it off", async () => {
    // Somebody with no credit: it would pay for the order.
    const other = await createBuyer(admin, unique("else"));
    const { event, type } = await onSale();
    await run(
      "record.update",
      { object: EVENT, id: event, values: { moneyDays: null, creditHours: null } },
      staff(),
    );
    const order = await book(other, type, { people: [{}, { name: "Sam" }] });
    const [first, second] = await ticketsOf(as(other), order.id);
    expect(await refusal(quote(as(member), first as string))).toMatchObject({ code: "not_found" });
    expect(await quote(as(other), first as string)).toMatchObject({ gives: null, reason: "staff" });
    expect(await refusal(giveUpAnyway(other, first as string))).toMatchObject({
      details: { rule: "pull_out_not_now" },
    });
    const had = await credit(other);
    expect(
      await run("order.pullOut", { object: TICKET, id: first, give: "credit" }, staff()),
    ).toEqual({ gives: "credit", amount: 1500, byHand: 0 });
    expect(await credit(other)).toBe(had + 1500);
    expect(
      await run("order.pullOut", { object: TICKET, id: second, calledOff: true }, staff()),
    ).toEqual({ gives: "money", amount: 1500, byHand: 0 });
  });

  it("is paid back when it is called off after they were ticked in, once, and only then", async () => {
    const other = await createBuyer(admin, unique("else"));
    const { type } = await onSale();
    const order = await book(other, type);
    const [ticket] = await ticketsOf(as(other), order.id);
    await run(
      "record.update",
      { object: TICKET, id: ticket, from: "valid", values: { state: "used" } },
      staff(),
    );
    const used = { details: { rule: "pull_out_used" } };
    expect(await refusal(giveUpAnyway(other, ticket as string))).toMatchObject(used);
    const back = (how: Record<string, unknown>) =>
      run("order.pullOut", { object: TICKET, id: ticket, ...how }, staff());
    expect(await refusal(back({ give: "money" }))).toMatchObject(used);
    expect(await back({ calledOff: true })).toEqual({ gives: "money", amount: 1500, byHand: 0 });
    expect(await state(ticket as string)).toMatchObject({ state: "void" });
    expect(await refusal(back({ calledOff: true }))).toMatchObject(used);
  });
});
const giveUpAnyway = (who: Buyer, id: string) =>
  run("order.pullOut", { object: TICKET, id, expect: { gives: "nothing", amount: 0 } }, as(who));

describe("pay what you like", () => {
  it("costs what the buyer says, from the least, and starts at what is suggested", async () => {
    const { type } = await onSale({ payWhat: true, payLeast: 5, paySuggested: 20 });
    expect((await start(as(other), type)).total).toBe(2000);
    const again = await onSale({ payWhat: true, payLeast: 5, paySuggested: 20 });
    expect((await start(as(other), again.type, { amount: 700 })).total).toBe(700);
    expect(await refusal(start(as(member), again.type, { amount: 499 }))).toMatchObject({
      details: { rule: "amount_least" },
    });
    const set = await onSale();
    expect(await refusal(start(as(other), set.type, { amount: 100 }))).toMatchObject({
      details: { rule: "amount_not_asked" },
    });
  });

  it("a gift is a line of its own, kept when a place is given up", async () => {
    const { type } = await onSale({}, { cause: "Harbour Rescue" });
    const order = await start(as(member), type, { gift: 1000 });
    expect(order.total).toBe(1000);
    expect(order.lines.map((l) => [l.title, l.unitPrice])).toEqual([
      ["Entry", 0],
      ["Gift to Harbour Rescue", 1000],
    ]);
    await pay(as(member), order);
    const [mine] = await ticketsOf(as(member), order.id);
    expect(await quote(as(member), mine as string)).toMatchObject({ gives: "nothing", amount: 0 });
    const none = await onSale();
    expect(await refusal(start(as(member), none.type, { gift: 1000 }))).toMatchObject({
      details: { rule: "gift_not_asked" },
    });
  });
});

describe("a guest's address", () => {
  const link = (ctx: Ctx, id: string | undefined) =>
    run<{ url: string | null; emailed: boolean }>("order.guestLink", { id }, ctx);

  it("tells the buyer the same when it is one person's, and when several people have it", async () => {
    const { type } = await onSale({ price: 0 });
    const shared = `${unique("shared")}@example.com`;
    // The form and the index refuse the second: a list brought in before the index can hold two.
    await rawSql.run("DROP INDEX IF EXISTS core_person_emails_live_email_uq");
    for (const givenName of ["Kit", "Ivy"]) {
      const { id } = (await run("person.create", { givenName }, staff())) as { id: string };
      await rawSql.run(
        "INSERT INTO core_person_emails (id, person_id, email, is_primary, position, created_at) VALUES (?, ?, ?, true, 0, ?)",
        unique("eml_"),
        id,
        shared,
        START,
      );
    }
    const order = await book(other, type, {
      people: [
        {},
        { name: "Ana Example", email: `${unique("one")}@example.com` },
        { name: "Bo Example", email: shared },
      ],
    });
    const [, one, several] = await coming(as(other), order.id);
    const told = ({ kind, link: how }: Coming) => ({ kind, how });
    expect(told(several as Coming)).toEqual(told(one as Coming));
    // Neither ticket is among the buyer's own.
    const mine = await run<{ items: { id: string }[] }>("my.list", { object: TICKET }, as(other));
    const ids = mine.items.map((ticket) => ticket.id);
    expect(ids).not.toContain(one?.record?.id);
    expect(ids).not.toContain(several?.record?.id);
    // As often as they ask, whether or not the last email has gone, up to the same number.
    for (const guest of [one, several]) {
      for (let n = 1; n < 5; n += 1) {
        expect(await link(as(other), guest?.id)).toEqual({ url: null, emailed: true });
      }
      expect(await refusal(link(as(other), guest?.id))).toMatchObject({ code: "rate_limited" });
    }
    // Staff learn that it leads to nobody.
    expect((await coming(staff(), order.id))[2]?.link).toBe("none");
    expect(await refusal(link(staff(), several?.id))).toMatchObject({
      details: { rule: "guest_nobody" },
    });
  });

  it("is taken for five guests at most from a visitor, whatever the event allows", async () => {
    const { event, type } = await onSale({ price: 0 });
    // As an event made before it had limits.
    await run(
      "record.update",
      { object: EVENT, id: event, values: { mostFamily: null, mostGuests: null } },
      staff(),
    );
    const guests = (count: number, from = 0) =>
      Array.from({ length: count }, (_, n) => ({
        name: `Guest ${n + from}`,
        email: `${unique(`g${n + from}`)}@example.com`,
      }));
    const email = `${unique("visitor")}@example.com`;
    const from = (people: unknown[]) => start(visitor(), type, { people }, { email });
    const refused = { details: { rule: "people_addresses", max: 5 } };
    expect(await refusal(from([{}, ...guests(6)]))).toMatchObject(refused);
    // Without an address nobody is emailed.
    await from([{}, ...guests(5), { name: "No address" }]);
    // The same visitor has none left at this event.
    expect(await refusal(from(guests(1, 9)))).toMatchObject(refused);
    // Somebody signed in has shown their address is theirs.
    expect((await start(as(other), type, { people: [{}, ...guests(6)] })).total).toBe(0);
  });
});

describe("a guest's record, joined or erased", () => {
  const rows = (orderId: string) =>
    rawSql.all<{
      kind: string;
      person_id: string | null;
      name: string | null;
      email: string | null;
    }>(
      "SELECT kind, person_id, name, email FROM core_order_person WHERE order_id = ? ORDER BY kind DESC",
      orderId,
    );

  it.each(["the guest into the member", "the member into the guest"])(
    "ends the link their buyer was given, merging %s",
    async (way) => {
      const { type } = await onSale({ price: 0 });
      const order = await book(other, type, { people: [{}, { name: unique("Sam") }] });
      const place = (await coming(as(other), order.id))[1] as Coming;
      const ask = (ctx: Ctx) => run<{ url: string }>("order.guestLink", { id: place.id }, ctx);
      const url = new URL((await ask(as(other))).url);
      const open = { id: place.id, token: url.searchParams.get("token") };
      expect(await run("guest.view", open, visitor())).toMatchObject({ signed: false });
      const guestId = (await rows(order.id))[1]?.person_id as string;
      const onFile = (await createBuyer(admin, unique("onfile"))).principal.personId;
      const [survivorId, mergedId] =
        way === "the guest into the member" ? [onFile, guestId] : [guestId, onFile];
      await run("person.merge", { survivorId, mergedId }, staff());

      expect((await rows(order.id))[1]?.person_id).toBe(survivorId);
      expect(await refusal(run("guest.view", open, visitor()))).toMatchObject({
        code: "not_found",
      });
      expect((await coming(as(other), order.id))[1]?.link).toBe("none");
      for (const ctx of [as(other), staff()]) {
        expect(await refusal(ask(ctx))).toMatchObject({ details: { rule: "guest_link_ended" } });
      }
    },
  );

  it("follows them when they were two people, and is forgotten with them, the place kept", async () => {
    const { type } = await onSale();
    const email = `${unique("sam")}@example.com`;
    const order = await book(member, type, { people: [{}, { name: "Sam Reddy", email }] });
    const guest = (await rows(order.id))[1];
    expect(guest).toMatchObject({ kind: "guest", name: "Sam Reddy", email });
    const kept = await createBuyer(admin, "kept");
    await run(
      "person.merge",
      { survivorId: kept.principal.personId, mergedId: guest?.person_id },
      staff(),
    );
    expect((await rows(order.id))[1]?.person_id).toBe(kept.principal.personId);

    await run("person.erase", { id: kept.principal.personId }, staff());
    expect(await rows(order.id)).toMatchObject([
      { kind: "self", person_id: member.principal.personId },
      { kind: "guest", person_id: null, name: null, email: null },
    ]);
    expect(await taken(type)).toBe(2);
  });
});
