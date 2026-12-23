// The Jobs pack's headless entry (stage 96 step 3): the schedule's plain functions arrange only what
// the host gave (a visit's fields, the roster's shifts by person and day in the roster's zone), and
// its hooks are only those the client holds.
import { describe, expect, it } from "vitest";
import {
  ASSIGNMENT_OBJECT,
  bookingWindows,
  createJobsHooks,
  JOBS_HOOKS_CALL,
  myDayOf,
  runsOfDay,
  type ScheduleShift,
  VISIT_OBJECT,
  visitAt,
  visitIsDone,
  visitLengths,
  visitOf,
  visitsBetween,
  visitTypeOf,
  weekByPerson,
  weekDates,
} from "../client/index.ts";

const ZONE = "Australia/Sydney";

const shift = (over: Partial<ScheduleShift> = {}): ScheduleShift => ({
  id: "plc_1",
  title: "Replace kitchen mixer",
  // 7 am on Monday 7 December 2026 in Sydney (UTC+11).
  startsAt: "2026-12-06T20:00:00.000Z",
  endsAt: "2026-12-06T22:00:00.000Z",
  place: "Leichhardt",
  account: "usr_sam",
  name: "Sam Okafor",
  uncovered: false,
  ...over,
});

describe("the schedule's plain functions", () => {
  it("reads the crew's day: today's visits in order, the one they are on next, and how many are done", () => {
    const v = (id: string, starts: string, state: string) => ({ id, starts, ends: null, state });
    const day = myDayOf(
      [
        v("vis_3", "2026-12-10T03:00:00.000Z", "booked"),
        v("vis_1", "2026-12-09T21:00:00.000Z", "done"),
        v("vis_2", "2026-12-09T23:00:00.000Z", "on_the_way"),
        // Tomorrow in Sydney.
        v("vis_4", "2026-12-10T21:00:00.000Z", "booked"),
      ],
      "2026-12-10",
      ZONE,
    );
    expect(day.visits.map((x) => x.id)).toEqual(["vis_1", "vis_2", "vis_3"]);
    expect(day.current?.id).toBe("vis_2");
    expect(day.done).toBe(1);
    expect(myDayOf([], "2026-12-10", ZONE)).toEqual({ visits: [], current: null, done: 0 });
  });

  it("reads a visit type, its usual length when it has one", () => {
    expect(visitTypeOf({ id: "vt_1", values: { name: "Plumbing", defaultMinutes: 240 } })).toEqual({
      id: "vt_1",
      name: "Plumbing",
      minutes: 240,
      pricing: null,
    });
    expect(visitTypeOf({ id: "vt_2", values: { name: "Quote" } }).minutes).toBeNull();
    // The way it is priced, where Jobs settings gave it one.
    expect(visitTypeOf({ id: "vt_3", values: { name: "Service", pricing: "fixed" } }).pricing).toBe(
      "fixed",
    );
  });

  it("offers two-hour windows on a date in the zone, and the lengths with the type's own", () => {
    const windows = bookingWindows("2026-12-10", ZONE);
    expect(windows).toHaveLength(5);
    // 7 am on Thursday 10 December 2026 in Sydney (UTC+11).
    expect(windows[0]).toEqual({
      key: "2026-12-10T07",
      startsAt: "2026-12-09T20:00:00.000Z",
      endsAt: "2026-12-09T22:00:00.000Z",
    });
    expect(visitLengths(75)).toEqual([30, 45, 60, 75, 90, 120, 180, 240]);
  });

  it("finds the visit a day's crew places are on by its times", () => {
    const visit = (id: string, starts: string, title: string) =>
      visitOf({ id, values: { title, starts, ends: "2026-12-09T22:00:00.000Z" } });
    const visits = [
      visit("vis_1", "2026-12-09T20:00:00.000Z", "Blocked sink"),
      visit("vis_2", "2026-12-09T20:00:00.000Z", "Leaking tap"),
    ];
    const at = { startsAt: "2026-12-09T20:00:00Z", endsAt: "2026-12-09T22:00:00Z" };
    expect(visitAt({ ...at, title: "Leaking tap" }, visits)?.id).toBe("vis_2");
    expect(visitAt({ ...at, title: "Other" }, visits)?.id).toBe("vis_1");
    expect(visitAt({ ...at, startsAt: "2026-12-09T21:00:00Z" }, visits)).toBeNull();
  });

  it("draws a visit done when the crew marked it, and goes by the clock only with no record", () => {
    const ended = "2026-12-09T22:00:00Z";
    const now = "2026-12-10T00:00:00Z";
    expect(visitIsDone({ state: "done" }, "2026-12-11T00:00:00Z", now)).toBe(true);
    // Late and not marked: still to do.
    expect(visitIsDone({ state: "booked" }, ended, now)).toBe(false);
    expect(visitIsDone({ state: "on_site" }, ended, now)).toBe(false);
    expect(visitIsDone(null, ended, now)).toBe(true);
    expect(visitIsDone(null, ended, "2026-12-09T21:00:00Z")).toBe(false);
    expect(visitIsDone(null, ended, null)).toBe(false);
  });

  it("makes a day's runs: one visit for its crew's places, one run a person, a shared visit in each", () => {
    const at = (over: Partial<ScheduleShift>) => ({
      ...shift(over),
      object: ASSIGNMENT_OBJECT,
      kind: { name: "Plumber" },
    });
    const later = { startsAt: "2026-12-07T01:00:00.000Z", endsAt: "2026-12-07T02:00:00.000Z" };
    const runs = runsOfDay(
      {
        zone: ZONE,
        shifts: [
          at({ id: "p1" }),
          at({ id: "p2", account: "usr_liam", name: "Liam Kelly", place: "Ashfield" }),
          at({ id: "p3", account: "usr_dale", name: "Dale Nguyen", place: "Ashfield" }),
          at({ id: "p4", ...later }),
          // Another day, a class, and a place nobody is on are not the day's.
          at({ id: "p5", startsAt: "2026-12-07T20:00:00.000Z" }),
          { ...at({ id: "p6" }), object: "bookings.class" },
          at({ id: "p7", uncovered: true, account: null }),
        ],
      },
      "2026-12-07",
    );
    expect(runs.map((r) => r.crew.map((c) => c.name))).toEqual([
      ["Sam Okafor"],
      ["Dale Nguyen"],
      ["Liam Kelly"],
    ]);
    // Dale and Liam's visit is one visit, in each of their days.
    expect(runs[1]?.visits[0]).toBe(runs[2]?.visits[0]);
    expect(runs[1]?.visits[0]?.crew.map((c) => c.name)).toEqual(["Dale Nguyen", "Liam Kelly"]);
    // Each of them with their crew place, to take them off it (removeCrew).
    expect(runs[1]?.visits[0]?.crew.map((c) => c.placeId)).toEqual(["p3", "p2"]);
    expect(runs[0]?.crew).toEqual([{ account: "usr_sam", name: "Sam Okafor" }]);
    expect(runs[0]?.visits.map((v) => v.startsAt)).toEqual([
      "2026-12-06T20:00:00.000Z",
      later.startsAt,
    ]);
    expect(runs[1]?.visits[0]?.kind).toBe("Plumber");
  });

  it("reads a visit record's fields, a relation by its id", () => {
    expect(
      visitOf({
        id: "vis_1",
        values: {
          title: "Blocked kitchen sink",
          starts: "2026-12-08T21:00:00.000Z",
          ends: "2026-12-08T23:00:00.000Z",
          zone: ZONE,
          arrivalWindow: "",
          state: "booked",
          job: { id: "job_1", title: "Blocked kitchen sink" },
        },
      }),
    ).toEqual({
      id: "vis_1",
      title: "Blocked kitchen sink",
      starts: "2026-12-08T21:00:00.000Z",
      ends: "2026-12-08T23:00:00.000Z",
      zone: ZONE,
      arrivalWindow: null,
      state: "booked",
      job: "job_1",
      wholeDay: false,
      span: null,
    });
  });

  it("asks for the visits of local dates in the business's zone, the cancelled left out", () => {
    expect(visitsBetween("2026-12-07", "2026-12-12", ZONE)).toEqual({
      object: VISIT_OBJECT,
      filter: {
        and: [
          { field: "starts", op: "gte", value: "2026-12-06T13:00:00.000Z" },
          { field: "starts", op: "lt", value: "2026-12-11T13:00:00.000Z" },
          { field: "state", op: "neq", value: "cancelled" },
        ],
      },
      sort: { field: "starts", direction: "asc" },
      limit: 200,
    });
    expect(weekDates("2026-12-07")).toEqual([
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
    ]);
  });

  it("puts each person's shifts on their dates in the roster's zone, in time order", () => {
    const dates = weekDates("2026-12-07");
    const week = weekByPerson(
      {
        zone: ZONE,
        shifts: [
          // 10 am Monday, after the 7 am one it is listed before.
          shift({ id: "plc_2", startsAt: "2026-12-06T23:00:00.000Z" }),
          shift(),
          // 7 am Tuesday in Sydney is still Monday in UTC.
          shift({
            id: "plc_3",
            account: "usr_dale",
            name: "Dale Nguyen",
            startsAt: "2026-12-07T20:00:00.000Z",
          }),
          // Nobody on it, and a shift outside the week: neither is drawn.
          shift({ id: "plc_4", account: null, name: null, uncovered: true }),
          shift({ id: "plc_5", startsAt: "2026-12-13T20:00:00.000Z" }),
        ],
      },
      dates,
    );
    expect(week.map((p) => p.name)).toEqual(["Dale Nguyen", "Sam Okafor"]);
    expect(week[0]?.days.map((d) => d.shifts.map((s) => s.id))).toEqual([
      [],
      ["plc_3"],
      [],
      [],
      [],
    ]);
    expect(week[1]?.days[0]?.shifts.map((s) => s.id)).toEqual(["plc_1", "plc_2"]);
  });
});

