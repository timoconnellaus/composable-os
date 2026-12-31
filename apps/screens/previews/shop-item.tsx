import {
  createShopHooks,
  SHOP_HOOKS_CALL,
  type ShopOperations,
} from "@composable-os/pack-shop/client";
import { ShopItem } from "../../../packs/shop/blocks/shop-item/item-page.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { oneItem, storageWith } from "./data/shop.ts";

const shop = createShopHooks(
  react,
  fakeClient<ShopOperations>(SHOP_HOOKS_CALL, {
    "x.shop.itemsOnSale": oneItem,
    "x.shop.wantedMine": { variants: [] },
    "order.prices": {
      currency: "AUD",
      items: [
        { id: "rec_hoodie_m_black", price: 7000, member: 6000, somePlans: false, yours: 6000 },
      ],
    },
  }),
  storageWith([]),
);

export const width = 900;

export default function Preview() {
  return <ShopItem shop={shop} slug="club-hoodie" />;
}
