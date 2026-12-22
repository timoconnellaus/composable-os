// Stage 104 step 7, the rules: a crew is the people who usually go out together, a booking can
// name one, a job can be booked for whole days as one visit a day, and the schedule's rows and
// bars follow from the roster with no rule of their own.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import {
  awayLine,
  awayWords,
  crewChoices,
  crewLoad,
  crewPeople,
  crewRunsOfDay,
  crewsOf,
  crewsOfWeek,
  dayBars,
  leftOffWords,
  notWorkingWords,
  visitWhen,
  workingDaysFrom,
} from "../client/crews.ts";
import type { DayVisit, Run, Visit } from "../client/index.ts";
import extension from "../index.ts";

const JOB = "jobs.job";
const VISIT = "jobs.visit";
const PLACE = "jobs.assignment";
const TEAM = "jobs.crewteam";
const MEMBER = "jobs.crewmember";

const records = () => ({
  [JOB]: [{ id: "job_1", title: "Repaint", billing: "fixed" }],
  "jobs.visittype": [{ id: "vt_1", name: "Painting", defaultMinutes: 120 }],
  [TEAM]: [
    { id: "crew_2", name: "Van 2" },
    { id: "crew_10", name: "Van 10" },
    { id: "crew_1", name: "Priya Shah", sort: 1 },
  ],
  [MEMBER]: [
    { id: "cm_1", crew: "crew_2", staff: "usr_liam" },
    { id: "cm_2", crew: "crew_2", staff: "usr_dale", lead: true },
    { id: "cm_3", crew: "crew_1", staff: "usr_priya", lead: true },
  ],
});
/** The host's hours entries a test gives its people (`staffing.hours.list`). */
type Hours = Record<string, unknown>[];
const weekly = (account: string, weekdays: string[]) => ({
  account,
  kind: "weekly",
  weekdays,
  fromDate: "2031-01-01",
  untilDate: null,
  startsAt: null,
  onlyFor: [],
});
/**
 * A host for a caller who rosters and reads everyone's hours, or ("own") one who does not: the
 * host answers that caller their own hours alone, here Dale's.
 */
const hostWith = (
  hours: Hours = [],
  who: "rosterer" | "own" = "rosterer",
  more: Record<string, Record<string, unknown>[]> = {},
) =>
  createTestHost(extension, {
    records: { ...records(), ...more },
    operations: {
      "staffing.me": () => ({
        zone: "Australia/Sydney",
        today: "2031-06-01",
        rosters: who === "rosterer",
      }),
      "staffing.hours.list": () => ({
        items: who === "rosterer" ? hours : hours.filter((h) => h.account === "usr_dale"),
      }),
    },
  });
const rows = (host: ReturnType<typeof hostWith>, object: string) => [
  ...(host.records.get(object)?.values() ?? []),
];

