// Stage 79 step 3 (ADR 1000): the preset package names core's own screens and roles without
// importing core (core reads presets, so the package cannot depend on it). This keeps its copy
// true: a core screen or role added or renamed fails here until the package says so.
import { CORE_ROLE_KEYS, CORE_SCREEN_KEYS, CORE_SCREEN_PACK } from "@composable-os/presets";
import { describe, expect, it } from "vitest";
import { CORE_SCREEN_PACK as CORE_PACK, CORE_SCREENS } from "../src/operations/screens.ts";
import { ROLES } from "../src/principals.ts";

describe("the presets' view of core", () => {
  it("names core's screens and roles as core declares them", () => {
    expect([...CORE_SCREEN_KEYS].sort()).toEqual(Object.keys(CORE_SCREENS).sort());
    expect(CORE_SCREEN_PACK).toBe(CORE_PACK);
    expect([...CORE_ROLE_KEYS]).toEqual([...ROLES]);
  });
});
