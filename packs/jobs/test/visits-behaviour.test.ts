// Visits, crews and whole-day bookings as a business meets them: a person already somewhere else,
// the same booking sent twice from a phone with poor signal, a week of days where one day cannot
// be done, and a visit marked twice. Beside jobs.test.ts and crews.test.ts, which cover the plain
// path; the real host's own clash and cascade are tested in apps/runner.
import { describe, expect, it } from "vitest";
import {
  base,
  behaviourHost,
  CREW,
  CREW_MEMBER,
  CREW_TEAM,
  PLACE,
  VISIT,
} from "./behaviour-host.ts";

interface Booked {
  visitId: string;
  existing: boolean;
  crew: { id: string; staff: string; warnings: unknown[] }[];
}
interface Days {
  span: string;
  existing: boolean;
  visits: { visitId: string; starts: string; crew: { id: string; staff: string }[] }[];
}

const booking = {
  jobId: "job_1",
  visitTypeId: "vt_1",
  starts: "2031-06-02T00:00:00.000Z",
  crew: [{ staffId: "usr_a", lead: true }, { staffId: "usr_b" }],
};
const day = (d: number) => ({
  starts: `2031-06-0${d}T21:00:00.000Z`,
  ends: `2031-06-0${d + 1}T05:00:00.000Z`,
});
const week = {
  jobId: "job_1",
  visitTypeId: "vt_1",
  days: [day(1), day(2), day(3)],
  crew: [{ staffId: "usr_a" }, { staffId: "usr_b" }],
  requestId: "req-days-0001",
};

describe("booking a visit", () => {
  it("runs for the time given, when one is given, not the visit type's usual length", async () => {
    const { host, row } = behaviourHost(base());
    const out = await host.runTool<Booked>("bookVisit", {
      ...booking,
      ends: "2031-06-02T04:00:00.000Z",
    });
    expect(row(VISIT, out.visitId).ends).toBe("2031-06-02T04:00:00.000Z");
  });

  it("runs an hour when its visit type has no usual length", async () => {
    const { host, row } = behaviourHost(base());
    const out = await host.runTool<Booked>("bookVisit", { ...booking, visitTypeId: "vt_bare" });
    expect(row(VISIT, out.visitId).ends).toBe("2031-06-02T01:00:00.000Z");
  });

  it("keeps the arrival window and the notes for the crew, and starts booked", async () => {
    const { host, row } = behaviourHost(base());
    const out = await host.runTool<Booked>("bookVisit", {
      ...booking,
      zone: "Australia/Sydney",
      arrivalWindow: "8 to 10 am",
      crewNotes: "Key is with the neighbour",
    });
    const visit = row(VISIT, out.visitId);
    expect(visit).toMatchObject({
      state: "booked",
      zone: "Australia/Sydney",
      arrivalWindow: "8 to 10 am",
      crewNotes: "Key is with the neighbour",
    });
    // One visit, not a day of a longer booking.
    expect(visit).not.toHaveProperty("wholeDay");
    expect(visit).not.toHaveProperty("span");
  });

  it("can be booked with nobody on it yet", async () => {
    const { host, rows } = behaviourHost(base());
    const out = await host.runTool<Booked>("bookVisit", { ...booking, crew: [] });
    expect(out.crew).toEqual([]);
    expect(rows(VISIT)).toHaveLength(1);
    expect(rows(PLACE)).toHaveLength(0);
  });

  it("refuses a visit type the business does not have, and books nothing", async () => {
    const { host, rows } = behaviourHost(base());
    await expect(
      host.runTool("bookVisit", { ...booking, visitTypeId: "vt_gone" }),
    ).rejects.toMatchObject({ code: "not_found" });
    expect(rows(VISIT)).toHaveLength(0);
    expect(rows(PLACE)).toHaveLength(0);
  });

  it("refuses a time that is not a moment, and more than ten people", async () => {
    const { host, rows } = behaviourHost(base());
    await expect(
      host.runTool("bookVisit", { ...booking, starts: "Tuesday 9am" }),
    ).rejects.toThrow();
    await expect(
      host.runTool("bookVisit", {
        ...booking,
        crew: Array.from({ length: 11 }, (_, i) => ({ staffId: `usr_${i}` })),
      }),
    ).rejects.toThrow();
    expect(rows(VISIT)).toHaveLength(0);
  });

  it("refuses anyone but staff", async () => {
    const { host, rows } = behaviourHost(base());
    await expect(
      host.runTool("bookVisit", booking, { caller: { kind: "customer" } }),
    ).rejects.toMatchObject({ code: "forbidden" });
    expect(rows(VISIT)).toHaveLength(0);
  });
});