describe("crews (stage 104 step 7)", () => {
  it("passes the contract checks with the crew records and the whole-day fields", () => {
    const host = hostWith();
    expect(host.issues).toEqual([]);
    const { crewteam, crewmember, visit } = host.manifest.objects;
    expect(crewteam?.unique).toEqual([{ fields: ["name"] }]);
    // A person is usually on one crew.
    expect(crewmember?.unique).toEqual([{ fields: ["staff"] }]);
    expect(visit?.fields.wholeDay?.readOnly).toBe(true);
    expect(visit?.fields.span?.readOnly).toBe(true);
    // A crew account still reads no crew set-up, and booking days waits for a person.
    expect(host.manifest.roles.crew?.read).not.toContain(TEAM);
    expect(host.manifest.tools.bookDays?.personApproves).toBe(true);
    expect(host.manifest.tools.bookDays?.permission).toBe(
      host.manifest.tools.bookVisit?.permission,
    );
  });

  it("bookVisit with a crew puts its usual people on, its lead leading, each person once", async () => {
    const host = hostWith();
    const out = await host.runTool<{ visitId: string; crew: { staff: string }[] }>("bookVisit", {
      jobId: "job_1",
      visitTypeId: "vt_1",
      starts: "2031-06-02T00:00:00.000Z",
      crewTeamId: "crew_2",
      crew: [{ staffId: "usr_liam" }, { staffId: "usr_sam" }],
    });
    expect(out.crew.map((p) => p.staff).sort()).toEqual(["usr_dale", "usr_liam", "usr_sam"]);
    const places = rows(host, PLACE);
    expect(places).toHaveLength(3);
    expect(places.filter((p) => p.lead === true).map((p) => p.staff)).toEqual(["usr_dale"]);
  });

  it("a crew follows its people's hours: someone not working that day is left off, and said", async () => {
    // Liam works Monday to Wednesday and Friday (Thursday is TAFE); Dale has no hours set.
    const liam = weekly("usr_liam", ["mon", "tue", "wed", "fri"]);
    const host = hostWith([liam]);
    type Out = { crew: { staff: string }[]; notWorking: string[] };
    const book = (starts: string, crew: { staffId: string }[] = []) =>
      host.runTool<Out>("bookVisit", {
        jobId: "job_1",
        visitTypeId: "vt_1",
        starts,
        crewTeamId: "crew_2",
        crew,
      });
    // 7 am on Thursday 5 June 2031 in Sydney.
    const thursday = "2031-06-04T21:00:00.000Z";
    const out = await book(thursday);
    expect(out.crew.map((p) => p.staff)).toEqual(["usr_dale"]);
    expect(out.notWorking).toEqual(["usr_liam"]);
    // The same instant is Wednesday in UTC: the day is the business's.
    expect((await book("2031-06-03T21:00:00.000Z")).notWorking).toEqual([]);
    // Named, he goes whatever his hours.
    const named = await book("2031-06-11T21:00:00.000Z", [{ staffId: "usr_liam" }]);
    expect(named.crew.map((p) => p.staff).sort()).toEqual(["usr_dale", "usr_liam"]);
    expect(named.notWorking).toEqual([]);
  });

  it("before booking, the host says who of a crew does not work each day, and books nothing", async () => {
    const host = hostWith([weekly("usr_liam", ["mon", "tue", "wed", "fri"])]);
    // 7 am on Wednesday 4, Thursday 5 and Saturday 7 June 2031 in Sydney.
    const starts = ["2031-06-03T21:00:00.000Z", "2031-06-04T21:00:00.000Z"];
    type Out = {
      crews: { crewTeamId: string; days: { notWorking: string[]; nobody: boolean }[] }[];
    };
    const out = await host.runTool<Out>("crewDays", { crewTeamIds: ["crew_2"], starts });
    expect(out.crews).toEqual([
      {
        crewTeamId: "crew_2",
        days: [
          { starts: starts[0], notWorking: [], nobody: false },
          { starts: starts[1], notWorking: ["usr_liam"], nobody: false },
        ],
      },
    ]);
    expect(rows(host, VISIT)).toHaveLength(0);
    // Both on Mondays only: on Thursday nobody works, which booking would refuse.
    const none = await hostWith([
      weekly("usr_liam", ["mon"]),
      weekly("usr_dale", ["mon"]),
    ]).runTool<Out>("crewDays", { crewTeamIds: ["crew_2"], starts: [starts[1]] });
    expect(none.crews[0]?.days[0]).toMatchObject({ nobody: true });
    // Someone who does not roster is answered their own hours alone by the host: nobody is said
    // to be off on those, the caller included (Dale, who works Mondays only here).
    const unread = await hostWith(
      [weekly("usr_dale", ["mon"]), weekly("usr_liam", ["mon"])],
      "own",
    ).runTool<Out>("crewDays", {
      crewTeamIds: ["crew_2"],
      starts,
    });
    expect(unread.crews[0]?.days.every((day) => !day.notWorking.length && !day.nobody)).toBe(true);
  });

  it("a crew put on a booked visit follows its people's hours, and is all of them or none", async () => {
    // Thursday 5 June, 7 am in Sydney; Liam does not work Thursdays.
    const visit = {
      id: "v_1",
      job: "job_1",
      starts: "2031-06-04T21:00:00.000Z",
      ends: "2031-06-04T23:00:00.000Z",
      zone: "Australia/Sydney",
      state: "booked",
    };
    const host = hostWith([weekly("usr_liam", ["mon", "tue", "wed", "fri"])], "rosterer", {
      [VISIT]: [visit],
    });
    const out = await host.runTool<{ crew: { staff: string }[]; notWorking: string[] }>(
      "assignCrewTeam",
      { visitId: "v_1", crewTeamId: "crew_2" },
    );
    expect(out.crew.map((p) => p.staff)).toEqual(["usr_dale"]);
    expect(out.notWorking).toEqual(["usr_liam"]);
    expect(rows(host, PLACE).filter((p) => p.state !== "cancelled")).toHaveLength(1);
    expect(host.manifest.tools.assignCrewTeam?.permission).toBe("jobs:schedule");
  });

  it("a crew that is gone or has nobody on it is refused, not booked with nobody going", async () => {
    const host = hostWith();
    await expect(
      host.runTool("bookVisit", {
        jobId: "job_1",
        visitTypeId: "vt_1",
        starts: "2031-06-04T21:00:00.000Z",
        crewTeamId: "crew_gone",
      }),
    ).rejects.toMatchObject({ details: { rule: "crew_empty" } });
    expect(rows(host, VISIT)).toHaveLength(0);
  });

  it("a day of his own puts him on, a crew nobody works is refused, and unread hours leave everyone on", async () => {
    const hours = [
      weekly("usr_liam", ["mon"]),
      weekly("usr_dale", ["mon"]),
      // Liam has hours of his own on Thursday 5 June.
      { ...weekly("usr_liam", []), kind: "day", fromDate: "2031-06-05" },
    ];
    const input = {
      jobId: "job_1",
      visitTypeId: "vt_1",
      starts: "2031-06-04T21:00:00.000Z",
      crewTeamId: "crew_2",
    };
    const out = await hostWith(hours).runTool<{ crew: { staff: string }[]; notWorking: string[] }>(
      "bookVisit",
      input,
    );
    expect(out.crew.map((p) => p.staff)).toEqual(["usr_liam"]);
    expect(out.notWorking).toEqual(["usr_dale"]);
    // Friday: neither works, and nothing is booked.
    const host = hostWith(hours);
    await expect(
      host.runTool("bookVisit", { ...input, starts: "2031-06-05T21:00:00.000Z" }),
    ).rejects.toMatchObject({ details: { rule: "crew_not_working", date: "2031-06-06" } });
    expect(rows(host, VISIT)).toHaveLength(0);
    // Someone who does not roster books the whole crew, themselves included: their own hours
    // are all the host would answer them, and leaving off only the caller would be wrong.
    const all = await hostWith(hours, "own").runTool<{ crew: unknown[]; notWorking: string[] }>(
      "bookVisit",
      { ...input, starts: "2031-06-05T21:00:00.000Z" },
    );
    expect(all.crew).toHaveLength(2);
    expect(all.notWorking).toEqual([]);
  });

  it("bookDays works out each day's crew, and a day nobody works refuses before anything is made", async () => {
    const host = hostWith([weekly("usr_liam", ["mon", "tue", "wed", "fri"])]);
    const day = (date: string, next: string) => ({
      starts: `${date}T21:00:00.000Z`,
      ends: `${next}T05:30:00.000Z`,
    });
    const out = await host.runTool<{ visits: { crew: unknown[]; notWorking: string[] }[] }>(
      "bookDays",
      {
        jobId: "job_1",
        visitTypeId: "vt_1",
        // Wednesday 4 and Thursday 5 June in Sydney.
        days: [day("2031-06-03", "2031-06-04"), day("2031-06-04", "2031-06-05")],
        crewTeamId: "crew_2",
        requestId: "req-days-hours",
      },
    );
    expect(out.visits.map((v) => [v.crew.length, v.notWorking])).toEqual([
      [2, []],
      [1, ["usr_liam"]],
    ]);
    const priya = hostWith([weekly("usr_priya", ["mon", "tue", "wed"])]);
    await expect(
      priya.runTool("bookDays", {
        jobId: "job_1",
        visitTypeId: "vt_1",
        days: [day("2031-06-03", "2031-06-04"), day("2031-06-04", "2031-06-05")],
        crewTeamId: "crew_1",
        requestId: "req-days-off",
      }),
    ).rejects.toMatchObject({ details: { rule: "crew_not_working", date: "2031-06-05" } });
    expect(rows(priya, VISIT)).toHaveLength(0);
  });

  it("bookDays books one whole-day visit a day under one span, and the same request once", async () => {
    const host = hostWith();
    const input = {
      jobId: "job_1",
      visitTypeId: "vt_1",
      days: [
        { starts: "2031-06-02T21:00:00.000Z", ends: "2031-06-03T05:30:00.000Z" },
        { starts: "2031-06-03T21:00:00.000Z", ends: "2031-06-04T05:30:00.000Z" },
      ],
      crewTeamId: "crew_1",
      requestId: "req-days-01",
    };
    const out = await host.runTool<{ span: string; existing: boolean; visits: unknown[] }>(
      "bookDays",
      input,
    );
    expect(out).toMatchObject({ span: "days:job_1:req-days-01", existing: false });
    expect(out.visits).toHaveLength(2);
    const visits = rows(host, VISIT);
    expect(visits).toHaveLength(2);
    for (const visit of visits) {
      expect(visit).toMatchObject({ wholeDay: true, span: out.span, job: "job_1" });
    }
    expect(rows(host, PLACE).map((p) => p.staff)).toEqual(["usr_priya", "usr_priya"]);
    const again = await host.runTool<{ existing: boolean }>("bookDays", input);
    expect(again.existing).toBe(true);
    // One place a person on a visit is the host's rule (the real host's tests hold it).
    expect(rows(host, VISIT)).toHaveLength(2);
  });

  it("bookDays refuses days out of order or a day that ends before it starts", async () => {
    const host = hostWith();
    const day = (starts: string, ends: string) => ({ starts, ends });
    const book = (days: unknown[]) =>
      host.runTool("bookDays", {
        jobId: "job_1",
        visitTypeId: "vt_1",
        days,
        requestId: "req-days-02",
      });
    await expect(
      book([
        day("2031-06-03T21:00:00.000Z", "2031-06-04T05:00:00.000Z"),
        day("2031-06-02T21:00:00.000Z", "2031-06-03T05:00:00.000Z"),
      ]),
    ).rejects.toMatchObject({ code: "invalid_input" });
    await expect(
      book([day("2031-06-03T21:00:00.000Z", "2031-06-03T20:00:00.000Z")]),
    ).rejects.toMatchObject({ code: "invalid_input" });
    expect(rows(host, VISIT)).toHaveLength(0);
  });
});