describe("hooks", () => {
  function clientWith(names: readonly string[]) {
    return {
      operations: Object.fromEntries(names.map((n) => [n, { kind: "query", invalidates: [] }])),
      query: (name: string, input: unknown) => ({
        queryKey: [name, input],
        queryFn: async () => ({ name, input }),
      }),
      mutation: (name: string) => ({
        mutationKey: [name],
        mutationFn: async (input: unknown) => ({ name, input }),
      }),
    };
  }
  const seen: { options: Record<string, unknown> }[] = [];
  const react = {
    useQuery: (options: Record<string, unknown>) => {
      seen.push({ options });
      return { data: undefined, isPending: true, error: null };
    },
    useMutation: (options: Record<string, unknown>) => {
      seen.push({ options });
      return {
        mutate() {},
        mutateAsync: async (input: unknown) =>
          (options.mutationFn as (i: unknown) => Promise<unknown>)(input),
        data: undefined,
        isPending: false,
        error: null,
        reset() {},
      };
    },
  } as never;

  it("a client that reads but cannot schedule gets no booking or moving hooks", () => {
    const reader = ["record.list", "x.jobs.jobSummary"];
    const hooks = createJobsHooks(react, clientWith(reader)) as Record<string, unknown>;
    // The rates and the fixed prices are lists too (stage 104 step 1).
    expect(Object.keys(hooks).sort()).toEqual([
      "useCrewMembers",
      "useCrews",
      "useFixedPrices",
      "useJobInvoices",
      "useJobPhotos",
      "useJobStages",
      "useJobSummary",
      "useOpenJobs",
      "useOrders",
      "useRates",
      "useVisitTypes",
      "useVisits",
    ]);
    const all = createJobsHooks(react, clientWith(Object.values(JOBS_HOOKS_CALL).flat()));
    expect(Object.keys(all).sort()).toEqual(Object.keys(JOBS_HOOKS_CALL).sort());
  });

  it("asks for a week's visits by record.list, and a job's summary only once one is open", () => {
    const hooks = createJobsHooks(
      react,
      clientWith(["record.list", "x.jobs.jobSummary"]),
    ) as unknown as {
      useVisits: (i: { from: string; to: string; zone: string }) => unknown;
      useJobSummary: (id: string | null) => unknown;
    };
    seen.length = 0;
    hooks.useVisits({ from: "2026-12-07", to: "2026-12-12", zone: ZONE });
    expect(seen[0]?.options.queryKey).toEqual([
      "record.list",
      visitsBetween("2026-12-07", "2026-12-12", ZONE),
    ]);
    hooks.useJobSummary(null);
    expect(seen[1]?.options.enabled).toBe(false);
  });

  it("books through the pack's tool", async () => {
    const hooks = createJobsHooks(react, clientWith(["x.jobs.bookVisit"])) as unknown as {
      useBookVisit: () => { mutateAsync: (i: unknown) => Promise<unknown> };
    };
    const input = { jobId: "job_1", visitTypeId: "vt_1", starts: "2026-12-09T21:00:00.000Z" };
    expect(await hooks.useBookVisit().mutateAsync(input)).toEqual({
      name: "x.jobs.bookVisit",
      input,
    });
  });
});

describe("the crew's day past midnight", () => {
  it("keeps a visit from yesterday that is still under way, and no other", async () => {
    const { myDayOf } = await import("../client/index.ts");
    const day = myDayOf(
      [
        { id: "late", starts: "2031-06-02T23:00:00.000Z", ends: null, state: "on_site" },
        { id: "old", starts: "2031-06-02T09:00:00.000Z", ends: null, state: "booked" },
        { id: "done", starts: "2031-06-02T10:00:00.000Z", ends: null, state: "done" },
        { id: "today", starts: "2031-06-03T08:00:00.000Z", ends: null, state: "booked" },
      ],
      "2031-06-03",
      "UTC",
    );
    expect(day.visits.map((v) => v.id)).toEqual(["late", "today"]);
    expect(day.current?.id).toBe("late");
  });
});
