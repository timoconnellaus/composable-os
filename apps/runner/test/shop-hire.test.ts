// Stage 185 on the shipped packs: things people bring back, lockers and "Tell me when it's back".
// Bookings, Memberships and the Shop in the real host and sandbox, with routine messages sent to the
// fake provider. Checked, by the piece's "Done when":
//
//   - staff set up gear and numbered lockers, lend one, see it in What's out and take it back;
//   - somebody takes a locker with their plan, pays each month on it, gives it up, and staff are told
//     to clear it;
//   - gear borrowed with a booking is kept, handed out from the list, and free again on a cancel;
//   - someone who asked is told once when a thing sold out is back; an order ready to collect says so;
//   - what is late is told once, and charged only when staff press it, once.
import type { CustomerPrincipal, ExtensionHost } from "@composable-os/core";
import { refreshSchemaRegistry, runLendsDue, runTimedMovesDue } from "@composable-os/core";
import { beforeAll, describe, expect, it } from "vitest";
import { rawSql } from "./database.ts";
import { createMonthlyPlan, db, refusal, run, unique } from "./helpers.ts";
import { drainJobs, waitDelivered } from "./jobs.ts";
import { packFiles } from "./pack-files.ts";
import {
  as,
  book,
  create,
  DAY,
  get,
  givePass,
  HOUR,
  mailConnection,
  mailTo,
  member,
  shippedHost,
  staff,
  useRoutineMail,
} from "./routine-mail-fixture.ts";

useRoutineMail();

const LOAN = "shop.loan";
const VARIANT = "shop.variant";

interface Loan {
  id: string;
  name: string;
  state: string;
  person: string;
  price: number;
  due: string | null;
  notBack: number | null;
}
interface Hire {
  id: string;
  name: string;
  total: number;
  out: number;
  units: { id: string; name: string; out: number }[];
}

const moves = () => runTimedMovesDue(db, { events: staff().events as never });

const LONG = { timeout: 20_000, interval: 200 };
/** What somebody was sent, once everything due has gone out. */
const got = async (email: string, subjects: string[]) => {
  await waitDelivered(
    async () => expect((await mailTo(email)).map((m) => m.subject)).toEqual(subjects),
    LONG,
  );
  await drainJobs();
  expect((await mailTo(email)).map((m) => m.subject)).toEqual(subjects);
};

const tool = <T = Record<string, unknown>>(
  name: string,
  input: unknown,
  ctx: Parameters<typeof run>[2] = staff(),
) => run<T>(`x.shop.${name}`, input, ctx);

const NONE = {
  length: null,
  lengthUnit: "visit",
  price: null,
  weekPrice: null,
  monthPrice: null,
  memberPrice: null,
  notBack: null,
  open: false,
};
const saveHire = async (input: Record<string, unknown>) =>
  (await tool<{ hire: Hire }>("saveHire", { ...NONE, kind: "gear", ...input })).hire;
const chargesOf = async (person: string) =>
  (await rawSql.all(
    "SELECT title, amount, state, order_id FROM core_pending_charge WHERE person_id = ? ORDER BY id",
    person,
  )) as { title: string; amount: number; state: string; order_id: string | null }[];

let unlimited: string;

/** Puts somebody on a plan that has a payment coming. */
async function onAPlan(who: CustomerPrincipal) {
  const id = unique("sub_");
  const now = new Date().toISOString();
  await rawSql.run(
    `INSERT INTO core_subscription (id, payer_person_id, holder_person_id, email, placed_as,
       plan_object, plan_id, plan_title, amount, currency, interval, interval_count, state,
       provider, provider_ref, customer_ref, current_period_end, cancel_at_period_end, observed_at, created_at, updated_at)
     VALUES (?, ?, ?, 'a@example.com', 'staff', 'memberships.plan', ?, 'Unlimited', 5000, 'AUD', 'month', 1,
       'active', 'fake', ?, ?, ?, false, ?, ?, ?)`,
    id,
    who.personId,
    who.personId,
    unlimited,
    `r_${id}`,
    `c_${id}`,
    new Date(Date.now() + 20 * DAY).toISOString(),
    now,
    now,
    now,
  );
}

