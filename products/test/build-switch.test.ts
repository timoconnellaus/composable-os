// A product's Build switch (ADR 1420): the gym turns Build off, the others leave it out and have
// it; the check refuses anything but true or false; the client kit carries `build: false`, so a
// product copied from the gym (`cos product copy gym`) starts with Build off too.
import { beforeAll, describe, expect, it } from "vitest";
import { PRODUCTS } from "../src/built.ts";
import { type Catalog, checkProduct, kitProducts, type Product } from "../src/index.ts";

import { carriedCatalog } from "./carried.ts";

const gym = PRODUCTS.gym as Product;

let catalog: Catalog;
// Loading every pack and core's registry takes seconds; more on a busy CI runner.
beforeAll(async () => {
  catalog = await carriedCatalog();
}, 60_000);

const buildIssues = (product: Product) =>
  checkProduct(product, catalog).filter((i) => i.path === "build");

describe("a product's Build switch", () => {
  it("is off for the gym, and left out (on) for the others", () => {
    expect(gym.build).toBe(false);
    expect(PRODUCTS.crm?.build).toBeUndefined();
    expect(PRODUCTS.fixture?.build).toBeUndefined();
    expect(buildIssues(gym)).toEqual([]);
    expect(buildIssues({ ...gym, build: true })).toEqual([]);
  });

  it("is refused when it is not true or false", () => {
    const wrong = { ...gym, build: "off" } as unknown as Product;
    expect(buildIssues(wrong).map((i) => i.message)).toEqual([
      "is true or false: whether a business of this product has Build",
    ]);
  });

  it("is carried by the client kit's products.json when it is off, and absent otherwise", () => {
    const kit = kitProducts(PRODUCTS);
    expect(kit.gym?.build).toBe(false);
    expect(kit.crm && "build" in kit.crm).toBe(false);
    expect(kit.fixture && "build" in kit.fixture).toBe(false);
  });
});
