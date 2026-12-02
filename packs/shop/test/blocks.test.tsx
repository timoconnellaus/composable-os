// Stage 84 step 1: the Shop's headless entry and its web blocks. The shaping function lays an item
// out from what the public reads; the basket's plain functions keep only variants and counts; the
// hooks ask the client for the operations they name and are there only when the client holds
// them; and the four blocks render on the server, as a client's site renders them through the
// typed client, from the host's answers alone (the basket, kept on the device, waits for the
// browser). apps/runner/test/shop.test.ts calls the public reads as the public in the real host;
// apps/app/e2e/shop.spec.ts drives the blocks to the provider's page.
import { useEffect, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Basket } from "../blocks/shop-basket/basket.tsx";
import { Checkout, OrderPlaced } from "../blocks/shop-checkout/checkout.tsx";
import { ShopItem } from "../blocks/shop-item/item-page.tsx";
import { ShopItems } from "../blocks/shop-items/item-grid.tsx";
import { OrdersToSend } from "../blocks/shop-orders/orders.tsx";
import {
  addToBasket,
  type BasketStorage,
  choiceState,
  createShopHooks,
  daysWaiting,
  descriptionParagraphs,
  firstChoice,
  formatPrice,
  type ItemOnSale,
  type ItemsOnSale,
  itemPath,
  nextStep,
  type OrdersToSend as OrdersToSendAnswer,
  oldestWait,
  orderLines,
  orderStatus,
  parseBasket,
  pickMax,
  priceLabel,
  refusalWords,
  refusedLine,
  SHOP_HOOKS_CALL,
  setBasketQuantity,
  stockLabel,
  toItemOnSale,
  type UseMutation,
  type UseQuery,
  variantFor,
} from "../client/index.ts";

const hoodie: ItemOnSale = toItemOnSale(
  {
    id: "rec_hoodie",
    values: {
      name: "Club hoodie",
      slug: "club-hoodie",
      category: "Clothing",
      description: {
        blocks: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "Heavy cotton, " },
              { type: "text", text: "brushed inside.", bold: true },
            ],
          },
          {
            type: "list",
            style: "bullet",
            items: [{ content: [{ type: "text", text: "Machine wash" }] }],
          },
        ],
      },
      option1Name: "Size",
      option2Name: "Colour",
      image: { media: "med_front", alt: "The hoodie, front" },
      image2: { media: "med_back", alt: "" },
      // A cost price the public never reads is never asked for: not in the values at all.
    },
  },
  [
    {
      id: "rec_s_black",
      values: { name: "Club hoodie, S / Black", option1: "S", option2: "Black", price: 60 },
    },
    {
      id: "rec_m_black",
      values: {
        name: "Club hoodie, M / Black",
        option1: "M",
        option2: "Black",
        price: 60,
        maxPerOrder: 2,
      },
    },
    {
      id: "rec_m_grey",
      values: { name: "Club hoodie, M / Grey", option1: "M", option2: "Grey", price: 65 },
    },
  ],
  { rec_s_black: { status: "sold_out" }, rec_m_grey: { status: "low", available: 2 } },
  "AUD",
);

describe("the shaping function (shape.ts)", () => {
  it("offers each option's values in the order the variants were made, with prices and stock", () => {
    expect(hoodie.options).toEqual([
      { name: "Size", values: ["S", "M"] },
      { name: "Colour", values: ["Black", "Grey"] },
    ]);
    expect(hoodie.variants.map((v) => [v.id, v.values, v.price, v.stock])).toEqual([
      ["rec_s_black", ["S", "Black"], 60, { status: "sold_out" }],
      ["rec_m_black", ["M", "Black"], 60, { status: "in_stock" }],
      ["rec_m_grey", ["M", "Grey"], 65, { status: "low", available: 2 }],
    ]);
    expect([hoodie.priceFrom, hoodie.priceTo, hoodie.currency]).toEqual([60, 65, "AUD"]);
    expect(hoodie.pictures).toEqual([
      { media: "med_front", alt: "The hoodie, front" },
      { media: "med_back", alt: "" },
    ]);
    expect(hoodie.stock.status).toBe("in_stock");
  });

  it("calls an item sold out only when every variant is, and shows a preview's variants in stock", () => {
    const gone = toItemOnSale({ id: "i", values: { name: "Gone" } }, [{ id: "v", values: {} }], {
      v: { status: "sold_out" },
    });
    expect(gone.stock.status).toBe("sold_out");
    const draft = toItemOnSale({ id: "i", values: { name: "Draft" } }, [{ id: "v", values: {} }]);
    expect(draft.variants[0]?.stock).toEqual({ status: "in_stock" });
    expect(draft.options).toEqual([]);
    expect(draft.priceFrom).toBeNull();
  });
});