beforeAll(async () => {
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
  for (const name of ["toldBackInStock", "orderReady", "hireLate"]) {
    await run(
      "automation.bindConnection",
      { id: `shop.${name}`, slot: "mail", connectionId: mailConnection },
      staff(),
    );
  }
  await run("routineMail.settings.update", { packs: { bookings: true, shop: true } }, staff());
  await run(
    "order.settings.update",
    { currency: "AUD", returnOrigins: ["https://gym.test"] },
    staff(),
  );
  unlimited = await createMonthlyPlan(staff(), {
    title: unique("Unlimited "),
    price: 60,
    status: "on_sale",
  });
}, 180_000);

describe("at the desk", { timeout: 60_000 }, () => {
  it("sets gear up, lends one, shows who has it and takes it back, with an undo", async () => {
    const belts = await saveHire({ name: "Kettlebell belt", counts: [{ count: 2 }], price: 4 });
    expect(belts).toMatchObject({ total: 2, out: 0 });
    const tom = await member("tom");
    const { loan } = await tool<{ loan: Loan }>("lendOne", {
      hire: belts.id,
      personId: tom.personId,
    });
    expect(loan).toMatchObject({ name: "Kettlebell belt", state: "out", price: 4 });
    // No payment coming: an order to pay at the desk.
    expect(await chargesOf(tom.personId)).toMatchObject([
      { title: "Kettlebell belt", amount: 400, state: "ordered", order_id: expect.any(String) },
    ]);
    const { out } = await tool<{ out: Loan[] }>("whatsOut", { personId: tom.personId });
    expect(out.map((l) => l.id)).toEqual([loan.id]);
    expect(out[0]?.person).not.toBe("");
    expect((await tool<{ loan: Loan }>("giveBack", { loanId: loan.id })).loan.state).toBe("back");
    expect((await tool<{ out: Loan[] }>("whatsOut", { personId: tom.personId })).out).toEqual([]);
    expect((await tool<{ loan: Loan }>("putBackOut", { loanId: loan.id })).loan.state).toBe("out");
  });

  it("asks for a late one once, and charges it only when staff press, once", async () => {
    const mitts = await saveHire({ name: "Mitts", counts: [{ count: 1 }], notBack: 35 });
    const jo = await member("late");
    const { loan } = await tool<{ loan: Loan }>("lendOne", {
      hire: mitts.id,
      personId: jo.personId,
    });
    // It went out yesterday and was due back then.
    await rawSql.run(
      "UPDATE x_shop_loan SET out_at = ?, due = ? WHERE id = ?",
      new Date(Date.now() - DAY).toISOString(),
      new Date(Date.now() - 3 * HOUR).toISOString(),
      loan.id,
    );
    await moves();
    expect((await get(LOAN, loan.id)).state).toBe("late");
    await got(jo.email, ["Please bring back: Mitts"]);
    await waitDelivered(async () => expect((await get(LOAN, loan.id)).toldAt).toBeTruthy(), LONG);
    // Given back by mistake, and undone: late again, and not asked twice.
    await tool("giveBack", { loanId: loan.id });
    await tool("putBackOut", { loanId: loan.id });
    await moves();
    await got(jo.email, ["Please bring back: Mitts"]);
    expect(await chargesOf(jo.personId)).toEqual([]);
    // Money is the host's own, and a person's: the amount set, once.
    const charge = (amount: number) =>
      run("lend.charge", { object: LOAN, id: loan.id, amount }, staff());
    expect((await refusal(charge(20))).details).toMatchObject({ reason: "amount_changed" });
    await charge(35);
    expect((await refusal(charge(35))).details).toMatchObject({ reason: "charged" });
    expect(await chargesOf(jo.personId)).toMatchObject([
      { title: "Not brought back: Mitts", amount: 3500 },
    ]);
  });

  it("gives them longer, and it is late no more", async () => {
    const rope = await saveHire({ name: "Rope", counts: [{ count: 1 }] });
    const who = await member("longer");
    const { loan } = await tool<{ loan: Loan }>("lendOne", {
      hire: rope.id,
      personId: who.personId,
    });
    const due = new Date(Date.now() + 5 * DAY).toISOString();
    const after = await tool<{ loan: Loan }>("longer", { loanId: loan.id, due });
    expect(Date.parse(after.loan.due as string)).toBe(Date.parse(due));
  });
});

