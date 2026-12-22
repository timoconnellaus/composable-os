// Team home's figures (stage 96 step 4), as whoever runs the team reads them: who is working today,
// the timesheets and the time off waiting, last week's rostered hours, and the three lists under
// them. homeProps works them out from the host's answers alone; these check the sums a business
// acts on (one row a person, an uncovered shift is nobody working, hours added across the week).
import { describe, expect, it } from "vitest";
import { homeProps } from "../blocks/rostering-home/home.tsx";

type Input = Parameters<typeof homeProps>[0];
type Week = NonNullable<Input["week"]>;
type Waiting = NonNullable<Input["waiting"]>;
type Pending = NonNullable<Input["pending"]>;
type Away = NonNullable<Input["away"]>;

const ZONE = "Australia/Sydney";
const TODAY = "2026-06-02";

const shift = (over: Partial<Week["shifts"][number]> = {}): Week["shifts"][number] => ({
  object: "rostering.shift",
  id: "shf_1",
  title: "Close-down clean",
  kind: { object: "rostering.duty", id: "duty_1", name: "Cleaning" },
  // 6:00 pm to 7:00 pm on Tuesday 2 June in Sydney.
  startsAt: "2026-06-02T08:00:00.000Z",
  endsAt: "2026-06-02T09:00:00.000Z",
  zone: ZONE,
  place: "Main floor",
  uncovered: false,
  noAccount: false,
  account: "usr_sam",
  name: "Sam",
  mine: false,
  offer: null,
  warnings: null,
  checklist: null,
  ...over,
});

const week = (shifts: Week["shifts"], monday = "2026-06-01"): Week => ({
  shifts,
  zone: ZONE,
  days: Array.from({ length: 7 }, (_, i) => ({
    date: `2026-06-0${Number(monday.slice(-1)) + i}`,
    hours: 24,
  })),
  truncated: false,
});

const waitingItem = (over: Record<string, unknown> = {}) =>
  ({
    account: "usr_sam",
    name: "Sam",
    matches: true,
    shift: null,
    entry: { id: "ste_1", localDate: "2026-06-01", minutes: 60 },
    ...over,
  }) as unknown as Waiting["items"][number];

const waiting = (items: Waiting["items"]): Waiting => ({
  from: "2026-05-25",
  to: "2026-06-02",
  tolerance: 5,
  items,
});

const leave = (over: Record<string, unknown> = {}) =>
  ({
    id: "slr_1",
    account: "usr_ann",
    name: "Ann",
    type: { id: "slt_1", name: "Annual leave", unit: "days" },
    startDate: "2026-06-10",
    endDate: "2026-06-12",
    askedAt: "2026-06-01T03:00:00.000Z",
    shiftCount: 2,
    balanceAfter: 7.5,
    ...over,
  }) as unknown as Pending["items"][number];

const none = {
  today: TODAY,
  week: undefined,
  lastWeek: undefined,
  waiting: undefined,
  pending: undefined,
  away: undefined,
};

describe("Team home: who is working today", () => {
  it("counts each person once however many shifts they have, and says how many shifts", () => {
    const props = homeProps({
      ...none,
      week: week([
        shift({ id: "shf_1" }),
        shift({
          id: "shf_2",
          startsAt: "2026-06-02T09:00:00.000Z",
          endsAt: "2026-06-02T10:00:00.000Z",
        }),
        shift({
          id: "shf_3",
          account: "usr_ann",
          name: "Ann",
          startsAt: "2026-06-02T09:00:00.000Z",
          endsAt: "2026-06-02T10:00:00.000Z",
        }),
      ]),
    });
    expect(props.workingToday).toBe("2");
    expect(props.detail).toBe("3 shifts");
  });

  it("a shift with nobody on it is nobody working", () => {
    const props = homeProps({
      ...none,
      week: week([shift({ uncovered: true, account: null, name: null })]),
    });
    expect(props.workingToday).toBe("0");
    expect(props.detail).toBe("0 shifts");
  });

  it("leaves out the rest of the week's shifts", () => {
    const props = homeProps({
      ...none,
      week: week([
        shift({ id: "shf_1" }),
        // 6:00 pm on Thursday 4 June in Sydney.
        shift({
          id: "shf_2",
          account: "usr_ann",
          name: "Ann",
          startsAt: "2026-06-04T08:00:00.000Z",
          endsAt: "2026-06-04T09:00:00.000Z",
        }),
      ]),
    });
    expect(props.workingToday).toBe("1");
    expect(props.detail).toBe("1 shift");
  });

  it("a visiting coach with no account still counts as someone working", () => {
    const props = homeProps({
      ...none,
      week: week([shift({ account: null, name: "Visiting coach", noAccount: true })]),
    });
    expect(props.workingToday).toBe("1");
  });
});

