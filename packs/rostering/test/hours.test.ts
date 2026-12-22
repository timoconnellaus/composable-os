// Usual hours (stage 104 step 8, ADR 1389) against the SDK's test host: a person's usual hours are
// their weekly hours in the host, changed from a date; a week reads what each person is down for
// and marks the days that differ; an exception is that day's own hours and can be taken back. The
// host's hours operations are stood in for here; the real ones, and that hours leave a person
// free to be booked, are tested against the real host (apps/runner/test/rostering-hours.test.ts).
import { createTestHost, type TestHost } from "@composable-os/sdk/testing";
import { beforeEach, describe, expect, it } from "vitest";
import { hoursProblem, instantAt, localOf, paidMinutesAWeek, timeOf, weekdayOf } from "../hours.ts";
import rostering from "../index.ts";

const SAM = { kind: "staff", userId: "usr_sam", name: "Sam" } as const;
const LIAM = "usr_liam";
const PAT = "usr_pat";
const ZONE = "Australia/Sydney";
const DAY_OFF = "rostering.dayoff";
const NAMES: Record<string, string> = { [LIAM]: "Liam", [PAT]: "Pat" };

/** The host's hours entries, as `staffing.hours.list` answers them. */
interface Entry {
  id: string;
  account: string;
  name: string;
  kind: "weekly" | "extra" | "day";
  weekdays: string[];
  startTime: string | null;
  endTime: string | null;
  fromDate: string | null;
  untilDate: string | null;
  startsAt: string | null;
  endsAt: string | null;
  zone: string;
  onlyFor: { object: string; id: string }[];
  breakMinutes: number;
}
let entries: Entry[];
let host: TestHost;
const rows = (object: string) => [...(host.records.get(object)?.values() ?? [])];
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
type SetInput = Partial<Entry> & { id?: string; account?: string; kind: Entry["kind"] };

