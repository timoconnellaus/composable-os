import { MyHires } from "../../../packs/shop/blocks/shop-mine/my-hires.tsx";
import { shopHooks } from "./data/shop-staff.ts";

const shop = shopHooks();

export default function Preview() {
  return <MyHires shop={shop} />;
}
