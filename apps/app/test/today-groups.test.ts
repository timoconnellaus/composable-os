// Today's layout by slice (stage 86 Part D): a group for a slice where something waits or that has
// numbers of its own, the rest in one line, and nothing `today.get` answers dropped.
import { describe, expect, it } from "vitest";
import { todayGroups } from "../src/lib/today-groups.ts";

const slices = ["gym", "events", "shop", "online", "website"].map((key) => ({ key }));
const item = (key: string, slice: string | null) => ({ key, slice });
const keys = (list: readonly { key: string }[]) => list.map((x) => x.key);

describe("todayGroups", () => {
  it("draws a group where something waits, and where a quiet slice has numbers", () => {
    const items = [
      item("shop.toSend", "shop"),
      // Nothing waits in Events, but it has a number: it keeps a group, not the one line.
      item("ticketing.soldThisWeek", "events"),
      item("host.revenue", null),
      // A slice this person does not see: across the business.
      item("rostering.gaps", "team"),
    ];
    const groups = todayGroups(slices, new Map([["shop", 2]]), items);
    expect(keys(groups.shown)).toEqual(["events", "shop"]);
    expect(keys(groups.quiet)).toEqual(["gym", "online", "website"]);
    expect(keys(groups.across)).toEqual(["host.revenue", "rostering.gaps"]);
  });

  it("loses no item: each is in a group drawn, or across", () => {
    const items = [
      item("a", "gym"),
      item("b", "online"),
      item("c", null),
      item("d", "elsewhere"),
      item("e", "online"),
    ];
    const groups = todayGroups(slices, new Map([["website", 1]]), items);
    const drawn = new Set(keys(groups.shown));
    const reached = items.filter(
      (i) => (i.slice && drawn.has(i.slice)) || groups.across.includes(i),
    );
    expect(reached).toEqual(items);
    // A slice in the one line has neither something waiting nor a number.
    for (const s of groups.quiet) {
      expect(items.some((i) => i.slice === s.key)).toBe(false);
    }
    expect(keys(groups.shown)).toEqual(["gym", "online", "website"]);
  });

  it("names every slice in the one line when nothing waits and nothing is counted", () => {
    const groups = todayGroups(slices, new Map(), []);
    expect(groups.shown).toEqual([]);
    expect(keys(groups.quiet)).toEqual(keys(slices));
    expect(groups.across).toEqual([]);
  });
});