describe("a person who is already somewhere else", () => {
  it("refuses the whole visit: it is not left booked with half its crew", async () => {
    const { host, rows } = behaviourHost(base(), { busy: ["usr_b"] });
    await expect(host.runTool("bookVisit", booking)).rejects.toMatchObject({ code: "conflict" });
    // The visit made before the clash was found is cancelled, so it is off the board (the real
    // host cancels its crew places with it).
    expect(rows(VISIT)).toHaveLength(1);
    expect(rows(VISIT)[0]?.state).toBe("cancelled");
    expect(rows(PLACE).filter((p) => p.staff === "usr_b")).toHaveLength(0);
  });

  it("says who, in the refusal the caller hears", async () => {
    const { host } = behaviourHost(base(), { busy: ["usr_b"] });
    await expect(host.runTool("bookVisit", booking)).rejects.toThrow(/usr_b/);
  });

  it("the same booking can be made again once they are free, under the same request id", async () => {
    const records = base();
    const busy = behaviourHost(records, { busy: ["usr_b"] });
    const input = { ...booking, requestId: "req-visit-77" };
    await expect(busy.host.runTool("bookVisit", input)).rejects.toMatchObject({
      code: "conflict",
    });
    // The cancelled visit holds the key; the second try is not answered with it.
    const free = behaviourHost({ ...records, [VISIT]: busy.rows(VISIT) });
    const out = await free.host.runTool<Booked>("bookVisit", input);
    expect(out.existing).toBe(false);
    expect(free.row(VISIT, out.visitId).state).toBe("booked");
    expect(out.crew.map((c) => c.staff)).toEqual(["usr_a", "usr_b"]);
  });

  it("putting them on a visit that stands is refused, and the visit stays as it was", async () => {
    const { host, row, rows } = behaviourHost(
      { ...base(), [VISIT]: [{ id: "vis_1", job: "job_1", state: "booked" }] },
      { busy: ["usr_b"] },
    );
    await expect(
      host.runTool("assignCrew", { visitId: "vis_1", staffId: "usr_b" }),
    ).rejects.toMatchObject({ code: "conflict" });
    expect(row(VISIT, "vis_1").state).toBe("booked");
    expect(rows(PLACE)).toHaveLength(0);
  });
});

describe("the same booking sent twice", () => {
  const input = { ...booking, requestId: "req-visit-01" };

  it("is one visit with each person on it once", async () => {
    const { host, rows } = behaviourHost(base());
    const first = await host.runTool<Booked>("bookVisit", input);
    const second = await host.runTool<Booked>("bookVisit", input);
    expect(first.existing).toBe(false);
    expect(second).toMatchObject({ visitId: first.visitId, existing: true });
    expect(rows(VISIT)).toHaveLength(1);
    expect(rows(PLACE)).toHaveLength(2);
    expect(second.crew.map((c) => c.id)).toEqual(first.crew.map((c) => c.id));
  });

  it("a retry that finds the visit made but its crew not yet on it finishes the crew", async () => {
    const { host, rows } = behaviourHost({
      ...base(),
      [VISIT]: [
        { id: "vis_half", job: "job_1", state: "booked", requestKey: "visit:job_1:req-visit-01" },
      ],
      [PLACE]: [{ id: "pl_a", visit: "vis_half", staff: "usr_a", state: "booked", lead: true }],
    });
    const out = await host.runTool<Booked>("bookVisit", input);
    expect(out).toMatchObject({ visitId: "vis_half", existing: true });
    expect(out.crew.map((c) => c.staff)).toEqual(["usr_a", "usr_b"]);
    expect(out.crew[0]?.id).toBe("pl_a");
    expect(rows(PLACE)).toHaveLength(2);
  });

  it("a retry that meets a clash leaves the visit the first call made standing", async () => {
    const { host, row } = behaviourHost(
      {
        ...base(),
        [VISIT]: [
          { id: "vis_1", job: "job_1", state: "booked", requestKey: "visit:job_1:req-visit-01" },
        ],
      },
      { busy: ["usr_b"] },
    );
    await expect(host.runTool("bookVisit", input)).rejects.toMatchObject({ code: "conflict" });
    expect(row(VISIT, "vis_1").state).toBe("booked");
  });

  it("the same request id on another job is another visit", async () => {
    const records = base();
    records["jobs.job"]?.push({ id: "job_2", title: "Repaint" });
    const { host, rows } = behaviourHost(records);
    const one = await host.runTool<Booked>("bookVisit", input);
    const two = await host.runTool<Booked>("bookVisit", { ...input, jobId: "job_2" });
    expect(two.existing).toBe(false);
    expect(two.visitId).not.toBe(one.visitId);
    expect(rows(VISIT)).toHaveLength(2);
  });
});

