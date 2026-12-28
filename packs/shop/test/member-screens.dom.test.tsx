// @vitest-environment happy-dom
// What a member does with the shop in the app, pressed through: something is bought to collect, one
// sold out is asked after, a locker is taken and given up, and nothing is offered where nothing can
// be paid. The website's item page says the same of something sold out. The host's answers are given.
import type { PayInApp } from "@composable-os/client";
import { describe, expect, it, vi } from "vitest";
import { ShopItem } from "../blocks/shop-item/item-page.tsx";
import { MyHires } from "../blocks/shop-mine/my-hires.tsx";
import { ShopScreen, useShopRow } from "../blocks/shop-native-shop/shop-screen.tsx";
import type { ItemOnSale, MyHires as MyHiresAnswer, VariantOnSale } from "../client/index.ts";
import { press, shopOver, show, words } from "./screens.tsx";

const version = (id: string, size: string | null, soldOut = false): VariantOnSale => ({
  id,
  name: size ? `Club shirt, ${size}` : "Water",
  values: size ? [size] : [],
  price: 40,
  maxPerOrder: null,
  stock: { status: soldOut ? "sold_out" : "in_stock" },
});
const SHIRT: ItemOnSale = {
  id: "i_1",
  name: "Club shirt",
  slug: "club-shirt",
  description: null,
  category: null,
  pictures: [],
  options: [{ name: "Size", values: ["Large", "Small"] }],
  variants: [version("v_1", "Large"), version("v_2", "Small", true)],
  priceFrom: 40,
  priceTo: 40,
  currency: "AUD",
  stock: { status: "in_stock" },
};
const LOCKERS: MyHiresAnswer["open"][number] = {
  id: "h_1",
  name: "Lockers",
  description: null,
  picture: null,
  kind: "locker",
  left: 2,
  dueBack: "2026-03-02T19:00:00.000Z",
  units: [
    { id: "u_12", name: "Locker 12", size: null, left: 1, place: null },
    { id: "u_14", name: "Locker 14", size: "Tall", left: 1, place: null },
  ],
  ways: [{ each: "month", price: 20, full: 20 }],
};
const MINE: MyHiresAnswer["mine"][number] = {
  id: "ln_1",
  name: "Locker 14",
  hire: "Lockers",
  kind: "locker",
  state: "out",
  outAt: "2026-03-02T09:00:00.000Z",
  due: null,
  each: "month",
  paidTo: "2026-04-02T00:00:00.000Z",
  price: 20,
};
const hires = (given: Partial<MyHiresAnswer> = {}): MyHiresAnswer => ({
  mine: [],
  open: [],
  currency: "AUD",
  timezone: "UTC",
  ...given,
});
const COLLECT = {
  id: "del_1",
  object: "shop.delivery",
  name: "Collect",
  kind: "collect",
  price: 0,
  freeOver: null,
  countries: [],
  everywhereElse: false,
  collectAt: "Front desk",
};
const quote = {
  currency: "AUD",
  channel: "online",
  lines: [
    {
      position: 0,
      object: "shop.variant",
      recordId: "v_1",
      title: "Club shirt, Large",
      quantity: 1,
      unitPrice: 3200,
      total: 3200,
      discount: 0,
      goods: true,
      availability: { status: "in_stock" },
    },
  ],
  delivery: null,
  goodsTotal: 3200,
  discount: 0,
  deal: null,
  codeApplied: null,
  total: 3200,
  ready: true,
  problems: [],
};
const base = {
  "x.shop.itemsOnSale": { items: [SHIRT], categories: [], nextCursor: null },
  "x.shop.myHires": hires(),
  "x.shop.wantedMine": { variants: [] },
  "x.shop.deliveryOptions": { options: [COLLECT], currency: "AUD" },
  "order.prices": {
    currency: "AUD",
    items: [{ id: "v_1", price: 4000, member: 3200, somePlans: false, yours: 3200 }],
  },
  "order.quote": quote,
  "my.list": {
    items: [{ id: "s_1", values: { name: "Collect", state: "ready", collectAt: "Front desk" } }],
  },
};

