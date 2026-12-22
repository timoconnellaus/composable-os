// A review of the Jobs pack's tools for races: what happens when the same request reaches the
// host twice at once (a phone with poor signal sends a booking again while the first is still
// running). The in-memory host keeps no unique rule, so each test plays the other call's part:
// the host refuses the create as the real host does (a conflict of the unique rule), the other
// call's record being there by then.
import { createTestHost, ExtensionToolError } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import { bookingRequestId } from "../client/index.ts";
import extension from "../index.ts";

const JOB = "jobs.job";
const VISIT = "jobs.visit";
const PLACE = "jobs.assignment";
const LINE = "jobs.line";

type Row = { id: string } & Record<string, unknown>;

/**
 * A host whose record.create keeps one open visit a request key, as the real host does: `race`
 * names keys another call books at the same moment, so this call's create finds theirs there.
 */
function racingHost(race: string[], refuseCrew: string | null = null) {
  let made = 0;
  const pending = new Set(race);
  const host = createTestHost(extension, {
    records: {
      [JOB]: [{ id: "job_1", title: "Repaint", billing: "fixed" }],
      "jobs.visittype": [{ id: "vt_1", name: "Painting", defaultMinutes: 120 }],
    },
    operations: {
      "record.create": (input) => {
        const object = String(input.object);
        const values = input.values as Record<string, unknown>;
        const table = host.records.get(object) ?? new Map<string, Row>();
        host.records.set(object, table);
        made += 1;
        const key = typeof values.requestKey === "string" ? values.requestKey : null;
        if (object === VISIT && key && pending.delete(key)) {
          // The other call's visit, made between this call's look and its create.
          table.set(`theirs_${made}`, { ...values, id: `theirs_${made}`, state: "booked" });
          throw new ExtensionToolError("conflict", "Already a visit for this request", {
            rule: "unique",
            fields: ["requestKey"],
          });
        }
        if (object === PLACE && refuseCrew) {
          // The host refuses the crew place for a reason that is no clash.
          throw new ExtensionToolError(refuseCrew, "Refused");
        }
        const row: Row = { state: "booked", ...values, id: `mine_${made}` };
        table.set(row.id, row);
        return { id: row.id, title: null, values: row };
      },
    },
  });
  return host;
}

const visits = (host: ReturnType<typeof racingHost>) =>
  [...(host.records.get(VISIT)?.values() ?? [])] as Row[];

describe("the same booking sent twice at once", () => {
  it("bookVisit answers the visit the other call made, and books one visit", async () => {
    const host = racingHost(["visit:job_1:req-00000001"]);
    const out = await host.runTool<{ visitId: string; existing: boolean; crew: unknown[] }>(
      "bookVisit",
      {
        jobId: "job_1",
        visitTypeId: "vt_1",
        starts: "2031-06-02T22:00:00.000Z",
        crew: [{ staffId: "usr_dale" }],
        requestId: "req-00000001",
      },
    );
    expect(out).toMatchObject({ visitId: "theirs_1", existing: true });
    expect(out.crew).toHaveLength(1);
    expect(visits(host).map((v) => [v.id, v.state])).toEqual([["theirs_1", "booked"]]);
  });

  it("bookDays keeps the days it made when the other call makes a later day first", async () => {
    const day = (starts: string, ends: string) => ({ starts, ends });
    const host = racingHost(["days:job_1:req-00000002:1"]);
    const out = await host.runTool<{ visits: { visitId: string }[] }>("bookDays", {
      jobId: "job_1",
      visitTypeId: "vt_1",
      days: [
        day("2031-06-02T21:00:00.000Z", "2031-06-03T05:00:00.000Z"),
        day("2031-06-03T21:00:00.000Z", "2031-06-04T05:00:00.000Z"),
        day("2031-06-04T21:00:00.000Z", "2031-06-05T05:00:00.000Z"),
      ],
      crew: [{ staffId: "usr_dale" }],
      requestId: "req-00000002",
    });
    expect(out.visits).toHaveLength(3);
    // No day is cancelled: before, the first day went when the second was found already made.
    expect(visits(host).map((v) => v.state)).toEqual(["booked", "booked", "booked"]);
    // One place a person on each day.
    expect([...(host.records.get(PLACE)?.values() ?? [])]).toHaveLength(3);
  });
});