describe("who a booking left off, in words (stage 104 step 8)", () => {
  const ZONE = "Australia/Sydney";
  // 7 am in Sydney on Thursday 5 and Thursday 12 June 2031.
  const thu5 = "2031-06-04T21:00:00.000Z";
  const thu12 = "2031-06-11T21:00:00.000Z";
  it("a visit's day in the note is the business's, not UTC's", () => {
    // 7 am to 9 am on Thursday 5 June in Sydney, which starts on Wednesday in UTC.
    const said = visitWhen(thu5, "2031-06-04T23:00:00.000Z", ZONE);
    expect(said.startsWith("Thu 5 Jun, ")).toBe(true);
    expect(visitWhen(thu5, "2031-06-04T23:00:00.000Z", "UTC").startsWith("Wed 4 Jun, ")).toBe(true);
  });
  it("a crew's line says who does not work the days asked for, before booking", () => {
    const people = [
      { account: "usr_dale", name: "Dale Nguyen" },
      { account: "usr_liam", name: "Liam Kelly" },
    ];
    const day = (starts: string, notWorking: string[], nobody = false) => ({
      starts,
      notWorking,
      nobody,
    });
    expect(notWorkingWords([], people, ZONE)).toBe("");
    expect(notWorkingWords([day(thu5, [])], people, ZONE)).toBe("");
    expect(notWorkingWords([day(thu5, ["usr_liam"])], people, ZONE)).toBe(
      "Liam Kelly does not work that day",
    );
    expect(notWorkingWords([day(thu5, ["usr_liam"]), day(thu12, ["usr_liam"])], people, ZONE)).toBe(
      "Liam Kelly does not work Thu 5 Jun or Thu 12 Jun",
    );
    expect(notWorkingWords([day(thu5, ["usr_dale", "usr_liam"], true)], people, ZONE)).toBe(
      "Nobody on this crew works that day",
    );
  });
  it("one visit says that day; several days name each person's days; nobody says nothing", () => {
    expect(leftOffWords([], 1, ZONE)).toBe("");
    expect(leftOffWords([{ name: "Dale Nguyen", starts: [] }], 5, ZONE)).toBe("");
    expect(leftOffWords([{ name: "Liam Kelly", starts: [thu5] }], 1, ZONE)).toBe(
      "Liam Kelly does not work that day and is not on it.",
    );
    expect(leftOffWords([{ name: "Liam Kelly", starts: [thu5] }], 5, ZONE)).toBe(
      "Liam Kelly does not work Thu 5 Jun and is not on it that day.",
    );
    expect(
      leftOffWords(
        [
          { name: "Liam Kelly", starts: [thu5, thu12] },
          { name: "Pat Marsh", starts: [thu12] },
        ],
        8,
        ZONE,
      ),
    ).toBe(
      "Liam Kelly does not work Thu 5 Jun or Thu 12 Jun and is not on it those days. " +
        "Pat Marsh does not work Thu 12 Jun and is not on it that day.",
    );
  });
});

