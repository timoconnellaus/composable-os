// The words and the form of a hold and a booking limit (stage 146, ADRs 2060 and 2063): what the
// screens say, what they refuse before asking the host, and what they send it.
import { describe, expect, it } from "vitest";
import { draftOf, limitInput, limitProblem } from "#/components/people/booking-rules";
import { holdTitle } from "#/components/people/person-hold";

const SYDNEY = "Australia/Sydney";
const person = "per_1";
const hours = (over: object = {}) => ({
  key: "a",
  days: ["mon"],
  from: "09:00",
  to: "12:00",
  ...over,
});

describe("a hold's title", () => {
  // Midnight in Sydney as Tuesday 16 February begins.
  const until = "2027-02-15T13:00:00.000Z";

  it("says until when, in the business's own time zone, and that it ends by itself", () => {
    expect(holdTitle({ covers: "both", until }, SYDNEY)).toMatch(
      /^On hold until Tue,? 16 Feb.*, then it ends by itself$/,
    );
  });

  it("says what it covers, and that staff end one with no end date", () => {
    expect(holdTitle({ covers: "bookings", until: null }, SYDNEY)).toBe(
      "On hold for bookings until you end it",
    );
    expect(holdTitle({ covers: "door", until: null }, SYDNEY)).toBe(
      "Can't come in until you end it",
    );
  });
});

describe("what one person can book, as a form", () => {
  it("comes back from the host as it was sent, the end of the day included", () => {
    const limit = {
      only: [{ object: "bookings.classtype", id: "ct_1", title: "Mobility" }],
      hours: [{ days: [1, 3], from: "17:00", to: "24:00" }],
      until: "2027-02-28T13:00:00.000Z",
    } as unknown as Parameters<typeof draftOf>[0];
    const draft = draftOf(limit, SYDNEY);
    expect(draft.hours[0]?.to).toBe("23:59");
    expect(draft.until).toBe("2027-03-01");
    expect(limitProblem(draft)).toBeNull();
    expect(limitInput(person, draft)).toEqual({
      personId: person,
      only: [{ object: "bookings.classtype", id: "ct_1" }],
      hours: [{ days: [1, 3], from: "17:00", to: "24:00" }],
      until: "2027-03-01",
    });
  });

  it("limits nothing once nothing is chosen, so the limit is taken off", () => {
    expect(limitInput(person, { only: [], hours: [], until: null })).toBeNull();
  });

  it("says what is missing before it asks the host", () => {
    const say = (over: object, until: string | null = null) =>
      limitProblem({ only: [], hours: [hours(over)], until });
    expect(say({ days: [] })).toBe("Choose the days");
    expect(say({ to: "" })).toBe("Enter when the hours start and end");
    expect(say({ to: "08:00" })).toBe("The hours must end after they start");
    expect(say({}, "")).toBe("Choose the day it ends");
    expect(say({})).toBeNull();
  });
});
