import {
  createShopHooks,
  SHOP_HOOKS_CALL,
  type ShopOperations,
} from "@composable-os/pack-shop/client";
import { ShopItems } from "../../../packs/shop/blocks/shop-items/item-grid.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { onSale } from "./data/shop.ts";

const shop = createShopHooks(
  react,
  fakeClient<ShopOperations>(SHOP_HOOKS_CALL, { "x.shop.itemsOnSale": onSale }),
);

export const width = 900;

export default function Preview() {
  return <ShopItems shop={shop} />;
}