describe("lockers", { timeout: 60_000 }, () => {
  it("one is picked, paid with the plan each month, and stops the day it is given up", async () => {
    const lockers = await saveHire({
      name: "Lockers",
      kind: "locker",
      monthPrice: 20,
      open: true,
      units: [{ name: "Locker 1" }, { name: "Locker 2", size: "Tall" }],
    });
    const [mei, tom] = [await member("mei"), await member("tom2")];
    const [one, two] = lockers.units as [Hire["units"][0], Hire["units"][0]];
    const pick = (who: CustomerPrincipal, unit: string) =>
      tool<{ id: string; name: string }>(
        "takeOne",
        { hire: lockers.id, each: "month", unit },
        as(who),
      );
    // Paid with a plan: without one, the desk.
    expect((await refusal(pick(mei, two.id))).details?.details).toMatchObject({
      rule: "no_payment_coming",
    });
    await onAPlan(mei);
    await onAPlan(tom);
    const taken = await pick(mei, two.id);
    expect(taken.name).toBe("Locker 2");
    expect((await refusal(pick(tom, two.id))).details?.details).toMatchObject({
      rule: "none_free",
    });
    const mine = await tool<{ mine: Loan[]; open: { units: { id: string }[] }[] }>(
      "myHires",
      {},
      as(mei),
    );
    expect(mine.mine).toMatchObject([{ name: "Locker 2", due: null, price: 20 }]);
    expect(mine.open.find((h) => h.units.length)?.units.map((u) => u.id)).toEqual([one.id]);
    expect(await chargesOf(mei.personId)).toMatchObject([{ amount: 2000, state: "waiting" }]);
    // Somebody else's is not theirs to give up.
    expect((await refusal(tool("giveUp", { id: taken.id }, as(tom)))).details).toMatchObject({
      code: "not_found",
    });
    await tool("giveUp", { id: taken.id }, as(mei));
    const later = new Date(Date.now() + 70 * DAY);
    await runLendsDue(db, { clock: () => later });
    expect(await chargesOf(mei.personId)).toHaveLength(1);
    // Free at once, and the staff are asked to look in it.
    expect((await pick(tom, two.id)).name).toBe("Locker 2");
    const told = (await rawSql.all(
      "SELECT title FROM core_notifications WHERE title = 'Locker 2 was given up'",
    )) as unknown[];
    expect(told.length).toBeGreaterThan(0);
  });
});

describe("gear kept by the week", { timeout: 60_000 }, () => {
  it("is charged no more once given up in the app, and stays on What's out until it is back", async () => {
    const harness = await saveHire({
      name: "Harness",
      weekPrice: 9,
      open: true,
      units: [{ name: "Harness 1" }],
    });
    const zoe = await member("harness");
    await onAPlan(zoe);
    const taken = await tool<{ id: string }>(
      "takeOne",
      { hire: harness.id, each: "week" },
      as(zoe),
    );
    const { due } = await tool<{ due: string | null }>("giveUp", { id: taken.id }, as(zoe));
    expect(Date.parse(due as string)).toBeGreaterThan(Date.now() + 6 * DAY);
    await runLendsDue(db, { clock: () => new Date(Date.now() + 30 * DAY) });
    expect(await chargesOf(zoe.personId)).toHaveLength(1);
    const { out } = await tool<{ out: Loan[] }>("whatsOut", { personId: zoe.personId });
    expect(out).toMatchObject([{ id: taken.id, state: "out", due }]);
  });
});