describe("a booking whose crew the host refuses for a reason that is no clash", () => {
  // With Rostering installed only a rosterer puts someone on a shift (forbidden); a person who
  // is not staff any more is not found.
  for (const code of ["forbidden", "not_found"]) {
    it(`bookVisit books nothing (${code})`, async () => {
      const host = racingHost([], code);
      await expect(
        host.runTool("bookVisit", {
          jobId: "job_1",
          visitTypeId: "vt_1",
          starts: "2031-06-02T22:00:00.000Z",
          crew: [{ staffId: "usr_dale" }],
        }),
      ).rejects.toMatchObject({ code });
      // The visit it made is not left on the board with nobody on it.
      expect(visits(host).map((v) => v.state)).toEqual(["cancelled"]);
    });
  }

  it("bookDays books no day", async () => {
    const host = racingHost([], "forbidden");
    await expect(
      host.runTool("bookDays", {
        jobId: "job_1",
        visitTypeId: "vt_1",
        days: [
          { starts: "2031-06-02T21:00:00.000Z", ends: "2031-06-03T05:00:00.000Z" },
          { starts: "2031-06-03T21:00:00.000Z", ends: "2031-06-04T05:00:00.000Z" },
        ],
        crew: [{ staffId: "usr_dale" }],
        requestId: "req-00000003",
      }),
    ).rejects.toMatchObject({ code: "forbidden" });
    expect(visits(host).map((v) => v.state)).toEqual(["cancelled"]);
  });
});

describe("the Book sheet's request id", () => {
  // Ids as the host makes them: a prefix and a ULID.
  const job = "rec_01KD2M8Q4T6V9XBZC3E5G7J9LN";
  const crew = "crew:rec_01KD2M8Q4T6V9XBZC3E5G7J9LP";
  const person = "person:usr_01KD2M8Q4T6V9XBZC3E5G7J9LQ";
  const starts = "2031-06-02T22:00:00.000Z";

  it("is one bookVisit takes, with a crew, a person or nobody chosen", async () => {
    for (const lead of [crew, person, null]) {
      const host = createTestHost(extension, {
        records: {
          [JOB]: [{ id: job, title: "Repaint", billing: "fixed" }],
          "jobs.visittype": [{ id: "vt_1", name: "Painting", defaultMinutes: 120 }],
        },
      });
      const out = await host.runTool<{ visitId: string; existing: boolean }>("bookVisit", {
        jobId: job,
        visitTypeId: "vt_1",
        starts,
        requestId: bookingRequestId(starts, lead),
      });
      expect(out.existing, String(lead)).toBe(false);
    }
  });

  it("is one bookDays takes, for one day or the most days, with a crew chosen", async () => {
    for (const count of [1, 31]) {
      const host = createTestHost(extension, {
        records: {
          [JOB]: [{ id: job, title: "Repaint", billing: "fixed" }],
          "jobs.visittype": [{ id: "vt_1", name: "Painting", defaultMinutes: 120 }],
        },
      });
      const days = Array.from({ length: count }, (_, i) => ({
        starts: new Date(Date.UTC(2031, 5, 2 + i, 21)).toISOString(),
        ends: new Date(Date.UTC(2031, 5, 3 + i, 5)).toISOString(),
      }));
      const requestId = bookingRequestId(days[0]?.starts ?? "", person, count);
      expect(requestId).not.toBe(bookingRequestId(days[0]?.starts ?? "", person));
      const out = await host.runTool<{ visits: unknown[] }>("bookDays", {
        jobId: job,
        visitTypeId: "vt_1",
        days,
        requestId,
      });
      expect(out.visits).toHaveLength(count);
    }
  });

  it("is the same for the same time and crew, and another for another", () => {
    const one = bookingRequestId(starts, crew);
    expect(bookingRequestId(starts, crew)).toBe(one);
    expect(bookingRequestId(starts, person)).not.toBe(one);
    expect(bookingRequestId(starts, null)).not.toBe(one);
    expect(bookingRequestId("2031-06-03T22:00:00.000Z", crew)).not.toBe(one);
    expect(bookingRequestId(starts, "crew:rec_01KD2M8Q4T6V9XBZC3E5G7J9LR")).not.toBe(one);
  });
});

