// Usual hours (stage 104 step 8, ADR 1389) against the SDK's test host: a person's usual hours are
// weekly series of the hours duty, changed from a date; a week reads what each person is down
// for and marks the days that differ; an exception changes one day and can be taken back. That
// the host makes the shifts and refuses two at once is tested against the real host
// (apps/runner/test/rostering-hours.test.ts).
import { createTestHost, type TestHost } from "@composable-os/sdk/testing";
import { beforeEach, describe, expect, it } from "vitest";
import { hoursProblem, localOf, paidMinutesAWeek, weekdayOf } from "../hours.ts";
import rostering from "../index.ts";

const SAM = { kind: "staff", userId: "usr_sam", name: "Sam" } as const;
const LIAM = "usr_liam";
const PAT = "usr_pat";
const ZONE = "Australia/Sydney";
const DUTY = "rostering.duty";
const SERIES = "rostering.dutyseries";
const SHIFT = "rostering.shift";
const DAY_OFF = "rostering.dayoff";

let host: TestHost;
const rows = (object: string) => [...(host.records.get(object)?.values() ?? [])];
/** Puts a record in the host as if it were already there. */
function put(object: string, row: { id: string } & Record<string, unknown>) {
  const of = host.records.get(object) ?? new Map();
  host.records.set(object, of);
  of.set(row.id, row);
}
const run = <T>(tool: string, input: unknown) =>
  host.runTool<T>(tool, input as never, { caller: SAM });
const refusal = async (call: Promise<unknown>) =>
  call.then(
    () => null,
    (error: { details?: Record<string, unknown> }) => error.details ?? {},
  );

interface Usual {
  lines: { id: string; days: string[]; starts: string; length: number; breakMinutes: number }[];
  later: { firstDate: string }[];
  daysOff: { weekday: string; reason: string }[];
  paidMinutes: number;
}

beforeEach(() => {
  host = createTestHost(rostering, {
    operations: {
      "staffing.me": () => ({ zone: ZONE, today: "2026-06-01" }),
      "staffing.people": () => ({
        people: [
          { account: LIAM, name: "Liam" },
          { account: PAT, name: "Pat" },
        ],
        kinds: [],
        truncated: false,
      }),
    },
  });
});

const MON_TO_WED = { days: ["mon", "tue", "wed"], starts: "07:00", length: 510, breakMinutes: 30 };

describe("the sums", () => {
  it("say what is wrong with a set of hours", () => {
    const line = { days: ["mon" as const], starts: "07:00", length: 480, breakMinutes: 30 };
    expect(hoursProblem([line], [])).toBeNull();
    expect(hoursProblem([line, { ...line, starts: "12:00" }], [])).toBe(
      "Monday has two sets of hours at the same time",
    );
    expect(hoursProblem([line], [{ weekday: "mon", reason: "tafe" }])).toBe(
      "Monday is worked and not worked",
    );
    expect(hoursProblem([{ ...line, breakMinutes: 480 }], [])).toBe(
      "The break is longer than the day",
    );
    expect(paidMinutesAWeek([{ ...line, days: ["mon", "tue"] }])).toBe(900);
  });

  it("read a local day and time in the organisation's zone", () => {
    expect(weekdayOf("2026-06-04")).toBe("thu");
    expect(localOf("2026-06-03T21:00:00.000Z", ZONE)).toEqual({
      date: "2026-06-04",
      time: "07:00",
    });
  });
});

