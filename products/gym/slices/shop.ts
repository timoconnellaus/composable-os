// The Shop slice of the gym product (stage 86 Part I, ADR 1080): Home, Orders, Catalogue, Stock
// and Shop settings. Orders is the Shop's own queue of orders to send (stage 86 step 2); the rest
// holds only what exists today: the Shop's own step builds its home's numbers, the catalogue and
// Stock. Suppliers are reached from People.
import type { MenuPlace, MenuSlice } from "../../src/product.ts";

export const shopPlaces: MenuPlace[] = [
  {
    key: "orders",
    label: "Orders",
    icon: "package",
    // The Shop's own queue (stage 86 step 2): each order with its pictures, buyer and goods.
    holds: [{ screen: "shop/orders", label: "To send" }],
  },
  { key: "catalogue", label: "Catalogue", icon: "shopping-bag", holds: [{ list: "shop.item" }] },
  {
    key: "stock",
    label: "Stock",
    icon: "boxes",
    holds: [{ list: "shop.variant", view: "stock", label: "Stock" }],
  },
];

export const shop: MenuSlice = {
  key: "shop",
  label: "slice.shop",
  icon: "shopping-bag",
  home: { queue: "shop.shipment" },
  places: ["orders", "catalogue", "stock"],
  settings: { packs: ["shop"], lists: ["shop.delivery"] },
};