describe("the plain functions", () => {
  it("picks the variant the chosen values name, starting on one that is not sold out", () => {
    expect(firstChoice(hoodie)).toEqual(["M", "Black"]);
    expect(variantFor(hoodie, ["M", "Grey"])?.id).toBe("rec_m_grey");
    expect(variantFor(hoodie, ["S", "Grey"])).toBeNull();
    expect(choiceState(hoodie, ["M", "Black"], 0, "S")).toBe("sold_out");
    expect(choiceState(hoodie, ["M", "Black"], 1, "Grey")).toBe("on_sale");
    expect(choiceState(hoodie, ["S", "Black"], 1, "Grey")).toBe("none");
  });

  it("words stock, prices and the most a buyer may pick", () => {
    expect(stockLabel({ status: "sold_out" })).toBe("Sold out");
    expect(stockLabel({ status: "low", available: 2 })).toBe("Only 2 left");
    expect(stockLabel({ status: "low" })).toBe("Few left");
    expect(stockLabel({ status: "in_stock" })).toBeNull();
    expect(priceLabel(hoodie, formatPrice)).toBe("From $60.00");
    expect(priceLabel({ ...hoodie, priceTo: 60 }, formatPrice)).toBe("$60.00");
    const [small, medium, grey] = hoodie.variants;
    expect([small, medium, grey].map((v) => (v ? pickMax(v) : null))).toEqual([0, 2, 10]);
    expect(itemPath(hoodie)).toBe("/shop/club-hoodie");
    expect(itemPath({ id: "rec_x", slug: null }, "/store/")).toBe("/store/rec_x");
  });

  it("keeps only variants and counts in the basket, and makes the lines the host prices", () => {
    let basket = addToBasket([], "rec_m_black", 1);
    basket = addToBasket(basket, "rec_m_black", 2);
    basket = addToBasket(basket, "rec_m_grey", 1);
    expect(basket).toEqual([
      { variantId: "rec_m_black", quantity: 3 },
      { variantId: "rec_m_grey", quantity: 1 },
    ]);
    expect(setBasketQuantity(basket, "rec_m_grey", 0)).toEqual([
      { variantId: "rec_m_black", quantity: 3 },
    ]);
    expect(orderLines(basket)).toEqual([
      { object: "shop.variant", id: "rec_m_black", quantity: 3 },
      { object: "shop.variant", id: "rec_m_grey", quantity: 1 },
    ]);
    // What is in storage is the buyer's device's: anything that is not a line is dropped, and a
    // price put there is never read.
    expect(
      parseBasket(
        JSON.stringify([
          { variantId: "rec_m_black", quantity: 2, price: 1 },
          { variantId: "rec_x", quantity: 0 },
          "junk",
        ]),
      ),
    ).toEqual([{ variantId: "rec_m_black", quantity: 2 }]);
    expect(parseBasket("not json")).toEqual([]);
  });

  it("gives a description's words as paragraphs", () => {
    expect(descriptionParagraphs(hoodie.description)).toEqual([
      "Heavy cotton, brushed inside.",
      "• Machine wash",
    ]);
    expect(descriptionParagraphs(null)).toEqual([]);
  });

  it("says what the host refused, and which basket line it named", () => {
    const basket = [
      { variantId: "rec_a", quantity: 1 },
      { variantId: "rec_b", quantity: 1 },
    ];
    const notForSale = {
      code: "validation",
      message: "This cannot be bought",
      details: { rule: "not_for_sale", line: 1 },
    };
    expect(refusalWords(notForSale)).toMatch(/no longer on sale/);
    expect(refusedLine(notForSale, basket)).toEqual(basket[1]);
    const missing = {
      code: "not_found",
      message: "No shop.variant",
      details: { object: "shop.variant", id: "rec_a" },
    };
    expect(refusedLine(missing, basket)).toEqual(basket[0]);
    expect(
      refusalWords({
        code: "validation",
        details: { rule: "address_country" },
        message: "Standard post does not post to NZ",
      }),
    ).toBe("Standard post does not post to NZ");
    expect(orderStatus({ state: "pending" }).waiting).toBe(true);
    expect(orderStatus({ state: "paid" }).kind).toBe("paid");
  });
});

// --- The hooks over a fake client, and the blocks drawn on the server ------------------------------