describe("Team home: last week's hours", () => {
  it("adds up every rostered shift's length, and counts the shifts", () => {
    const props = homeProps({
      ...none,
      lastWeek: week([
        shift({
          id: "a",
          startsAt: "2026-05-26T08:00:00.000Z",
          endsAt: "2026-05-26T09:30:00.000Z",
        }),
        shift({
          id: "b",
          startsAt: "2026-05-27T08:00:00.000Z",
          endsAt: "2026-05-27T10:00:00.000Z",
        }),
      ]),
    });
    // An hour and a half and two hours.
    expect(props.hoursLastWeek).toBe("3 h 30 min");
    expect(props.detail3).toBe("2 shifts rostered");
  });

  it("says no hours rather than nothing when the week was empty", () => {
    const props = homeProps({ ...none, lastWeek: week([]) });
    expect(props.hoursLastWeek).toBe("0 h");
    expect(props.detail3).toBe("0 shifts rostered");
  });
});

describe("Team home: timesheets to approve", () => {
  it("is one row a person, their entries and minutes added up, with how many differ", () => {
    const props = homeProps({
      ...none,
      waiting: waiting([
        waitingItem({ entry: { id: "ste_1", localDate: "2026-05-30", minutes: 60 } }),
        waitingItem({
          matches: false,
          entry: { id: "ste_2", localDate: "2026-06-01", minutes: 95 },
        }),
        waitingItem({
          account: "usr_ann",
          name: "Ann",
          entry: { id: "ste_3", localDate: "2026-05-29", minutes: 30 },
        }),
      ]),
    });
    expect(props.timeToApprove).toBe("2");
    expect(props.count2).toBe(2);
    expect(props.workRows2).toEqual([
      {
        id: "usr_sam",
        title: "Sam",
        line: "2 entries",
        fact1: "2 h 35 min",
        fact2: "1 differ",
        fact3: "Last Mon 1 Jun",
        divider: false,
      },
      {
        id: "usr_ann",
        title: "Ann",
        line: "1 entry",
        fact1: "30 min",
        fact2: "As rostered",
        fact3: "Last Fri 29 May",
        divider: true,
      },
    ]);
    expect(props.detail2).toBe("Mon 25 May to Tue 2 Jun");
  });

  it("is nobody when nothing waits", () => {
    const props = homeProps({ ...none, waiting: waiting([]) });
    expect(props.timeToApprove).toBe("0");
    expect(props.workRows2).toEqual([]);
  });
});

describe("Team home: time off to answer", () => {
  it("says what was asked, when, the shifts it covers and the balance left after it", () => {
    const props = homeProps({
      ...none,
      pending: {
        items: [
          leave(),
          leave({
            id: "slr_2",
            name: "Sam",
            type: { id: "slt_2", name: "Sick leave", unit: "hours" },
            startDate: "2026-06-05",
            endDate: "2026-06-05",
            shiftCount: 0,
            balanceAfter: null,
          }),
        ],
      },
    });
    expect(props.timeOffToAnswer).toBe("2");
    expect(props.count).toBe(2);
    expect(props.workRows).toEqual([
      {
        id: "slr_1",
        title: "Ann",
        line: "Annual leave, Wed 10 Jun to Fri 12 Jun",
        fact1: "Asked Mon 1 Jun",
        fact2: "2 shifts then",
        fact3: "7.5 left after it",
      },
      {
        id: "slr_2",
        title: "Sam",
        line: "Sick leave, Fri 5 Jun",
        fact1: "Asked Mon 1 Jun",
        fact2: "No shifts then",
        fact3: "",
      },
    ]);
    expect(props.detail4).toBe("Asked Mon 1 Jun");
  });

  it("a balance of nothing left is still said", () => {
    const props = homeProps({ ...none, pending: { items: [leave({ balanceAfter: 0 })] } });
    expect(props.workRows?.[0]?.fact3).toBe("0 left after it");
  });

  it("says nothing waits when nothing does", () => {
    const props = homeProps({ ...none, pending: { items: [] } });
    expect(props.timeOffToAnswer).toBe("0");
    expect(props.detail4).toBe("Nothing waiting");
  });
});

describe("Team home: who is away this week", () => {
  it("lists each time off with its kind and its note", () => {
    const away: Away = {
      items: [
        {
          id: "saw_1",
          account: "usr_sam",
          name: "Sam",
          kind: "leave",
          note: "Holiday",
          startsAt: "2026-06-03T14:00:00.000Z",
          endsAt: "2026-06-05T14:00:00.000Z",
          weekdays: [],
          startTime: null,
          endTime: null,
          fromDate: null,
          untilDate: null,
          zone: ZONE,
        },
      ],
    } as unknown as Away;
    const props = homeProps({ ...none, away });
    expect(props.count3).toBe(1);
    expect(props.workRows3?.[0]).toMatchObject({
      id: "saw_1",
      title: "Sam",
      fact1: "Leave",
      fact2: "Holiday",
    });
    // In the business's zone: midnight Thursday to midnight Saturday in Sydney.
    expect(props.workRows3?.[0]?.line).toContain("Thu 4 Jun");
    expect(props.workRows3?.[0]?.line).toContain("Sat 6 Jun");
  });
});

describe("Team home before the host has answered", () => {
  it("shows noughts, never a blank or a made-up figure", () => {
    const props = homeProps(none);
    expect(props).toMatchObject({
      workingToday: "0",
      timeToApprove: "0",
      hoursLastWeek: "0 h",
      timeOffToAnswer: "0",
      count: 0,
      count2: 0,
      count3: 0,
    });
  });
});