describe("visits to arrange (stage 104 step 7)", () => {
  it("lists a booked visit nobody is on, and an open job at a site with no visit", async () => {
    const soon = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
    const host = createTestHost(extension, {
      records: {
        [JOB]: [
          { id: "job_new", title: "Leaking tap", site: "site_1", status: "open" },
          { id: "job_missed", title: "No one home", site: "site_1", status: "open" },
          { id: "job_booked", title: "Booked", site: "site_1", status: "open" },
          { id: "job_done", title: "Done", site: "site_1", status: "open" },
          { id: "job_project", title: "No site", status: "open" },
          { id: "job_lost", title: "Lost", site: "site_1", status: "lost" },
        ],
        [VISIT]: [
          { id: "v_missed", job: "job_missed", starts: soon(-2), state: "missed" },
          { id: "v_booked", job: "job_booked", starts: soon(2), ends: soon(2.1), state: "booked" },
          { id: "v_empty", job: "job_booked", starts: soon(3), ends: soon(3.1), state: "booked" },
          { id: "v_done", job: "job_done", starts: soon(-1), state: "done" },
          { id: "v_far", job: "job_booked", starts: soon(90), state: "booked" },
        ],
        [PLACE]: [
          { id: "p_1", visit: "v_booked", staff: "usr_dale", state: "booked" },
          { id: "p_2", visit: "v_empty", staff: "usr_dale", state: "cancelled" },
        ],
      },
    });
    const out = await host.runTool<{
      toMove: { visitId: string }[];
      toArrange: { jobId: string; missed: boolean }[];
      truncated: boolean;
    }>("visitsToArrange", {});
    expect(out.toMove.map((v) => v.visitId)).toEqual(["v_empty"]);
    expect(out.toArrange.map((j) => [j.jobId, j.missed]).sort()).toEqual([
      ["job_missed", true],
      ["job_new", false],
    ]);
    expect(out.truncated).toBe(false);
    expect(host.manifest.tools.visitsToArrange?.risk).toBe("read");
  });

  it("a new job is still listed behind hundreds of open jobs that have had their visit", async () => {
    const at = (i: number) => new Date(Date.UTC(2031, 0, 1) + i * 60_000).toISOString();
    // 450 older jobs, each visited and still open (invoiced, not yet paid), then one new job.
    const old = Array.from({ length: 450 }, (_, i) => ({
      id: `job_${i}`,
      title: `Old ${i}`,
      site: "site_1",
      status: "open",
      createdAt: at(i),
    }));
    const host = createTestHost(extension, {
      records: {
        [JOB]: [
          ...old,
          { id: "job_new", title: "New", site: "site_1", status: "open", createdAt: at(1000) },
        ],
        [VISIT]: old.map((job, i) => ({
          id: `v_${i}`,
          job: job.id,
          starts: at(i),
          state: "done",
        })),
      },
    });
    const out = await host.runTool<{ toArrange: { jobId: string }[]; truncated: boolean }>(
      "visitsToArrange",
      {},
    );
    expect(out.toArrange.map((j) => j.jobId)).toEqual(["job_new"]);
    expect(out.truncated).toBe(false);
  });

  it("more waiting than it answers: the first 199, and it says there were more", async () => {
    const host = createTestHost(extension, {
      records: {
        [JOB]: Array.from({ length: 230 }, (_, i) => ({
          id: `job_${i}`,
          title: `Waiting ${i}`,
          site: "site_1",
          status: "open",
        })),
      },
    });
    const out = await host.runTool<{ toArrange: unknown[]; truncated: boolean }>(
      "visitsToArrange",
      {},
    );
    expect(out.toArrange).toHaveLength(199);
    expect(out.truncated).toBe(true);
  });
});

