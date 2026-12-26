// Stage 81 step 6 (ADR 1002): the check `cos deploy` holds a client repository's bespoke menu to,
// against the release's packs (their ids, packs.json) and the repository's own extensions.
import { describe, expect, it } from "vitest";
import { productById } from "../src/built.ts";
import { checkBespokeProduct, type Menu, type PackFacts, type Product } from "../src/index.ts";

const fixture = productById("fixture") as Product;

const carried = [...fixture.packs, "offers", "shop"];

/** An own extension offering one list. */
const renewals: PackFacts = {
  screens: {},
  objects: { renewal: { settings: false, place: "renewals", fields: {}, seeds: [] } },
  adds: {},
  settings: {},
  tools: {},
  views: {},
  roles: [],
  hasSettings: false,
  requires: [],
  recordTabs: {},
  parts: {},
};

const messages = (issues: { path: string; message: string }[]) =>
  issues.map((i) => `${i.path}: ${i.message}`);

describe("a bespoke product's menu", () => {
  it("passes when copied from the fixture, with the fixture's packs", () => {
    expect(checkBespokeProduct({ packs: [...fixture.packs], menu: fixture.menu }, carried)).toEqual(
      [],
    );
  });

  it("is refused for a pack product.ts does not list, and for one the release does not carry", () => {
    // Without the side menu, whose own check would name the place it lacks too.
    const { sideMenu: _, ...slicesOnly } = fixture.menu;
    const menu: Menu = {
      ...slicesOnly,
      places: [
        ...fixture.menu.places,
        { key: "shop", label: "Shop", icon: "shopping-bag", holds: [{ list: "shop.item" }] },
      ],
      // A slice of its own, after the fixture's (stage 86 Part B).
      slices: [
        ...(fixture.menu.slices ?? []),
        { key: "shop", label: "Shop", icon: "shopping-bag", places: ["shop"] },
      ],
    };
    expect(messages(checkBespokeProduct({ packs: [...fixture.packs], menu }, carried))).toEqual([
      "places.shop.holds[0]: names pack shop, which product.ts does not list and no own extension is",
    ]);
    expect(
      messages(
        checkBespokeProduct({ packs: [...fixture.packs, "tickets"], menu: fixture.menu }, carried),
      ),
    ).toEqual(['packs.tickets: no pack "tickets" is carried']);
  });

  it("accepts an own extension's list, and refuses one it does not have", () => {
    const menu = (list: string): Menu => ({
      places: [
        { key: "today", label: "Today", icon: "sun", holds: [{ core: "today" }] },
        { key: "renewals", label: "Renewals", icon: "repeat", holds: [{ list }] },
      ],
      menus: { admin: ["today", "renewals"] },
    });
    expect(
      checkBespokeProduct({ packs: [], menu: menu("renewals.renewal") }, carried, { renewals }),
    ).toEqual([]);
    expect(
      messages(
        checkBespokeProduct({ packs: [], menu: menu("renewals.notice") }, carried, { renewals }),
      ),
    ).toEqual(['places.renewals.holds[0]: pack renewals has no object "notice"']);
  });

  it("is refused when its shape is wrong: no admin menu, a place it lacks, a thing held twice", () => {
    const menu: Menu = {
      places: [
        { key: "today", label: "Today", icon: "sun", holds: [{ core: "today" }] },
        { key: "again", label: "Again", icon: "sun", holds: [{ core: "today" }] },
      ],
      menus: { member: ["today", "nowhere"] },
    };
    expect(messages(checkBespokeProduct({ packs: [], menu }, carried))).toEqual([
      "places.again.holds[0]: core today is held twice: here and at places.today.holds[0] (U2, one way in)",
      "menus: a product gives the admin role a menu",
      'menus.member: the menu names place "nowhere", which the product does not have',
    ]);
  });

  it("may give a role's menu its own order of places", () => {
    const admin = [...(fixture.menu.menus.admin ?? [])];
    const jobs = admin.indexOf("jobs");
    const bookings = admin.indexOf("bookings");
    expect(jobs).toBeLessThan(bookings);
    admin.splice(bookings, 1);
    admin.splice(jobs, 0, "bookings");
    const menu: Menu = { ...fixture.menu, menus: { ...fixture.menu.menus, admin } };
    expect(checkBespokeProduct({ packs: [...fixture.packs], menu }, carried)).toEqual([]);
  });
});
