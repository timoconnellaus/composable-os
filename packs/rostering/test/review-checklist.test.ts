// A checklist step's note is kept whichever way the step is ticked (the bug review of 2026-12-22).
// Both checklist screens show the note field beside Done and Not done alike, and the host keeps a
// note with either tick, but the screens sent it only with Done: a note written on a step saved as
// not done ("the mop is broken") was dropped without a word. What a tick sends is one function
// here, shared by the web and native screens.
import { describe, expect, it } from "vitest";
import { tickWords } from "../client/index.ts";

describe("what a tick sends", () => {
  it("keeps the note on a step saved as not done, beside why", () => {
    expect(tickWords("not_done", { note: " The mop is broken ", why: " No mop " })).toEqual({
      note: "The mop is broken",
      why: "No mop",
    });
  });

  it("sends a done step's note, and never why", () => {
    expect(tickWords("done", { note: "Stock low", why: "left over" })).toEqual({
      note: "Stock low",
    });
  });

  it("sends nothing written when a tick is cleared", () => {
    expect(tickWords("clear", { note: "Stock low", why: "No mop" })).toEqual({});
  });

  it("leaves out what is empty", () => {
    expect(tickWords("not_done", { note: "  ", why: "" })).toEqual({});
  });

  it("says why it was ticked for someone, only when it was", () => {
    expect(tickWords("done", { note: "", why: "" }, " They had no phone ")).toEqual({
      forWhy: "They had no phone",
    });
    expect(tickWords("done", { note: "", why: "" }, "  ")).toEqual({});
  });
});
