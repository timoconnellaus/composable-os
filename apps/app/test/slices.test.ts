// A page among the caller's slices (stage 86, ADR 1080): which slice a page is in, and what waits in
// each.
import { describe, expect, it } from "vitest";
import { type Place, whereIs } from "../src/lib/places.ts";
import { type MySlice, type SliceMenu, sliceAt, waitingBySlice } from "../src/lib/slices.ts";

const place = (key: string, label: string, ...routes: string[]): Place => ({
  key,
  label,
  icon: null,
  group: null,
  tabs: routes.map((route) => ({
    key: route,
    label: route,
    parts: [{ kind: "screen" as const, ref: route, label: route, route }],
    keywords: [],
  })),
});

const slice = (
  key: string,
  label: string,
  places: string[],
  packs: string[],
  settings = true,
): MySlice => ({
  key,
  label,
  icon: null,
  places,
  settingsRoute: settings ? `/settings/business/${key}` : null,
  settingsLabel: `${label} settings`,
  packs,
});

/** The gym's menu, cut down: Today, Classes (two places), Members, and People across. */
const GYM: SliceMenu = {
  places: [
    place("today", "Today", "/", "/tasks"),
    place("timetable", "Timetable", "/s/bookings/timetable", "/s/bookings/classList"),
    place("bookings", "Bookings", "/x/bookings.booking"),
    place("members", "Members", "/people", "/s/memberships/queue"),
    place("people", "People", "/suggested-contacts", "/activity"),
    place("settings", "Settings", "/settings"),
  ],
  landing: "today",
  slices: [
    slice("classes", "Classes", ["timetable", "bookings"], ["bookings"]),
    slice("members", "Members", ["members"], ["memberships"], false),
  ],
  across: ["people", "settings"],
};

const at = (menu: SliceMenu, pathname: string) =>
  sliceAt(menu, whereIs(menu.places, pathname), pathname);

describe("where a page is among the slices", () => {
  it("finds a place's slice, Today, a place across, and a slice's settings", () => {
    expect(at(GYM, "/s/bookings/classList")).toMatchObject({
      kind: "slice",
      slice: { key: "classes" },
      place: { key: "timetable" },
      at: "place",
    });
    // A record under a list is in the list's slice.
    expect(at(GYM, "/x/bookings.booking/bkg_1")).toMatchObject({ slice: { key: "classes" } });
    expect(at(GYM, "/people/per_1")).toMatchObject({ slice: { key: "members" } });
    expect(at(GYM, "/tasks")).toMatchObject({ kind: "landing" });
    expect(at(GYM, "/activity")).toMatchObject({ kind: "across", place: { key: "people" } });
    expect(at(GYM, "/settings/business/classes")).toMatchObject({
      kind: "slice",
      slice: { key: "classes" },
      at: "settings",
    });
    expect(at(GYM, "/automations")).toBeNull();
  });
});

describe("what waits in each slice", () => {
  it("is what needs attention in the slice's packs", () => {
    const waiting = waitingBySlice(
      [
        { key: "bookings.fullClasses", state: "attention", format: "count", value: 3 },
        { key: "bookings.classesToday", state: "ok", format: "count", value: 7 },
        { key: "memberships.failed", state: "attention", format: "money", value: 4500 },
        // The host's own items are Today's, never a slice's.
        { key: "host.approvals", state: "attention", format: "count", value: 2 },
        // A pack no slice holds has no dot to show.
        { key: "shop.toSend", state: "attention", format: "count", value: 6 },
      ],
      GYM.slices,
    );
    expect([...waiting]).toEqual([
      ["classes", 3],
      ["members", 1],
    ]);
  });
});
