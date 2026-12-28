import { GearAndHire } from "../../../packs/shop/blocks/shop-gear/gear.tsx";
import { shopHooks } from "./data/shop-staff.ts";

const shop = shopHooks();

export const width = 1280;

export default function Preview() {
  return <GearAndHire shop={shop} />;
}
