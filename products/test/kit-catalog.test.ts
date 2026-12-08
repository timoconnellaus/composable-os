// The client kit's catalog.json (stage 92 Part B, ADR 1180): what a product may name, carried by
// the release, so a product repository checks its products without the platform's source. A
// product checked against it, with the repository's own demos and scenarios, meets the same
// issues as against the catalog read from every pack here (`carriedCatalog()`).
//
// With COS_CATALOG_JSON set to a path, it also writes the catalog there: that is how the release
// build (scripts/release/build-release.ts) makes the kit's catalog.json, since the packs and
// core's registry are read here and not by plain Node.
import { writeFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { PRODUCTS } from "../src/built.ts";
import {
  type Catalog,
  catalogFromKit,
  checkProduct,
  type KitCatalog,
  kitCatalog,
  type Product,
} from "../src/index.ts";
import { carriedCatalog } from "./carried.ts";

const fixtureProduct = PRODUCTS.fixture as Product;

let carried: Catalog;
let kit: KitCatalog;
beforeAll(async () => {
  carried = await carriedCatalog();
  // Through JSON, as the kit carries it.
  kit = JSON.parse(JSON.stringify(kitCatalog(carried))) as KitCatalog;
  const out = process.env.COS_CATALOG_JSON;
  if (out) writeFileSync(out, `${JSON.stringify(kitCatalog(carried), null, 2)}\n`);
  // Loading every pack and core's registry takes seconds; more on a busy CI runner.
}, 60_000);

/** The repository's own demos and scenarios, which catalog.json leaves out. */
const own = (catalog: Catalog) => ({
  demos: { ...catalog.demos, [fixtureProduct.id]: [] },
  scenarios: { ...catalog.scenarios, [fixtureProduct.id]: ["fixture.test.ts"] },
});

const checked = (product: Product) => {
  const { demos, scenarios } = own(carried);
  return {
    kit: checkProduct(product, catalogFromKit(kit, demos, scenarios)),
    carried: checkProduct(product, { ...carried, demos, scenarios }),
  };
};

describe("the kit's catalog.json", () => {
  it("carries every pack's facts and core's, and neither demos nor scenarios", () => {
    expect(Object.keys(kit.packs).sort()).toEqual(Object.keys(carried.packs).sort());
    expect(kit.operations).toEqual(carried.operations);
    expect(kit.corePages).toEqual(carried.corePages);
    expect(kit.recordTabKeys).toEqual(carried.recordTabKeys);
    expect(kit).not.toHaveProperty("demos");
    expect(kit).not.toHaveProperty("scenarios");
  });

  it("gives the fixture product the same issues as the carried catalog: none", () => {
    const { kit: fromKit, carried: fromCarried } = checked(fixtureProduct);
    expect(fromKit).toEqual(fromCarried);
    expect(fromKit).toEqual([]);
  });

  it("gives a broken copy of it the same issues as the carried catalog", () => {
    const broken = structuredClone(fixtureProduct);
    broken.packs = [...broken.packs, "nonesuch"];
    broken.menu.places = [
      ...broken.menu.places,
      { key: "ghost", label: "Ghost", icon: "ghost", holds: [{ list: "nonesuch.thing" }] },
    ];
    const { kit: fromKit, carried: fromCarried } = checked(broken);
    expect(fromKit.length).toBeGreaterThan(0);
    expect(fromKit).toEqual(fromCarried);
  });
});
