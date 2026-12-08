// The build's catalogue, read (stage 92 Part A, ADR 1180): the products and demo datasets a host
// was built with, for the host's runtime (`currentProduct`, the registry's derivations, the
// shipped list, the demo job and the product harness). The catalogue is
// `@composable-os/products/catalogue`, which a build swaps for its `COS_PRODUCTS`
// (packages/product/src/node.ts) as it swaps the host for `COS_HOST`.
//
// Nothing here is read by the CLI: `@composable-os/products` itself names no product, and the
// CLI reads a release's products from its client kit (`products.json`, kit.ts).
import type { DemoDataset } from "@composable-os/demo-data";
import { demos, products } from "@composable-os/products/catalogue";
import { type KitProduct, kitProducts } from "./kit.ts";
import type { Product } from "./product.ts";

/** Every product the build carries, by id: what a client may name. */
export const PRODUCTS: Readonly<Record<string, Product>> = Object.freeze({ ...products });

/** The ids a client may name, sorted. */
export const PRODUCT_IDS: readonly string[] = Object.keys(PRODUCTS).sort();

/** The product `id` names, or null when no product has that id. */
export function productById(id: string | null | undefined): Product | null {
  return id && Object.hasOwn(PRODUCTS, id) ? (PRODUCTS[id] as Product) : null;
}

/**
 * Every demo dataset the build carries, by the id of the product it is the demo of (stage 91
 * Part G): the demo job offers a client its product's only. A product with none is on
 * `DEMO_PENDING` (check.ts) or fails the product check.
 */
export const DEMO_DATASETS: Readonly<Record<string, DemoDataset>> = Object.freeze({ ...demos });

/** The dataset of the product `key` names, or null. */
export function demoDataset(key: string): DemoDataset | null {
  return Object.hasOwn(DEMO_DATASETS, key) ? (DEMO_DATASETS[key] as DemoDataset) : null;
}

/** What the release says of each product the build carries (the client kit's `products.json`). */
export function releasedProducts(): Record<string, KitProduct> {
  return kitProducts(PRODUCTS);
}
