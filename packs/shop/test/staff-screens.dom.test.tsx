// @vitest-environment happy-dom
// The Shop's staff screens pressed through as a person does: a belt comes back and goes out again,
// a locker is lent, two changed counts are saved by how far each moved, and a sale is taken. The
// host's answers are given here; what each screen asks of it is what is checked.
import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { CountShelf } from "../blocks/shop-count/count.tsx";
import { GearAndHire } from "../blocks/shop-gear/gear.tsx";
import { HireSetUp } from "../blocks/shop-hire-setup/setup.tsx";
import { SellAtDesk } from "../blocks/shop-sell/sell.tsx";
import type { HireRow, LoanRow, ShelfRow } from "../client/index.ts";
import { press, settle, shopOver, show, type, words } from "./screens.tsx";

const ONE_PLACE = { items: [{ id: "loc_1", name: "Main", main: true, state: "open" }] };
const TWO_PLACES = {
  items: [...ONE_PLACE.items, { id: "loc_2", name: "Annexe", main: false, state: "open" }],
};

const BELT: LoanRow = {
  id: "ln_1",
  name: "Kettlebell belt 3",
  hireId: "h_1",
  hire: "Kettlebell belts",
  kind: "gear",
  size: null,
  personId: "per_tom",
  person: "Tom Ferreira",
  state: "out",
  outAt: "2026-03-02T08:00:00.000Z",
  due: "2026-03-02T19:00:00.000Z",
  each: "once",
  paidTo: null,
  price: 0,
  notBack: 40,
  charged: null,
  shared: false,
  location: null,
};
const HARNESS: LoanRow = {
  ...BELT,
  id: "ln_2",
  name: "Harness 2",
  size: "M",
  person: "Jonah Pike",
  state: "late",
  due: "2026-02-28T19:00:00.000Z",
};
const PADS: LoanRow = { ...BELT, id: "ln_3", name: "Pads", person: "Mei Zhou", state: "booked" };

