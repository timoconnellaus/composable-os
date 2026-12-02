// "Scrolled to the guest" (stage 86 Part E): the `focus` a search hit opens a parent's page with,
// read from the URL, and the row it scrolls to (`data-record-id`).
import { describe, expect, it } from "vitest";
import { focusParam, rowSelector } from "../src/lib/focus-record.ts";
import { openHit, type SliceMenu } from "../src/lib/slice-map.ts";

describe("focus", () => {
  it("reads a record id from the URL, and nothing else", () => {
    expect(focusParam("tkt_01JZ8K")).toBe("tkt_01JZ8K");
    expect(focusParam(undefined)).toBeUndefined();
    expect(focusParam(7)).toBeUndefined();
    expect(focusParam("")).toBeUndefined();
    expect(focusParam('x"] , body')).toBeUndefined();
    expect(focusParam("a".repeat(65))).toBeUndefined();
  });

  it("finds the row by its record id", () => {
    expect(rowSelector("tkt_1")).toBe('[data-record-id="tkt_1"]');
  });

  it("is what a search hit for a ticket opens its event with", () => {
    const menu: SliceMenu = { landing: null, slices: [], across: [], places: [], objectSlices: {} };
    const opened = openHit(
      { object: "ticketing.ticket", id: "tkt_1", href: "/x/ticketing.ticket/tkt_1" },
      menu,
      {
        name: "ticketing.ticket",
        label: "Ticket",
        role: "log",
        partOf: null,
        queue: null,
        states: null,
        byHand: { on: "event" },
        fields: [{ name: "event", type: "relation", options: { to: "ticketing.event" } }],
      },
      { event: "evt_9" },
      {
        object: "ticketing.event",
        id: "evt_9",
        label: "event",
        tab: { key: "guests", label: "Who's coming" },
      },
    );
    const focus = new URL(opened.href, "http://host").searchParams.get("focus");
    expect(focusParam(focus)).toBe("tkt_1");
  });
});
