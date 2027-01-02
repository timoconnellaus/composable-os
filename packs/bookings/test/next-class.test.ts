// The next class of some people (issue 1497), against the SDK's test host: the soonest each is
// booked into and still to end, for many people in one read, and for the desk only.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import bookings from "../index.ts";

const HOUR = 3_600_000;
const at = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();
const klass = (id: string, hours: number, more: Record<string, unknown> = {}) => ({
  id,
  classType: "ct_strength",
  startsAt: at(hours),
  endsAt: at(hours + 1),
  timezone: "Australia/Sydney",
  staffMember: "stf_dana",
  room: "room_floor",
  location: "loc_1",
  state: "scheduled",
  ...more,
});
const booking = (id: string, person: string, cls: string, more: Record<string, unknown> = {}) => ({
  id,
  person,
  class: cls,
  state: "booked",
  ...more,
});

const RECORDS = {
  "bookings.class": [
    klass("cls_ended", -5),
    klass("cls_on_now", -0.5),
    klass("cls_soon", 20),
    klass("cls_cancelled", 10, { state: "cancelled" }),
    klass("cls_later", 40, { title: "Open gym", staffMember: null, room: null }),
  ],
  "bookings.classtype": [{ id: "ct_strength", name: "Strength" }],
  "bookings.staffmember": [{ id: "stf_dana", name: "Dana Whitlock" }],
  "bookings.room": [{ id: "room_floor", name: "Main floor" }],
  "bookings.booking": [
    booking("b1", "per_ella", "cls_later"),
    booking("b2", "per_ella", "cls_soon", { free: true }),
    booking("b3", "per_ella", "cls_cancelled"),
    booking("b4", "per_ella", "cls_ended"),
    booking("b5", "per_sam", "cls_later"),
    booking("b6", "per_sam", "cls_soon", { state: "cancelled" }),
    booking("b7", "per_on", "cls_on_now"),
    booking("b8", "per_past", "cls_ended"),
    booking("b9", "per_unasked", "cls_soon"),
  ],
};

interface Next {
  personId: string;
  classId: string;
  [key: string]: unknown;
}
const host = (locations: { id: string; name: string }[]) =>
  createTestHost(bookings, {
    records: RECORDS,
    operations: {
      "location.list": () => ({
        items: locations.map((l) => ({ ...l, state: "open" })),
        nextCursor: null,
      }),
    },
  });
const ask = async (locations: { id: string; name: string }[], personIds: string[]) =>
  ((await host(locations).runTool("nextClasses", { personIds })) as { items: Next[] }).items;

const ONE = [{ id: "loc_1", name: "Fernbank" }];

describe("the next class of some people (test host)", () => {
  it("says the soonest class each is booked into that is not cancelled or over", async () => {
    const items = await ask(ONE, ["per_ella", "per_sam", "per_on", "per_past", "per_none"]);
    const by = new Map(items.map((i) => [i.personId, i]));
    expect([...by.keys()].sort()).toEqual(["per_ella", "per_on", "per_sam"]);
    expect(by.get("per_ella")).toMatchObject({
      classId: "cls_soon",
      title: "Strength",
      timeZone: "Australia/Sydney",
      coach: "Dana Whitlock",
      room: "Main floor",
      free: true,
    });
    // A class's own title before its type's name; nobody and nowhere set are null.
    expect(by.get("per_sam")).toMatchObject({
      classId: "cls_later",
      title: "Open gym",
      coach: null,
      room: null,
      free: false,
    });
    expect(by.get("per_on")?.classId).toBe("cls_on_now");
  });

  it("names the location only where the business has more than one", async () => {
    expect((await ask(ONE, ["per_ella"]))[0]?.location).toBeNull();
    const two = [...ONE, { id: "loc_2", name: "Harbour" }];
    expect((await ask(two, ["per_ella"]))[0]?.location).toMatchObject({ name: "Fernbank" });
  });

  it("is the desk's read, for staff only", () => {
    const tool = host(ONE).manifest.tools.nextClasses;
    expect(tool).toMatchObject({ risk: "read", permission: "bookings:desk" });
    expect(tool?.audiences ?? ["staff"]).toEqual(["staff"]);
  });
});
