// The product a request runs under (stage 81, ADR 1002; stage 79 step 4 read a preset the same
// way): which kind of business it is for (`gym`, `crm`), its packs and its menu, read per request.
// `places.mine` builds the caller's menu from it.
//
// - On a host of many clients, each client's own: its environment's `COS_PRODUCT` (the registry
//   setting `cos client add --product gym` writes), carried on the client scope by the entry that
//   decided the client. Never another client's, and never the host's default. A client not yet
//   given a product (stage 81 step 5 moves it) is read from its old `COS_PRESET`.
// - On a single-client deployment, the deployment's `COS_PRODUCT` var (its old `COS_PRESET`
//   still read), else its host's default (`preset` in `hosts/<id>/host.ts`, `crm` for the CRM).
//
// Unset means no product: the menu is built from the packs' suggestions. A value the release has
// no product for is none too; the registry refuses one when it is written.

import { host } from "@composable-os/hosts/active";
import { type Product, productById } from "@composable-os/products";
import { clientScopesHeld, currentClientScope } from "./client-scope.ts";

/** The deploy-time variable and client setting that names the product. */
export const PRODUCT_VAR = "COS_PRODUCT";

/** What named it before stage 81 step 3 (a preset): read until every client is moved. */
export const PRESET_VAR = "COS_PRESET";

/** An environment's product id, `COS_PRODUCT` else `COS_PRESET`, trimmed; null when unset. */
export function productIdOf(env: object): string | null {
  const vars = env as Record<string, unknown>;
  for (const name of [PRODUCT_VAR, PRESET_VAR]) {
    const value = vars[name];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

// Set once per isolate by the host Worker's entry: the deployment's own value, never a client's.
let deployedProduct: string | null = null;

/** Called once per isolate by a Worker's entry, with its environment (a single client's). */
export function setDeployedProduct(env: object | null): void {
  deployedProduct = env ? productIdOf(env) : null;
}

/** The product the code runs under, or null for none. */
export function currentProduct(): Product | null {
  if (clientScopesHeld()) return productById(currentClientScope()?.product);
  return productById(deployedProduct ?? host.preset);
}
