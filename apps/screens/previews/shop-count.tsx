import { CountShelf } from "../../../packs/shop/blocks/shop-count/count.tsx";
import { shopHooks } from "./data/shop-staff.ts";

const shop = shopHooks();

export const width = 390;

export default function Preview() {
  return <CountShelf shop={shop} />;
}
