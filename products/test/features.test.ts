// Stage 91 step 4 (Part E, ADR 1160): a product's features, the switchable parts of its packs it
// turns on. No pack the release carries declares a switchable part yet (stage 78 step 5 built the
// mechanism; its later steps declare the first), so the catalog here is the carried one with a
// fixture part declared on Bookings: `waitlist` (switchable) and `notes` (on beside a pack it
// needs, never listed).
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { PRODUCTS, releasedProducts } from "../src/built.ts";
import {
  type Catalog,
  checkHistory,
  checkProduct,
  type Product,
  type Released,
} from "../src/index.ts";
import { carriedCatalog } from "./carried.ts";

const fixture = PRODUCTS.fixture as Product;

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
    for (const product of Object.values(PRODUCTS)) expect(product.features).toBeUndefined();
    expect(messages(fixture)).toEqual([]);
    expect(releasedProducts().fixture?.features).toEqual({});
  });

  it("passes a switchable part of a listed pack", () => {
    const p = copy(fixture);
    p.features = { bookings: ["waitlist"] };
    expect(messages(p)).toEqual([]);
  });

  it("refuses a pack the product does not list, a part that is not declared or not switchable, and one named twice", () => {
    const p = copy(fixture);
    p.features = { ticketing: ["waitlist"] };
    expect(messages(p)).toEqual([
      "features.ticketing: names pack ticketing, which the product does not list",
    ]);
    const q = copy(fixture);
    q.features = { bookings: ["notes", "queue", "waitlist", "waitlist"], deals: ["giftCards"] };
    expect(messages(q)).toEqual([
      "features.bookings: part bookings.notes is not switchable: it turns on beside the packs it needs, and a product never lists it",
      'features.bookings: pack bookings declares no part "queue" (its switchable parts: waitlist)',
      "features.bookings: part waitlist is named twice",
      'features.deals: pack deals declares no part "giftCards" (its switchable parts: none)',
    ]);
  });

  it("refuses a retired part that is still on or not declared", () => {
    const p = copy(fixture);
    p.features = { bookings: ["waitlist"] };
    p.retiredFeatures = { bookings: ["waitlist"], ticketing: ["x"] };
    expect(messages(p)).toEqual([
      "retiredFeatures.bookings: part bookings.waitlist is both turned on and retired",
      "retiredFeatures.ticketing: names pack ticketing, which the product does not list",
    ]);
  });
});

describe("features in released.json (stage 91 step 4)", () => {
  const fixtureRecord = released.fixture ?? { packs: [], setup: {} };
  const withParts = (features: Record<string, string[]>): Released => ({
    ...released,
    fixture: { ...fixtureRecord, features },
  });

  it("holds each product's parts", () => {
    for (const record of Object.values(released)) expect(record.features).toEqual({});
    expect(history(fixture)).toEqual([]);
  });

  it("refuses a part the record does not have yet", () => {
    const p = copy(fixture);
    p.features = { bookings: ["waitlist"] };
    expect(history(p)).toEqual([
      "features.bookings: part bookings.waitlist is not in products/released.json under fixture.features.bookings: add it there (the record is only ever added to)",
    ]);
    expect(history(p, withParts({ bookings: ["waitlist"] }))).toEqual([]);
  });

  it("refuses a released part dropped without retiredFeatures, and keeps one retired", () => {
    const p = copy(fixture);
    const record = withParts({ bookings: ["waitlist"] });
    expect(history(p, record)).toEqual([
      "features.bookings: part bookings.waitlist left the product without being retired: list it under retiredFeatures, so every business that has it on keeps it",
    ]);
    p.retiredFeatures = { bookings: ["waitlist"] };
    expect(history(p, record)).toEqual([]);
    expect(messages(p)).toEqual([]);
  });
});
