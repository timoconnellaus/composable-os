// Places in the contract (stage 79, ADR 1000): an object suggests the place its list goes in, an
// extension names the place its settings are about, and what the sidebar read before
// (`navigation: "main"`, `navigationOrder`) is refused with what replaced it.
import { describe, expect, it } from "vitest";
import { defineExtension, toManifest, validateManifest } from "../src/index.ts";

function extension(object: Record<string, unknown>, top: Record<string, unknown> = {}) {
  return defineExtension({
    id: "desk",
    version: "1.0.0",
    contractVersion: 1,
    objects: {
      visit: {
        label: "Visit",
        plural: "Visits",
        titleField: "name",
        fields: { name: { type: "text", label: "Name" } },
        ...object,
      } as never,
    },
    ...top,
  });
}

const issues = (object: Record<string, unknown>, top: Record<string, unknown> = {}) =>
  validateManifest(toManifest(extension(object, top))).issues.map((i) => `${i.path}: ${i.message}`);

const setting = { settings: { window: { type: "number", label: "Booking window" } } };

describe("places in the contract (ADR 1000)", () => {
  it("an object suggests a place, and the manifest carries it", () => {
    expect(issues({ place: { key: "people", order: 20 } })).toEqual([]);
    expect(
      toManifest(extension({ place: { key: "people", order: 20 } })).objects.visit?.place,
    ).toEqual({ key: "people", order: 20 });
    // No place: reached by links and search only.
    expect(issues({})).toEqual([]);
    expect(toManifest(extension({})).objects.visit?.place).toBeUndefined();
    // A set-up object names the place its list sits under in Settings.
    expect(
      issues({
        navigation: "settings",
        place: { key: "people" },
        settingsLine: "The kinds of visit you offer, and how long each takes.",
      }),
    ).toEqual([]);
  });

  it("refuses a set-up object whose card would not say what it governs (S2)", () => {
    expect(issues({ navigation: "settings", place: { key: "people" } })).toEqual([
      'objects.visit.settingsLine: a set-up object (navigation: "settings") says in settingsLine what it governs, in the business\'s words: its card in Settings shows it',
    ]);
    expect(issues({ navigation: "settings", settingsLine: "Set up and change." })).toEqual([
      'objects.visit.settingsLine: "Set up and change." says nothing about what it governs',
    ]);
    // Any object may give one, for a product that files its list under Settings.
    expect(issues({ settingsLine: "The plans people pay for each month." })).toEqual([]);
  });

  it("refuses what the sidebar read before, naming what replaced it", () => {
    expect(issues({ navigation: "main" })).toEqual([
      'objects.visit.navigation: `navigation: "main"` was replaced by `place: { key }` (ADR 1000): an object is in the menu only when it suggests a place',
    ]);
    expect(issues({ navigationOrder: 10 })).toEqual([
      "objects.visit.navigationOrder: `navigationOrder` was replaced by `place: { key, order }` (ADR 1000)",
    ]);
  });

  it("refuses a bad key, and a place on an object that is in no menu", () => {
    expect(issues({ place: { key: "Front desk" } })).toEqual([
      "objects.visit.place.key: A place key is one camelCase word of letters and digits, starting lowercase (bookings, people)",
    ]);
    expect(issues({ navigation: "none", place: { key: "people" } })).toEqual([
      'objects.visit.place: An object with `navigation: "none"` is in no menu: leave out `navigation` to suggest a place',
    ]);
  });

  it("an extension's settings name the place they are about", () => {
    expect(issues({}, { ...setting, settingsPlace: "bookings" })).toEqual([]);
    expect(toManifest(extension({}, { ...setting, settingsPlace: "bookings" })).settingsPlace).toBe(
      "bookings",
    );
    expect(issues({}, { settingsPlace: "bookings" })).toEqual([
      "settingsPlace: settingsPlace names the place of this extension's settings: it declares none",
    ]);
    expect(issues({}, { ...setting, settingsPlace: "The desk" })).toEqual([
      "settingsPlace: A place key is one camelCase word of letters and digits, starting lowercase (bookings, people)",
    ]);
  });
});
