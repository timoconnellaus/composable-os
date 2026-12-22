// Two bugs found reviewing the pack's screens (both were in the blocks; the logic now lives in the
// headless entry, where web and native share it):
// - A note written on a step was dropped when the step was saved as not done: the host keeps a
//   note with either tick, and the screens show both the why and the note, but only "done" sent it.
// - Checklist history ended on today by the device's clock zone, not the business's: someone east
//   or west of the business missed its newest day, or asked for a day it has not reached.
// - A day opened in Checklist history stayed on screen after the list moved to other days, with
//   no row left to close it from.
import { describe, expect, it } from "vitest";
import { type HistoryDay, historyEnd, shownDay, tickWords } from "../client/index.ts";

describe("what a tick sends of what was written on the step", () => {
  it("a step saved as not done keeps its note beside the why", () => {
    expect(tickWords("not_done", { note: " Fridge at 9 degrees ", why: " No ice " })).toEqual({
      note: "Fridge at 9 degrees",
      why: "No ice",
    });
  });

  it("a step ticked done sends its note and never a why left from before", () => {
    expect(tickWords("done", { note: "4 degrees", why: "typed, then done after all" })).toEqual({
      note: "4 degrees",
    });
  });

  it("nothing empty is sent, and a clear sends no words", () => {
    expect(tickWords("done", { note: "  ", why: "" })).toEqual({});
    expect(tickWords("not_done", { note: "", why: "Out of stock" })).toEqual({
      why: "Out of stock",
    });
    expect(tickWords("clear", { note: "a note", why: "a why" })).toEqual({});
  });
});

describe("the last day Checklist history starts with", () => {
  // 1 pm on 2 June in UTC is already 3 June in Auckland; 5 am is still 1 June in Honolulu.
  const now = new Date("2026-06-02T13:00:00Z");
  const early = new Date("2026-06-02T05:00:00Z");

  it("is today in the business's zone once the host has said it", () => {
    expect(historyEnd(null, "Pacific/Auckland", now)).toBe("2026-06-03");
    expect(historyEnd(null, "Pacific/Honolulu", early)).toBe("2026-06-01");
    expect(historyEnd(null, "UTC", now)).toBe("2026-06-02");
  });

  it("is the day the person chose, whatever the zone", () => {
    expect(historyEnd("2026-05-20", "Pacific/Auckland", now)).toBe("2026-05-20");
    expect(historyEnd("2026-05-20", null, now)).toBe("2026-05-20");
  });

  it("is a date by the device's clock until the host has answered", () => {
    expect(historyEnd(null, null, now)).toMatch(/^2026-06-0[123]$/);
  });
});

describe("the day Checklist history shows opened", () => {
  const day = (run: string) => ({ run }) as HistoryDay;

  it("is the opened day while the list still has it, as the list has it now", () => {
    const listed = [day("ckr_1"), day("ckr_2")];
    expect(shownDay("ckr_2", listed)).toBe(listed[1]);
  });

  it("is none once the list has moved to days without it, or nothing is opened", () => {
    expect(shownDay("ckr_2", [day("ckr_9")])).toBeNull();
    expect(shownDay("ckr_2", [])).toBeNull();
    expect(shownDay("ckr_2", undefined)).toBeNull();
    expect(shownDay(null, [day("ckr_2")])).toBeNull();
  });
});
