import {
  createShopHooks,
  SHOP_HOOKS_CALL,
  type ShopOperations,
} from "@composable-os/pack-shop/client";
import { Basket } from "../../../packs/shop/blocks/shop-basket/basket.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { basketLines, quote, storageWith } from "./data/shop.ts";

const shop = createShopHooks(
  react,
  fakeClient<ShopOperations>(SHOP_HOOKS_CALL, { "order.quote": quote }),
  storageWith(basketLines),
);

export const width = 640;

export default function Preview() {
  return <Basket shop={shop} />;
}
