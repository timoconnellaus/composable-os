// The edit form's state field (ADR 1003): only where the record is and the moves staff make from
// there, never every state. A ticket that is valid may be used or void; a void one goes nowhere.
import { describe, expect, it } from "vitest";
import { stateMoves } from "../src/lib/states.ts";

const ticket = {
  states: {
    field: "state",
    initial: "valid",
    moves: [
      { from: "valid", to: "used", by: ["staff"] },
      { from: "used", to: "valid", by: ["staff"] },
      { from: ["valid", "used"], to: "void", by: ["staff", "host"], final: true },
      { from: "valid", to: "refunded", by: ["host"] },
    ],
  },
};

describe("the states an edit offers", () => {
  it("is where the record is and each staff move from there", () => {
    expect(stateMoves(ticket, { state: "valid" })).toEqual({
      field: "state",
      to: ["valid", "used", "void"],
    });
    expect(stateMoves(ticket, { state: "used" })?.to).toEqual(["used", "valid", "void"]);
  });

  it("offers nothing but where it is from a final state, and never a host's move", () => {
    expect(stateMoves(ticket, { state: "void" })?.to).toEqual(["void"]);
    expect(stateMoves(ticket, { state: "valid" })?.to).not.toContain("refunded");
  });

  it("is nothing for an object without states", () => {
    expect(stateMoves({ states: null }, {})).toBeNull();
  });
});
