// Stage 81 step 6 (ADR 1002): a single-client host takes its default product (`fixture` for the
// fixture host, stage 92 Part D); its COS_PRODUCT var overrides it. The deployment derives its packs
// from that product, as COS_PACKS="*" did from the host's own packs, and its menu from the product.
import { setDeployedProduct } from "@composable-os/core";
import { hosts } from "@composable-os/hosts";
import type { Product } from "@composable-os/products";
import { PRODUCTS } from "@composable-os/products/built";
import { afterEach, describe, expect, it } from "vitest";
import { shippedExtensions } from "../src/extensions/shipped-list.ts";

const fixture = PRODUCTS.fixture as Product;
// The fixture's variant (products/test/catalogue.ts, this suite's catalogue).
const fixtureB = PRODUCTS["fixture-b"] as Product;

afterEach(() => setDeployedProduct(null));

/** The pack ids a single-client deployment with this environment installs as shipped. */
async function installs(env: Record<string, string>) {
  setDeployedProduct(env);
  return (await shippedExtensions(env)).map((p) => p.id).sort();
}

describe("a single-client host's product", () => {
  it("the fixture host names fixture as its default product, and with no COS_PRODUCT installs the fixture's packs", async () => {
    expect((hosts.fixture as { defaultProduct?: string }).defaultProduct).toBe("fixture");
    expect(await installs({ COS_PACKS: "*" })).toEqual([...fixture.packs].sort());
  });

  it("its COS_PRODUCT var overrides the default: COS_PACKS * installs that product's packs", async () => {
    const ids = await installs({ COS_PACKS: "*", COS_PRODUCT: "fixture-b" });
    expect(ids).toEqual([...fixtureB.packs].sort());
    // None of the fixture's packs fixture-b does not list.
    for (const pack of fixture.packs.filter((p) => !fixtureB.packs.includes(p))) {
      expect(ids).not.toContain(pack);
    }
  });
});
