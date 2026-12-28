import { ShopScreen } from "../../../packs/shop/blocks/shop-native-shop/shop-screen.tsx";
import { shopHooks } from "./data/shop-staff.ts";

const shop = shopHooks();

export default function Preview() {
  return <ShopScreen shop={shop} mediaUrl={(id) => `/api/media/${id}`} onBack={() => {}} />;
}
