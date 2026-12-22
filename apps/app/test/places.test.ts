// Stage 79 step 6 (ADR 1000): which place and tab a page is in, and that every icon a preset or a
// neutral place names is one the sidebar draws (not the default).
import { NEUTRAL_PLACE_ICONS } from "@composable-os/core";
import { PRODUCTS } from "@composable-os/products/built";
import { describe, expect, it } from "vitest";
import {
  PLACE_ICONS,
  type Place,
  placeCommands,
  todayScreenRefs,
  whereIs,
} from "../src/lib/places.ts";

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
    for (const product of Object.values(PRODUCTS))
      for (const p of product.menu.places) named.add(p.icon);
    for (const icon of named) expect(PLACE_ICONS, icon).toHaveProperty(icon);
  });
});

describe("placeCommands (the palette, step 7)", () => {
  const members: Place = {
    key: "members",
    label: "Members",
    icon: "users",
    group: null,
    tabs: [
      {
        key: "people",
        label: "Everyone",
        parts: [{ kind: "core", ref: "people", label: "People", route: "/people" }],
        keywords: ["People"],
      },
      {
        key: "suggestedContacts",
        label: "To review",
        parts: [
          {
            kind: "core",
            ref: "suggestedContacts",
            label: "Suggested contacts",
            route: "/suggested-contacts",
          },
          { kind: "core", ref: "duplicates", label: "Duplicates", route: "/duplicates" },
        ],
        keywords: ["Suggested contacts", "Duplicates"],
      },
    ],
  };
  const find = (commands: ReturnType<typeof placeCommands>, word: string) =>
    commands.filter((c) =>
      [c.label, ...c.keywords].some((k) => k.toLowerCase().includes(word.toLowerCase())),
    );

  it("offers every place, every tab of a place of several, and each by the name it had before", () => {
    const commands = placeCommands({ places: [...PLACES, members], settings: [] });
    expect(commands.map((c) => c.id)).toEqual([
      "place:today",
      "place:shop",
      "tab:shop:shop.shipment@toPack",
      "tab:shop:shop.item",
      "tab:shop:shop.variant@stock",
      "tab:shop:shop.variant",
      "place:members",
      "tab:members:people",
      "tab:members:suggestedContacts",
    ]);
    // "duplicates" and "suggested contacts" find To review, which opens its first part's page.
    expect(find(commands, "duplicates").map((c) => c.route)).toEqual(["/suggested-contacts"]);
    expect(find(commands, "suggested contacts").map((c) => c.label)).toEqual(["To review"]);
    expect(find(commands, "people").map((c) => c.label)).toContain("Everyone");
  });

  it("offers each settings page and set-up list under its place", () => {
    const commands = placeCommands({
      places: [],
      settings: [
        {
          place: "classes",
          label: "Classes",
          entries: [
            {
              kind: "packSettings",
              ref: "bookings",
              label: "Bookings",
              route: "/settings/extensions#bookings",
              mayChange: true,
            },
            {
              kind: "list",
              ref: "bookings.classtype",
              label: "Class types",
              route: "/x/bookings.classtype",
              mayChange: true,
            },
          ],
        },
      ],
    });
    expect(commands.map((c) => [c.label, c.hint])).toEqual([
      ["Bookings settings", "Settings · Classes"],
      ["Class types", "Settings · Classes"],
    ]);
  });

  it("offers a coach only the coach's places: what places.mine gave", () => {
    // A coach's answer (packages/core/test/places.test.ts): no Settings, no Members today.
    const coach = placeCommands({ places: [PLACES[0] as Place], settings: [] });
    expect(coach.map((c) => c.id)).toEqual(["place:today"]);
    expect(find(coach, "members")).toEqual([]);
  });
});

describe("the pack screens on Today's page (ADR 1410)", () => {
  const core = { kind: "core" as const, ref: "today", label: "Today", route: "/" };
  const screen = (ref: string) => ({
    kind: "screen" as const,
    ref,
    label: ref,
    route: `/s/${ref}`,
  });
  const today = (parts: Place["tabs"][number]["parts"]): Place[] => [
    {
      key: "home",
      label: "Home",
      icon: "sun",
      group: null,
      tabs: [
        { key: "tasks", label: "Tasks", parts: [screen("tasks/mine")], keywords: [] },
        { key: "today", label: "Today", parts, keywords: [] },
      ],
    },
  ];

  it("are the screen parts of the tab holding Today's page, in the host's order", () => {
    expect(
      todayScreenRefs(today([core, screen("bookings/today"), screen("dailychecks/today")])),
    ).toEqual(["bookings/today", "dailychecks/today"]);
    expect(todayScreenRefs(today([core]))).toEqual([]);
  });

  it("leave a screen with a place of its own in that place", () => {
    const team: Place = {
      key: "team",
      label: "Team",
      icon: "contact",
      group: null,
      tabs: [
        {
          key: "dailychecks/today",
          label: "Today's checklists",
          parts: [screen("dailychecks/today")],
          keywords: [],
        },
      ],
    };
    const places = [...today([core, screen("bookings/today"), screen("dailychecks/today")]), team];
    expect(whereIs(places, "/s/dailychecks/today")?.place.key).toBe("team");
    // A screen that is only a part of Today is found there.
    expect(whereIs(places, "/s/bookings/today")?.tab.key).toBe("today");
    expect(whereIs(places, "/")?.tab.key).toBe("today");
  });

  it("are none for a person whose menu has no Today's page", () => {
    expect(todayScreenRefs(PLACES.slice(1))).toEqual([]);
    expect(todayScreenRefs([])).toEqual([]);
  });
});
