// Dummy data the Shop's staff and app previews share (stage 185): what a made-up gym has out, what it
// lends, its shelf at one location, and what a member sees of each. The preview's day is 2 March.
import {
  createShopHooks,
  type HireChoices,
  type HireSetup,
  type LoanRow,
  type MyHires,
  memoryStorage,
  SHOP_HOOKS_CALL,
  type Shelf,
  type ShelfRow,
  type ShopHooks,
  type ShopOperations,
  type WhatsOut,
} from "@composable-os/pack-shop/client";
import { type Answers, at, fakeClient, react } from "../../src/fake.ts";
import { delivery, onSale } from "./shop.ts";

const ZONE = "Europe/London";

const loan = (values: Partial<LoanRow> & Pick<LoanRow, "id" | "name" | "person">): LoanRow => ({
  hireId: "hire_belts",
  hire: "Kettlebell belts",
  kind: "gear",
  size: null,
  personId: `per_${values.id}`,
  state: "out",
  outAt: at("08:10"),
  due: at("19:00"),
  each: "once",
  paidTo: null,
  price: 0,
  notBack: 40,
  charged: null,
  shared: false,
  location: null,
  ...values,
});

const harness = loan({
  id: "ln_harness",
  name: "Harness 2",
  size: "M",
  person: "Jonah Pike",
  state: "late",
  outAt: at("18:00", "2026-02-27"),
  due: at("20:00", "2026-02-27"),
});
const belt = loan({ id: "ln_belt", name: "Kettlebell belt 3", person: "Tom Ferreira" });
const locker = loan({
  id: "ln_locker",
  name: "Locker 14",
  person: "Mei Zhou",
  kind: "locker",
  outAt: at("09:00", "2026-01-12"),
  due: null,
  each: "month",
  paidTo: at("00:00", "2026-03-12"),
  price: 12,
  notBack: null,
});
const kept = (id: string, name: string, size: string, person: string) =>
  loan({ id, name, size, person, state: "booked", outAt: at("17:30"), due: at("18:30"), price: 3 });

export const whatsOut: WhatsOut = {
  out: [harness, belt, locker],
  needed: [
    kept("ln_shoes_1", "Climbing shoes 6", "EU 41", "Priya Nair"),
    kept("ln_shoes_2", "Climbing shoes 9", "EU 38", "Sam Okoro"),
  ],
  timezone: ZONE,
};

const lockerUnits = [3, 5, 12, 16, 21].map((n) => ({
  id: `unit_${n}`,
  name: `Locker ${n}`,
  size: n > 12 ? "Tall" : null,
  left: 1,
  place: null,
}));
export const choices: HireChoices = {
  currency: "AUD",
  hires: [
    {
      id: "hire_lockers",
      name: "Lockers",
      description: "By the changing rooms. Bring your own padlock.",
      picture: null,
      kind: "locker",
      ways: [
        { each: "once", price: 2, full: 2 },
        { each: "month", price: 12, full: 12 },
      ],
      left: 5,
      dueBack: at("21:00"),
      units: lockerUnits,
    },
    {
      id: "hire_belts",
      name: "Kettlebell belts",
      description: null,
      picture: null,
      kind: "gear",
      ways: [{ each: "once", price: 0, full: 0 }],
      left: 4,
      dueBack: at("21:00"),
      units: [{ id: "unit_belts", name: "Kettlebell belts", size: null, left: 4, place: null }],
    },
  ],
};

const unit = (name: string, out = 0, size: string | null = null) => ({
  id: `unit_${name}`,
  name,
  size,
  location: null,
  shared: false,
  most: 1,
  out,
});
const NO_PRICE: Omit<
  HireSetup["hires"][number],
  "id" | "name" | "kind" | "total" | "out" | "units"
> = {
  description: null,
  picture: null,
  price: null,
  weekPrice: null,
  monthPrice: null,
  memberPrice: null,
  memberPlans: [],
  notBack: null,
  length: 1,
  lengthUnit: "visit",
  open: false,
};
export const hireSetup: HireSetup = {
  currency: "AUD",
  plans: [
    { id: "plan_unlimited", name: "Unlimited" },
    { id: "plan_twice", name: "Twice a week" },
  ],
  hires: [
    {
      ...NO_PRICE,
      id: "hire_shoes",
      name: "Climbing shoes",
      kind: "gear",
      price: 3,
      memberPrice: 0,
      memberPlans: ["plan_unlimited"],
      notBack: 90,
      total: 3,
      out: 0,
      units: [
        unit("Climbing shoes 6", 0, "EU 41"),
        unit("Climbing shoes 7", 0, "EU 41"),
        unit("Climbing shoes 9", 0, "EU 38"),
      ],
    },
    {
      ...NO_PRICE,
      id: "hire_belts",
      name: "Kettlebell belts",
      kind: "gear",
      price: 0,
      notBack: 40,
      total: 5,
      out: 1,
      units: [{ ...unit("Kettlebell belts", 1), shared: true, most: 5 }],
    },
    {
      ...NO_PRICE,
      id: "hire_lockers",
      name: "Lockers",
      kind: "locker",
      price: 2,
      monthPrice: 12,
      open: true,
      total: 24,
      out: 1,
      units: Array.from({ length: 24 }, (_, i) => unit(`Locker ${i + 1}`, i === 13 ? 1 : 0)),
    },
  ],
};

