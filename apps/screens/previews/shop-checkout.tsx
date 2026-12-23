import {
  createShopHooks,
  SHOP_HOOKS_CALL,
  type ShopOperations,
} from "@composable-os/pack-shop/client";
import { Checkout } from "../../../packs/shop/blocks/shop-checkout/checkout.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { basketLines, delivery, quote, storageWith } from "./data/shop.ts";

const shop = createShopHooks(
  react,
  fakeClient<ShopOperations>(SHOP_HOOKS_CALL, {
    "x.shop.deliveryOptions": delivery,
    "order.quote": quote,
  }),
  storageWith(basketLines),
);

export const width = 640;

/** The buyer chooses to have it posted, so the address is asked for. */
export const click = [{ role: "radio", name: "Standard post" }];

/** And starts the address. */
export const fill = [
  ["First name", "Sam"],
  ["Last name", "Rivera"],
  ["Address", "12 Harbour Street"],
];

export default function Preview() {
  return <Checkout shop={shop} signedIn={false} returnUrl="https://example.com/order" />;
}
