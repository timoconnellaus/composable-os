// Dummy data the Shop previews share: a small gym's online shop (a hoodie in sizes and colours, a
// cap, a shaker), a basket holding two of its things, and the ways an order reaches its buyer.
// Every item is laid out by the pack's own shaping function, as the host does it.
import {
  BASKET_KEY,
  type BasketLine,
  type BasketStorage,
  type DeliveryOptions,
  type ItemsOnSale,
  type OrdersToSend,
  type Quote,
  type ShopOperations,
  toItemOnSale,
} from "@composable-os/pack-shop/client";

const CURRENCY = "AUD";

const variant = (id: string, values: Record<string, unknown>) => ({ id, values });

export const hoodie = toItemOnSale(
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
              {
                type: "text",
                text: "Heavy brushed cotton with the club's crest on the chest. Cut roomy: if you are between sizes, take the smaller.",
              },
            ],
          },
        ],
      },
      option1Name: "Size",
      option2Name: "Colour",
      image: { media: "med_hoodie_front", alt: "The club hoodie, front" },
      image2: { media: "med_hoodie_back", alt: "The club hoodie, back" },
      image3: { media: "med_hoodie_detail", alt: "The crest, close up" },
    },
  },
  [
    variant("rec_hoodie_s_black", {
      name: "Club hoodie, S / Black",
      option1: "S",
      option2: "Black",
      price: 70,
    }),
    variant("rec_hoodie_m_black", {
      name: "Club hoodie, M / Black",
      option1: "M",
      option2: "Black",
      price: 70,
    }),
    variant("rec_hoodie_l_black", {
      name: "Club hoodie, L / Black",
      option1: "L",
      option2: "Black",
      price: 70,
    }),
    variant("rec_hoodie_m_purple", {
      name: "Club hoodie, M / Purple",
      option1: "M",
      option2: "Purple",
      price: 75,
    }),
    variant("rec_hoodie_l_purple", {
      name: "Club hoodie, L / Purple",
      option1: "L",
      option2: "Purple",
      price: 75,
    }),
  ],
  { rec_hoodie_s_black: { status: "sold_out" }, rec_hoodie_l_purple: { status: "low" } },
  CURRENCY,
);

const cap = toItemOnSale(
  {
    id: "rec_cap",
    values: {
      name: "Training cap",
      slug: "training-cap",
      category: "Clothing",
      image: { media: "med_cap", alt: "The training cap" },
    },
  },
  [variant("rec_cap_one", { name: "Training cap", price: 32 })],
  {},
  CURRENCY,
);

const shaker = toItemOnSale(
  {
    id: "rec_shaker",
    values: {
      name: "Shaker bottle",
      slug: "shaker-bottle",
      category: "Gear",
      image: { media: "med_shaker", alt: "The shaker bottle" },
    },
  },
  [variant("rec_shaker_one", { name: "Shaker bottle", price: 18 })],
  { rec_shaker_one: { status: "sold_out" } },
  CURRENCY,
);

export const onSale: ItemsOnSale = {
  items: [hoodie, shaker, cap],
  categories: ["Clothing", "Gear"],
  nextCursor: null,
};

/** One item, as the item page asks for it by its address. */
export const oneItem = (input: ShopOperations["x.shop.itemsOnSale"]["input"]): ItemsOnSale => ({
  items: onSale.items.filter((item) => !input.slug || item.slug === input.slug),
  categories: [],
  nextCursor: null,
});

/** What the buyer has put in the basket when the picture is taken. */
export const basketLines: BasketLine[] = [
  { variantId: "rec_hoodie_m_purple", quantity: 1 },
  { variantId: "rec_cap_one", quantity: 2 },
];

/** A device's storage holding that basket. */
export function storageWith(lines: BasketLine[]): () => BasketStorage {
  const kept = new Map([[BASKET_KEY, JSON.stringify(lines)]]);
  const storage: BasketStorage = {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
    removeItem: (key) => void kept.delete(key),
  };
  return () => storage;
}

export const delivery: DeliveryOptions = {
  currency: CURRENCY,
  options: [
    {
      id: "rec_collect",
      object: "shop.delivery",
      name: "Collect at the gym",
      kind: "collect",
      price: 0,
      freeOver: null,
      countries: [],
      everywhereElse: false,
      collectAt: "The front desk",
    },
    {
      id: "rec_post",
      object: "shop.delivery",
      name: "Standard post",
      kind: "post",
      price: 10,
      freeOver: 150,
      countries: ["AU"],
      everywhereElse: false,
      collectAt: null,
    },
  ],
};