describe("a crew", () => {
  const withCrew = () => ({
    ...base(),
    [CREW_TEAM]: [{ id: "crew_1", name: "Van 1" }],
    [CREW_MEMBER]: [
      { id: "cm_1", crew: "crew_1", staff: "usr_a" },
      { id: "cm_2", crew: "crew_1", staff: "usr_b", lead: true },
      // A place on the crew nobody has been given yet.
      { id: "cm_3", crew: "crew_1" },
      { id: "cm_4", crew: "crew_other", staff: "usr_z" },
    ],
  });

  it("puts only its own people on the visit, the one who leads it leading", async () => {
    const { host, rows } = behaviourHost(withCrew());
    const out = await host.runTool<Booked>("bookVisit", {
      ...booking,
      crew: [],
      crewTeamId: "crew_1",
    });
    expect(out.crew.map((c) => c.staff)).toEqual(["usr_a", "usr_b"]);
    const lead = rows(PLACE).filter((p) => p.lead === true);
    expect(lead.map((p) => p.staff)).toEqual(["usr_b"]);
  });

  it("a person named to lead leads, though the crew usually has them follow", async () => {
    const { host, rows } = behaviourHost(withCrew());
    await host.runTool<Booked>("bookVisit", {
      ...booking,
      crew: [{ staffId: "usr_a", lead: true }, { staffId: "usr_extra" }],
      crewTeamId: "crew_1",
    });
    expect(rows(PLACE).map((p) => p.staff)).toEqual(["usr_a", "usr_b", "usr_extra"]);
    expect(rows(PLACE).find((p) => p.staff === "usr_a")?.lead).toBe(true);
  });

  it("a crew with nobody on it books the visit with nobody on it", async () => {
    const { host, rows } = behaviourHost(withCrew());
    const out = await host.runTool<Booked>("bookVisit", {
      ...booking,
      crew: [],
      crewTeamId: "crew_empty",
    });
    expect(out.crew).toEqual([]);
    expect(rows(VISIT)).toHaveLength(1);
  });

  it("one of the crew somewhere else refuses the booking for all of them", async () => {
    const { host, rows } = behaviourHost(withCrew(), { busy: ["usr_b"] });
    await expect(
      host.runTool("bookVisit", { ...booking, crew: [], crewTeamId: "crew_1" }),
    ).rejects.toMatchObject({ code: "conflict" });
    expect(rows(VISIT)[0]?.state).toBe("cancelled");
  });
});

