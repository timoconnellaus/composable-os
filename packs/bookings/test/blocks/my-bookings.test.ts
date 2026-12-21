// The member's bookings on the gym's site (stage 96 step 8): each row's button is named with the
// words it shows, then the class (WCAG 2.5.3), so a member who says what they see can press it.
import { describe, expect, it } from "vitest";
import { myBookingsProps } from "../../blocks/bookings-timetable/my-bookings.tsx";
import type { MyBooking } from "../../client/index.ts";

const booking = (id: string, state: string, title: string) =>
  ({
    id,
    state,
    title,
    classState: "scheduled",
    startsAt: "2030-01-07T08:00:00.000Z",
    endsAt: "2030-01-07T09:00:00.000Z",
    timeZone: "Australia/Sydney",
    staffMember: "Tess Walker",
    position: state === "waiting" ? 2 : null,
  }) as unknown as MyBooking;

describe("my bookings", () => {
  it("names each row's button for what it shows and the class", () => {
    const props = myBookingsProps(
      [booking("b1", "booked", "Handstands"), booking("b2", "waiting", "Kettlebell Conditioning")],
      "Amara Thorne",
    );
    const rows = props.queueGroups.flatMap((g) => g.workRows);
    const named = rows.map((r) => [r.label, r.rowActionPress?.buttonPress?.["aria-label"]]);
    expect(named).toEqual([
      ["Cancel booking", "Cancel booking for Handstands"],
      ["Leave the waitlist", "Leave the waitlist for Kettlebell Conditioning"],
    ]);
    for (const [shown, name] of named) expect(name?.startsWith(shown ?? "")).toBe(true);
  });
});
