// Stage 79 step 6 (ADR 1000): which place and tab a page is in, and that every icon a preset or a
// neutral place names is one the sidebar draws (not the default).
import { NEUTRAL_PLACE_ICONS } from "@composable-os/core";
import { PRESETS } from "@composable-os/presets";
import { describe, expect, it } from "vitest";
import { PLACE_ICONS, type Place, whereIs } from "../src/lib/places.ts";

const part = (ref: string, route: string) => ({ kind: "list" as const, ref, label: ref, route });
const PLACES: Place[] = [
  {
    key: "today",
    label: "Today",
    icon: "sun",
    group: null,
    tabs: [{ key: "today", label: "Today", parts: [part("today", "/")], keywords: [] }],
  },
  {
    key: "shop",
    label: "Shop",
    icon: "shopping-bag",
    group: null,
    tabs: [
      {
        key: "shop.shipment@toPack",
        label: "To send",
        parts: [part("shop.shipment@toPack", "/x/shop.shipment?view=vw_x_shop_toPack")],
        keywords: [],
      },
      {
        key: "shop.item",
        label: "Items",
        parts: [part("shop.item", "/x/shop.item")],
        keywords: [],
      },
      {
        key: "shop.variant@stock",
        label: "Stock",
        parts: [part("shop.variant@stock", "/x/shop.variant?view=vw_x_shop_stock")],
        keywords: [],
      },
      {
        key: "shop.variant",
        label: "Variants",
        parts: [part("shop.variant", "/x/shop.variant")],
        keywords: [],
      },
    ],
  },
];

describe("whereIs", () => {
  it("finds a tab's own page, and a record under it", () => {
    expect(whereIs(PLACES, "/x/shop.item")).toMatchObject({ tab: { label: "Items" }, exact: true });
    expect(whereIs(PLACES, "/x/shop.item/rec_1")).toMatchObject({
      place: { key: "shop" },
      tab: { label: "Items" },
      exact: false,
    });
  });

  it("tells two tabs of one list apart by the saved view the page names", () => {
    expect(whereIs(PLACES, "/x/shop.variant", "vw_x_shop_stock")?.tab.label).toBe("Stock");
    expect(whereIs(PLACES, "/x/shop.variant")?.tab.label).toBe("Variants");
  });

  it("holds `/` only for Today's own page, and nothing for a page no place holds", () => {
    expect(whereIs(PLACES, "/")?.place.key).toBe("today");
    expect(whereIs(PLACES, "/status")).toBeNull();
    expect(whereIs(PLACES, "/trash")).toBeNull();
  });
});

describe("place icons", () => {
  it("draw every icon a preset or a neutral place names", () => {
    const named = new Set<string>(Object.values(NEUTRAL_PLACE_ICONS));
    for (const preset of Object.values(PRESETS)) for (const p of preset.places) named.add(p.icon);
    for (const icon of named) expect(PLACE_ICONS, icon).toHaveProperty(icon);
  });
});