const row = (values: Partial<ShelfRow> & Pick<ShelfRow, "id" | "item">): ShelfRow => ({
  name: values.item,
  itemId: `item_${values.id}`,
  category: null,
  picture: null,
  version: null,
  barcode: null,
  price: 3,
  whereSold: "both",
  counted: true,
  onHand: 12,
  held: 0,
  available: 12,
  soldOut: false,
  tellAt: 3,
  low: false,
  waiting: 0,
  correct: { object: "shop.variant", id: values.id, place: null },
  ...values,
});
export const shelf: Shelf = {
  currency: "AUD",
  takeNow: "rec_here",
  rows: [
    row({ id: "v_grips", item: "Chalk block", price: 6, onHand: 18, available: 18 }),
    row({
      id: "v_shirt_l",
      item: "Club shirt",
      version: "Large",
      price: 40,
      onHand: 4,
      available: 4,
    }),
    row({
      ...{ id: "v_shirt_s", item: "Club shirt", version: "Small", price: 40 },
      ...{ onHand: 0, available: 0, soldOut: true, low: true, waiting: 3 },
    }),
    row({
      id: "v_tape",
      item: "Finger tape",
      price: 8,
      onHand: 3,
      held: 1,
      available: 2,
      low: true,
    }),
    row({
      ...{ id: "v_coffee", item: "Flat white", price: 4.5, counted: false },
      ...{ onHand: null, held: null, available: null, tellAt: null, correct: null },
    }),
    row({ id: "v_water", item: "Water bottle", price: 3, onHand: 31, available: 31 }),
  ],
};

const oneLocation: ShopOperations["location.list"]["output"] = {
  items: [{ id: "loc_1", name: "Kestrel Lane", main: true, state: "open" }],
};
export const myHires: MyHires = {
  currency: "AUD",
  timezone: ZONE,
  mine: [
    {
      id: "ln_locker",
      name: "Locker 14",
      hire: "Lockers",
      kind: "locker",
      state: "out",
      outAt: at("09:00", "2026-01-12"),
      due: null,
      each: "month",
      paidTo: at("00:00", "2026-03-12"),
      price: 12,
    },
    {
      id: "ln_belt",
      name: "Kettlebell belt 3",
      hire: "Kettlebell belts",
      kind: "gear",
      state: "out",
      outAt: at("08:10"),
      due: at("19:00"),
      each: "once",
      paidTo: null,
      price: 0,
    },
  ],
  open: choices.hires,
};

/** What one is and costs: on the staff's shelf, or on sale in the app. */
const soldAs = (id: string) => {
  const row = shelf.rows.find((r) => r.id === id);
  if (row) return { title: row.item, price: Math.round((row.price ?? 0) * 100) };
  const item = onSale.items.find((i) => i.variants.some((v) => v.id === id));
  const variant = item?.variants.find((v) => v.id === id);
  return { title: item?.name ?? "", price: Math.round((variant?.price ?? 0) * 100) };
};

const quote = (input: ShopOperations["order.quote"]["input"]) => ({
  currency: "AUD",
  channel: "in_person" as const,
  lines: input.lines.map((line, position) => {
    const { title, price: unitPrice } = soldAs(line.id);
    return {
      ...{ position, object: line.object, recordId: line.id, title },
      ...{ quantity: line.quantity, unitPrice, total: unitPrice * line.quantity, discount: 0 },
      ...{ goods: true, availability: { status: "in_stock" as const } },
    };
  }),
  delivery: null,
  goodsTotal: 0,
  discount: 0,
  deal: null,
  codeApplied: null,
  total: input.lines.reduce((sum, line) => sum + soldAs(line.id).price * line.quantity, 0),
  ready: true,
  problems: [],
});

/** The Shop's hooks over this data; `answers` puts others in its place. */
export function shopHooks(answers: Answers<ShopOperations> = {}): ShopHooks {
  const basket = memoryStorage();
  return createShopHooks(
    react,
    fakeClient<ShopOperations>(SHOP_HOOKS_CALL, {
      "location.list": oneLocation,
      "x.shop.whatsOut": whatsOut,
      "x.shop.hires": hireSetup,
      "x.shop.hireChoices": choices,
      "x.shop.findPeople": {
        people: [{ id: "per_priya", name: "Priya Nair", email: "priya@example.com" }],
      },
      "x.shop.shelf": shelf,
      "credit.get": { balance: 1500, currency: "AUD" },
      "user.me": { permissions: ["orders:payments"] },
      "order.quote": quote,
      "x.shop.myHires": myHires,
      "x.shop.wantedMine": { variants: [] },
      "x.shop.itemsOnSale": onSale,
      "x.shop.deliveryOptions": delivery,
      "order.prices": {
        currency: "AUD",
        items: [{ id: "rec_cap_one", price: 3200, member: 2700, somePlans: false, yours: 2700 }],
      },
      "my.list": {
        items: [
          {
            id: "shp_1",
            values: { name: "Collect at the gym", state: "ready", collectAt: "The front desk" },
          },
        ],
      },
      ...answers,
    }),
    () => basket,
  );
}