/** The host's price of that basket, with a delivery when one is chosen (minor units). */
export function quote(input: ShopOperations["order.quote"]["input"]): Quote {
  const post = input.delivery?.id === "rec_post";
  const goodsTotal = 7500 + 6400;
  return {
    currency: CURRENCY,
    channel: input.delivery ? "online" : null,
    lines: [
      {
        position: 0,
        object: "shop.variant",
        recordId: "rec_hoodie_m_purple",
        title: "Club hoodie, M / Purple",
        quantity: 1,
        unitPrice: 7500,
        total: 7500,
        discount: 0,
        goods: true,
        availability: { status: "in_stock" },
      },
      {
        position: 1,
        object: "shop.variant",
        recordId: "rec_cap_one",
        title: "Training cap",
        quantity: 2,
        unitPrice: 3200,
        total: 6400,
        discount: 0,
        goods: true,
        availability: { status: "in_stock" },
      },
    ],
    delivery: input.delivery
      ? {
          object: "shop.delivery",
          recordId: input.delivery.id,
          title: post ? "Standard post" : "Collect at the gym",
          kind: post ? "post" : "collect",
          price: post ? 1000 : 0,
          freeOver: post ? 15000 : null,
          free: !post,
          charged: post ? 1000 : 0,
        }
      : null,
    goodsTotal,
    discount: 0,
    deal: null,
    codeApplied: null,
    total: goodsTotal + (post ? 1000 : 0),
    ready: Boolean(input.delivery),
    problems: input.delivery
      ? []
      : [{ rule: "delivery_needed", message: "Choose how the goods get to the buyer" }],
  };
}

// --- Orders to send (the staff's queue) -----------------------------------------------------------

const DAY = 86_400_000;
/** An instant `days` before the preview's morning (the picture script fixes the clock to it). */
const daysAgo = (days: number) =>
  new Date(Date.parse("2026-03-02T08:00:00Z") - days * DAY).toISOString();

const hoodiePicture = { media: "med_hoodie_front", alt: "The club hoodie, front" };
const capPicture = { media: "med_cap", alt: "The training cap" };
const shakerPicture = { media: "med_shaker", alt: "The shaker bottle" };

function orderToSend(
  id: string,
  buyer: string,
  state: "to_pack" | "packed" | "ready",
  kind: "post" | "collect",
  days: number,
  lines: OrdersToSend["shipments"][number]["lines"],
): OrdersToSend["shipments"][number] {
  return {
    id,
    name: kind === "post" ? "Standard post" : "Collect at the gym",
    orderId: `ord_${id}`,
    kind,
    state,
    courier: null,
    tracking: null,
    collectAt: kind === "collect" ? "the front desk" : null,
    buyerId: `per_${id}`,
    buyer,
    createdAt: daysAgo(days),
    waitingSince: daysAgo(days),
    lines,
  };
}

/** Six orders waiting: two to pack, three packed, one waiting at the desk. */
export const ordersToSend: OrdersToSend = {
  shipments: [
    orderToSend("s1", "Lee Park", "packed", "post", 3, [
      { name: "Club hoodie, Large / Black", quantity: 1, picture: hoodiePicture },
    ]),
    orderToSend("s2", "Mia Wong", "packed", "post", 3, [
      { name: "Training cap", quantity: 2, picture: capPicture },
      { name: "Shaker, 700 ml", quantity: 1, picture: shakerPicture },
    ]),
    orderToSend("s3", "Tom Hill", "ready", "collect", 2, [
      { name: "Shaker, 700 ml", quantity: 1, picture: shakerPicture },
    ]),
    orderToSend("s4", "Jess Tan", "packed", "collect", 1, [
      { name: "Club hoodie, Medium / Grey", quantity: 1, picture: hoodiePicture },
    ]),
    orderToSend("s5", "Sam Ruiz", "to_pack", "post", 1, [
      { name: "Training cap", quantity: 1, picture: capPicture },
      { name: "Lifting straps", quantity: 1, picture: null },
    ]),
    orderToSend("s6", "Priya Nair", "to_pack", "collect", 0, [
      { name: "Club hoodie, Small / Black", quantity: 1, picture: hoodiePicture },
    ]),
  ],
};
