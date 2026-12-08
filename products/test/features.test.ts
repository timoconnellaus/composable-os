// Stage 91 step 4 (Part E, ADR 1160): a product's features, the switchable parts of its packs it
// turns on. No pack the release carries declares a switchable part yet (stage 78 step 5 built the
// mechanism; its later steps declare the first), so the catalog here is the carried one with a
// fixture part declared on Bookings: `waitlist` (switchable) and `notes` (on beside a pack it
// needs, never listed).
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import {
  type Catalog,
  checkHistory,
  checkProduct,
  type Product,
  type Released,
} from "../src/index.ts";
import { PRODUCTS, releasedProducts } from "../src/built.ts";
import { carriedCatalog } from "./carried.ts";

const gym = PRODUCTS.gym as Product;
const crm = PRODUCTS.crm as Product;

let carried: Catalog;
let catalog: Catalog;
beforeAll(async () => {
  carried = await carriedCatalog();
  const bookings = carried.packs.bookings;
  if (!bookings) throw new Error("the release carries Bookings");
  catalog = {
    ...carried,
    packs: {
      ...carried.packs,
      bookings: {
        ...bookings,
        parts: { waitlist: { switchable: true }, notes: { switchable: false } },
      },
    },
  };
}, 60_000);

const copy = (product: Product): Product => structuredClone(product);
const messages = (product: Product, against = catalog) =>
  checkProduct(product, against).map((i) => `${i.path}: ${i.message}`);
const released = JSON.parse(
  readFileSync(new URL("../released.json", import.meta.url), "utf8"),
) as Released;
const history = (product: Product, record: Released = released) =>
  checkHistory(product, record).map((i) => `${i.path}: ${i.message}`);

describe("a product's features (stage 91 step 4)", () => {
  it("are read from each pack's declared parts; the shipped products turn none on", () => {
    // What the carried packs declare today: no switchable part yet.
    for (const [pack, facts] of Object.entries(carried.packs)) {
      for (const [name, part] of Object.entries(facts.parts)) {
        expect(part.switchable, `${pack}.${name}`).toBe(false);
      }
    }
    expect((gym as Product).features).toBeUndefined();
    expect((crm as Product).features).toBeUndefined();
    expect(messages(gym)).toEqual([]);
    expect(releasedProducts().gym?.features).toEqual({});
  });

  it("passes a switchable part of a listed pack", () => {
    const p = copy(gym);
    p.features = { bookings: ["waitlist"] };
    expect(messages(p)).toEqual([]);
  });

  it("refuses a pack the product does not list, a part that is not declared or not switchable, and one named twice", () => {
    const p = copy(crm);
    p.features = { bookings: ["waitlist"] };
    expect(messages(p)).toEqual([
      "features.bookings: names pack bookings, which the product does not list",
    ]);
    const q = copy(gym);
    q.features = { bookings: ["notes", "queue", "waitlist", "waitlist"], shop: ["giftCards"] };
    expect(messages(q)).toEqual([
      "features.bookings: part bookings.notes is not switchable: it turns on beside the packs it needs, and a product never lists it",
      'features.bookings: pack bookings declares no part "queue" (its switchable parts: waitlist)',
      "features.bookings: part waitlist is named twice",
      'features.shop: pack shop declares no part "giftCards" (its switchable parts: none)',
    ]);
  });

  it("refuses a retired part that is still on or not declared", () => {
    const p = copy(gym);
    p.features = { bookings: ["waitlist"] };
    p.retiredFeatures = { bookings: ["waitlist"], deals: ["x"] };
    expect(messages(p)).toEqual([
      "retiredFeatures.bookings: part bookings.waitlist is both turned on and retired",
      "retiredFeatures.deals: names pack deals, which the product does not list",
    ]);
  });
});

describe("features in released.json (stage 91 step 4)", () => {
  const gymRecord = released.gym ?? { packs: [], setup: {} };
  const withParts = (features: Record<string, string[]>): Released => ({
    ...released,
    gym: { ...gymRecord, features },
  });

  it("holds each product's parts", () => {
    for (const record of Object.values(released)) expect(record.features).toEqual({});
    expect(history(gym)).toEqual([]);
  });

  it("refuses a part the record does not have yet", () => {
    const p = copy(gym);
    p.features = { bookings: ["waitlist"] };
    expect(history(p)).toEqual([
      "features.bookings: part bookings.waitlist is not in products/released.json under gym.features.bookings: add it there (the record is only ever added to)",
    ]);
    expect(history(p, withParts({ bookings: ["waitlist"] }))).toEqual([]);
  });

  it("refuses a released part dropped without retiredFeatures, and keeps one retired", () => {
    const p = copy(gym);
    const record = withParts({ bookings: ["waitlist"] });
    expect(history(p, record)).toEqual([
      "features.bookings: part bookings.waitlist left the product without being retired: list it under retiredFeatures, so every business that has it on keeps it",
    ]);
    p.retiredFeatures = { bookings: ["waitlist"] };
    expect(history(p, record)).toEqual([]);
    expect(messages(p)).toEqual([]);
  });
});
