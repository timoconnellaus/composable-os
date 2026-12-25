// What a late cancel costs, in the words people read before and after they confirm (stage 164).
import { describe, expect, it } from "vitest";
import {
  type CancelCost,
  howLongBefore,
  lateDone,
  lateWords,
  staffLateWords,
} from "../cancel-cost.ts";

const NOW = Date.parse("2027-02-02T03:30:00.000Z");
const STARTS = "2027-02-02T06:30:00.000Z";
const cost = (values: Partial<CancelCost>): CancelCost => ({
  cost: "used",
  freeUntil: "2027-02-02T02:30:00.000Z",
  fee: null,
  feeAfterFree: null,
  credit: null,
  paidEach: false,
  currency: "AUD",
  why: null,
  givesBack: true,
  free: null,
  tooMany: null,
  ...values,
});
const says = (values: Partial<CancelCost>) => lateWords(cost(values), STARTS, NOW);

describe("before they confirm", () => {
  it("says how long is left, then the cost", () => {
    expect(says({})).toBe("It's 3 hours before class. It still uses the class.");
    expect(says({ cost: "fee", fee: 1000 })).toBe(
      "It's 3 hours before class. You'll be charged $10.00, and it uses the class.",
    );
    expect(says({ paidEach: true })).toBe("It's 3 hours before class. What you paid is kept.");
    expect(says({ paidEach: true, credit: 50 })).toBe(
      "It's 3 hours before class. 50% of what you paid comes back as credit.",
    );
  });

  it("a free one says which year, and what the next one costs only when it is the last", () => {
    const free = { allowed: 1, used: 0, year: "2027" };
    expect(says({ cost: "free_one", free, feeAfterFree: 1000 })).toBe(
      "It's 3 hours before class. This is your free one for 2027, so there's nothing to pay. The next one is $10.00.",
    );
    expect(says({ cost: "free_one", free: { ...free, allowed: 3 }, feeAfterFree: 1000 })).toBe(
      "It's 3 hours before class. This is one of your 3 free ones for 2027, so there's nothing to pay.",
    );
    expect(says({ cost: "free_one", free })).toBe(
      "It's 3 hours before class. This is your free one for 2027, so you get the class back.",
    );
  });

  it("names the child when a parent cancels for them", () => {
    const says = (values: Partial<CancelCost>) => lateWords(cost(values), null, NOW, "Leo");
    const free = { allowed: 1, used: 0, year: "2027" };
    expect(says({ cost: "free_one", free })).toBe(
      "This is Leo's free one for 2027, so Leo gets the class back.",
    );
    expect(says({ cost: "nothing_counted", why: "waitlist" })).toBe(
      "Leo's place came up after free cancelling ended, so cancelling costs nothing.",
    );
    const tooMany = { most: 3, days: 30, stopDays: 7, count: 2 };
    expect(says({ cost: "fee", fee: 1000, tooMany })).toBe(
      "There's a fee of $10.00, and it uses the class. It makes 3 missed in 30 days, so Leo won't be able to book ahead for 7 days.",
    );
    expect(lateDone(cost({ cost: "fee", fee: 1000 }), "Leo")).toBe("Cancelled. The fee is $10.00.");
  });

  it("one that doesn't count says why, and never that it stops them", () => {
    const tooMany = { most: 3, days: 30, stopDays: 7, count: 2 };
    expect(says({ cost: "nothing_counted", why: "waitlist", tooMany })).toBe(
      "Your place came up after free cancelling ended, so cancelling costs nothing.",
    );
    expect(says({ tooMany })).toBe(
      "It's 3 hours before class. It still uses the class. It makes 3 missed in 30 days, so you won't be able to book ahead for 7 days.",
    );
    expect(says({ tooMany: { ...tooMany, count: 1 } })).not.toContain("missed");
  });

  it("the time left, in minutes near the start and nothing once it has started", () => {
    expect(howLongBefore(STARTS, Date.parse(STARTS) - 60_000)).toBe("It's 1 minute before class.");
    expect(howLongBefore(STARTS, Date.parse(STARTS) - 45 * 60_000)).toBe(
      "It's 45 minutes before class.",
    );
    expect(howLongBefore(STARTS, Date.parse(STARTS))).toBeNull();
  });
});

it("once it is done, one short sentence", () => {
  expect(lateDone(cost({}))).toBe("Cancelled. It used one class.");
  expect(lateDone(cost({ cost: "fee", fee: 1000 }))).toBe("Cancelled. You'll be charged $10.00.");
  expect(lateDone(cost({ cost: "free_one" }))).toBe("Cancelled. Free one used.");
  expect(lateDone(cost({ cost: "nothing_counted", why: "taken" }))).toBe(
    "Cancelled. It cost nothing.",
  );
});

it("the desk reads when free cancelling ended and what it costs them", () => {
  expect(staffLateWords(cost({ cost: "fee", fee: 1000 }), "Australia/Sydney")).toBe(
    "Free cancelling ended Tue 2 Feb, 1:30 pm. It uses the class and charges them $10.00.",
  );
});
