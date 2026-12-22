// The turn of the slides through a day and the screen's quiet hours (stage 83 step 5), as a
// business sets them: a poster on its days, each slide for its seconds, the screen dimmed when
// it is closed. Pure functions of the list, the clock and the screen's settings.
import { describe, expect, it } from "vitest";
import { inQuietHours, menuOrder, setByLabel, slideAt, slidesOn } from "../client/index.ts";

const S = Date.parse("2026-12-22T00:00:00.000Z");
const sec = (n: number) => S + n * 1000;

describe("the turn of the slides", () => {
  // 8 seconds, the screen's 10, then 20: a turn of 38.
  const slides = [{ seconds: 8 }, { seconds: null }, { seconds: 20 }];
  const turn = (now: number) => slideAt(slides, 10, S, now);

  it("moves on at the second each slide ends, and says when the next comes", () => {
    expect(turn(sec(0))).toEqual({ index: 0, until: sec(8) });
    expect(turn(sec(7.999))).toEqual({ index: 0, until: sec(8) });
    expect(turn(sec(8))).toEqual({ index: 1, until: sec(18) });
    expect(turn(sec(17.999))).toEqual({ index: 1, until: sec(18) });
    expect(turn(sec(18))).toEqual({ index: 2, until: sec(38) });
  });

  it("starts again after the last, turn after turn", () => {
    expect(turn(sec(38))).toEqual({ index: 0, until: sec(46) });
    expect(turn(sec(38 * 3 + 9))).toEqual({ index: 1, until: sec(38 * 3 + 18) });
    // A screen left on for a week is still in step.
    const week = 7 * 24 * 3600;
    const at = turn(sec(week));
    expect(at?.index).toBe([0, 1, 2][week % 38 < 8 ? 0 : week % 38 < 18 ? 1 : 2]);
    expect((at?.until ?? 0) > sec(week)).toBe(true);
    expect((at?.until ?? 0) - sec(week)).toBeLessThanOrEqual(20_000);
  });

  it("two screens given the same slides and start show the same one", () => {
    for (const s of [0, 5, 13, 37, 400, 9999]) {
      expect(slideAt(slides, 10, S, sec(s))).toEqual(slideAt([...slides], 10, S, sec(s)));
    }
  });

  it("shows no slide for under five seconds, whatever it or the screen says", () => {
    const quick = [{ seconds: 1 }, { seconds: null }];
    expect(slideAt(quick, 2, S, sec(4.9))).toEqual({ index: 0, until: sec(5) });
    expect(slideAt(quick, 2, S, sec(5))).toEqual({ index: 1, until: sec(10) });
  });

  it("holds a single slide, and shows nothing when there are none", () => {
    expect(slideAt([{ seconds: 30 }], 10, S, sec(95))).toEqual({ index: 0, until: sec(120) });
    expect(slideAt([], 10, S, sec(5))).toBeNull();
  });

  it("shows the first slide if the clock is behind the start", () => {
    expect(slideAt(slides, 10, S, sec(-60))).toEqual({ index: 0, until: sec(-60) + 8000 });
  });
});

describe("a slide's days", () => {
  const always = { id: "always", startsOn: null, endsOn: null };
  const sale = { id: "sale", startsOn: "2026-12-26", endsOn: "2026-12-31" };
  const closing = { id: "closing", startsOn: null, endsOn: "2026-12-24" };
  const newYear = { id: "new-year", startsOn: "2027-01-01", endsOn: null };
  const oneDay = { id: "christmas", startsOn: "2026-12-25", endsOn: "2026-12-25" };
  const all = [always, sale, closing, newYear, oneDay];
  const on = (date: string) => slidesOn(all, date).map((s) => s.id);

  it("shows it from its first day to its last, both included", () => {
    expect(on("2026-12-24")).toEqual(["always", "closing"]);
    expect(on("2026-12-25")).toEqual(["always", "christmas"]);
    expect(on("2026-12-26")).toEqual(["always", "sale"]);
    expect(on("2026-12-31")).toEqual(["always", "sale"]);
    expect(on("2027-01-01")).toEqual(["always", "new-year"]);
    expect(on("2030-06-01")).toEqual(["always", "new-year"]);
  });

  it("keeps the slides in their turn, and never shows one whose last day is before its first", () => {
    expect(slidesOn([sale, always], "2026-12-27").map((s) => s.id)).toEqual(["sale", "always"]);
    const backwards = { id: "x", startsOn: "2026-12-31", endsOn: "2026-12-01" };
    for (const date of ["2026-11-30", "2026-12-15", "2027-01-01"]) {
      expect(slidesOn([backwards], date)).toEqual([]);
    }
  });

  it("leaves the turn with one slide fewer the day a poster ends", () => {
    const list = [
      { id: "a", seconds: 10, startsOn: null, endsOn: null },
      { id: "b", seconds: 10, startsOn: null, endsOn: "2026-12-22" },
      { id: "c", seconds: 10, startsOn: null, endsOn: null },
    ];
    const showing = (date: string, s: number) => {
      const today = slidesOn(list, date);
      return today[slideAt(today, 10, S, sec(s))?.index ?? -1]?.id;
    };
    expect([0, 10, 20, 30].map((s) => showing("2026-12-22", s))).toEqual(["a", "b", "c", "a"]);
    expect([0, 10, 20, 30].map((s) => showing("2026-12-23", s))).toEqual(["a", "c", "a", "c"]);
  });
});

