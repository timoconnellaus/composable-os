// The catalogue this build carries (stage 92 Part A, ADR 1180): every product a host built from
// this repository may run, by id, and each one's demo, by the product's id. It is a build input,
// as the host is: `COS_PRODUCTS` names another catalogue.ts (packages/product/src/node.ts), and
// every build and test config swaps `@composable-os/products/catalogue` for it. Unset, this one.
//
// The host's runtime reads it through `@composable-os/products/built` (`productById`, the demo
// datasets); the CLI never does: it reads products from the release it works against (the client
// kit's `products.json`). A product repository writes its own, with the same two exports.
import type { DemoDataset } from "@composable-os/demo-data";
import { crm } from "./crm/product.ts";
import { fixture as fixtureDemo } from "./fixture/demo/index.ts";
import { fixture } from "./fixture/product.ts";
import { gym as gymDemo } from "./gym/demo/index.ts";
import { gym } from "./gym/product.ts";
import type { Product } from "./src/product.ts";

/** Every product the build carries, by id: what a client may name. */
export const products: Readonly<Record<string, Product>> = {
  [gym.id]: gym,
  [crm.id]: crm,
  [fixture.id]: fixture,
};

/** Each product's demo dataset, by the product's id (stage 91 Part G). */
export const demos: Readonly<Record<string, DemoDataset>> = {
  [gym.id]: gymDemo,
  [fixture.id]: fixtureDemo,
};
