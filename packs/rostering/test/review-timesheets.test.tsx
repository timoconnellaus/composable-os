// Timesheets adds up each person's waiting time beside what they were rostered (the bug review of
// 2026-12-22). The host lets one shift hold several entries (a morning and an afternoon either
// side of lunch): the shift's rostered time was added once per entry, so a full day recorded in
// two parts showed as hours short.
import { describe, expect, it } from "vitest";
import { timesheets } from "../blocks/rostering-time/time.tsx";

type Waiting = NonNullable<Parameters<typeof timesheets>[0]>;
type Item = Waiting["items"][number];

const SHIFT = {
  object: "rostering.shift",
  id: "shf_1",
  title: "Front desk",
  // 9 am to 5 pm in Sydney on Tuesday 2 June 2026: eight hours.
  startsAt: "2026-06-01T23:00:00.000Z",
  endsAt: "2026-06-02T07:00:00.000Z",
};

function item(id: string, startsAt: string, endsAt: string, shift: Item["shift"]): Item {
  const minutes = (Date.parse(endsAt) - Date.parse(startsAt)) / 60000;
  return {
    account: "usr_ann",
    name: "Ann",
    shift,
    startMinutes: 0,
    finishMinutes: 0,
    matches: false,
    notRecorded: false,
    unrostered: false,
    long: false,
    entry: {
      id,
      account: "usr_ann",
      state: "waiting",
      how: "entered",
      startsAt,
      endsAt,
      breakMinutes: 0,
      minutes,
      zone: "Australia/Sydney",
      localDate: "2026-06-02",
      against: shift
        ? { object: shift.object, id: shift.id, title: shift.title, shift: true }
        : null,
      finishMissing: false,
      note: null,
      rejectedWhy: null,
      approval: null,
      recorded: null,
      reopenedWhy: null,
    },
  };
}

const waiting = (items: Item[]): Waiting => ({
  from: "2026-06-01",
  to: "2026-06-07",
  tolerance: 5,
  items,
});

describe("timesheets", () => {
  it("counts a shift's rostered time once when it holds two entries", () => {
    const [ann] = timesheets(
      waiting([
        item("ste_am", "2026-06-01T23:00:00.000Z", "2026-06-02T03:00:00.000Z", SHIFT),
        item("ste_pm", "2026-06-02T03:30:00.000Z", "2026-06-02T07:00:00.000Z", SHIFT),
      ]),
    );
    expect(ann?.entries).toBe(2);
    expect(ann?.worked).toBe(450);
    expect(ann?.rostered).toBe(480);
    expect(ann?.under).toBe(30);
    expect(ann?.over).toBe(0);
  });

  it("still adds up different shifts, and counts none for time with no shift", () => {
    const other = { ...SHIFT, id: "shf_2" };
    const [ann] = timesheets(
      waiting([
        item("ste_1", "2026-06-01T23:00:00.000Z", "2026-06-02T07:00:00.000Z", SHIFT),
        item("ste_2", "2026-06-02T23:00:00.000Z", "2026-06-03T07:00:00.000Z", other),
        item("ste_3", "2026-06-03T23:00:00.000Z", "2026-06-04T00:00:00.000Z", null),
      ]),
    );
    expect(ann?.rostered).toBe(960);
    expect(ann?.worked).toBe(1020);
    expect(ann?.over).toBe(60);
  });
});