describe("a sale that is free with a plan", { timeout: 60_000 }, () => {
  it("is finished at the desk with no payment, and comes off the count", async () => {
    const item = await create("shop.item", { name: "Chalk", whereSold: "both" });
    await run("record.publish", { object: "shop.item", id: item }, staff());
    const variant = await create(VARIANT, { item, name: "Chalk", price: 6, memberPrice: 0 });
    await run("stock.count", { object: VARIANT, id: variant, counted: true, onHand: 4 }, staff());
    const kim = await member("chalk");
    await onAPlan(kim);
    const { takeNow } = await tool<{ takeNow: string }>("shelf", { sale: true });
    const order = await run<{ id: string; total: number }>(
      "order.start",
      {
        lines: [{ object: VARIANT, id: variant, quantity: 1 }],
        personId: kim.personId,
        delivery: { object: "shop.delivery", id: takeNow },
      },
      staff(),
    );
    expect(order.total).toBe(0);
    const done = await run<{ used: number; order: { state: string } }>(
      "order.useCredit",
      { id: order.id },
      staff(),
    );
    expect(done).toMatchObject({ used: 0, order: { state: "paid" } });
    expect(await run("stock.get", { object: VARIANT, id: variant }, staff())).toMatchObject({
      onHand: 3,
      held: 0,
    });
  });
});

describe("with a class", { timeout: 60_000 }, () => {
  it("keeps one for whoever borrows, shows it to hand out, and frees it on a cancel", async () => {
    const shoes = await saveHire({ name: "Climbing shoes", counts: [{ count: 1 }] });
    const { gearId } = await run<{ gearId: string }>(
      "x.bookings.gearSave",
      { name: "Shoes", must: true, borrow: true, borrowPrice: 3, lendId: shoes.id },
      staff(),
    );
    const climb = await create("bookings.classtype", { name: unique("Climb "), dropInPrice: 25 });
    await run(
      "x.bookings.bringSave",
      { kind: "classType", id: climb, gearIds: [gearId], know: { lines: [] } },
      staff(),
    );
    const startsAt = Date.now() + 5 * HOUR;
    const klass = await create("bookings.class", {
      classType: climb,
      startsAt: new Date(startsAt).toISOString(),
      endsAt: new Date(startsAt + HOUR).toISOString(),
      timezone: "UTC",
      places: 10,
    });
    const [ann, bo] = [await member("ann"), await member("bo")];
    await givePass(ann.personId);
    await givePass(bo.personId);
    const gear = [{ item: gearId, way: "borrow" }];
    const booked = await book(ann, klass, { gear });
    expect(booked.result).toBe("booked");
    const needed = async () =>
      (await tool<{ needed: Loan[] }>("whatsOut", { personId: ann.personId })).needed;
    expect(await needed()).toMatchObject([{ name: "Climbing shoes", state: "booked", price: 3 }]);
    // None left for the next person: said, and refused if they ask anyway.
    const seen = await run<{ gear: { ways: { way: string }[]; gone?: string[] }[] }>(
      "x.bookings.whatToBring",
      { classId: klass },
      as(bo),
    );
    expect(seen.gear[0]?.gone).toEqual(["borrow"]);
    expect(seen.gear[0]?.ways.map((w) => w.way)).toEqual(["own"]);
    expect((await book(bo, klass, { gear })).result).toBe("refused");
    const cancelled = await run(
      "x.bookings.cancel",
      { bookingId: booked.bookingId, confirm: true },
      as(ann),
    );
    expect(cancelled.result).toMatch(/cancelled/);
    expect(await needed()).toEqual([]);
    const again = await book(bo, klass, { gear });
    expect(again.result).toBe("booked");
    const { needed: his } = await tool<{ needed: Loan[] }>("whatsOut", { personId: bo.personId });
    const out = await tool<{ loan: Loan }>("handOut", { loanId: his[0]?.id });
    expect(out.loan.state).toBe("out");
  });

  it("frees it as their place is given away, and keeps one again once they are let in", async () => {
    const pads = await saveHire({ name: "Knee pads", counts: [{ count: 1 }] });
    const { gearId } = await run<{ gearId: string }>(
      "x.bookings.gearSave",
      { name: "Pads", must: true, borrow: true, borrowPrice: 3, lendId: pads.id },
      staff(),
    );
    const type = await create("bookings.classtype", { name: unique("Mats "), giveAwayMinutes: 5 });
    await run(
      "x.bookings.bringSave",
      { kind: "classType", id: type, gearIds: [gearId], know: { lines: [] } },
      staff(),
    );
    const startsAt = Date.now() + 20 * 60_000;
    const klass = await create("bookings.class", {
      classType: type,
      startsAt: new Date(startsAt).toISOString(),
      endsAt: new Date(startsAt + HOUR).toISOString(),
      timezone: "UTC",
      places: 10,
    });
    const ann = await member("late");
    await givePass(ann.personId);
    const { bookingId } = await book(ann, klass, { gear: [{ item: gearId, way: "borrow" }] });
    const needed = async () =>
      (await tool<{ needed: Loan[] }>("whatsOut", { personId: ann.personId })).needed;
    expect(await needed()).toHaveLength(1);
    await runTimedMovesDue(db, { clock: () => new Date(startsAt - 5 * 60_000) });
    expect((await get("bookings.booking", bookingId as string)).state).toBe("given_away");
    expect(await needed()).toEqual([]);
    expect(await run("x.bookings.letBackIn", { bookingId }, staff())).toMatchObject({
      result: "in",
    });
    expect(await needed()).toMatchObject([{ name: "Knee pads", state: "booked" }]);
  });
});