beforeEach(() => {
  entries = [];
  let next = 0;
  host = createTestHost(rostering, {
    operations: {
      "staffing.me": () => ({ zone: ZONE, today: "2026-06-01" }),
      // The host's rules that matter here: one entry of its own a day, local times in the zone.
      "staffing.hours.set": (input: unknown) => {
        const given = input as SetInput;
        const zone = given.zone ?? ZONE;
        const instant = (local: string | null | undefined) =>
          local ? instantAt(local.slice(0, 10), local.slice(11, 16), zone) : null;
        const startsAt = given.kind === "weekly" ? null : instant(given.startsAt);
        const date = given.kind === "day" && startsAt ? localOf(startsAt, zone).date : null;
        const held =
          entries.find((e) => e.id === given.id) ??
          entries.find(
            (e) => e.kind === "day" && e.account === given.account && e.fromDate === date,
          );
        const account = held?.account ?? given.account ?? SAM.userId;
        const item: Entry = {
          id: held?.id ?? `hrs_${++next}`,
          account,
          name: NAMES[account] ?? "",
          kind: given.kind,
          weekdays: given.kind === "weekly" ? (given.weekdays ?? []) : [],
          startTime: given.kind === "weekly" ? `${given.startTime}:00` : null,
          endTime: given.kind === "weekly" ? `${given.endTime}:00` : null,
          fromDate: given.kind === "weekly" ? (given.fromDate ?? "2026-06-01") : date,
          untilDate: given.kind === "weekly" ? (given.untilDate ?? null) : null,
          startsAt,
          endsAt: given.kind === "weekly" ? null : instant(given.endsAt),
          zone,
          onlyFor: [],
          breakMinutes: given.breakMinutes ?? 0,
        };
        entries = held ? entries.map((e) => (e.id === held.id ? item : e)) : [...entries, item];
        return { id: item.id, item };
      },
      "staffing.hours.clear": (input: unknown) => {
        const { id } = input as { id: string };
        entries = entries.filter((e) => e.id !== id);
        return { id };
      },
      "staffing.hours.list": (input: unknown) => {
        const { account, from, to } = input as { account?: string; from: string; to?: string };
        return {
          items: entries.filter(
            (e) =>
              (!account || e.account === account) &&
              (e.kind === "weekly"
                ? (e.untilDate === null || e.untilDate >= from) && (!to || (e.fromDate ?? "") <= to)
                : (e.endsAt ?? "") >= from && (!to || (e.startsAt ?? "") <= `${to}T23:59:59Z`)),
          ),
        };
      },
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
  it("turn a local time into its instant, across a clock change", () => {
    expect(instantAt("2026-06-04", "07:00", ZONE)).toBe("2026-06-03T21:00:00.000Z");
    // Sydney's clocks go forward on 4 October 2026: 7 am is ten hours ahead before, eleven after.
    expect(instantAt("2026-10-03", "07:00", ZONE)).toBe("2026-10-02T21:00:00.000Z");
    expect(instantAt("2026-10-05", "07:00", ZONE)).toBe("2026-10-04T20:00:00.000Z");
    expect(timeOf(7 * 60 + 510)).toBe("15:30");
    expect(timeOf(22 * 60 + 480)).toBe("06:00");
  });
});

describe("a person's usual hours", () => {
  it("are their weekly hours in the host, with the days not worked", async () => {
    const usual = await run<Usual>("setUsualHours", {
      account: LIAM,
      lines: [MON_TO_WED, { days: ["fri"], starts: "07:00", length: 240 }],
      daysOff: [{ weekday: "thu", reason: "tafe" }],
    });
    expect(entries).toMatchObject([
      {
        account: LIAM,
        kind: "weekly",
        weekdays: ["mon", "tue", "wed"],
        startTime: "07:00:00",
        endTime: "15:30:00",
        breakMinutes: 30,
        fromDate: "2026-06-01",
        untilDate: null,
      },
      { account: LIAM, weekdays: ["fri"], startTime: "07:00:00", endTime: "11:00:00" },
    ]);
    expect(rows(DAY_OFF)).toMatchObject([{ staff: LIAM, weekday: "thu", reason: "tafe" }]);
    expect(usual.paidMinutes).toBe(3 * 480 + 240);
    expect(usual.lines).toMatchObject([{ starts: "07:00", length: 510, breakMinutes: 30 }, {}]);
    expect(usual.daysOff).toEqual([{ weekday: "thu", reason: "tafe" }]);
    expect((await run<Usual>("usualHours", { account: PAT })).lines).toEqual([]);
  });

  it("change from a date: the old hours end the day before, what stays is left alone", async () => {
    await run("setUsualHours", {
      account: LIAM,
      lines: [MON_TO_WED, { days: ["fri"], starts: "07:00", length: 240 }],
      daysOff: [{ weekday: "thu", reason: "tafe" }],
    });
    const [kept, friday] = entries;
    const usual = await run<Usual>("setUsualHours", {
      account: LIAM,
      lines: [MON_TO_WED, { days: ["thu", "fri"], starts: "07:00", length: 510, breakMinutes: 30 }],
      daysOff: [],
      from: "2026-06-15",
    });
    expect(entries).toHaveLength(3);
    expect(entries.find((e) => e.id === kept?.id)).toMatchObject({
      fromDate: "2026-06-01",
      untilDate: null,
    });
    expect(entries.find((e) => e.id === friday?.id)).toMatchObject({
      weekdays: ["fri"],
      startTime: "07:00:00",
      endTime: "11:00:00",
      fromDate: "2026-06-01",
      untilDate: "2026-06-14",
    });
    expect(entries.at(-1)).toMatchObject({ weekdays: ["thu", "fri"], fromDate: "2026-06-15" });
    expect(rows(DAY_OFF)).toEqual([]);
    expect(usual.lines.map((line) => line.days)).toEqual([
      ["mon", "tue", "wed"],
      ["thu", "fri"],
    ]);
    // Until then the old hours still apply, and the new ones wait.
    const today = await run<Usual>("usualHours", { account: LIAM });
    expect(today.lines.map((line) => line.days)).toEqual([["mon", "tue", "wed"], ["fri"]]);
    expect(today.later).toMatchObject([{ firstDate: "2026-06-15" }]);
    // Hours that had not started yet are removed whole when they change again.
    await run("setUsualHours", { account: LIAM, lines: [MON_TO_WED], from: "2026-06-08" });
    expect(entries.map((e) => [e.weekdays.join(), e.untilDate])).toEqual([
      ["mon,tue,wed", null],
      ["fri", "2026-06-07"],
    ]);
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
    expect(entries).toEqual([]);
  });
});

describe("the week and its exceptions", () => {
  /** Liam: Monday to Wednesday 7 am to 3:30 pm, Thursday at TAFE. */
  const liam = () =>
    run("setUsualHours", {
      account: LIAM,
      lines: [MON_TO_WED],
      daysOff: [{ weekday: "thu", reason: "tafe" }],
    });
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
        hours: { startsAt: string; endsAt: string; paidMinutes: number; asUsual: boolean }[];
      }[];
    }[];
  }
  type Made = { account: string; date: string; was: unknown };

  it("reads each day against the usual hours", async () => {
    await liam();
    const week = await run<Week>("hoursWeek", { from: "2026-06-01" });
    expect(week.people).toHaveLength(1);
    const [person] = week.people;
    expect(person).toMatchObject({
      account: LIAM,
      name: "Liam",
      usualMinutes: 1440,
      weekMinutes: 1440,
    });
    expect(person?.days[0]).toMatchObject({
      date: "2026-06-01",
      usual: { starts: "07:00" },
      // Monday 1 June, 7 am to 3:30 pm in Sydney.
      hours: [
        {
          startsAt: "2026-05-31T21:00:00.000Z",
          endsAt: "2026-06-01T05:30:00.000Z",
          paidMinutes: 480,
          asUsual: true,
        },
      ],
    });
    expect(person?.days[3]).toMatchObject({
      date: "2026-06-04",
      usual: null,
      off: "tafe",
      hours: [],
    });
  });

  it("an early finish is that day's own hours, changed again and taken back", async () => {
    await liam();
    const monday = { account: LIAM, date: "2026-06-01", startsAt: "2026-05-31T21:00:00.000Z" };
    const made = await run<Made>("addException", {
      ...monday,
      endsAt: "2026-06-01T02:00:00.000Z",
      breakMinutes: 0,
    });
    expect(made).toEqual({ account: LIAM, date: "2026-06-01", was: null });
    const week = await run<Week>("hoursWeek", { from: "2026-06-01" });
    expect(week.people[0]?.days[0]?.hours).toMatchObject([{ paidMinutes: 300, asUsual: false }]);
    expect(week.people[0]).toMatchObject({ usualMinutes: 1440, weekMinutes: 1260 });
    // Changed again: still one entry for the day, and undo puts the first change back.
    const again = await run<Made>("addException", {
      ...monday,
      endsAt: "2026-06-01T03:00:00.000Z",
    });
    expect(again.was).toMatchObject({ endsAt: "2026-06-01T02:00:00.000Z", breakMinutes: 0 });
    expect(entries.filter((e) => e.kind === "day")).toHaveLength(1);
    expect(await run("undoException", again)).toEqual({ removed: false });
    expect(entries.find((e) => e.kind === "day")).toMatchObject({
      endsAt: "2026-06-01T02:00:00.000Z",
    });
    // Taken back whole: Monday is as usual again.
    expect(await run("undoException", made)).toEqual({ removed: true });
    const after = await run<Week>("hoursWeek", { from: "2026-06-01" });
    expect(after.people[0]?.days[0]?.hours).toMatchObject([{ paidMinutes: 480, asUsual: true }]);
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
    expect(entries).toHaveLength(1);
    const made = await run<Made>("addException", { ...thursday, anyway: true });
    expect(made.was).toBeNull();
    const week = await run<Week>("hoursWeek", { from: "2026-06-01" });
    expect(week.people[0]).toMatchObject({ weekMinutes: 1920 });
    expect(week.people[0]?.days[3]).toMatchObject({
      off: "tafe",
      hours: [{ paidMinutes: 480, asUsual: false }],
    });
    // His usual hours keep the TAFE day.
    expect(rows(DAY_OFF)).toHaveLength(1);
    expect(await run("undoException", made)).toMatchObject({ removed: true });
    expect(entries).toHaveLength(1);
  });

  it("refuses hours on a day that has passed, and taking back a day with no hours of its own", async () => {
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
    expect(
      await refusal(run("undoException", { account: LIAM, date: "2026-06-02", was: null })),
    ).toMatchObject({ rule: "not_hours" });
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