const listed = (object: string) =>
  (records() as Record<string, { id: string }[]>)[object]?.map(({ id, ...values }) => ({
    id,
    values,
  })) ?? [];

const visit = (key: string, startsAt: string): DayVisit => ({
  key,
  title: key,
  startsAt,
  endsAt: null,
  place: null,
  kind: null,
  crew: [],
  shifts: [],
});
const run = (account: string, name: string, visits: DayVisit[]): Run => ({
  key: account,
  crew: [{ account, name }],
  visits,
});

describe("the schedule's rows and bars (stage 104 step 7)", () => {
  it("crewsOf orders the crews and puts the one who leads first", () => {
    const crews = crewsOf(listed(TEAM), listed(MEMBER));
    // The order given, then names with their numbers in order (Van 2 before Van 10).
    expect(crews.map((c) => c.name)).toEqual(["Priya Shah", "Van 2", "Van 10"]);
    expect(crews[1]?.members).toEqual([
      { account: "usr_dale", lead: true },
      { account: "usr_liam", lead: false },
    ]);
  });

  it("crewsOfWeek has a row a crew, a shared visit once, and a person on no crew alone", () => {
    const crews = crewsOf(listed(TEAM), listed(MEMBER));
    const shared = visit("v1", "2031-06-02T01:00:00.000Z");
    const early = visit("v0", "2031-06-02T00:00:00.000Z");
    const week = crewsOfWeek(
      [
        [
          run("usr_liam", "Liam Kelly", [shared]),
          run("usr_dale", "Dale Nguyen", [shared, early]),
          run("usr_sam", "Sam Ortiz", [visit("v2", "2031-06-02T03:00:00.000Z")]),
        ],
        [],
      ],
      crews,
      new Map([["usr_priya", "Priya Shah"]]),
    );
    expect(week.map((r) => r.name)).toEqual(["Priya Shah", "Van 2", "Van 10", "Sam Ortiz"]);
    const van2 = week[1];
    expect(van2?.days[0]?.map((v) => v.key)).toEqual(["v0", "v1"]);
    expect(van2?.days[1]).toEqual([]);
    expect(crewPeople(van2 as never)).toBe("Dale Nguyen with Liam Kelly");
    // A crew with no visit still has its row, and its people their names.
    expect(week[0]?.people).toEqual([{ account: "usr_priya", name: "Priya Shah", lead: true }]);
    expect(week[2]?.people).toEqual([]);
    expect(week[3]).toMatchObject({ crewId: null, key: "usr_sam" });
    expect(crewPeople(week[3] as never)).toBe("");
  });

  it("crewRunsOfDay has a column a crew with a visit, headed by who is on its visits that day", () => {
    const crews = crewsOf(listed(TEAM), listed(MEMBER));
    const on = (key: string, people: [string, string][]): DayVisit => ({
      ...visit(key, "2031-06-02T01:00:00.000Z"),
      crew: people.map(([account, name]) => ({ account, name, placeId: `${key}:${account}` })),
    });
    // Liam is at college: only Dale is on Van 2's visit, with Sam (on no crew) helping.
    const shared = on("v1", [
      ["usr_sam", "Sam Ortiz"],
      ["usr_dale", "Dale Nguyen"],
    ]);
    const day = crewRunsOfDay(
      [run("usr_sam", "Sam Ortiz", [shared]), run("usr_dale", "Dale Nguyen", [shared])],
      crews,
    );
    expect(day.map((r) => [r.name, r.crew.map((c) => c.name)])).toEqual([
      ["Van 2", ["Dale Nguyen", "Sam Ortiz"]],
      [null, ["Sam Ortiz"]],
    ]);
  });

  it("crewChoices offers each crew with its people, then the people on no crew", () => {
    const crews = crewsOf(listed(TEAM), listed(MEMBER));
    const choices = crewChoices(crews, [
      { account: "usr_sam", name: "Sam Ortiz" },
      { account: "usr_liam", name: "Liam Kelly" },
      { account: "usr_dale", name: "Dale Nguyen" },
      { account: "usr_amy", name: "Amy Tran" },
    ]);
    // Priya has left the roster, so her crew is not offered; Van 10 has nobody on it.
    expect(choices).toEqual([
      {
        value: "crew:crew_2",
        crewId: "crew_2",
        title: "Van 2",
        line: "Dale Nguyen with Liam Kelly",
        accounts: ["usr_dale", "usr_liam"],
      },
      { value: "person:usr_amy", crewId: null, title: "Amy Tran", line: "", accounts: ["usr_amy"] },
      {
        value: "person:usr_sam",
        crewId: null,
        title: "Sam Ortiz",
        line: "",
        accounts: ["usr_sam"],
      },
    ]);
  });

  it("workingDaysFrom skips the weekend and gives each day its hours in the zone", () => {
    // Thursday 10 December 2026, three days: Thursday, Friday and Monday.
    const days = workingDaysFrom("2026-12-10", 3, "Australia/Sydney");
    expect(days.map((d) => d.date)).toEqual(["2026-12-10", "2026-12-11", "2026-12-14"]);
    expect(days[0]).toMatchObject({
      starts: "2026-12-09T20:00:00.000Z",
      ends: "2026-12-10T04:30:00.000Z",
    });
  });

  it("crewLoad says whether a crew is free for a window and what it is on each day", () => {
    const shift = (account: string, startsAt: string, endsAt: string, title: string) => ({
      id: `${account}:${startsAt}`,
      title,
      startsAt,
      endsAt,
      place: "1 Example St",
      account,
      name: account,
      uncovered: false,
    });
    const shifts = [
      // Dale and Liam on one visit on Thursday morning, Dale on another in the afternoon.
      shift("usr_dale", "2026-12-10T08:00:00.000Z", "2026-12-10T10:00:00.000Z", "Tap"),
      shift("usr_liam", "2026-12-10T08:00:00.000Z", "2026-12-10T10:00:00.000Z", "Tap"),
      shift("usr_dale", "2026-12-10T12:00:00.000Z", "2026-12-10T13:00:00.000Z", "Drain"),
      shift("usr_sam", "2026-12-11T08:00:00.000Z", "2026-12-11T10:00:00.000Z", "Heater"),
    ];
    const van2 = ["usr_dale", "usr_liam"];
    const dates = ["2026-12-10", "2026-12-11"];
    const at = (from: string, to: string) => ({
      startsAt: `2026-12-10T${from}:00.000Z`,
      endsAt: `2026-12-10T${to}:00.000Z`,
    });
    expect(crewLoad(van2, shifts, "UTC", { at: at("09:00", "11:00"), dates })).toEqual({
      free: false,
      days: [
        { date: "2026-12-10", visits: 2 },
        { date: "2026-12-11", visits: 0 },
      ],
    });
    // Back to back is free: one ends as the next starts.
    expect(crewLoad(van2, shifts, "UTC", { at: at("10:00", "12:00") }).free).toBe(true);
    expect(crewLoad(["usr_amy"], shifts, "UTC", { at: at("08:00", "10:00"), dates }).days).toEqual([
      { date: "2026-12-10", visits: 0 },
      { date: "2026-12-11", visits: 0 },
    ]);
  });

  it("dayBars draws the days of one booking that follow each other as one bar", () => {
    const dates = ["2031-06-02", "2031-06-03", "2031-06-04", "2031-06-05", "2031-06-06"];
    const whole = (id: string, date: string, span: string | null): Visit => ({
      id,
      title: null,
      starts: `${date}T07:00:00.000Z`,
      ends: `${date}T15:00:00.000Z`,
      zone: null,
      arrivalWindow: null,
      state: "booked",
      job: "job_1",
      wholeDay: true,
      span,
    });
    const bars = dayBars(
      [
        whole("a", "2031-06-02", "s1"),
        whole("b", "2031-06-03", "s1"),
        // Wednesday was moved away: Friday is a bar of its own.
        whole("c", "2031-06-06", "s1"),
        whole("d", "2031-06-04", null),
        { ...whole("e", "2031-06-05", null), wholeDay: false },
        whole("f", "2031-06-09", "s1"),
      ],
      dates,
      "UTC",
    );
    expect(bars.map((b) => [b.span, b.first, b.last, b.visits.map((v) => v.id)])).toEqual([
      ["s1", 0, 1, ["a", "b"]],
      ["d", 2, 2, ["d"]],
      ["s1", 4, 4, ["c"]],
    ]);
  });
});

