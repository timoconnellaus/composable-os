// U19 (docs/ui-rules.md): a save's error on a generic record page names the field by its label
// and says what to do, never the host's `<object>.<field>` or "Something went wrong".
import { describe, expect, it } from "vitest";
import type { ObjectInfo } from "../src/lib/schema.ts";
import { recordErrorMessage } from "../src/lib/schema.ts";

const info = {
  name: "ticketing.ticket",
  label: "Ticket",
  fields: [
    { name: "tickettype", label: "Ticket type" },
    { name: "untilMinute", label: "Classes before" },
  ],
} as unknown as ObjectInfo;

describe("recordErrorMessage", () => {
  it("names a field by its label and says to fill it in", () => {
    expect(recordErrorMessage(new Error("ticketing.ticket.tickettype is required"), info)).toBe(
      "Ticket type is required. Fill it in, then save again.",
    );
  });

  it("drops the field's name from a value the host refused", () => {
    expect(
      recordErrorMessage(
        new Error("Invalid value for ticketing.ticket.untilMinute: untilMinute: At least 1"),
        info,
      ),
    ).toBe("Classes before: At least 1");
  });

  it("says what to do when the host never answered", () => {
    expect(recordErrorMessage("boom", info)).toBe(
      "That didn't reach the server. Check your connection, then try again.",
    );
  });
});