describe("putting a person on a visit and taking them off", () => {
  const standing = () => ({
    ...base(),
    [VISIT]: [{ id: "vis_1", job: "job_1", state: "booked" }],
  });

  it("the same person put on twice has one place", async () => {
    const { host, rows } = behaviourHost(standing());
    const first = await host.runTool<{ id: string }>("assignCrew", {
      visitId: "vis_1",
      staffId: "usr_a",
    });
    const second = await host.runTool<{ id: string }>("assignCrew", {
      visitId: "vis_1",
      staffId: "usr_a",
    });
    expect(second.id).toBe(first.id);
    expect(rows(PLACE)).toHaveLength(1);
  });

  it("someone taken off can be put back on, with a new place", async () => {
    const { host, rows } = behaviourHost(standing());
    const first = await host.runTool<{ id: string }>("assignCrew", {
      visitId: "vis_1",
      staffId: "usr_a",
    });
    await host.runTool("removeCrew", { placeId: first.id });
    const back = await host.runTool<{ id: string }>("assignCrew", {
      visitId: "vis_1",
      staffId: "usr_a",
    });
    expect(back.id).not.toBe(first.id);
    expect(rows(PLACE).map((p) => p.state)).toEqual(["cancelled", "booked"]);
  });

  it("taking someone off twice answers the same, and writes once", async () => {
    const { host, updates } = behaviourHost({
      ...standing(),
      [PLACE]: [{ id: "pl_1", visit: "vis_1", staff: "usr_a", state: "booked" }],
    });
    const first = await host.runTool("removeCrew", { placeId: "pl_1" });
    const second = await host.runTool("removeCrew", { placeId: "pl_1" });
    expect(first).toEqual({ placeId: "pl_1", state: "cancelled" });
    expect(second).toEqual(first);
    expect(updates().filter((u) => u.id === "pl_1")).toHaveLength(2);
  });

  it("a place that is neither booked nor cancelled is not quietly cancelled", async () => {
    const { host, row } = behaviourHost({
      ...standing(),
      [PLACE]: [{ id: "pl_1", visit: "vis_1", staff: "usr_a", state: "worked" }],
    });
    await expect(host.runTool("removeCrew", { placeId: "pl_1" })).rejects.toMatchObject({
      code: "conflict",
    });
    expect(row(PLACE, "pl_1").state).toBe("worked");
  });

  it("a place that does not exist is not found", async () => {
    const { host } = behaviourHost(standing());
    await expect(host.runTool("removeCrew", { placeId: "pl_none" })).rejects.toMatchObject({
      code: "not_found",
    });
  });
});