describe("Gear and hire", () => {
  const out = (loans: LoanRow[], needed: LoanRow[] = []) => ({
    out: loans,
    needed,
    timezone: "UTC",
  });

  it("takes something back in one press, and puts it back out with Undo", async () => {
    let loans = [HARNESS, BELT];
    const { shop, wrote } = shopOver({
      "location.list": ONE_PLACE,
      "x.shop.whatsOut": () => out(loans, [PADS]),
      "x.shop.giveBack": () => {
        loans = [HARNESS];
        return { loan: { ...BELT, state: "back" } };
      },
      "x.shop.putBackOut": () => {
        loans = [HARNESS, BELT];
        return { loan: BELT };
      },
    });
    await show(<GearAndHire shop={shop} />);
    expect(words()).toContain("Due back today, 7:00");
    expect(words()).toContain("Was due Sat 28 Feb");
    await press("Kettlebell belt 3 is back");
    expect(wrote).toEqual([["x.shop.giveBack", { loanId: "ln_1" }]]);
    expect(words()).toContain("Kettlebell belt 3 is back. Free for the next person.");
    expect(words()).not.toContain("Tom Ferreira");
    await press("Undo");
    expect(wrote[1]).toEqual(["x.shop.putBackOut", { loanId: "ln_1" }]);
    expect(words()).toContain("Tom Ferreira");
  });

  it("says when everything is back, and hands out what a class needs", async () => {
    const { shop, wrote } = shopOver({
      "location.list": ONE_PLACE,
      "x.shop.whatsOut": out([], [PADS]),
      "x.shop.handOut": { loan: { ...PADS, state: "out" } },
    });
    await show(<GearAndHire shop={shop} />);
    expect(words()).toContain("Everything is back.");
    await press("Hand out Pads to Mei Zhou");
    expect(wrote).toEqual([["x.shop.handOut", { loanId: "ln_3" }]]);
    expect(words()).toContain("Mei Zhou has Pads");
  });

  it("charges the amount shown for one that isn't coming back", async () => {
    const { shop, wrote } = shopOver({
      "location.list": ONE_PLACE,
      "x.shop.whatsOut": out([HARNESS]),
      "x.shop.hireChoices": { hires: [], currency: "AUD" },
      "lend.charge": { id: "ln_2", charged: 40, orderId: null },
    });
    await show(<GearAndHire shop={shop} />);
    await press("Harness 2, M");
    await press("Charge $40");
    expect(wrote).toEqual([["lend.charge", { object: "shop.loan", id: "ln_2", amount: 40 }]]);
    expect(words()).toContain("Jonah Pike was charged $40");
  });

  it("lends a numbered locker by the month to the person found", async () => {
    const choice = {
      id: "h_2",
      name: "Lockers",
      description: null,
      picture: null,
      kind: "locker",
      left: 2,
      dueBack: "2026-03-02T19:00:00.000Z",
      units: [
        { id: "u_12", name: "Locker 12", size: null, left: 1, place: null },
        { id: "u_14", name: "Locker 14", size: null, left: 1, place: null },
      ],
      ways: [{ each: "month", price: 20, full: 20 }],
    };
    const { shop, wrote } = shopOver({
      "location.list": ONE_PLACE,
      "x.shop.whatsOut": out([]),
      "x.shop.findPeople": { people: [{ id: "per_mei", name: "Mei Zhou", email: null }] },
      "x.shop.hireChoices": { hires: [choice], currency: "AUD" },
      "x.shop.lendOne": {
        loan: { ...BELT, name: "Locker 12", person: "Mei Zhou", due: null, price: 20 },
      },
    });
    await show(<GearAndHire shop={shop} />);
    await press("Lend something");
    await type("Name", "mei");
    await press("Mei Zhou");
    // The list is Radix's own, opened with a key and picked from as a person does.
    const what = document.body.querySelector<HTMLElement>('[role="combobox"]');
    act(() => what?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    await settle();
    const option = document.body.querySelector<HTMLElement>('[role="option"]');
    act(() => {
      option?.focus();
      option?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    await settle();
    expect(words()).toContain("each month, until given up");
    await press("Lend it");
    expect(wrote).toEqual([
      ["x.shop.lendOne", { hire: "h_2", personId: "per_mei", each: "month" }],
    ]);
    expect(words()).toContain("Mei Zhou has Locker 12");
  });
});

describe("Lending at one of two locations", () => {
  const belt = (id: string, place: string) => ({ id, name: "Belts", size: null, left: 3, place });
  const belts = (units: ReturnType<typeof belt>[]) => ({
    ...{ id: "h_3", name: "Belts", description: null, picture: null, kind: "gear" },
    ...{ left: 3 * units.length, dueBack: "2026-03-02T19:00:00.000Z", units },
    ways: [{ each: "once", price: 0, full: 0 }],
  });
  /** Opens a list with a key and picks one of its options, as a person does. */
  const choose = async (list: number, option: string) => {
    const box = document.body.querySelectorAll<HTMLElement>('[role="combobox"]')[list];
    act(() => box?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    await settle();
    const found = [...document.body.querySelectorAll<HTMLElement>('[role="option"]')].find((o) =>
      o.textContent?.includes(option),
    );
    act(() => {
      found?.focus();
      found?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    await settle();
  };
  const over = () =>
    shopOver({
      "location.list": TWO_PLACES,
      "x.shop.whatsOut": { out: [], needed: [], timezone: "UTC" },
      "x.shop.findPeople": { people: [{ id: "per_mei", name: "Mei Zhou", email: null }] },
      "x.shop.hireChoices": (input: { location?: string }) => ({
        hires: [
          belts([
            ...(input.location === "loc_2" ? [] : [belt("u_main", "Main")]),
            ...(input.location === "loc_1" ? [] : [belt("u_annexe", "Annexe")]),
          ]),
        ],
        currency: "AUD",
      }),
      "x.shop.lendOne": { loan: { ...BELT, name: "Belts", person: "Mei Zhou" } },
    });
  const lend = async () => {
    await press("Lend something");
    await type("Name", "mei");
    await press("Mei Zhou");
  };

  it("asks for one at the location chosen", async () => {
    const { shop, wrote } = over();
    await show(<GearAndHire shop={shop} />);
    await choose(0, "Annexe");
    await lend();
    await choose(1, "Belts");
    await press("Lend it");
    expect(wrote.at(-1)).toEqual([
      "x.shop.lendOne",
      { hire: "h_3", personId: "per_mei", each: "once", location: "loc_2" },
    ]);
  });

  it("names which location's it is when none is chosen", async () => {
    const { shop, wrote } = over();
    await show(<GearAndHire shop={shop} />);
    await lend();
    await choose(1, "Belts");
    expect(words()).toContain("Belts, Main");
    await press("Lend it");
    expect(wrote.at(-1)?.[1]).toMatchObject({ hire: "h_3", unit: "u_main" });
  });
});

const ROW: ShelfRow = {
  id: "v_1",
  name: "Large",
  itemId: "i_1",
  item: "Club shirt",
  category: null,
  picture: null,
  version: "Large",
  barcode: "930000",
  price: 40,
  whereSold: "both",
  counted: true,
  onHand: 4,
  held: 0,
  available: 4,
  soldOut: false,
  tellAt: 3,
  low: false,
  waiting: 0,
  correct: { object: "shop.variant", id: "v_1", place: null },
};
const WATER: ShelfRow = {
  ...ROW,
  id: "v_2",
  item: "Water",
  version: null,
  barcode: null,
  price: 3,
  counted: false,
  onHand: null,
  held: null,
  available: null,
  correct: null,
};

describe("Count", () => {
  it("saves how far each number moved, so another phone's count is kept", async () => {
    let onHand = 4;
    const { shop, wrote } = shopOver({
      "location.list": ONE_PLACE,
      "x.shop.shelf": () => ({ rows: [{ ...ROW, onHand }, WATER], currency: "AUD", takeNow: null }),
      "stock.adjust": (input: { quantity: number }) => {
        // Somebody sold one while this was counted.
        onHand = onHand - 1 + input.quantity;
        return { onHand };
      },
    });
    await show(<CountShelf shop={shop} />);
    expect(words()).toContain("Not counted");
    await press("One more Club shirt, Large");
    await press("One more Club shirt, Large");
    await press("Save 1 change");
    expect(wrote).toEqual([
      ["stock.adjust", { object: "shop.variant", id: "v_1", quantity: 2, reason: "Counted" }],
    ]);
    expect(words()).toContain("1 count was saved");
    const box = document.body.querySelector<HTMLInputElement>("input[inputmode=numeric]");
    expect(box?.value).toBe("5");
  });

  it("starts counting something at each location, and says when staff are told", async () => {
    const { shop, wrote } = shopOver({
      "location.list": TWO_PLACES,
      "x.shop.shelf": { rows: [WATER], currency: "AUD", takeNow: null },
      "record.update": { id: "v_2" },
      "stock.count": { counted: true, onHand: 12 },
    });
    await show(<CountShelf shop={shop} />);
    await press("Settings for Water");
    act(() => document.body.querySelector<HTMLElement>('[role="switch"]')?.click());
    await settle();
    await press("Save");
    expect(words()).toContain("Add how many there are");
    expect(wrote).toEqual([]);
    await type("How many at Main", "12");
    await type("How many at Annexe", "0");
    await type("Tell us at", "5");
    await press("Save");
    expect(wrote.at(-1)).toEqual([
      "stock.count",
      {
        object: "shop.variant",
        id: "v_2",
        counted: true,
        at: [
          { location: "loc_1", onHand: 12 },
          { location: "loc_2", onHand: 0 },
        ],
      },
    ]);
    expect(wrote[0]?.[1]).toMatchObject({ values: { reorderAt: 5 } });
  });
});

describe("Sell", () => {
  const price = (total: number) => ({
    currency: "AUD",
    lines: [
      { recordId: "v_1", title: "Club shirt", quantity: 1, unitPrice: total, total, discount: 0 },
    ],
    discount: 0,
    total,
    ready: true,
    problems: [],
  });
  const order = (total: number, balance = total) => ({
    id: "ord_1",
    state: "pending",
    currency: "AUD",
    total,
    balance,
  });
  const base = {
    "location.list": TWO_PLACES,
    "x.shop.shelf": { rows: [ROW, WATER], currency: "AUD", takeNow: "del_here" },
    "x.shop.findPeople": { people: [{ id: "per_tom", name: "Tom Ferreira", email: null }] },
    "user.me": { permissions: ["orders:payments"] },
  };
  async function fill() {
    await press("Club shirt, Large");
    await press("Basket, 1 item");
    await type("Who is buying", "tom");
    await press("Tom Ferreira");
  }

  it("takes a card for the plan's price, off this location's shelf", async () => {
    const { shop, wrote } = shopOver({
      ...base,
      "credit.get": { balance: 0, currency: "AUD" },
      "order.quote": (input: { forPersonId?: string }) => price(input.forPersonId ? 3200 : 4000),
      "order.start": order(3200),
      "order.recordPayment": { paymentId: "p_1", order: order(3200, 0) },
    });
    await show(<SellAtDesk shop={shop} />);
    await fill();
    await press("Take $32");
    expect(wrote).toEqual([
      [
        "order.start",
        {
          lines: [{ object: "shop.variant", id: "v_1", quantity: 1 }],
          delivery: { object: "shop.delivery", id: "del_here" },
          personId: "per_tom",
          soldAt: "loc_1",
        },
      ],
      [
        "order.recordPayment",
        { id: "ord_1", amount: 3200, kind: "card_machine", receivedOn: "2026-03-02" },
      ],
    ]);
    expect(words()).toContain("Sold to Tom Ferreira. $32");
  });

  it("starts no sale for someone who may not take payments, and says who can let them", async () => {
    const { shop, wrote } = shopOver({
      ...base,
      "user.me": { permissions: ["records:read"] },
      "credit.get": { balance: 0, currency: "AUD" },
      "order.quote": price(4000),
    });
    await show(<SellAtDesk shop={shop} />);
    await fill();
    expect(words()).toContain("You can't take payments yet.");
    expect(words()).not.toContain("Paid by");
    await press("Take $40");
    expect(wrote).toEqual([]);
  });

  it("finishes one that is free with their plan, and takes nothing", async () => {
    const { shop, wrote } = shopOver({
      ...base,
      "credit.get": { balance: 1000, currency: "AUD" },
      "order.quote": (input: { forPersonId?: string }) => price(input.forPersonId ? 0 : 4000),
      "order.start": order(0),
      "order.useCredit": { used: 0, order: { ...order(0), state: "paid" } },
    });
    await show(<SellAtDesk shop={shop} />);
    await fill();
    await press("Finish");
    expect(wrote.map(([name]) => name)).toEqual(["order.start", "order.useCredit"]);
    expect(wrote[1]?.[1]).toEqual({ id: "ord_1" });
    expect(words()).toContain("Tom Ferreira");
    expect(words()).not.toContain("Basket, 1 item");
  });

  it("spends their credit first, and takes only the rest", async () => {
    const { shop, wrote } = shopOver({
      ...base,
      "credit.get": { balance: 1000, currency: "AUD" },
      "order.quote": price(4000),
      "order.start": order(4000),
      "order.useCredit": { used: 1000, order: order(4000, 3000) },
      "order.recordPayment": { paymentId: "p_1", order: order(4000, 0) },
    });
    await show(<SellAtDesk shop={shop} />);
    await fill();
    act(() => document.body.querySelector<HTMLElement>('[role="switch"]')?.click());
    await settle();
    await press("Take $30");
    expect(wrote.map(([name]) => name)).toEqual([
      "order.start",
      "order.useCredit",
      "order.recordPayment",
    ]);
    expect(wrote[2]?.[1]).toMatchObject({ amount: 3000 });
  });

  it("takes nothing when the price moved: the order is cancelled and the total shown again", async () => {
    const { shop, wrote } = shopOver({
      ...base,
      "credit.get": { balance: 0, currency: "AUD" },
      "order.quote": price(4000),
      "order.start": order(4500),
      "order.cancel": order(4500),
    });
    await show(<SellAtDesk shop={shop} />);
    await fill();
    await press("Take $40");
    expect(wrote.map(([name]) => name)).toEqual(["order.start", "order.cancel"]);
    expect(words()).toContain("The price has changed.");
  });

  it("points at the order when the payment could not be recorded, and empties the basket", async () => {
    const { shop } = shopOver({
      ...base,
      "credit.get": { balance: 0, currency: "AUD" },
      "order.quote": price(4000),
      "order.start": order(4000),
      "order.recordPayment": () => {
        throw Object.assign(new Error("No"), { code: "conflict" });
      },
    });
    const go = vi.fn();
    const links = { go, record: (o: string, id: string) => `/${o}/${id}`, screen: () => "" };
    await show(<SellAtDesk shop={shop} links={links as never} />);
    await fill();
    await press("Take $40");
    expect(words()).toContain("The sale was started but the payment was not recorded.");
    expect(words()).not.toContain("Basket, 1 item");
    await press("See the order");
    expect(go).toHaveBeenCalledWith("/order/ord_1");
  });
});

describe("Hire set-up", () => {
  it("adds ten numbered lockers with a price each month", async () => {
    const { shop, wrote } = shopOver({
      "location.list": ONE_PLACE,
      "x.shop.hires": { hires: [], plans: [], currency: "AUD" },
      "x.shop.saveHire": { hire: { name: "Lockers" } as HireRow },
    });
    await show(<HireSetUp shop={shop} />);
    await press("Add lockers");
    await type("Name", "Lockers");
    await press("Add 10");
    await press("Save");
    expect(words()).toContain("Give a price for the visit, the week or the month");
    await type("Price each month", "20");
    await press("Save");
    const saved = wrote[0]?.[1] as { units: { name: string }[] };
    expect(wrote).toHaveLength(1);
    expect(saved).toMatchObject({ kind: "locker", monthPrice: 20, price: null, open: false });
    expect(saved.units.map((u) => u.name)).toEqual(
      Array.from({ length: 10 }, (_, i) => `Locker ${i + 1}`),
    );
    expect(words()).toContain("Lockers was added");
  });
});