describe("a person's usual hours", () => {
  it("are weekly series of the hours duty, made on first use, with the days not worked", async () => {
    const usual = await run<Usual>("setUsualHours", {
      account: LIAM,
      lines: [MON_TO_WED, { days: ["fri"], starts: "07:00", length: 240 }],
      daysOff: [{ weekday: "thu", reason: "tafe" }],
    });
    expect(rows(DUTY)).toMatchObject([{ name: "Work", usualHours: true }]);
    expect(rows(SERIES)).toMatchObject([
      {
        staff: LIAM,
        weekdays: ["mon", "tue", "wed"],
        time: "07:00",
        length: 510,
        breakMinutes: 30,
        firstDate: "2026-06-01",
      },
      { staff: LIAM, weekdays: ["fri"], time: "07:00", length: 240, breakMinutes: 0 },
    ]);
    expect(rows(DAY_OFF)).toMatchObject([{ staff: LIAM, weekday: "thu", reason: "tafe" }]);
    expect(usual.paidMinutes).toBe(3 * 480 + 240);
    expect(usual.daysOff).toEqual([{ weekday: "thu", reason: "tafe" }]);
    expect((await run<Usual>("usualHours", { account: PAT })).lines).toEqual([]);
  });

  it("change from a date: the old hours end the day before, what stays is left alone", async () => {
    await run("setUsualHours", {
      account: LIAM,
      lines: [MON_TO_WED, { days: ["fri"], starts: "07:00", length: 240 }],
      daysOff: [{ weekday: "thu", reason: "tafe" }],
    });
    const [kept, friday] = rows(SERIES);
    const usual = await run<Usual>("setUsualHours", {
      account: LIAM,
      lines: [MON_TO_WED, { days: ["thu", "fri"], starts: "07:00", length: 510, breakMinutes: 30 }],
      daysOff: [],
      from: "2026-06-15",
    });
    const series = rows(SERIES);
    expect(series).toHaveLength(3);
    expect(series.find((s) => s.id === kept?.id)).toMatchObject({ firstDate: "2026-06-01" });
    expect(series.find((s) => s.id === kept?.id)?.lastDate ?? null).toBeNull();
    expect(series.find((s) => s.id === friday?.id)).toMatchObject({ lastDate: "2026-06-14" });
    expect(series.at(-1)).toMatchObject({ weekdays: ["thu", "fri"], firstDate: "2026-06-15" });
    expect(rows(DAY_OFF)).toEqual([]);
    expect(usual.lines.map((line) => line.days)).toEqual([
      ["mon", "tue", "wed"],
      ["thu", "fri"],
    ]);
    // Until then the old hours still apply, and the new ones wait.
    const today = await run<Usual>("usualHours", { account: LIAM });
    expect(today.lines.map((line) => line.days)).toEqual([["mon", "tue", "wed"], ["fri"]]);
    expect(today.later).toMatchObject([{ firstDate: "2026-06-15" }]);
  });

  it("are refused when they cannot be kept, and never change the past", async () => {
    expect(
      await refusal(
        run("setUsualHours", {
          account: LIAM,
          lines: [MON_TO_WED],
          daysOff: [{ weekday: "mon", reason: "rdo" }],
        }),
      ),
    ).toMatchObject({ rule: "hours_problem" });
    expect(
      await refusal(
        run("setUsualHours", { account: LIAM, lines: [MON_TO_WED], from: "2026-05-01" }),
      ),
    ).toMatchObject({ rule: "hours_in_the_past" });
    expect(rows(SERIES)).toEqual([]);
  });
});

