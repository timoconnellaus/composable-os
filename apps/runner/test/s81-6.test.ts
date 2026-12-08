// Stage 81 step 6 (ADR 1002): a single-client host takes its default product (`crm` for the
// CRM); its COS_PRODUCT var overrides it. The deployment derives its packs from that product, as
// COS_PACKS="*" did from the host's own packs, and its menu from the product.
import { setDeployedProduct } from "@composable-os/core";
import { hosts } from "@composable-os/hosts";
import type { Product } from "@composable-os/products";
import { PRODUCTS } from "@composable-os/products/built";
import { afterEach, describe, expect, it } from "vitest";
import { shippedExtensions } from "../src/extensions/shipped-list.ts";

const crm = PRODUCTS.crm as Product;
const gym = PRODUCTS.gym as Product;

afterEach(() => setDeployedProduct(null));

/** The pack ids a single-client deployment with this environment installs as shipped. */
async function installs(env: Record<string, string>) {
  setDeployedProduct(env);
  return (await shippedExtensions(env)).map((p) => p.id).sort();
}

describe("a single-client host's product", () => {
  it("the CRM host names crm as its default product, and with no COS_PRODUCT installs crm's packs", async () => {
    expect((hosts.crm as { defaultProduct?: string }).defaultProduct).toBe("crm");
    expect(await installs({ COS_PACKS: "*" })).toEqual([...crm.packs].sort());
  });

  it("its COS_PRODUCT var overrides the default: COS_PACKS * installs the gym product's packs", async () => {
    const ids = await installs({ COS_PACKS: "*", COS_PRODUCT: "gym" });
    expect(ids).toEqual([...gym.packs].sort());
    // None of the CRM's packs the gym does not list.
    for (const pack of crm.packs.filter((p) => !(gym.packs as readonly string[]).includes(p))) {
      expect(ids).not.toContain(pack);
    }
  });
});
