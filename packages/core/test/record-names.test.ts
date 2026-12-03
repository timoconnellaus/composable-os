// The words the host composes for staff name things as staff know them, never by an id (U14,
// U34.1): an order by who bought what, a cooled-off subscription by its holder and plan.
// The host's modules in the order the host loads them (cooling-off.ts alone meets a cycle).
import "../src/index.ts";
import { describe, expect, it } from "vitest";
import { boughtWords, orderTitle } from "../src/orders/names.ts";
import { coolOffWhose } from "../src/subscriptions/cooling-off.ts";

const ID = /\b[a-z]{2,4}_(?:pending_)?[0-9A-HJKMNP-TV-Z]{26}\b/;

describe("an order's name", () => {
  it("is the buyer and what was bought", () => {
    expect(orderTitle("Jess Tran", [{ title: "Ten-class pass", quantity: 1 }])).toBe(
      "Jess Tran · Ten-class pass",
    );
    expect(orderTitle("Jess Tran", [{ title: "Ten-class pass", quantity: 2 }])).toBe(
      "Jess Tran · 2 × Ten-class pass",
    );
    expect(
      orderTitle("jess@example.com", [
        { title: "Mat", quantity: 2 },
        { title: "Towel", quantity: 1 },
      ]),
    ).toBe("jess@example.com · 3 items");
  });

  it("says so when there is no buyer or nothing bought, and never shows an id", () => {
    expect(orderTitle(null, [])).toBe("A guest · Nothing yet");
    expect(boughtWords([])).toBeNull();
    expect(orderTitle(null, [{ title: "Mat", quantity: 1 }])).not.toMatch(ID);
  });
});

describe("a cooling-off notice's subscription", () => {
  it("is its holder's plan, never its id", () => {
    expect(coolOffWhose("Jess Tran", "Unlimited monthly")).toBe("Jess Tran's Unlimited monthly");
    expect(coolOffWhose(null, "Unlimited monthly")).toBe("A member's Unlimited monthly");
    expect(coolOffWhose(" ", "Unlimited monthly")).not.toMatch(ID);
  });
});