const onSale: ItemsOnSale = { items: [hoodie], categories: ["Clothing"], nextCursor: null };

/** A client holding `held` operations, answering queries from `answers`. */
function fakeClient(held: readonly string[], answers: Record<string, unknown>) {
  const asked: { name: string; input: unknown }[] = [];
  return {
    asked,
    client: {
      operations: Object.fromEntries(held.map((name) => [name, { kind: "query" }])),
      query: (name: string, input: unknown) => {
        asked.push({ name, input });
        return { queryKey: [name, input], queryFn: async () => answers[name] as never };
      },
      mutation: (name: string) => ({
        mutationKey: [name],
        mutationFn: async () => answers[name] as never,
      }),
    },
  };
}

/** TanStack's useQuery as a server render sees it once the data is in: the answer at once. */
function serverReact(answers: Record<string, unknown>) {
  const query = ((options: { queryKey: readonly unknown[]; enabled?: boolean }) => {
    const name = String(options.queryKey[0]);
    const data = options.enabled === false ? undefined : answers[name];
    return { data, isPending: data === undefined, error: null };
  }) as UseQuery;
  return { useQuery: query, useMutation: noMutation, useState, useEffect };
}

/** A mutation nothing in a server render calls. */
const noMutation = (() => ({
  mutate: () => undefined,
  mutateAsync: async () => undefined as never,
  data: undefined,
  isPending: false,
  error: null,
})) as UseMutation;

const ALL = Object.values(SHOP_HOOKS_CALL).flat();

describe("the hooks", () => {
  it("are there only for a client holding their operations", () => {
    const { client } = fakeClient(["x.shop.itemsOnSale"], {});
    const hooks = createShopHooks(serverReact({}), client);
    expect(Object.keys(hooks).sort()).toEqual([
      "useBasket",
      "useItem",
      "useItemsOnSale",
      "useVariantPicker",
    ]);
  });

  it("keep the basket in the storage given, and never read it on the server", () => {
    const kept = new Map<string, string>();
    const storage: BasketStorage = {
      getItem: (key) => kept.get(key) ?? null,
      setItem: (key, value) => void kept.set(key, value),
      removeItem: (key) => void kept.delete(key),
    };
    kept.set("cos.shop.basket", JSON.stringify([{ variantId: "rec_m_black", quantity: 1 }]));
    const { client } = fakeClient(ALL, { "order.quote": undefined });
    const shop = createShopHooks(serverReact({}), client, () => storage);
    const html = renderToStaticMarkup(<Basket shop={shop} />);
    // Drawn on the server, the basket waits for the browser's copy.
    expect(html).toContain("Loading your basket");
  });
});