describe("moving a visit", () => {
  const standing = (visit: Record<string, unknown> = {}) => ({
    ...base(),
    [VISIT]: [
      {
        id: "vis_1",
        job: "job_1",
        starts: "2031-06-02T00:00:00.000Z",
        ends: "2031-06-02T02:30:00.000Z",
        arrivalWindow: "8 to 10 am",
        state: "booked",
        ...visit,
      },
    ],
  });

  it("takes the new end when one is given", async () => {
    const { host, row } = behaviourHost(standing());
    await host.runTool("moveVisit", {
      visitId: "vis_1",
      starts: "2031-06-05T00:00:00.000Z",
      ends: "2031-06-05T06:00:00.000Z",
    });
    expect(row(VISIT, "vis_1")).toMatchObject({
      starts: "2031-06-05T00:00:00.000Z",
      ends: "2031-06-05T06:00:00.000Z",
    });
  });

  it("keeps its length across a day, and leaves the arrival window unless told", async () => {
    const { host, row } = behaviourHost(standing());
    const moved = await host.runTool<{ ends: string }>("moveVisit", {
      visitId: "vis_1",
      starts: "2031-06-05T22:45:00.000Z",
    });
    expect(moved.ends).toBe("2031-06-06T01:15:00.000Z");
    expect(row(VISIT, "vis_1").arrivalWindow).toBe("8 to 10 am");
    await host.runTool("moveVisit", {
      visitId: "vis_1",
      starts: "2031-06-05T22:45:00.000Z",
      arrivalWindow: "",
    });
    expect(row(VISIT, "vis_1").arrivalWindow).toBe("");
  });

  it("a visit that never had times is given an hour", async () => {
    const { host } = behaviourHost(standing({ starts: undefined, ends: undefined }));
    const moved = await host.runTool<{ ends: string }>("moveVisit", {
      visitId: "vis_1",
      starts: "2031-06-05T00:00:00.000Z",
    });
    expect(moved.ends).toBe("2031-06-05T01:00:00.000Z");
  });

  it("a visit that does not exist is not found", async () => {
    const { host } = behaviourHost(base());
    await expect(
      host.runTool("moveVisit", { visitId: "vis_none", starts: "2031-06-05T00:00:00.000Z" }),
    ).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("marking a visit", () => {
  it("marked the same twice changes it once", async () => {
    const { host, updates } = behaviourHost({
      [VISIT]: [{ id: "vis_1", job: "job_1", state: "booked" }],
    });
    const first = await host.runTool("markOnTheWay", { visitId: "vis_1" }, { caller: CREW });
    const second = await host.runTool("markOnTheWay", { visitId: "vis_1" }, { caller: CREW });
    expect(first).toMatchObject({ state: "on_the_way", changed: true });
    expect(second).toMatchObject({ state: "on_the_way", changed: false });
    expect(updates()).toHaveLength(1);
  });

  it("moves it only from the state it was read in", async () => {
    const { host, updates } = behaviourHost({
      [VISIT]: [{ id: "vis_1", job: "job_1", state: "on_the_way" }],
    });
    await host.runTool("markOnSite", { visitId: "vis_1" }, { caller: CREW });
    expect(updates()[0]).toMatchObject({ id: "vis_1", from: "on_the_way" });
  });

  it("cancelling a visit already cancelled says nothing changed", async () => {
    const { host, updates } = behaviourHost({
      [VISIT]: [{ id: "vis_1", job: "job_1", state: "cancelled" }],
    });
    const out = await host.runTool("cancelVisit", { visitId: "vis_1" });
    expect(out).toEqual({ visitId: "vis_1", state: "cancelled", changed: false });
    expect(updates()).toHaveLength(0);
  });

  it("refuses a customer, and a visit that does not exist", async () => {
    const { host, row } = behaviourHost({
      [VISIT]: [{ id: "vis_1", job: "job_1", state: "booked" }],
    });
    await expect(
      host.runTool("markDone", { visitId: "vis_1" }, { caller: { kind: "customer" } }),
    ).rejects.toMatchObject({ code: "forbidden" });
    expect(row(VISIT, "vis_1").state).toBe("booked");
    await expect(
      host.runTool("markDone", { visitId: "vis_none" }, { caller: CREW }),
    ).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("booking whole days", () => {
  it("each day is its own visit with the whole crew, under one booking", async () => {
    const { host, row, rows } = behaviourHost(base());
    const out = await host.runTool<Days>("bookDays", { ...week, crewNotes: "Park at the back" });
    expect(out.existing).toBe(false);
    expect(out.visits.map((v) => v.starts)).toEqual(week.days.map((d) => d.starts));
    expect(rows(PLACE)).toHaveLength(6);
    for (const [i, v] of out.visits.entries()) {
      expect(row(VISIT, v.visitId)).toMatchObject({
        job: "job_1",
        wholeDay: true,
        span: out.span,
        starts: week.days[i]?.starts,
        ends: week.days[i]?.ends,
        crewNotes: "Park at the back",
        state: "booked",
      });
      expect(v.crew.map((c) => c.staff)).toEqual(["usr_a", "usr_b"]);
    }
  });

  it("one day that cannot be done refuses the whole booking: no day is left booked", async () => {
    // Free for the first two days (four places), away on the third.
    const { host, rows } = behaviourHost(base(), { busy: ["usr_a"], busyAfter: 4 });
    await expect(host.runTool("bookDays", week)).rejects.toMatchObject({ code: "conflict" });
    expect(rows(VISIT)).toHaveLength(3);
    expect(rows(VISIT).map((v) => v.state)).toEqual(["cancelled", "cancelled", "cancelled"]);
  });

  it("sent again in full, it is the same days and nothing new", async () => {
    const { host, rows } = behaviourHost(base());
    const first = await host.runTool<Days>("bookDays", week);
    const second = await host.runTool<Days>("bookDays", week);
    expect(second.existing).toBe(true);
    expect(second.span).toBe(first.span);
    expect(second.visits.map((v) => v.visitId)).toEqual(first.visits.map((v) => v.visitId));
    expect(rows(VISIT)).toHaveLength(3);
    expect(rows(PLACE)).toHaveLength(6);
  });

  it("a retry after the first day was made books the days still missing", async () => {
    const { host, rows } = behaviourHost({
      ...base(),
      [VISIT]: [
        {
          id: "vis_day0",
          job: "job_1",
          state: "booked",
          wholeDay: true,
          span: "days:job_1:req-days-0001",
          requestKey: "days:job_1:req-days-0001:0",
          ...day(1),
        },
      ],
    });
    const out = await host.runTool<Days>("bookDays", week);
    expect(out.existing).toBe(false);
    expect(out.visits[0]?.visitId).toBe("vis_day0");
    expect(rows(VISIT)).toHaveLength(3);
    expect(rows(PLACE)).toHaveLength(6);
  });

  it("a retry that meets a clash cancels only the days it made itself", async () => {
    const { host, row, rows } = behaviourHost(
      {
        ...base(),
        [VISIT]: [
          {
            id: "vis_day0",
            job: "job_1",
            state: "booked",
            requestKey: "days:job_1:req-days-0001:0",
            ...day(1),
          },
        ],
        [PLACE]: [
          { id: "pl_a", visit: "vis_day0", staff: "usr_a", state: "booked" },
          { id: "pl_b", visit: "vis_day0", staff: "usr_b", state: "booked" },
        ],
      },
      { busy: ["usr_b"], busyAfter: 1 },
    );
    await expect(host.runTool("bookDays", week)).rejects.toMatchObject({ code: "conflict" });
    expect(row(VISIT, "vis_day0").state).toBe("booked");
    expect(
      rows(VISIT)
        .filter((v) => v.id !== "vis_day0")
        .map((v) => v.state),
    ).toEqual(["cancelled"]);
  });

  it("a day cancelled alone afterwards leaves the other days standing", async () => {
    const { host, row, rows } = behaviourHost(base());
    const first = await host.runTool<Days>("bookDays", week);
    const wet = first.visits[1]?.visitId as string;
    await host.runTool("cancelVisit", { visitId: wet });
    expect(row(VISIT, wet).state).toBe("cancelled");
    // The other days stand.
    expect(rows(VISIT).filter((v) => v.state === "booked")).toHaveLength(2);
  });

  it("days that follow straight on are allowed; days that overlap are not", async () => {
    const { host, rows } = behaviourHost(base());
    const shifts = {
      ...week,
      days: [
        { starts: "2031-06-02T00:00:00.000Z", ends: "2031-06-02T08:00:00.000Z" },
        { starts: "2031-06-02T08:00:00.000Z", ends: "2031-06-02T16:00:00.000Z" },
      ],
    };
    const out = await host.runTool<Days>("bookDays", shifts);
    expect(out.visits).toHaveLength(2);
    await expect(
      host.runTool("bookDays", {
        ...week,
        requestId: "req-days-0002",
        days: [
          { starts: "2031-06-02T00:00:00.000Z", ends: "2031-06-02T08:00:00.000Z" },
          { starts: "2031-06-02T07:59:00.000Z", ends: "2031-06-02T16:00:00.000Z" },
        ],
      }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    expect(rows(VISIT)).toHaveLength(2);
  });

  it("a day of no length is refused before anything is booked", async () => {
    const { host, rows } = behaviourHost(base());
    await expect(
      host.runTool("bookDays", {
        ...week,
        days: [day(1), { starts: "2031-06-03T00:00:00.000Z", ends: "2031-06-03T00:00:00.000Z" }],
      }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    expect(rows(VISIT)).toHaveLength(0);
  });

  it("needs a request id, at least one day and no more than 31", async () => {
    const { host, rows } = behaviourHost(base());
    const { requestId: _, ...unkeyed } = week;
    await expect(host.runTool("bookDays", unkeyed)).rejects.toThrow();
    await expect(host.runTool("bookDays", { ...week, days: [] })).rejects.toThrow();
    const month = Array.from({ length: 32 }, (_, i) => {
      const at = Date.UTC(2031, 5, 1 + i);
      return {
        starts: new Date(at).toISOString(),
        ends: new Date(at + 8 * 3_600_000).toISOString(),
      };
    });
    await expect(host.runTool("bookDays", { ...week, days: month })).rejects.toThrow();
    expect(rows(VISIT)).toHaveLength(0);
    const out = await host.runTool<Days>("bookDays", { ...week, days: month.slice(0, 31) });
    expect(out.visits).toHaveLength(31);
  });

  it("the same request id on another job is another booking", async () => {
    const records = base();
    records["jobs.job"]?.push({ id: "job_2", title: "Repaint" });
    const { host, rows } = behaviourHost(records);
    const one = await host.runTool<Days>("bookDays", { ...week, crew: [] });
    const two = await host.runTool<Days>("bookDays", { ...week, crew: [], jobId: "job_2" });
    expect(two.existing).toBe(false);
    expect(two.span).not.toBe(one.span);
    expect(rows(VISIT)).toHaveLength(6);
  });
});
