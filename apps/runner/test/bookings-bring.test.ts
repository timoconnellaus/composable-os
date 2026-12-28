// Stage 179 (ADRs 2390 to 2392) on the shipped packs: what a class needs, what is good to know, the
// house rules, and the numbers a business's own words state. Bookings, Memberships and the Shop in
// the real host and sandbox, with routine email sent to the fake provider.
//
//   - socks at $3.50, added for everybody to start with, come off for someone who has a pair;
//   - a plan with free towels shows $0.00 and charges nothing;
//   - the free cancel time moved from 4 to 6 hours changes every place that states it and no signed
//     paper;
//   - the reminder lists what this person still needs, not what they said they have.
import type {
  CustomerPrincipal,
  ExtensionHost,
  OutsideInvocationContext,
} from "@composable-os/core";
import { refreshSchemaRegistry, runRepeatsDue, runWaitlistDue } from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { runMomentDateRelative } from "../src/automations/schedule.ts";
import Runner from "../src/runner.ts";
import { rawSql } from "./database.ts";
import { executionContext } from "./execution-context.ts";
import { createMember, createMonthlyPlan, db, refusal, run, unique } from "./helpers.ts";
import { waitDelivered } from "./jobs.ts";
import { packFiles } from "./pack-files.ts";
import {
  as,
  book,
  create,
  DAY,
  get,
  givePass,
  HOUR,
  integrations,
  mailTo,
  member,
  rowsFor,
  shippedHost,
  staff,
  useRoutineMail,
} from "./routine-mail-fixture.ts";

const BOOKING = "bookings.booking";
const guest: OutsideInvocationContext = {
  principal: { kind: "public" },
  db,
  integrations,
  extensionHost: shippedHost,
};
const runner = new Runner(executionContext(), env as unknown as Env);

interface Bring {
  gear: {
    id: string;
    name: string;
    must: boolean;
    ways: { way: string; price: number; free: boolean }[];
    said: string | null;
    start: string | null;
    last: boolean;
  }[];
  know: string[];
  rules: { rule: string; more: string | null }[];
  currency: string | null;
  due: number;
  paid: string | null;
}
const bring = (input: Record<string, unknown>, ctx: Parameters<typeof run>[2] = guest) =>
  run<Bring>("x.bookings.whatToBring", input, ctx);
const setting = (values: Record<string, unknown>) =>
  run("extensionSettings.update", { extension: "bookings", values }, staff());
const gearOf = async (id: string | undefined) => {
  const { gear, gearDue, gearPaid } = await get(BOOKING, id as string);
  return { gear, gearDue, gearPaid };
};

async function klassOf(classType: string, extra: Record<string, unknown> = {}) {
  const startsAt = Date.now() + 2 * DAY;
  return create("bookings.class", {
    classType,
    startsAt: new Date(startsAt).toISOString(),
    endsAt: new Date(startsAt + HOUR).toISOString(),
    timezone: "UTC",
    places: 10,
    ...extra,
  });
}

/** A member with a pass that pays for classes. */
async function paying(label: string): Promise<CustomerPrincipal & { email: string }> {
  const who = await member(label);
  await givePass(who.personId);
  return who;
}

