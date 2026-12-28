import { SellAtDesk } from "../../../packs/shop/blocks/shop-sell/sell.tsx";
import { shopHooks } from "./data/shop-staff.ts";

const shop = shopHooks();

export const width = 1280;

export default function Preview() {
  return <SellAtDesk shop={shop} />;
}
