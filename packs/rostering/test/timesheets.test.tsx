// Timesheets (stage 96 step 4), as whoever approves time reads them: one row a person, what they
// recorded beside what they were rostered, sorted into longer than rostered, shorter than rostered
// and as rostered by the host's tolerance. These check the sums an approver acts on before a pay
// run: nobody is in two lists, nothing recorded is not time worked, and time with no shift is all
// extra.
import { describe, expect, it } from "vitest";
import { timeProps, timesheets } from "../blocks/rostering-time/time.tsx";

type Waiting = NonNullable<Parameters<typeof timesheets>[0]>;
type Item = Waiting["items"][number];

/** A shift rostered for `minutes` from 9:00 am UTC on a date. */
const rostered = (date: string, minutes: number) => ({
  object: "rostering.shift",
  id: `shf_${date}`,
  title: "Close-down clean",
  startsAt: `${date}T09:00:00.000Z`,
  endsAt: new Date(Date.parse(`${date}T09:00:00.000Z`) + minutes * 60000).toISOString(),
});

const item = (
  who: [account: string, name: string],
  date: string,
  worked: number | null,
  shiftMinutes: number | null,
): Item =>
  ({
    account: who[0],
    name: who[1],
    shift: shiftMinutes === null ? null : rostered(date, shiftMinutes),
    matches: false,
    notRecorded: worked === null,
    unrostered: shiftMinutes === null,
    long: false,
    entry:
      worked === null ? null : { id: `ste_${who[0]}_${date}`, localDate: date, minutes: worked },
  }) as unknown as Item;

const SAM: [string, string] = ["usr_sam", "Sam"];
const ANN: [string, string] = ["usr_ann", "Ann"];
const KIM: [string, string] = ["usr_kim", "Kim"];

const waiting = (items: Item[], tolerance = 5): Waiting => ({
  from: "2026-06-01",
  to: "2026-06-07",
  tolerance,
  items,
});

describe("a person's waiting time, added up", () => {
  it("adds a person's entries and their rostered time across the days", () => {
    const [sam] = timesheets(
      waiting([item(SAM, "2026-06-01", 60, 60), item(SAM, "2026-06-03", 150, 120)]),
    );
    expect(sam).toMatchObject({
      account: "usr_sam",
      name: "Sam",
      entries: 2,
      worked: 210,
      rostered: 180,
      last: "2026-06-03",
      over: 30,
      under: 0,
    });
  });

  it("time within the tolerance either way is as rostered", () => {
    const sheets = timesheets(
      waiting([item(SAM, "2026-06-01", 65, 60), item(ANN, "2026-06-01", 55, 60)], 5),
    );
    expect(sheets.map((s) => [s.name, s.over, s.under])).toEqual([
      ["Sam", 0, 0],
      ["Ann", 0, 0],
    ]);
  });

  it("a minute past the tolerance is over, or short, by the whole difference", () => {
    const sheets = timesheets(
      waiting([item(SAM, "2026-06-01", 66, 60), item(ANN, "2026-06-01", 54, 60)], 5),
    );
    expect(sheets.map((s) => [s.name, s.over, s.under])).toEqual([
      ["Sam", 6, 0],
      ["Ann", 0, 6],
    ]);
  });

  it("with no tolerance, any difference shows", () => {
    const [sam] = timesheets(waiting([item(SAM, "2026-06-01", 61, 60)], 0));
    expect(sam?.over).toBe(1);
  });

  it("a rostered shift with nothing recorded is all short, and is not an entry", () => {
    const [sam] = timesheets(waiting([item(SAM, "2026-06-01", null, 120)]));
    expect(sam).toMatchObject({
      entries: 0,
      worked: 0,
      rostered: 120,
      over: 0,
      under: 120,
      last: "",
    });
  });

  it("time with no shift (a job, other work) is all over", () => {
    const [sam] = timesheets(waiting([item(SAM, "2026-06-01", 90, null)]));
    expect(sam).toMatchObject({ entries: 1, worked: 90, rostered: 0, over: 90, under: 0 });
  });

  it("an entry still open has no minutes yet and adds none", () => {
    const open = item(SAM, "2026-06-01", 0, 60);
    (open.entry as { minutes: number | null }).minutes = null;
    const [sam] = timesheets(waiting([open]));
    expect(sam).toMatchObject({ entries: 1, worked: 0, rostered: 60 });
  });

  it("is nobody before the host answers", () => {
    expect(timesheets(undefined)).toEqual([]);
  });
});

describe("the Timesheets screen's figures", () => {
  const props = timeProps(
    waiting([
      // Sam: 30 minutes over across two days.
      item(SAM, "2026-06-01", 60, 60),
      item(SAM, "2026-06-03", 150, 120),
      // Ann: an hour short.
      item(ANN, "2026-06-02", 180, 240),
      // Kim: as rostered.
      item(KIM, "2026-06-04", 62, 60),
    ]),
  );

  it("puts each person in one list only: longer, shorter or as rostered", () => {
    expect(props.workRows?.map((r) => r.title)).toEqual(["Sam"]);
    expect(props.workRows2?.map((r) => r.title)).toEqual(["Ann"]);
    expect(props.workRows3?.map((r) => r.title)).toEqual(["Kim"]);
    expect([props.count, props.count2, props.count3]).toEqual([1, 1, 1]);
    expect(props.toApprove).toBe("3");
    expect(props.detail).toBe("3 people waiting");
  });

  it("a row says the entries, the hours recorded, the hours rostered and the last day", () => {
    expect(props.workRows?.[0]).toMatchObject({
      id: "usr_sam",
      title: "Sam",
      line: "2 entries",
      fact1: "3 h 30 min",
      fact2: "Rostered 3 h",
      fact3: "Last worked Wed 3 Jun",
      attention: "30 min over",
    });
    expect(props.workRows2?.[0]).toMatchObject({
      line: "1 entry",
      fact1: "3 h",
      fact2: "Rostered 4 h",
      attention: "1 h short",
    });
    expect(props.workRows3?.[0]).not.toHaveProperty("attention");
  });

  it("totals the hours worked against the hours rostered, and names who is over", () => {
    // 210 + 180 + 62 minutes worked; 180 + 240 + 60 rostered.
    expect(props.hoursWorked).toBe("7 h 32 min");
    expect(props.detail2).toBe("Rostered 8 h");
    expect(props.overtime).toBe("30 min");
    expect(props.detail3).toBe("Sam 30 min");
  });

  it("says the dates it covers", () => {
    expect(props.weekTitle).toBe("Week ending Sun 7 Jun");
    expect(props.detail4).toBe("Mon 1 Jun to Sun 7 Jun");
  });

  it("with nothing waiting says none and no hours, never a blank", () => {
    const empty = timeProps(waiting([]));
    expect(empty).toMatchObject({
      toApprove: "0",
      detail: "0 people waiting",
      hoursWorked: "0 h",
      overtime: "0 h",
      detail3: "None",
      workRows: [],
      workRows2: [],
      workRows3: [],
    });
  });

  it("one person waiting is a person, not people", () => {
    expect(timeProps(waiting([item(SAM, "2026-06-01", 60, 60)])).detail).toBe("1 person waiting");
  });
});
