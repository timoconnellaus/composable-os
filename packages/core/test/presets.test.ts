// Stage 79 step 3 (ADR 1000): the preset package names core's own screens and roles without
// importing core (core reads presets, so the package cannot depend on it). This keeps its copy
// true: a core screen or role added or renamed fails here until the package says so.

import { env } from "cloudflare:workers";
import { hosts } from "@composable-os/hosts";
import { host } from "@composable-os/hosts/active";
import { CORE_ROLE_KEYS, CORE_SCREEN_KEYS, CORE_SCREEN_PACK } from "@composable-os/products";
import { PRODUCT_IDS } from "@composable-os/products/built";
import { afterEach, describe, expect, it } from "vitest";
import { sha256Hex } from "../src/digest.ts";
import { CORE_SCREEN_PACK as CORE_PACK, CORE_SCREENS } from "../src/operations/screens.ts";
import { buildPlaces, corePageOffer } from "../src/places.ts";
import { ROLES } from "../src/principals.ts";
import {
  currentProduct,
  PRODUCT_DEFINITION_VAR,
  PRODUCT_VAR,
  productDefinitionKey,
  setDeployedProduct,
} from "../src/product.ts";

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
    // hosts/fixture, the platform's own host (stage 92 Part D).
    expect(host.defaultProduct).toBe("fixture");
    expect(host.preset).toBe("fixture");
    setDeployedProduct({});
    expect(currentProduct()?.id).toBe("fixture");
  });

  it("is its COS_PRESET when set, and none for a preset the release does not carry", () => {
    setDeployedProduct({ [PRODUCT_VAR]: " fixture-b " });
    expect(currentProduct()?.id).toBe("fixture-b");
    setDeployedProduct({ [PRODUCT_VAR]: "salon" });
    expect(currentProduct()).toBeNull();
  });

  it("names, for every host with one, a preset the release carries", () => {
    for (const [id, definition] of Object.entries(hosts)) {
      if (definition.defaultProduct !== undefined) {
        expect(PRODUCT_IDS, id).toContain(definition.defaultProduct);
      }
    }
    // The hosted product leaves it to each client (`COS_PRODUCT`): unset, no product.
    expect(hosts.composable?.defaultProduct).toBeUndefined();
    expect(hosts.composable?.preset).toBeUndefined();
  });
});

// Stage 81 step 6 (ADR 1002): a client repository's bespoke product, pinned by hash in BLOBS by
// `cos deploy` (COS_PRODUCT_DEFINITION), is what the deployment's menus are built from.
describe("a bespoke product pinned by hash", () => {
  const bucket = (env as unknown as { MEDIA_TEST: R2Bucket }).MEDIA_TEST;
  afterEach(() => setDeployedProduct(null));
  const studio = {
    id: "studio",
    label: "Studio",
    packs: ["bookings"],
    menu: {
      places: [
        { key: "today", label: "Today", icon: "sun", holds: [{ core: "today" }] },
        {
          key: "lessons",
          label: "Lessons",
          icon: "calendar",
          holds: [{ screen: "bookings/desk" }],
        },
      ],
      menus: { admin: ["today", "lessons"], member: ["today"] },
    },
  };
  async function pin(text: string, as?: string) {
    const hash = as ?? (await sha256Hex(text));
    await bucket.put(productDefinitionKey(hash), text);
    return hash;
  }

  it("is read and checked against its hash, then menus are built from it", async () => {
    const hash = await pin(JSON.stringify(studio));
    await setDeployedProduct({ [PRODUCT_DEFINITION_VAR]: hash, BLOBS: bucket });
    expect(currentProduct()?.id).toBe("studio");
    expect(currentProduct()?.menu.places.map((p) => p.label)).toEqual(["Today", "Lessons"]);
    // It wins over a COS_PRODUCT the deployment also has.
    await setDeployedProduct({
      [PRODUCT_DEFINITION_VAR]: hash,
      [PRODUCT_VAR]: "fixture-b",
      BLOBS: bucket,
    });
    expect(currentProduct()?.id).toBe("studio");
  });

  it("is refused when the object does not match its hash, is missing or is not a product", async () => {
    const hash = await sha256Hex(JSON.stringify(studio));
    await pin(JSON.stringify({ ...studio, label: "Changed" }), hash);
    await expect(
      setDeployedProduct({ [PRODUCT_DEFINITION_VAR]: hash, BLOBS: bucket }),
    ).rejects.toThrow(/does not match/);
    // Never another product in its place: none, the menu from the packs' suggestions.
    expect(currentProduct()).toBeNull();
    await expect(
      setDeployedProduct({ [PRODUCT_DEFINITION_VAR]: "0".repeat(64), BLOBS: bucket }),
    ).rejects.toThrow(/not in BLOBS/);
    expect(currentProduct()).toBeNull();
    const notProduct = await pin(JSON.stringify({ id: "studio", label: "Studio", packs: [] }));
    await expect(
      setDeployedProduct({ [PRODUCT_DEFINITION_VAR]: notProduct, BLOBS: bucket }),
    ).rejects.toThrow(/no menu/);
    await expect(setDeployedProduct({ [PRODUCT_DEFINITION_VAR]: "abc" })).rejects.toThrow(
      /not a sha256/,
    );
  });

  it("none pinned is as before: the deployment's COS_PRODUCT, else its host's default", async () => {
    await setDeployedProduct({ [PRODUCT_DEFINITION_VAR]: "", BLOBS: bucket });
    expect(currentProduct()?.id).toBe("fixture");
    await setDeployedProduct({ [PRODUCT_VAR]: "fixture-b", BLOBS: bucket });
    expect(currentProduct()?.id).toBe("fixture-b");
  });
});

// A bespoke menu gives its own order: a role's places come out as its menu lists them, not as the
// places are declared (a shipped product's menus follow its places' order, so it is unchanged).
describe("a role's menu in its own order", () => {
  it("builds the places in the order the role's menu gives", () => {
    const offers = new Map(
      (["today", "people", "tasks"] as const).map((id) => [id, corePageOffer(id, true)]),
    );
    const menu = {
      places: [
        { key: "today", label: "Today", icon: "sun", holds: [{ core: "today" as const }] },
        { key: "people", label: "Clients", icon: "users", holds: [{ core: "people" as const }] },
        { key: "work", label: "Work", icon: "list", holds: [{ core: "tasks" as const }] },
      ],
      menus: { admin: ["work", "today", "people"], member: ["people", "today"] },
    };
    const keys = (role: string) =>
      buildPlaces({ menu, role, packRole: false, offers }).map((p) => p.key);
    expect(keys("admin")).toEqual(["work", "today", "people"]);
    expect(keys("member")).toEqual(["people", "today"]);
  });
});