describe("who of a crew does not work a day, in the week's box", () => {
  const crew = [
    { account: "usr_a", name: "Dale Nguyen" },
    { account: "usr_b", name: "Liam Kelly" },
    { account: "usr_c", name: "Sam Lee" },
  ];
  it("names them; everyone working says nothing", () => {
    expect(awayWords({ notWorking: [], nobody: false }, crew)).toBe("");
    expect(awayWords(undefined, crew)).toBe("");
    expect(awayWords({ notWorking: ["usr_b"], nobody: false }, crew)).toBe("Liam Kelly");
    expect(awayWords({ notWorking: ["usr_b", "usr_c"], nobody: false }, crew)).toBe(
      "Liam Kelly and Sam Lee",
    );
  });
  it("says it as one line for the day's column", () => {
    expect(awayLine({ notWorking: [], nobody: false }, crew)).toBe("");
    expect(awayLine({ notWorking: ["usr_b"], nobody: false }, crew)).toBe(
      "Not working: Liam Kelly",
    );
    expect(awayLine({ notWorking: [], nobody: true }, crew)).toBe("Not working: the whole crew");
  });
  it("nobody working is the whole crew, and a crew of one is named", () => {
    expect(awayWords({ notWorking: ["usr_a", "usr_b", "usr_c"], nobody: true }, crew)).toBe(
      "The whole crew",
    );
    expect(awayWords({ notWorking: ["usr_a"], nobody: true }, crew.slice(0, 1))).toBe(
      "Dale Nguyen",
    );
    // A name not read yet: the day still says nobody works.
    expect(
      awayWords({ notWorking: ["usr_a"], nobody: true }, [{ account: "usr_a", name: "" }]),
    ).toBe("The whole crew");
  });
});
