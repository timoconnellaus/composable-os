// Today's classes for the front desk (stage 96 step 7): the day view split into still to run and
// done, as the view draws them.
import { describe, expect, it } from "vitest";
import { deskGroups, ownerGroups } from "../blocks/bookings-today/today-groups.ts";

const klass = (id: string, start: string, end: string, extra: Record<string, unknown> = {}) => ({
  id,
  title: `Class ${id}`,
  classType: null,
  stream: null,
  startsAt: start,
  endsAt: end,
  timeZone: "Australia/Sydney",
  location: null,
  staffMember: "Tess Walker",
  staffMemberId: "stf_1",
  room: null,
  places: 12,
  booked: 7,
  held: 0,
  available: 5,
  state: "scheduled",
  staffOnly: false,
  askFirst: false,
  needsFirst: false,
  ages: null,
  weekly: false,
  standsInFor: null,
  membersReason: null,
  notes: null,
  wetPlace: null,
  labels: [],
  online: { own: null, mode: "in_person" as const, link: null },
  day: {
    turnUp: false,
    limit: null,
    over: 0,
    unstaffed: false,
    forStaff: 0,
    also: [],
    short: null,
  },
  ...extra,
});

describe("deskGroups", () => {
  const now = Date.parse("2026-12-08T03:00:00Z"); // 2 pm in Sydney
  it("says where a class is once the business has more than one location", () => {
    const [group] = deskGroups(
      [
        klass("a", "2026-12-08T04:30:00Z", "2026-12-08T05:30:00Z"),
        klass("b", "2026-12-08T05:30:00Z", "2026-12-08T06:30:00Z", {
          location: { id: "loc_2", name: "Harbour Road" },
        }),
      ],
      now,
    );
    expect(group?.workRows.map((r) => r.line)).toEqual([
      "Tess Walker",
      "Tess Walker · Harbour Road",
    ]);
  });

  it("puts classes that have ended under done and the rest under still to run", () => {
    const groups = deskGroups(
      [
        klass("a", "2026-12-07T19:00:00Z", "2026-12-07T20:00:00Z"),
        klass("b", "2026-12-08T04:30:00Z", "2026-12-08T05:30:00Z", { places: null }),
        klass("c", "2026-12-08T06:30:00Z", "2026-12-08T07:30:00Z", { state: "cancelled" }),
      ],
      now,
    );
    expect(groups.map((g) => [g.id, g.count])).toEqual([
      ["toRun", 1],
      ["done", 1],
    ]);
    expect(groups[0]?.workRows[0]).toMatchObject({
      title: "3:30 pm · Class b",
      line: "Tess Walker",
      fact1: "7 booked",
      divider: false,
    });
    expect(groups[1]?.workRows[0]?.fact1).toBe("7 of 12 booked");
  });
  it("gives no group for a day with no classes", () => {
    expect(deskGroups([], now)).toEqual([]);
  });
});

describe("ownerGroups", () => {
  const now = Date.parse("2026-12-08T03:00:00Z");
  it("lists today's classes still to run, and not those done", () => {
    const groups = ownerGroups(
      [
        klass("a", "2026-12-07T19:00:00Z", "2026-12-07T20:00:00Z"),
        klass("b", "2026-12-08T04:30:00Z", "2026-12-08T05:30:00Z"),
      ],
      now,
    );
    expect(groups.map((g) => [g.label, g.count])).toEqual([["Still to run today", 1]]);
    expect(ownerGroups([klass("a", "2026-12-07T19:00:00Z", "2026-12-07T20:00:00Z")], now)).toEqual(
      [],
    );
  });
});
