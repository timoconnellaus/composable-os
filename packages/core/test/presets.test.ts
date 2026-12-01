// Stage 79 step 3 (ADR 1000): the preset package names core's own screens and roles without
// importing core (core reads presets, so the package cannot depend on it). This keeps its copy
// true: a core screen or role added or renamed fails here until the package says so.

import { hosts } from "@composable-os/hosts";
import { host } from "@composable-os/hosts/active";
import {
  CORE_ROLE_KEYS,
  CORE_SCREEN_KEYS,
  CORE_SCREEN_PACK,
  PRODUCT_IDS,
} from "@composable-os/products";
import { afterEach, describe, expect, it } from "vitest";
import { CORE_SCREEN_PACK as CORE_PACK, CORE_SCREENS } from "../src/operations/screens.ts";
import { ROLES } from "../src/principals.ts";
import { currentProduct, PRODUCT_VAR, setDeployedProduct } from "../src/product.ts";

describe("the presets' view of core", () => {
  it("names core's screens and roles as core declares them", () => {
    expect([...CORE_SCREEN_KEYS].sort()).toEqual(Object.keys(CORE_SCREENS).sort());
    expect(CORE_SCREEN_PACK).toBe(CORE_PACK);
    expect([...CORE_ROLE_KEYS]).toEqual([...ROLES]);
  });
});

// Stage 79 step 4: which preset a request runs under. A many-client host's comes from the
// client's scope (the two-client suites prove two clients get their own); a single-client
// deployment's is its COS_PRESET var, else its product's default.
describe("the preset a single-client deployment runs under", () => {
  afterEach(() => setDeployedProduct(null));

  it("is its product's default when its COS_PRESET is unset", () => {
    expect(host.preset).toBe("crm");
    setDeployedProduct({});
    expect(currentProduct()?.id).toBe("crm");
  });

  it("is its COS_PRESET when set, and none for a preset the release does not carry", () => {
    setDeployedProduct({ [PRODUCT_VAR]: " gym " });
    expect(currentProduct()?.id).toBe("gym");
    setDeployedProduct({ [PRODUCT_VAR]: "salon" });
    expect(currentProduct()).toBeNull();
  });

  it("names, for every host with one, a preset the release carries", () => {
    for (const [id, definition] of Object.entries(hosts)) {
      if (definition.preset !== undefined) expect(PRODUCT_IDS, id).toContain(definition.preset);
    }
    // The hosted product leaves it to each client (`COS_PRESET`): unset, no preset.
    expect(hosts.composable?.preset).toBeUndefined();
  });
});
