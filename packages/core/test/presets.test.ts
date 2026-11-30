// Stage 79 step 3 (ADR 1000): the preset package names core's own screens and roles without
// importing core (core reads presets, so the package cannot depend on it). This keeps its copy
// true: a core screen or role added or renamed fails here until the package says so.
import {
  CORE_ROLE_KEYS,
  CORE_SCREEN_KEYS,
  CORE_SCREEN_PACK,
  PRESET_IDS,
} from "@composable-os/presets";
import { products } from "@composable-os/products";
import { product } from "@composable-os/products/active";
import { afterEach, describe, expect, it } from "vitest";
import { CORE_SCREEN_PACK as CORE_PACK, CORE_SCREENS } from "../src/operations/screens.ts";
import { currentPreset, PRESET_VAR, setDeployedPreset } from "../src/preset.ts";
import { ROLES } from "../src/principals.ts";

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
  afterEach(() => setDeployedPreset(null));

  it("is its product's default when its COS_PRESET is unset", () => {
    expect(product.preset).toBe("crm");
    setDeployedPreset({});
    expect(currentPreset()?.id).toBe("crm");
  });

  it("is its COS_PRESET when set, and none for a preset the release does not carry", () => {
    setDeployedPreset({ [PRESET_VAR]: " gym " });
    expect(currentPreset()?.id).toBe("gym");
    setDeployedPreset({ [PRESET_VAR]: "salon" });
    expect(currentPreset()).toBeNull();
  });

  it("names, for every product with one, a preset the release carries", () => {
    for (const [id, definition] of Object.entries(products)) {
      if (definition.preset !== undefined) expect(PRESET_IDS, id).toContain(definition.preset);
    }
    // The hosted product leaves it to each client (`COS_PRESET`): unset, no preset.
    expect(products.composable?.preset).toBeUndefined();
  });
});