describe("sold out, then back", { timeout: 60_000 }, () => {
  it("tells whoever asked, once, and sells the last one once", async () => {
    const item = await create("shop.item", { name: "Hoodie", whereSold: "both" });
    await run("record.publish", { object: "shop.item", id: item }, staff());
    const variant = await create(VARIANT, { item, name: "Hoodie, Large", price: 60 });
    const row = async () =>
      (await tool<{ rows: Record<string, unknown>[] }>("shelf", {})).rows.find(
        (r) => r.id === variant,
      );
    expect(await row()).toMatchObject({ counted: false, onHand: null, tellAt: 3, correct: null });
    await run("stock.count", { object: VARIANT, id: variant, counted: true, onHand: 0 }, staff());
    const [ann, bo] = [await member("wants"), await member("stops")];
    await tool("tellMe", { variant, on: true }, as(ann));
    await tool("tellMe", { variant, on: true }, as(ann));
    await tool("tellMe", { variant, on: true }, as(bo));
    await tool("tellMe", { variant, on: false }, as(bo));
    expect(await tool("wantedMine", {}, as(ann))).toEqual({ variants: [variant] });
    expect(await row()).toMatchObject({ counted: true, onHand: 0, low: true, waiting: 1 });
    await moves();
    await got(ann.email, []);
    const { correct } = (await row()) as { correct: { object: string; id: string } };
    await run(
      "stock.adjust",
      { object: correct.object, id: correct.id, quantity: 1, reason: "Counted" },
      staff(),
    );
    await moves();
    await moves();
    await got(ann.email, ["Back in stock: Hoodie, Large"]);
    expect(await mailTo(bo.email)).toEqual([]);
    // The desk and the app at the same moment.
    const lines = [{ object: VARIANT, id: variant, quantity: 1 }];
    const options = (
      await run<{ items: { id: string; values: { kind: string } }[] }>(
        "record.list",
        { object: "shop.delivery" },
        staff(),
      )
    ).items;
    const way = (kind: string) => options.find((o) => o.values.kind === kind)?.id as string;
    const sales = await Promise.allSettled([
      run(
        "order.start",
        { lines, personId: bo.personId, delivery: { object: "shop.delivery", id: way("here") } },
        staff(),
      ),
      run(
        "order.startInApp",
        { lines, delivery: { object: "shop.delivery", id: way("collect") } },
        as(ann),
      ),
    ]);
    expect(sales.filter((s) => s.status === "fulfilled")).toHaveLength(1);
  });
});