async function pay(url: string) {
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

useRoutineMail();

let socks: string;
let towel: string;
let reformer: string;
let studio: string;
let unlimited: string;

beforeAll(async () => {
  // The gym's host, with the shop as well.
  const extensionHost: ExtensionHost = {
    ...shippedHost,
    shipped: async () => [...(await shippedHost.shipped()), { id: "shop", version: "0.1.0" }],
    commitShipped: (id) =>
      id === "shop"
        ? shippedHost.commit({
            id,
            files: packFiles("shop"),
            message: "Shipped shop 0.1.0",
            author: { name: "Composable OS", email: "release@composableos.dev" },
          })
        : shippedHost.commitShipped(id),
  };
  await run("extension.install", { id: "shop", shipped: true }, staff({ extensionHost }));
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
  unlimited = await createMonthlyPlan(staff(), {
    title: unique("Unlimited "),
    price: 60,
    status: "on_sale",
  });
  const item = await create("shop.item", {
    name: "Grip socks",
    whereSold: "in_person",
    category: "Clothing",
  });
  await run("record.publish", { object: "shop.item", id: item }, staff());
  const pair = await create("shop.variant", { item, name: "Grip socks, Medium", price: 15 });
  const save = async (input: Record<string, unknown>) =>
    (await run<{ gearId: string }>("x.bookings.gearSave", input, staff())).gearId;
  socks = await save({
    name: "Grip socks",
    must: true,
    borrow: true,
    borrowPrice: 3.5,
    start: "borrow",
    buyId: pair,
  });
  towel = await save({
    name: "Towel",
    must: false,
    borrow: true,
    borrowPrice: 2,
    freeWith: [unlimited],
  });
  studio = await create("bookings.room", { name: "Studio 2" });
  reformer = await create("bookings.classtype", { name: "Reformer", dropInPrice: 25 });
  await run(
    "x.bookings.bringSave",
    {
      kind: "classType",
      id: reformer,
      gearIds: [socks],
      know: {
        lines: [
          { text: "Arrive", when: "early", amount: 10, unit: "minutes" },
          { text: "No shaving", when: "before", amount: 12, unit: "hours" },
          { text: "Cancel up to {free cancel time} before" },
        ],
      },
    },
    staff(),
  );
  await run(
    "x.bookings.bringSave",
    { kind: "room", id: studio, gearIds: [towel], know: { lines: [{ text: "Bring water" }] } },
    staff(),
  );
}, 180_000);

describe("what a class needs, before it is booked", { timeout: 60_000 }, () => {
  it("shows the class type's and the room's, must-haves first, with prices from the shop", async () => {
    const id = await klassOf(reformer, { room: studio });
    const seen = await bring({ classId: id });
    expect(seen).toMatchObject({ currency: "AUD", due: 0, paid: null });
    expect(seen.gear).toEqual([
      {
        id: socks,
        name: "Grip socks",
        must: true,
        ways: [
          { way: "own", price: 0, free: false },
          { way: "borrow", price: 3.5, free: false },
          { way: "buy", price: 15, free: false },
        ],
        gone: [],
        said: null,
        start: "borrow",
        last: false,
      },
      expect.objectContaining({ id: towel, must: false, start: null }),
    ]);
    expect(seen.know).toEqual([
      "Arrive 10 minutes early",
      "No shaving in the 12 hours before",
      "Cancel up to 1 hour before",
      "Bring water",
    ]);
  });

  it("asks nothing of a class with none", async () => {
    const plain = await create("bookings.classtype", { name: unique("Open gym ") });
    expect(await bring({ classId: await klassOf(plain) })).toMatchObject({
      gear: [],
      know: [],
      rules: [],
    });
  });
});

describe("booking with gear", { timeout: 60_000 }, () => {
  it("refuses a must-have with nothing chosen; I have some is enough, and the $3.50 comes off", async () => {
    const who = await paying("socks");
    const id = await klassOf(reformer);
    expect(await book(who, id)).toMatchObject({
      result: "refused",
      reason: "gear",
      message: "Choose an option for grip socks first.",
    });
    const mine = await book(who, id, { gear: [{ item: socks, way: "own" }] });
    expect(mine.result).toBe("booked");
    expect(await gearOf(mine.bookingId)).toMatchObject({ gearDue: 0, gearPaid: null });
    // Said last time, so it is where they start from the next time.
    const next = await bring({ classId: await klassOf(reformer) }, as(who));
    expect(next.gear[0]).toMatchObject({ start: "own", last: true });
  });

  it("keeps the price the host works out, whatever was sent, to pay at the desk", async () => {
    const who = await paying("borrows");
    const id = await klassOf(reformer);
    const out = await book(who, id, { gear: [{ item: socks, way: "borrow" }] });
    expect(await gearOf(out.bookingId)).toMatchObject({
      gear: { items: [{ item: socks, name: "Grip socks", must: true, way: "borrow", price: 3.5 }] },
      gearDue: 3.5,
      gearPaid: null,
    });
    expect(
      await run(
        "x.bookings.changeGear",
        { bookingId: out.bookingId, gear: [{ item: socks, way: "buy", price: 0.01 }] },
        as(who),
      ),
    ).toMatchObject({ result: "saved", due: 15, paid: null });

    const list = await run<{ gearLine: string; bookings: { gear: unknown[] }[] }>(
      "x.bookings.classList",
      { classId: id },
      staff(),
    );
    expect(list.gearLine).toBe("1 to buy");
    expect(await run("x.bookings.gearPaid", { bookingId: out.bookingId }, staff())).toEqual({
      result: "saved",
      due: 15,
      paid: "at_desk",
    });
    // Paid for: theirs to change at the desk only.
    expect(
      await run(
        "x.bookings.changeGear",
        { bookingId: out.bookingId, gear: [{ item: socks, way: "own" }] },
        as(who),
      ),
    ).toMatchObject({ result: "refused", reason: "paid" });
  });

  it("the desk books without asking, and the class's list says who is still to ask", async () => {
    const id = await klassOf(reformer);
    const who = await paying("desk");
    const out = await run<{ result: string; bookingId: string }>(
      "x.bookings.bookFor",
      { classId: id, personId: who.personId },
      staff(),
    );
    expect(out.result).toBe("booked");
    const list = () =>
      run<{ gearLine: string | null }>("x.bookings.roster", { classId: id }, staff());
    expect((await list()).gearLine).toBe("1 still to ask");
    await run(
      "x.bookings.changeGear",
      { bookingId: out.bookingId, gear: [{ item: socks, way: "borrow" }] },
      staff(),
    );
    expect((await list()).gearLine).toBe("1 to borrow");
  });

  it("a coach is told who needs what and no money, until they hold the desk's grant too", async () => {
    // Minutes away, and the coach's clock at its start, so it is their today whatever the hour.
    const startsAt = new Date(Date.now() + 10 * 60_000);
    const id = await klassOf(reformer, {
      startsAt: startsAt.toISOString(),
      endsAt: new Date(startsAt.getTime() + HOUR).toISOString(),
    });
    const who = await paying("coached");
    const { bookingId } = await run<{ bookingId: string }>(
      "x.bookings.bookFor",
      { classId: id, personId: who.personId, gear: [{ item: socks, way: "borrow" }] },
      staff(),
    );
    expect(bookingId).toEqual(expect.any(String));
    const user = await createMember();
    await run("user.setPackRole", { id: user.id, role: "bookings.staffmember" }, staff());
    const coach = staff({ user: { ...user, role: "viewer" }, clock: () => startsAt });
    const gear = (way: string) => ({ bookingId, gear: [{ item: socks, way }] });

    // Booking someone in, the coach sees what each way costs, as anyone does.
    expect(await bring({ classId: id }, coach)).toMatchObject({
      gear: [{ ways: [{ way: "own" }, { way: "borrow", price: 3.5 }, { way: "buy", price: 15 }] }],
    });
    expect(await bring({ bookingId }, coach)).toMatchObject({
      gear: [{ said: "borrow" }],
      due: null,
      paid: null,
    });
    expect(await run("x.bookings.changeGear", gear("buy"), coach)).toEqual({
      result: "saved",
      due: null,
      paid: null,
    });
    const list = await run<{ bookings: { gear: unknown[] }[]; gearLine: string }>(
      "x.bookings.roster",
      { classId: id },
      coach,
    );
    expect(list.gearLine).toBe("1 to buy");
    expect(list.bookings.map((b) => b.gear)).toEqual([
      [{ item: socks, name: "Grip socks", must: true, way: "buy" }],
    ]);
    expect((await refusal(run("x.bookings.classList", { classId: id }, coach))).code).toBe(
      "forbidden",
    );
    // The host kept the price all the same.
    expect(await gearOf(bookingId)).toMatchObject({ gearDue: 15 });

    await run("user.setPermissions", { id: user.id, permissions: ["bookings:desk"] }, staff());
    expect(await bring({ bookingId }, coach)).toMatchObject({ due: 15, paid: null });
    expect(await run("x.bookings.changeGear", gear("borrow"), coach)).toMatchObject({ due: 3.5 });
    expect(await run("x.bookings.gearPaid", { bookingId }, coach)).toMatchObject({
      due: 3.5,
      paid: "at_desk",
    });
    expect(await bring({ bookingId }, coach)).toMatchObject({ due: 3.5, paid: "at_desk" });
    expect(await run("x.bookings.classList", { classId: id }, coach)).toMatchObject({
      bookings: [{ gear: [{ price: 3.5 }], gearDue: 3.5, gearPaid: "at_desk" }],
    });
  });

  it("a room booked for itself asks too, and what was said moves with it", async () => {
    const { roomId } = await run<{ roomId: string }>(
      "x.bookings.roomSave",
      {
        name: unique("Sauna "),
        bookable: true,
        payThere: true,
        most: 2,
        mostDay: null,
        backToBack: true,
        lengths: [{ minutes: 60, price: 20, otherPrice: 20 }],
      },
      staff(),
    );
    await run(
      "x.bookings.bringSave",
      { kind: "room", id: roomId, gearIds: [socks], know: { lines: [] } },
      staff(),
    );
    const who = await member("sauna");
    const at = (hour: number) =>
      new Date(Math.floor(Date.now() / DAY) * DAY + 3 * DAY + hour * HOUR).toISOString();
    expect((await bring({ roomId }, as(who))).gear).toMatchObject([{ id: socks, must: true }]);
    const room = (more: Record<string, unknown> = {}) =>
      run<{ result: string; reason?: string; roomBookingId: string }>(
        "x.bookings.bookRoom",
        { roomId, startsAt: at(9), payThere: true, ...more },
        as(who),
      );
    expect(await room()).toMatchObject({ result: "refused", reason: "gear" });
    const mine = await room({ gear: [{ item: socks, way: "borrow" }] });
    expect(mine.result).toBe("booked");
    const moved = await run<{ result: string; roomBookingId: string }>(
      "x.bookings.moveRoom",
      { roomBookingId: mine.roomBookingId, startsAt: at(11) },
      as(who),
    );
    expect(moved.result).toBe("booked");
    const of = { roomBookingId: moved.roomBookingId };
    expect(await bring(of, as(who))).toMatchObject({ due: 3.5, paid: null });
    expect(await run("x.bookings.gearPaid", of, staff())).toMatchObject({ paid: "at_desk" });
    const day = await run<{ rooms: { items: Record<string, unknown>[] }[] }>(
      "x.bookings.roomDay",
      { roomId, date: at(11).slice(0, 10) },
      staff(),
    );
    expect(day.rooms[0]?.items).toMatchObject([{ gearDue: 3.5, gearPaid: "at_desk", owes: 20 }]);
  });

  it("yes to a place that came free asks what booking would: gear, and what is to be signed", async () => {
    const kind = await create("bookings.classtype", {
      name: unique("Queue "),
      waitlistWay: "ask",
    });
    await setting({ askQuietFrom: 0, askQuietUntil: 0 });
    const id = await klassOf(kind, { places: 1 });
    const holder = await paying("queueholder");
    const held = await book(holder, id);
    const who = await paying("queuewaits");
    const { bookingId } = await book(who, id);
    // Both are asked for only since they joined the waitlist.
    await run(
      "x.bookings.bringSave",
      { kind: "classType", id: kind, gearIds: [socks], know: { lines: [] } },
      staff(),
    );
    const { id: documentId } = await run<{ id: string }>(
      "agreement.create",
      { title: unique("Fixture waiver "), kind: "waiver" },
      staff(),
    );
    const block = { type: "paragraph", content: [{ type: "text", text: "Fixture text." }] };
    const draft = await run<{ hash: string; rev: number }>(
      "agreement.draft.save",
      { id: documentId, body: { blocks: [block] }, tickLabel: "I have read this fixture" },
      staff(),
    );
    const { version } = await run<{ version: { id: string } }>(
      "agreement.publish",
      { documentId, draftHash: draft.hash, draftRev: draft.rev, number: 1, change: "small" },
      staff(),
    );
    await run("x.bookings.cancel", { bookingId: held.bookingId, confirm: true }, as(holder));
    await runWaitlistDue(db);
    expect((await get(BOOKING, bookingId as string)).answerBy).toBeTruthy();
    const yes = (extra: Record<string, unknown> = {}) =>
      run<Record<string, unknown>>(
        "x.bookings.answerFreePlace",
        { bookingId, yes: true, ...extra },
        as(who),
      );
    const own = { gear: [{ item: socks, way: "own" }] };
    await run("agreement.attach", { documentId, points: ["booking"] }, staff());
    try {
      expect(await refusal(yes(own))).toMatchObject({
        details: { details: { rule: "agreements_due" } },
      });
      await run(
        "me.agreements.accept",
        { versionId: version.id, typedName: "Fixture Name" },
        as(who),
      );
      expect(await yes()).toMatchObject({
        result: "refused",
        reason: "gear",
        message: "Choose an option for grip socks first.",
      });
      expect((await get(BOOKING, bookingId as string)).state).toBe("waiting");
      expect(await yes({ gear: [{ item: socks, way: "borrow" }] })).toMatchObject({
        result: "booked",
      });
      expect(await gearOf(bookingId)).toMatchObject({ gearDue: 3.5, gearPaid: null });
    } finally {
      await run("agreement.retire", { documentId }, staff());
    }
  });

  it("a class every week asks once and keeps the answer; what is bought is bought once", async () => {
    const band = await run<{ gearId: string }>(
      "x.bookings.gearSave",
      { name: "Band", must: true, borrow: true, borrowPrice: 1 },
      staff(),
    );
    const type = await create("bookings.classtype", { name: unique("Weekly ") });
    await run(
      "x.bookings.bringSave",
      { kind: "classType", id: type, gearIds: [socks, band.gearId], know: { lines: [] } },
      staff(),
    );
    await setting({ opensDays: 14, repeatAllowed: "everyone" });
    const day = (days: number, hour: number) =>
      new Date(Math.floor(Date.now() / DAY + days) * DAY + hour * HOUR).toISOString();
    const on = (days: number) => klassOf(type, { startsAt: day(days, 10), endsAt: day(days, 11) });
    const [first] = [await on(2), await on(9), await on(16), await on(23)];
    const who = await paying("weekly-gear");
    const set = (gear?: { item: string; way: string }[]) =>
      run<{ result: string; reason?: string }>(
        "x.bookings.repeatSet",
        { classId: first, ...(gear ? { gear } : {}) },
        as(who),
      );
    const theirs = async () =>
      (
        await run<{ items: { id: string }[] }>(
          "record.list",
          { object: BOOKING, filter: { field: "person", op: "eq", value: who.personId } },
          staff(),
        )
      ).items;
    // Not said: nothing is booked and nothing is set.
    expect(await set()).toMatchObject({ result: "refused", reason: "gear" });
    expect(await theirs()).toEqual([]);
    expect(
      await set([
        { item: socks, way: "buy" },
        { item: band.gearId, way: "borrow" },
      ]),
    ).toMatchObject({ result: "set" });
    // Said another way for one class on its own: the weekly one's answer is its own.
    const once = await klassOf(type, { startsAt: day(3, 15), endsAt: day(3, 16) });
    await book(who, once, {
      gear: [
        { item: socks, way: "borrow" },
        { item: band.gearId, way: "own" },
      ],
    });
    const tick = (days: number) =>
      runRepeatsDue(db, { clock: () => new Date(Date.parse(day(days, 10)) + 60_000), max: 200 });
    const weekly = async () => {
      const rows = await Promise.all((await theirs()).map(({ id }) => get(BOOKING, id)));
      return Promise.all(
        rows
          .filter((row) => row.class !== once)
          .map(async (row) => ({
            at: String((await get("bookings.class", row.class as string)).startsAt),
            due: row.gearDue,
            ways: (row.gear as { items: { way?: string }[] }).items.map((i) => i.way ?? null),
          })),
      ).then((all) => all.sort((a, b) => a.at.localeCompare(b.at)).map(({ at, ...one }) => one));
    };
    await tick(2);
    // Priced each week: the socks once, the band every time.
    expect(await weekly()).toEqual([
      { due: 16, ways: ["buy", "borrow"] },
      { due: 1, ways: ["own", "borrow"] },
      { due: 1, ways: ["own", "borrow"] },
    ]);
    // Bands are lent no more: the week is still booked, and who has one is asked again.
    await run(
      "x.bookings.gearSave",
      { gearId: band.gearId, name: "Band", must: true, borrow: false },
      staff(),
    );
    await tick(9);
    expect((await weekly())[3]).toEqual({ due: 0, ways: ["own", null] });
  });

  it("a parent chooses for the child they book, on the child's own answers", async () => {
    const parent = await member("gear-parent");
    const { id: child } = await run<{ id: string }>(
      "person.create",
      { givenName: unique("Leo") },
      staff(),
    );
    await run("person.link.add", { guardianId: parent.personId, dependantId: child }, staff());
    await givePass(child);
    const id = await klassOf(reformer);
    const theirs = { classId: id, forPersonId: child };
    expect(await run("x.bookings.book", theirs, as(parent))).toMatchObject({ reason: "gear" });
    const gear = [{ item: socks, way: "borrow" }];
    const out = await run<{ bookingId: string }>(
      "x.bookings.book",
      { ...theirs, gear },
      as(parent),
    );
    expect(await get(BOOKING, out.bookingId)).toMatchObject({ person: child, gearDue: 3.5 });
    // Next time starts from what the child had; the parent's own page is not changed by it.
    const next = await klassOf(reformer);
    const start = async (more = {}) =>
      (await bring({ classId: next, ...more }, as(parent))).gear.find((g) => g.id === socks);
    expect(await start({ forPersonId: child })).toMatchObject({ start: "borrow", last: true });
    expect(await start()).toMatchObject({ last: false });
    // Paid for: one order, the parent's to pay, with the gear in it.
    const bought = await run<{ result: string; total: number; orderId: string }>(
      "x.bookings.buy",
      { classId: next, forPersonId: child, gear },
      as(parent),
    );
    expect(bought).toMatchObject({ result: "pending", total: 28_50 });
    const order = await run<{ order: Record<string, unknown> }>(
      "order.get",
      { id: bought.orderId },
      staff(),
    );
    expect(JSON.stringify(order)).toContain(parent.personId);
  });

  it("nobody reads or changes somebody else's", async () => {
    const who = await paying("whose");
    const other = await member("other");
    const out = await book(who, await klassOf(reformer), { gear: [{ item: socks, way: "own" }] });
    const input = { bookingId: out.bookingId };
    expect((await refusal(bring(input, as(other)))).code).toBe("extension_error");
    expect((await refusal(bring(input))).code).toBe("extension_error");
    expect(
      (
        await refusal(
          bring({ classId: await klassOf(reformer), forPersonId: who.personId }, as(other)),
        )
      ).code,
    ).toBe("extension_error");
    expect(
      await run(
        "x.bookings.changeGear",
        { ...input, gear: [{ item: socks, way: "borrow" }] },
        as(other),
      ),
    ).toMatchObject({ result: "refused", reason: "not_found" });
  });

  it("a plan with free towels shows $0.00 and charges nothing", async () => {
    const who = await member("plan");
    const started = await run<{ url: string }>(
      "subscription.start",
      {
        plan: { object: "memberships.plan", id: unlimited },
        returnUrl: "https://gym.test/account",
      },
      as(who),
    );
    await pay(started.url);
    await waitDelivered(
      async () => {
        const { holdings } = await run<{ holdings: { live: boolean }[] }>(
          "x.memberships.mine",
          {},
          as(who),
        );
        expect(holdings.some((h) => h.live)).toBe(true);
      },
      { timeout: 45_000 },
    );
    const id = await klassOf(reformer, { room: studio });
    const seen = await bring({ classId: id }, as(who));
    expect(seen.gear.find((g) => g.id === towel)?.ways).toContainEqual({
      way: "borrow",
      price: 0,
      free: true,
    });
    const out = await book(who, id, {
      gear: [
        { item: socks, way: "own" },
        { item: towel, way: "borrow" },
      ],
    });
    expect(await gearOf(out.bookingId)).toMatchObject({ gearDue: 0 });
    // Without the plan it is $2.
    const without = await bring({ classId: id }, as(await member("no-plan")));
    expect(without.gear.find((g) => g.id === towel)?.ways).toContainEqual({
      way: "borrow",
      price: 2,
      free: false,
    });
  });

  it("a visitor's drop-in is one payment, the socks in it, and off for whoever has a pair", async () => {
    const id = await klassOf(reformer);
    const buy = (way: string) =>
      run<{ result: string; total: number; bookingId: string; reason?: string }>(
        "x.bookings.buy",
        {
          classId: id,
          email: `${unique("v")}@visitors.test`.toLowerCase(),
          gear: [{ item: socks, way }],
        },
        guest,
      );
    const borrowed = await buy("borrow");
    expect(borrowed).toMatchObject({ result: "pending", total: 28_50 });
    expect(await gearOf(borrowed.bookingId)).toMatchObject({
      gearDue: 3.5,
      gearPaid: "with_booking",
    });
    expect(await buy("own")).toMatchObject({ result: "pending", total: 25_00 });
    expect(
      await run(
        "x.bookings.buy",
        { classId: id, email: `${unique("v")}@visitors.test`.toLowerCase() },
        guest,
      ),
    ).toMatchObject({ result: "refused", reason: "gear" });
  });
});

describe("the reminder", { timeout: 90_000 }, () => {
  it("lists what this person still needs, not what they said they have", async () => {
    const who = await paying("reminded");
    const id = await klassOf(reformer, { room: studio });
    const out = await book(who, id, { gear: [{ item: socks, way: "own" }] });
    await rowsFor(out.bookingId as string);
    const other = await paying("borrower");
    const theirs = await book(other, id, {
      gear: [
        { item: socks, way: "borrow" },
        { item: towel, way: "none" },
      ],
    });
    await rowsFor(theirs.bookingId as string);
    const startsAt = Date.parse(String((await get("bookings.class", id)).startsAt));
    await runMomentDateRelative(env, new Date(startsAt - 180 * 60_000));
    await rowsFor(out.bookingId as string, 2);
    await rowsFor(theirs.bookingId as string, 2);
    const reminder = async (email: string) =>
      (await mailTo(email)).find((m) => m.subject.startsWith("Reminder"))?.text ?? "";
    const mine = await reminder(who.email);
    expect(mine).toContain("You still need: towel (nice to have).");
    expect(mine).not.toMatch(/socks/i);
    expect(mine).toContain(
      "Good to know: Arrive 10 minutes early. No shaving in the 12 hours before. " +
        "Cancel up to 1 hour before. Bring water.",
    );
    expect(await reminder(other.email)).toContain(
      "You still need: grip socks to borrow at the desk ($3.50 to pay).",
    );
  });
});

describe("the numbers in the business's own words", { timeout: 60_000 }, () => {
  it("4 hours to 6 changes every place that states it, and no signed paper", async () => {
    await setting({ lateMinutes: 240 });
    await run(
      "x.bookings.houseRulesSave",
      {
        rules: [
          { rule: "Cancel up to {free cancel time} before", more: "So someone else can come." },
          { rule: "Socks on in the studio", roomId: studio },
        ],
      },
      staff(),
    );
    const { id: documentId } = await run<{ id: string }>(
      "agreement.create",
      { title: unique("Terms "), kind: "terms" },
      staff(),
    );
    const draft = await run<{ hash: string; rev: number }>(
      "agreement.draft.save",
      {
        id: documentId,
        body: {
          blocks: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "You can cancel up to {free cancel time} before." }],
            },
          ],
        },
        tickLabel: "I agree",
      },
      staff(),
    );
    const { version } = await run<{ version: { id: string } }>(
      "agreement.publish",
      { documentId, draftHash: draft.hash, draftRev: draft.rev, number: 1, change: "small" },
      staff(),
    );
    const who = await paying("signed");
    await run("agreement.attach", { documentId, points: ["booking"] }, staff());
    await run(
      "me.agreements.accept",
      { versionId: version.id, typedName: "Fixture Name" },
      as(who),
    );
    const signed = async () =>
      JSON.stringify(
        await rawSql.first("SELECT * FROM core_agreement_version WHERE id = ?", version.id),
      );
    const before = await signed();
    expect(before).toContain("up to 4 hours before");

    const id = await klassOf(reformer, { room: studio });
    const stated = async () => ({
      page: (await bring({ classId: id })).know[2],
      rules: (await run<{ groups: unknown }>("x.bookings.houseRules", {}, guest)).groups,
    });
    expect(await stated()).toMatchObject({
      page: "Cancel up to 4 hours before",
      rules: [
        { where: null, rules: [{ rule: "Cancel up to 4 hours before" }] },
        { where: "Studio 2", rules: [{ rule: "Socks on in the studio" }] },
      ],
    });
    expect((await bring({ classId: id })).rules).toMatchObject([
      { rule: "Socks on in the studio" },
    ]);

    await setting({ lateMinutes: 360 });
    expect(await stated()).toMatchObject({
      page: "Cancel up to 6 hours before",
      rules: [{ rules: [{ rule: "Cancel up to 6 hours before" }] }, {}],
    });
    expect(await signed()).toBe(before);
    // Staff are told the paper needs a new version.
    const listed = await run<{ items: { id: string; numbersChanged: { words: string }[] }[] }>(
      "agreement.list",
      {},
      staff(),
    );
    expect(listed.items.find((d) => d.id === documentId)?.numbersChanged).toMatchObject([
      { name: "free cancel time", words: "6 hours" },
    ]);
    // A class type with a time of its own says its own.
    await run(
      "record.update",
      { object: "bookings.classtype", id: reformer, values: { lateMinutes: 720 } },
      staff(),
    );
    expect((await bring({ classId: id })).know[2]).toBe("Cancel up to 12 hours before");
  });
});