const plainHost = (records: Record<string, Row[]> = {}) =>
  createTestHost(extension, {
    records: {
      [JOB]: [{ id: "job_1", title: "Repaint", billing: "fixed" }],
      "jobs.visittype": [{ id: "vt_1", name: "Painting", defaultMinutes: 120 }],
      ...records,
    },
  });

describe("a visit's times", () => {
  it("bookVisit refuses an end that is not after the start, and books nothing", async () => {
    const host = plainHost();
    for (const ends of ["2031-06-02T21:00:00.000Z", "2031-06-02T22:00:00.000Z"]) {
      await expect(
        host.runTool("bookVisit", {
          jobId: "job_1",
          visitTypeId: "vt_1",
          starts: "2031-06-02T22:00:00.000Z",
          ends,
        }),
      ).rejects.toMatchObject({ code: "invalid_input" });
    }
    expect([...(host.records.get(VISIT)?.values() ?? [])]).toEqual([]);
  });

  it("moveVisit refuses an end that is not after the start, and moves nothing", async () => {
    const visit = {
      id: "v_1",
      job: "job_1",
      starts: "2031-06-02T22:00:00.000Z",
      ends: "2031-06-03T00:00:00.000Z",
      state: "booked",
    };
    const host = plainHost({ [VISIT]: [visit] });
    await expect(
      host.runTool("moveVisit", {
        visitId: "v_1",
        starts: "2031-06-04T22:00:00.000Z",
        ends: "2031-06-04T20:00:00.000Z",
      }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    expect(host.records.get(VISIT)?.get("v_1")).toMatchObject(visit);
  });
});

describe("crew on a cancelled visit", () => {
  it("assignCrew refuses: nobody gets a live place, a shift on the roster, for a visit that is off", async () => {
    const host = plainHost({
      [VISIT]: [
        {
          id: "v_off",
          job: "job_1",
          starts: "2031-06-02T22:00:00.000Z",
          ends: "2031-06-03T00:00:00.000Z",
          state: "cancelled",
        },
      ],
    });
    await expect(
      host.runTool("assignCrew", { visitId: "v_off", staffId: "usr_dale" }),
    ).rejects.toMatchObject({ code: "conflict", details: { rule: "visit_cancelled" } });
    expect([...(host.records.get(PLACE)?.values() ?? [])]).toEqual([]);
  });
});

describe("a draft line corrected twice from the same draft", () => {
  it("editLine refuses the second, different correction, naming the first; the same again finds it", async () => {
    const host = plainHost({
      [LINE]: [
        {
          id: "l_1",
          job: "job_1",
          kind: "material",
          description: "Cable",
          quantity: 30,
          unit: "m",
          state: "draft",
        },
      ],
    });
    const first = await host.runTool<{ id: string; unitPrice: number }>("editLine", {
      lineId: "l_1",
      unitPrice: 1.1,
    });
    expect(first.unitPrice).toBe(1.1);
    // Someone whose screen still shows the draft prices it differently: not answered the first
    // price as though theirs was taken.
    await expect(host.runTool("editLine", { lineId: "l_1", unitPrice: 1.2 })).rejects.toMatchObject(
      { code: "conflict", details: { rule: "replaced", line: first.id } },
    );
    await expect(host.runTool("editLine", { lineId: "l_1", unit: null })).rejects.toMatchObject({
      code: "conflict",
    });
    // The same correction sent again (a retry) still finds its line.
    const again = await host.runTool<{ id: string }>("editLine", { lineId: "l_1", unitPrice: 1.1 });
    expect(again.id).toBe(first.id);
    expect([...(host.records.get(LINE)?.values() ?? [])]).toHaveLength(2);
  });
});
