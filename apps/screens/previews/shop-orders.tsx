import {
  createShopHooks,
  SHOP_HOOKS_CALL,
  type ShopOperations,
} from "@composable-os/pack-shop/client";
import { Toaster } from "../../../blocks/ui-sonner/sonner.tsx";
import { OrdersToSend } from "../../../packs/shop/blocks/shop-orders/orders.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { ordersToSend } from "./data/shop.ts";

const shop = createShopHooks(
  react,
  fakeClient<ShopOperations>(SHOP_HOOKS_CALL, { "x.shop.shipmentsToSend": ordersToSend }),
  () => null,
);

export const width = 760;

export default function Preview() {
  return (
    <>
      <OrdersToSend shop={shop} />
      <Toaster />
    </>
  );
}
