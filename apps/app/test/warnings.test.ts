// The words of warnings on the staff's screens (stage 180): which time it is and what the steps say,
// what was done and whether it still holds, what taking it back does before anyone presses it, and
// the id a new set fee is kept under.
import { describe, expect, it } from "vitest";
import { takeBackWords } from "#/components/warnings/warning-sheet";
import {
  didWords,
  feeWords,
  howLong,
  nth,
  type Warning,
  whichTime,
} from "#/components/warnings/words";
import { feeId } from "#/routes/_app/settings/warnings";

const SYDNEY = "Australia/Sydney";
const warning = (over: Partial<Warning> = {}): Warning =>
  ({
    id: "wrn_1",
    does: "suspend",
    about: "Don't let anyone else in",
    from: "2027-02-02T01:00:00.000Z",
    // Midnight in Sydney as Tuesday 16 February begins.
    until: "2027-02-15T13:00:00.000Z",
    live: true,
    endedAt: null,
    takenBack: null,
    fee: null,
    ending: null,
    barred: false,
    bookings: [],
    ...over,
  }) as Warning;

describe("which time it is, and what the steps say", () => {
  it("counts in words", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 112].map(nth)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
      "112th",
    ]);
    expect([7, 14, 10, 1].map(howLong)).toEqual(["1 week", "2 weeks", "10 days", "1 day"]);
  });

  it("says the months it counts in, or none when warnings never stop counting", () => {
    expect(whichTime(3, 12, { does: "suspend", days: 14 })).toBe(
      "3rd time in 12 months. Your steps say suspend for 2 weeks.",
    );
    expect(whichTime(1, null, { does: "warn", days: null })).toBe(
      "1st time. Your steps say give a warning.",
    );
  });
});

describe("what was done", () => {
  it("says until when, that it is over, and that it was taken back", () => {
    expect(didWords(warning(), SYDNEY)).toMatch(/^Suspended until Tue,? 16 Feb/);
    expect(didWords(warning({ live: false }), SYDNEY)).toMatch(/^Was suspended until Tue,? 16 Feb/);
    expect(didWords(warning({ until: null }), SYDNEY)).toBe("Suspended until you end it");
    expect(
      didWords(
        warning({ takenBack: { at: "2027-02-03T01:00:00.000Z", by: null, why: null } }),
        SYDNEY,
      ),
    ).toBe("Taken back");
  });

  it("says a membership that is still to end, and that they can't join again", () => {
    expect(didWords(warning({ does: "end", ending: "due", barred: true }), SYDNEY)).toMatch(
      /^Membership ends .*, can't join again$/,
    );
  });
});

describe("taking it back", () => {
  it("says what comes back before it is pressed", () => {
    const after = { book: true, comeIn: true, payments: true };
    expect(takeBackWords(warning({ after }), "Priya")).toBe(
      "It won't count any more. Priya can book and come in again. Payments start again. They are told.",
    );
    // Another suspension still stands.
    expect(
      takeBackWords(warning({ after: { book: false, comeIn: false, payments: false } }), "Priya"),
    ).toBe(
      "It won't count any more. Priya still can't book or come in, because of another hold. They are told.",
    );
    const lost = [{ how: "lost" }] as unknown as Warning["bookings"];
    expect(takeBackWords(warning({ bookings: lost }), "Priya")).toContain(
      "Bookings that still have a place are booked again.",
    );
    expect(takeBackWords(warning({ does: "note" }), "Priya")).toBe("It won't count any more.");
  });

  it("never says an ended membership comes back", () => {
    expect(takeBackWords(warning({ does: "end", ending: "done" as never }), "Priya")).toContain(
      "The membership has ended and stays ended.",
    );
  });
});

describe("a set fee", () => {
  it("says what it is for each so many minutes", () => {
    expect(feeWords({ amount: 1500, minutes: 15 }, "AUD")).toMatch(/15\.00 for each 15 minutes$/);
    expect(feeWords({ amount: 2500, minutes: null }, "AUD")).toMatch(/25\.00$/);
  });

  it("is kept under an id no other fee has", () => {
    const first = feeId("Lost fob", []);
    expect(first).toMatch(/^[a-z][a-z0-9_-]*$/);
    expect(feeId("Lost fob", [{ id: first }])).not.toBe(first);
  });
});
