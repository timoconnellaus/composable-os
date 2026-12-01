// The preset the host's menu follows (stage 79 step 4, ADR 1000): which kind of business a request
// is for (`gym`, `crm`), read per request. `places.mine` (step 5) builds the caller's menu from it.
//
// - On a host of many clients, each client's own: its environment's `COS_PRESET` (the registry
//   setting `cos client add --setting COS_PRESET=gym` and `cos client setting set` write, else the
//   deployment's), carried on the client scope by the entry that decided the client. Never another
//   client's, and never the product's default.
// - On a single-client deployment, the deployment's `COS_PRESET` var, else its product's `preset`
//   (`crm` for hosts/crm).
//
// Unset means no preset: the menu is built from the packs' suggestions. A value the release has no
// preset for is none too; the registry refuses one when it is written.

import { host } from "@composable-os/hosts/active";
import { type Product, productById } from "@composable-os/products";
import { clientScopesHeld, currentClientScope } from "./client-scope.ts";

/** The deploy-time variable and client setting that names the preset. */
export const PRESET_VAR = "COS_PRESET";

/** An environment's `COS_PRESET`, trimmed, or null when unset or blank. */
export function presetIdOf(env: object): string | null {
  const value = (env as Record<string, unknown>)[PRESET_VAR];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

// Set once per isolate by the host Worker's entry: the deployment's own value, never a client's.
let deployedPreset: string | null = null;

/** Called once per isolate by a Worker's entry, with its environment (a single client's). */
export function setDeployedPreset(env: object | null): void {
  deployedPreset = env ? presetIdOf(env) : null;
}

/**
 * The product the code runs under (stage 81 step 2, ADR 1002), or null for none: named by the
 * client's `COS_PRESET` (its product setting from step 3), else the host's default.
 */
export function currentProduct(): Product | null {
  if (clientScopesHeld()) return productById(currentClientScope()?.preset);
  return productById(deployedPreset ?? host.preset);
}
