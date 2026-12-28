import { HireSetUp } from "../../../packs/shop/blocks/shop-hire-setup/setup.tsx";
import { shopHooks } from "./data/shop-staff.ts";

const shop = shopHooks();

export const width = 1280;

export default function Preview() {
  return <HireSetUp shop={shop} />;
}
