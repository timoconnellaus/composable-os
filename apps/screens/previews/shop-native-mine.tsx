import { MyHiresScreen } from "../../../packs/shop/blocks/shop-native-mine/my-hires.tsx";
import { shopHooks } from "./data/shop-staff.ts";

const shop = shopHooks();

export default function Preview() {
  return <MyHiresScreen shop={shop} />;
}
