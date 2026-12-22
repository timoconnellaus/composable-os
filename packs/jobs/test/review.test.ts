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

  it("is the same for the same time and crew, and another for another", () => {
    const one = bookingRequestId(starts, crew);
    expect(bookingRequestId(starts, crew)).toBe(one);
    expect(bookingRequestId(starts, person)).not.toBe(one);
    expect(bookingRequestId(starts, null)).not.toBe(one);
    expect(bookingRequestId("2031-06-03T22:00:00.000Z", crew)).not.toBe(one);
    expect(bookingRequestId(starts, "crew:rec_01KD2M8Q4T6V9XBZC3E5G7J9LR")).not.toBe(one);
  });
});
