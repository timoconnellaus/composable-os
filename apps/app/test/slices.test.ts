// Stage 86 Part C (ADR 1080): the frame's reading of the caller's menu: which slice a page is in,
// the links across the top with their dots, and what the sidebar lists, for a menu with slices, a
// person who sees one slice (no links, U29) and a product without slices.
import { describe, expect, it } from "vitest";
import { type Place, whereIs } from "../src/lib/places.ts";
import {
  type MySlice,
  type SliceMenu,
  sidebarModel,
  sliceAt,
  topLinks,
  waitingBySlice,
} from "../src/lib/slices.ts";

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

describe("the links across the top", () => {
  it("are Today, then each slice opening its first place, the open one current", () => {
    const links = topLinks(GYM, at(GYM, "/x/bookings.booking"), new Map(), 2);
    expect(links.map((l) => [l.label, l.route, l.current])).toEqual([
      ["Today", "/", false],
      ["Classes", "/s/bookings/timetable", true],
      ["Members", "/people", false],
    ]);
    // Today carries what waits for review.
    expect(links[0]?.count).toBe(2);
  });

  it("carry a dot where a slice's pack has something that needs attention", () => {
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
    const links = topLinks(GYM, null, waiting);
    expect(links.map((l) => l.waiting)).toEqual([0, 3, 1]);
  });

  it("are none for a person who sees one slice, or a product without slices (U29)", () => {
    const coach: SliceMenu = { ...GYM, slices: [GYM.slices[0] as MySlice] };
    expect(topLinks(coach, null, new Map())).toEqual([]);
    expect(topLinks({ ...GYM, landing: null, slices: [], across: [] }, null, new Map())).toEqual(
      [],
    );
  });
});

describe("the sidebar", () => {
  const labels = (entries: { label: string }[]) => entries.map((e) => e.label);

  it("is the open slice's places and its settings link, then the places across", () => {
    const model = sidebarModel(GYM, at(GYM, "/s/bookings/timetable"));
    expect(labels(model.own)).toEqual(["Timetable", "Bookings", "Classes settings"]);
    expect(model.own.map((e) => e.active)).toEqual([true, false, false]);
    expect(labels(model.across)).toEqual(["People", "Settings"]);
    expect(model.flat).toBe(false);
    // On its settings page, the settings link is the current one.
    const settings = sidebarModel(GYM, at(GYM, "/settings/business/classes"));
    expect(settings.own.map((e) => e.active)).toEqual([false, false, true]);
    // A slice with no settings the person may read has no link.
    expect(labels(sidebarModel(GYM, at(GYM, "/people")).own)).toEqual(["Members"]);
  });

  it("is the places across only on Today and on a page across", () => {
    expect(sidebarModel(GYM, at(GYM, "/")).own).toEqual([]);
    expect(sidebarModel(GYM, at(GYM, "/activity")).own).toEqual([]);
    expect(labels(sidebarModel(GYM, at(GYM, "/")).across)).toEqual(["People", "Settings"]);
  });

  it("is Today and the one slice's menu for a person who sees one slice", () => {
    const coach: SliceMenu = { ...GYM, slices: [GYM.slices[0] as MySlice], across: ["people"] };
    const model = sidebarModel(coach, at(coach, "/"));
    expect(labels(model.own)).toEqual(["Today", "Timetable", "Bookings", "Classes settings"]);
    expect(model.own[0]?.active).toBe(true);
    expect(labels(model.across)).toEqual(["People"]);
  });

  it("is every place, flat, for a product without slices", () => {
    const flat: SliceMenu = { ...GYM, landing: null, slices: [], across: [] };
    const model = sidebarModel(flat, at(flat, "/people"));
    expect(model.flat).toBe(true);
    expect(labels(model.own)).toEqual(GYM.places.map((p) => p.label));
    expect(model.across).toEqual([]);
  });
});