/** Paying in the app: on or off, and an order that is paid the first time it is asked about. */
function payOver(on: boolean): PayInApp {
  const answer = (data: unknown) => ({ data, isPending: false, error: null });
  return {
    sheet: { open: vi.fn() } as never,
    hooks: {
      useOffer: () => answer({ on, card: null }),
      useHeld: () => answer({ state: "paid", expiresAt: null }),
      useInAppToPay: () => answer(undefined),
      usePayFor: () => ({ lookAgain: vi.fn(), letGo: vi.fn(), pay: vi.fn() }),
    } as never,
  };
}
const photos = (id: string) => `/media/${id}`;
const nowhere = () => {};
function Row({ shop }: { shop: ReturnType<typeof shopOver>["shop"] }) {
  return <p>{useShopRow({ shop, mediaUrl: photos })?.label ?? "no row"}</p>;
}

describe("The shop in the app", () => {
  it("sells something to collect at the desk, at the price their plan gives", async () => {
    const { shop, wrote } = shopOver({
      ...base,
      "order.startInApp": { id: "ord_1", state: "pending", expiresAt: null },
    });
    await show(<ShopScreen shop={shop} pay={payOver(true)} mediaUrl={photos} onBack={nowhere} />);
    expect(words()).toContain("Ready to collect: Front desk");
    await press("Club shirt");
    expect(words()).toContain("$32.00 with your plan");
    await press("Add to basket");
    expect(words()).toContain("Club shirt, Large is in your basket");
    await press("Basket, 1 item");
    expect(words()).toContain("Front desk");
    await press("Pay $32");
    expect(wrote).toEqual([
      [
        "order.startInApp",
        {
          lines: [{ object: "shop.variant", id: "v_1", quantity: 1 }],
          delivery: { object: "shop.delivery", id: "del_1" },
        },
      ],
    ]);
    expect(words()).toContain("We will tell you when your order is ready to collect.");
    expect(words()).not.toContain("Basket, 1 item");
  });

  it("says a version has sold out, and asks to be told when it is back", async () => {
    const wanted: string[] = [];
    const { shop, wrote } = shopOver({
      ...base,
      "x.shop.wantedMine": () => ({ variants: [...wanted] }),
      "x.shop.tellMe": ({ variant, on }: { variant: string; on: boolean }) => {
        if (on) wanted.push(variant);
        return { on };
      },
    });
    await show(<ShopScreen shop={shop} pay={payOver(true)} mediaUrl={photos} onBack={nowhere} />);
    await press("Club shirt");
    await press("Small");
    expect(words()).not.toContain("Add to basket");
    await press("Tell me when it's back");
    expect(wrote).toEqual([["x.shop.tellMe", { variant: "v_2", on: true }]]);
    expect(words()).toContain("We will tell you when it is back");
  });

  it("sends them to the website where the business takes no cards in the app", async () => {
    const onWebsite = vi.fn();
    const { shop } = shopOver(base);
    await show(
      <ShopScreen
        shop={shop}
        pay={payOver(false)}
        mediaUrl={photos}
        onBack={nowhere}
        onWebsite={onWebsite}
      />,
    );
    await press("Club shirt");
    await press("Add to basket");
    await press("Basket, 1 item");
    expect(words()).not.toContain("Pay $");
    await press("Buy on our website");
    expect(onWebsite).toHaveBeenCalled();
  });

  it("has a row in the app only where there is something to buy or hire", async () => {
    const nothing = { items: [], categories: [], nextCursor: null };
    await show(<Row shop={shopOver({ ...base, "x.shop.itemsOnSale": nothing }).shop} />);
    expect(words()).toBe("no row");
    await show(<Row shop={shopOver(base).shop} />);
    expect(words()).toBe("Shop");
  });
});