describe("the week and its exceptions", () => {
  /** Liam: Monday to Wednesday 7 am to 3:30 pm, Thursday at TAFE. His Monday shift is made. */
  async function liam() {
    await run("setUsualHours", {
      account: LIAM,
      lines: [MON_TO_WED],
      daysOff: [{ weekday: "thu", reason: "tafe" }],
    });
    const duty = rows(DUTY)[0]?.id as string;
    const series = rows(SERIES)[0]?.id as string;
    put(SHIFT, {
      id: "shf_mon",
      duty,
      series,
      staff: LIAM,
      state: "scheduled",
      timezone: ZONE,
      // Monday 1 June, 7 am to 3:30 pm in Sydney.
      startsAt: "2026-05-31T21:00:00.000Z",
      endsAt: "2026-06-01T05:30:00.000Z",
      breakMinutes: 30,
    });
  }
  interface Week {
    people: {
      account: string;
      name: string | null;
      usualMinutes: number;
      weekMinutes: number;
      days: {
        date: string;
        usual: { starts: string } | null;
        off: string | null;
        shifts: { id: string; paidMinutes: number; asUsual: boolean }[];
      }[];
    }[];
  }

  it("reads each day against the usual hours", async () => {
    await liam();
    const week = await run<Week>("hoursWeek", { from: "2026-06-01" });
    expect(week.people).toHaveLength(1);
    const [person] = week.people;
    expect(person).toMatchObject({
      account: LIAM,
      name: "Liam",
      usualMinutes: 1440,
      weekMinutes: 480,
    });
    expect(person?.days[0]).toMatchObject({
      date: "2026-06-01",
      usual: { starts: "07:00" },
      shifts: [{ id: "shf_mon", paidMinutes: 480, asUsual: true }],
    });
    expect(person?.days[3]).toMatchObject({
      date: "2026-06-04",
      usual: null,
      off: "tafe",
      shifts: [],
    });
  });

  it("an early finish changes that day's shift, and is taken back", async () => {
    await liam();
    const made = await run<{ shiftId: string; was: unknown }>("addException", {
      account: LIAM,
      date: "2026-06-01",
      startsAt: "2026-05-31T21:00:00.000Z",
      endsAt: "2026-06-01T02:00:00.000Z",
      breakMinutes: 0,
    });
    expect(made).toMatchObject({ shiftId: "shf_mon", was: { endsAt: "2026-06-01T05:30:00.000Z" } });
    const week = await run<Week>("hoursWeek", { from: "2026-06-01" });
    expect(week.people[0]?.days[0]?.shifts).toMatchObject([{ paidMinutes: 300, asUsual: false }]);
    await run("undoException", made);
    expect(host.records.get(SHIFT)?.get("shf_mon")).toMatchObject({
      endsAt: "2026-06-01T05:30:00.000Z",
      breakMinutes: 30,
    });
  });

  it("a TAFE day is refused once with its reason, goes ahead when told to, and is taken back", async () => {
    await liam();
    const thursday = {
      account: LIAM,
      date: "2026-06-04",
      startsAt: "2026-06-03T21:00:00.000Z",
      endsAt: "2026-06-04T05:30:00.000Z",
      breakMinutes: 30,
    };
    expect(await refusal(run("addException", thursday))).toMatchObject({
      rule: "usually_off",
      weekday: "thu",
      reason: "tafe",
    });
    expect(rows(SHIFT)).toHaveLength(1);
    const made = await run<{ shiftId: string; was: unknown }>("addException", {
      ...thursday,
      anyway: true,
    });
    expect(made.was).toBeNull();
    const week = await run<Week>("hoursWeek", { from: "2026-06-01" });
    expect(week.people[0]).toMatchObject({ weekMinutes: 960 });
    expect(week.people[0]?.days[3]).toMatchObject({
      off: "tafe",
      shifts: [{ paidMinutes: 480, asUsual: false }],
    });
    // His usual hours keep the TAFE day.
    expect(rows(DAY_OFF)).toHaveLength(1);
    expect(await run("undoException", made)).toMatchObject({ removed: true });
    expect(rows(SHIFT)).toHaveLength(1);
  });

  it("refuses hours on a day that has passed, and a shift that is nobody's hours", async () => {
    await liam();
    expect(
      await refusal(
        run("addException", {
          account: LIAM,
          date: "2026-05-28",
          startsAt: "2026-05-27T21:00:00.000Z",
          endsAt: "2026-05-28T05:30:00.000Z",
        }),
      ),
    ).toMatchObject({ rule: "hours_in_the_past" });
    put(DUTY, { id: "duty_clean", name: "Cleaning", usualHours: false });
    put(SHIFT, { id: "shf_clean", duty: "duty_clean", staff: PAT });
    expect(await refusal(run("undoException", { shiftId: "shf_clean", was: null }))).toMatchObject({
      rule: "not_hours",
    });
  });
});

describe("the words the Hours screens say", () => {
  it("name days as a person does", async () => {
    const { daysWords } = await import("../client/hours.ts");
    expect(daysWords(["mon", "tue", "wed", "thu"])).toBe("Mon to Thu");
    expect(daysWords(["mon", "tue", "wed", "fri"])).toBe("Mon to Wed and Fri");
    expect(daysWords(["sat", "sun"])).toBe("Sat and Sun");
    expect(daysWords(["mon", "wed", "fri"])).toBe("Mon, Wed and Fri");
    expect(daysWords(["mon", "tue", "wed", "thu"], true)).toBe("Monday to Thursday");
  });

  it("say a usual week, a day not worked and the warning on one", async () => {
    const words = await import("../client/hours.ts");
    const line = {
      days: ["mon", "tue", "wed", "fri"] as const,
      starts: "07:00",
      length: 510,
      breakMinutes: 30,
    };
    expect(
      words.usualWords([{ ...line, days: [...line.days] }], [{ weekday: "thu", reason: "tafe" }]),
    ).toBe("usually Mon to Wed and Fri, 7:00 am to 3:30 pm, TAFE on Thu");
    expect(words.usualWords([])).toBe("no usual hours");
    expect(words.notWorkedWords("tafe")).toBe("At TAFE");
    expect(words.notWorkedWords(null)).toBe("Not working");
    expect(words.usuallyOffWords("Liam", "thu", "tafe")).toBe(
      "Liam is usually at TAFE on Thursdays. Going ahead changes this Thursday only.",
    );
    expect(words.hoursWords(1920)).toBe("32 h");
    expect(words.finishOf("07:30", 510)).toBe("16:00");
    expect(words.lengthBetween("07:30", "16:00")).toBe(510);
    expect(words.lengthBetween("22:00", "06:00")).toBe(480);
  });
});
