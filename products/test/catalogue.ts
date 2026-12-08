// A catalogue for the platform's tests that need a second product (stage 92 Part D, ADR 1180): the
// platform's own, plus `fixture-b`, a variant of the fixture defined here, never in
// products/catalogue.ts. A suite is built with it by its vitest config's `catalogue` (the
// two-client suites, where gym-a runs the fixture and gym-b fixture-b, and the suites that hold a
// deployment's COS_PRODUCT to another product than its host's). fixture-b is the fixture's sales
// side alone (Deals, Leads and Lifecycle) with no setup, so the two products' packs, menus and
// setup differ.

import { demos as platformDemos, products as platformProducts } from "../catalogue.ts";
import type { Product } from "../src/index.ts";

const fixture = platformProducts.fixture as Product;

/** The places and record tabs that hold the packs fixture-b leaves out. */
const LEFT_OUT = new Set(["jobs", "bookings", "members"]);
const places = fixture.menu.places.filter((place) => !LEFT_OUT.has(place.key));
const keys = places.map((place) => place.key);

export const fixtureB: Product = {
  id: "fixture-b",
  label: "Fixture B",
  packs: ["deals", "leads", "lifecycle"],
  menu: {
    places,
    menus: { admin: keys, member: keys, viewer: keys },
    settings: { sales: fixture.menu.settings?.sales ?? { packs: ["deals", "leads"] } },
    recordTabs: Object.fromEntries(
      Object.entries(fixture.menu.recordTabs ?? {}).map(([object, tabs]) => [
        object,
        tabs.filter((tab) => !LEFT_OUT.has(tab.key)),
      ]),
    ),
  },
};

export const products: Readonly<Record<string, Product>> = {
  ...platformProducts,
  [fixtureB.id]: fixtureB,
};

export const demos = platformDemos;