describe("the blocks, rendered on the server", () => {
  const answers = { "x.shop.itemsOnSale": onSale };
  const { client, asked } = fakeClient(ALL, answers);
  const shop = createShopHooks(serverReact(answers), client, () => null);

  it("shop-items: a tile per item, linked to its page, with its price and the category filter", () => {
    const html = renderToStaticMarkup(<ShopItems shop={shop} />);
    expect(html).toContain('href="/shop/club-hoodie"');
    expect(html).toContain("Club hoodie");
    expect(html).toContain("From $60.00");
    expect(html).toContain("/api/media/med_front?w=480");
    expect(asked.some((a) => a.name === "x.shop.itemsOnSale")).toBe(true);
  });

  it("shop-item: the options, the chosen variant's price and stock, and Add to basket", () => {
    const html = renderToStaticMarkup(<ShopItem shop={shop} slug="club-hoodie" />);
    expect(html).toContain("Club hoodie");
    expect(html).toContain("Size");
    expect(html).toContain("Colour");
    expect(html).toContain("$60.00");
    expect(html).toContain("Add to basket");
    expect(html).toContain("Heavy cotton, brushed inside.");
    // S is sold out in black, the colour chosen.
    expect(html).toContain('aria-label="S (sold out)"');
    expect(asked).toContainEqual({
      name: "x.shop.itemsOnSale",
      input: { slug: "club-hoodie", limit: 1 },
    });
  });

  it("shop-item: says when nothing on sale has that address", () => {
    const empty = { "x.shop.itemsOnSale": { items: [], categories: [], nextCursor: null } };
    const none = createShopHooks(serverReact(empty), fakeClient(ALL, empty).client, () => null);
    expect(renderToStaticMarkup(<ShopItem shop={none} slug="gone" />)).toContain(
      "This is not on sale.",
    );
  });

  it("shop-basket and shop-checkout: wait for the basket on the device", () => {
    expect(renderToStaticMarkup(<Basket shop={shop} />)).toContain("Loading your basket");
    expect(
      renderToStaticMarkup(
        <Checkout shop={shop} signedIn={false} returnUrl="https://gym.example/order" />,
      ),
    ).toContain("Loading checkout");
  });

  it("shop-checkout's OrderPlaced: the order's real state from the host", () => {
    const order = {
      id: "ord_1",
      state: "pending" as const,
      currency: "AUD",
      total: 7000,
      paid: 0,
      balance: 7000,
      lines: [
        { id: "l1", title: "Club hoodie, M / Black", quantity: 1, unitPrice: 6000, total: 6000 },
      ],
    };
    const withOrder = { "order.view": order };
    const hooks = createShopHooks(
      serverReact(withOrder),
      fakeClient(ALL, withOrder).client,
      () => null,
    );
    const html = renderToStaticMarkup(
      <OrderPlaced shop={hooks} order={{ id: "ord_1", token: "tok" }} />,
    );
    expect(html).toContain("Waiting for your payment to be confirmed");
    expect(html).toContain("$70.00");
  });

  it("shop-orders: how many wait and the oldest, each order's goods and its next step", () => {
    const day = 86_400_000;
    const ago = (days: number) => new Date(Date.now() - days * day - 60_000).toISOString();
    const order = (
      id: string,
      state: string,
      kind: string,
      days: number,
    ): OrdersToSendAnswer["shipments"][number] => ({
      id,
      name: "Standard post",
      orderId: `ord_${id}`,
      kind,
      state,
      courier: null,
      tracking: null,
      collectAt: kind === "collect" ? "The front desk" : null,
      buyerId: "p1",
      buyer: id === "s1" ? "Jess Tan" : "Lee Park",
      createdAt: ago(days),
      waitingSince: ago(days),
      lines: [
        { name: "Club tee, M", quantity: 2, picture: { media: "med_tee", alt: "A tee" } },
        { name: "Shaker", quantity: 1, picture: null },
      ],
    });
    const toSend = {
      "x.shop.shipmentsToSend": {
        shipments: [order("s1", "packed", "post", 3), order("s2", "to_pack", "collect", 0)],
      },
    };
    const hooks = createShopHooks(serverReact(toSend), fakeClient(ALL, toSend).client, () => null);
    const html = renderToStaticMarkup(
      <OrdersToSend shop={hooks} glossary={{ person: { one: "member", other: "members" } }} />,
    );
    expect(html).toContain("2 orders to send");
    expect(html).toContain("The oldest has waited 3 days");
    expect(html).toContain("Jess Tan");
    expect(html).toContain("2 × Club tee, M, Shaker · Post · 3 days");
    expect(html).toContain("Collect at The front desk · today");
    expect(html).toContain("/api/media/med_tee?w=96");
    // The next step is on the row: sent for a packed parcel, packed for one still to pack.
    expect(html).toContain("Mark sent");
    expect(html).toContain("Mark packed");
    // Nothing of the machinery: no ids and no raw states.
    expect(html).not.toContain("to_pack");
    expect(html).not.toContain("ord_s1");

    const none = { "x.shop.shipmentsToSend": { shipments: [] } };
    const empty = createShopHooks(serverReact(none), fakeClient(ALL, none).client, () => null);
    expect(renderToStaticMarkup(<OrdersToSend shop={empty} />)).toContain("Nothing to send");
  });

  it("names an order's next step and how long it has waited", () => {
    expect(nextStep({ state: "to_pack", kind: "post" })).toBe("pack");
    expect(nextStep({ state: "packed", kind: "post" })).toBe("send");
    expect(nextStep({ state: "packed", kind: "collect" })).toBe("ready");
    expect(nextStep({ state: "ready", kind: "collect" })).toBe("collected");
    expect(nextStep({ state: "sent", kind: "post" })).toBeNull();
    const now = Date.parse("2026-12-02T10:00:00Z");
    expect(daysWaiting("2026-11-29T09:00:00Z", now)).toBe(3);
    expect(daysWaiting("2026-12-02T09:00:00Z", now)).toBe(0);
    expect(daysWaiting(null, now)).toBeNull();
    expect(
      oldestWait(
        [{ waitingSince: "2026-12-01T09:00:00Z" }, { waitingSince: "2026-11-27T09:00:00Z" }],
        now,
      ),
    ).toBe(5);
    expect(oldestWait([], now)).toBeNull();
  });
});