describe("a screen's quiet hours", () => {
  const sydney = "Australia/Sydney";
  const night = { from: "21:00", until: "05:30" };
  const quiet = (idle: { from: string; until: string } | null, utc: string, zone = sydney) =>
    inQuietHours(idle, Date.parse(utc), zone);

  it("run past midnight: from the minute they start to the minute before they end", () => {
    // Summer in Sydney: eleven hours ahead.
    expect(quiet(night, "2026-12-22T09:59:59Z")).toBe(false); // 20:59
    expect(quiet(night, "2026-12-22T10:00:00Z")).toBe(true); // 21:00
    expect(quiet(night, "2026-12-22T13:00:00Z")).toBe(true); // midnight
    expect(quiet(night, "2026-12-22T18:29:59Z")).toBe(true); // 05:29
    expect(quiet(night, "2026-12-22T18:30:00Z")).toBe(false); // 05:30
    expect(quiet(night, "2026-12-22T01:00:00Z")).toBe(false); // noon
  });

  it("follow the business's clock through daylight saving", () => {
    // Winter in Sydney: ten hours ahead.
    expect(quiet(night, "2026-07-01T10:59:00Z")).toBe(false); // 20:59
    expect(quiet(night, "2026-07-01T11:00:00Z")).toBe(true); // 21:00
    expect(quiet(night, "2026-07-01T19:29:00Z")).toBe(true); // 05:29
    expect(quiet(night, "2026-07-01T19:30:00Z")).toBe(false); // 05:30
  });

  it("are the business's hours, not the TV's or the server's", () => {
    const at = "2026-12-22T10:30:00Z"; // 21:30 in Sydney, 10:30 in London, 05:30 in New York
    expect(quiet(night, at, sydney)).toBe(true);
    expect(quiet(night, at, "Europe/London")).toBe(false);
    expect(quiet(night, at, "America/New_York")).toBe(false);
  });

  it("within one day: a lunch hour", () => {
    const lunch = { from: "12:00", until: "13:00" };
    expect(quiet(lunch, "2026-12-22T00:59:00Z")).toBe(false); // 11:59
    expect(quiet(lunch, "2026-12-22T01:00:00Z")).toBe(true); // 12:00
    expect(quiet(lunch, "2026-12-22T01:59:00Z")).toBe(true); // 12:59
    expect(quiet(lunch, "2026-12-22T02:00:00Z")).toBe(false); // 13:00
  });

  it("a screen with none set, or a zone it cannot read, is never quiet", () => {
    expect(quiet(null, "2026-12-22T13:00:00Z")).toBe(false);
    expect(quiet(night, "2026-12-22T13:00:00Z", "Not/AZone")).toBe(false);
  });
});

describe("the screen's menu, and who put a view on it", () => {
  it("lists other features' views by name after the named ones, the quiet page last", () => {
    const views = [
      { key: "signage.idle", label: "Quiet" },
      { key: "zeta.board", label: "Board" },
      { key: "signage.slides", label: "Slides" },
      { key: "alpha.queue", label: "Queue" },
      { key: "signage.home", label: "Home" },
      { key: "signage.timer", label: "Timer" },
    ];
    expect(menuOrder(views).map((v) => v.key)).toEqual([
      "signage.timer",
      "signage.slides",
      "zeta.board",
      "alpha.queue",
      "signage.idle",
    ]);
    // The list handed in is left as it was.
    expect(views[0]?.key).toBe("signage.idle");
  });

  it("says whether staff or the screen's own remote chose what shows", () => {
    const showing = {
      view: "signage.message",
      label: "Message",
      args: {},
      setAt: "2026-12-22T01:00:00Z",
    };
    expect(setByLabel({ ...showing, setBy: { kind: "staff", name: "Sam" } })).toBe("By Sam");
    expect(setByLabel({ ...showing, setBy: { kind: "screen", name: "Front TV" } })).toBe(
      "From the screen's remote",
    );
  });
});