describe("Lockers and hire", () => {
  it("takes the locker picked, then gives it up", async () => {
    let mine: MyHiresAnswer["mine"] = [];
    const { shop, wrote } = shopOver({
      ...base,
      "x.shop.myHires": () => hires({ mine, open: [LOCKERS] }),
      "x.shop.takeOne": () => {
        mine = [MINE];
        return { id: "ln_1", name: "Locker 14" };
      },
      "x.shop.giveUp": () => {
        mine = [];
        return { id: "ln_1", due: null };
      },
    });
    await show(<ShopScreen shop={shop} pay={payOver(true)} mediaUrl={photos} onBack={nowhere} />);
    await press("Lockers and hire");
    expect(words()).toContain("$20.00 each month, until given up · 2 free");
    await press("Lockers");
    await press("Locker 14");
    expect(words()).toContain("It goes on your next payment.");
    await press("Take Locker 14");
    expect(words()).toContain("Locker 14 is yours");
    expect(words()).toContain("$20.00 each month. Next payment for it 2 Apr.");
    await press("Locker 14");
    expect(words()).toContain("Take your things out first.");
    await press("Give it up");
    expect(wrote).toEqual([
      ["x.shop.takeOne", { hire: "h_1", each: "month", unit: "u_14" }],
      ["x.shop.giveUp", { id: "ln_1" }],
    ]);
    expect(words()).toContain("You gave up Locker 14.");
  });

  it("says which location each is at, and asks for the one picked", async () => {
    const at = (id: string, place: string) => ({
      ...{ id, name: "Locker 12", size: null, left: 1, place },
    });
    const { shop, wrote } = shopOver({
      ...base,
      "x.shop.myHires": hires({
        open: [{ ...LOCKERS, units: [at("u_a", "Annexe"), at("u_m", "Main")] }],
      }),
      "x.shop.takeOne": { id: "ln_1", name: "Locker 12" },
    });
    await show(<ShopScreen shop={shop} pay={payOver(true)} mediaUrl={photos} onBack={nowhere} />);
    await press("Lockers and hire");
    await press("Lockers");
    expect(words()).toContain("Annexe");
    expect(words()).toContain("Main");
    // The first is at their own location.
    await press("Take Locker 12");
    expect(wrote).toEqual([["x.shop.takeOne", { hire: "h_1", each: "month", unit: "u_a" }]]);
  });

  it("tells somebody who gives up gear to bring it back, and when", async () => {
    const harness = { ...MINE, name: "Harness 2", hire: "Harnesses", kind: "gear" as const };
    let mine = harness;
    const { shop } = shopOver({
      "x.shop.myHires": () => hires({ mine: [mine] }),
      "x.shop.giveUp": () => {
        mine = { ...harness, due: "2026-04-02T00:00:00.000Z", paidTo: null } as never;
        return { id: "ln_1", due: "2026-04-02T00:00:00.000Z" };
      },
    });
    await show(<MyHires shop={shop} />);
    await press("Give it up");
    expect(words()).toContain("Bring it back to the front desk by 2 Apr.");
    await press("Give it up");
    expect(words()).toContain("Nothing more is charged for Harness 2. Bring it back by 2 Apr.");
    expect(words()).toContain("Due back Thu 2 Apr");
    expect(words()).not.toContain("Give it up");
  });

  it("is given up on the website too, after being asked once", async () => {
    const { shop, wrote } = shopOver({
      "x.shop.myHires": hires({ mine: [MINE] }),
      "x.shop.giveUp": { id: "ln_1", due: null },
    });
    await show(<MyHires shop={shop} />);
    await press("Give it up");
    expect(wrote).toEqual([]);
    await press("Give it up");
    expect(wrote).toEqual([["x.shop.giveUp", { id: "ln_1" }]]);
  });
});

describe("An item on the website", () => {
  const gone = { ...SHIRT, options: [], variants: [version("v_2", "Small", true)] };
  const page = { items: [gone], categories: [], nextCursor: null };

  it("offers a member to be told, and a visitor to sign in first", async () => {
    const { shop, wrote } = shopOver({
      ...base,
      "x.shop.itemsOnSale": page,
      "x.shop.tellMe": { on: true },
    });
    await show(<ShopItem shop={shop} slug="club-shirt" />);
    await press("Tell me when it's back");
    expect(wrote).toEqual([["x.shop.tellMe", { variant: "v_2", on: true }]]);

    const { useItem, useVariantPicker, useBasket } = shop;
    const visitor = { useItem, useVariantPicker, useBasket };
    await show(<ShopItem shop={visitor} slug="club-shirt" signInHref="/sign-in" />);
    expect(words()).toContain("Sign in to be told when it's back");
    expect(words()).not.toContain("Tell me when");
  });
});
