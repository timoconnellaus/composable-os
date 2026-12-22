// A product's staff theme (ADR 1041 as amended 2026-12-11): the gym names the Gym brand, the check
// refuses a theme that is not a product theme (a client's own brand never is one), the client kit
// carries it, and the client product's list of themes is the same list.
import { CLIENT_PRODUCT_THEMES } from "@composable-os/product";
import { beforeAll, describe, expect, it } from "vitest";
import { PRODUCTS } from "../src/built.ts";
import {
  type Catalog,
  checkProduct,
  kitProducts,
  PRODUCT_THEMES,
  type Product,
} from "../src/index.ts";

import { carriedCatalog } from "./carried.ts";

const gym = PRODUCTS.gym as Product;

let catalog: Catalog;
// Loading every pack and core's registry takes seconds; more on a busy CI runner.
beforeAll(async () => {
  catalog = await carriedCatalog();
}, 60_000);

/** The check's issues with a product's theme. */
const themeIssues = (product: Product) =>
  checkProduct(product, catalog).filter((i) => i.path === "theme");

describe("a product's staff theme", () => {
  it("is Gym for the gym product, and the default look for the others", () => {
    expect(gym.theme).toBe("Gym");
    expect(PRODUCTS.crm?.theme).toBeUndefined();
    expect(PRODUCTS.fixture?.theme).toBeUndefined();
    expect(themeIssues(gym)).toEqual([]);
  });

  it("is refused when it is not a product theme, such as a client's own brand", () => {
    const client = { ...gym, theme: "Ghetto Movement" } as unknown as Product;
    expect(themeIssues(client).map((i) => i.message)).toEqual([
      '"Ghetto Movement" is not a product theme (Gym, Tradies)',
    ]);
  });

  it("is carried by the client kit's products.json", () => {
    const kit = kitProducts(PRODUCTS);
    expect(kit.gym?.theme).toBe("Gym");
    expect(kit.crm && "theme" in kit.crm).toBe(false);
  });

  it("is one of the themes a client's product.ts may name, and the brands the tokens hold", () => {
    expect([...CLIENT_PRODUCT_THEMES]).toEqual([...PRODUCT_THEMES]);
  });
});
