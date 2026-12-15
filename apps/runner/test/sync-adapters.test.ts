// The calendar sync adapters against fake sessions shaped like the Google and Outlook calendar
// sessions (stage 6a, ADR 0112; the sessions are stage 73 step 8's): normalisation, the backfill
// window, private events and restricted reads left out, and reconciliation's listings.
import { describe, expect, it } from "vitest";
import { ObservationTracker } from "../src/integrations/queue.ts";
import { googleCalendarAdapter, outlookCalendarAdapter } from "../src/integrations/sync.ts";

const NOW = "2026-11-05T12:00:00.000Z";
const SINCE = "2026-08-07T12:00:00.000Z"; // 90 days

function ctx(tracker = new ObservationTracker()) {
  return { since: SINCE, now: NOW, tracker, limit: 25 };
}

describe("Google Calendar", () => {
  it("maps events, leaves private ones out and drops a restricted listing whole", async () => {
    const tracker = new ObservationTracker();
    const session = {
      listEvents: async () => [
        {
          id: "e1",
          title: "Kick-off",
          start: { kind: "dateTime", dateTime: new Date("2026-08-08T09:00:00Z") },
          end: { kind: "dateTime", dateTime: new Date("2026-08-08T10:00:00Z") },
          status: "confirmed",
          attendees: [{ email: "bo@ext.org", organizer: true }],
        },
        {
          id: "e2",
          title: "Private event",
          private: true,
          start: { kind: "dateTime", dateTime: "2026-08-08T11:00:00.000Z" },
          end: { kind: "dateTime", dateTime: "2026-08-08T12:00:00.000Z" },
          status: "confirmed",
        },
      ],
    };
    const out = await googleCalendarAdapter.pull(session, null, ctx(tracker));
    expect(out.items).toEqual([
      expect.objectContaining({ kind: "meeting", uid: "google:e1", title: "Kick-off" }),
    ]);
    tracker.restricted = true;
    const restricted = await googleCalendarAdapter.pull(
      {
        listEvents: async () => {
          tracker.restricted = true;
          return session.listEvents();
        },
      },
      null,
      ctx(tracker),
    );
    expect(restricted.items).toEqual([]);
  });
});

describe("Outlook calendars", () => {
  it("maps calendar events and leaves private ones out", async () => {
    const out = await outlookCalendarAdapter.pull(
      {
        listEvents: async () => [
          {
            id: "1",
            start: "2026-08-09T09:00:00Z",
            end: "2026-08-09T10:00:00Z",
            subject: "Demo",
            preview: "Agenda",
            webLink: "https://outlook.office.com/calendar/item/1",
            attendees: [{ address: "bo@ext.org" }],
          },
          {
            id: "2",
            start: "2026-08-09T11:00:00Z",
            end: "2026-08-09T12:00:00Z",
            private: true,
          },
        ],
      },
      null,
      ctx(),
    );
    expect(out.items).toEqual([
      expect.objectContaining({
        kind: "meeting",
        title: "Demo",
        description: "Agenda",
        url: "https://outlook.office.com/calendar/item/1",
      }),
    ]);
  });
});

describe("delete reconciliation listings", () => {
  it("list ids per window and say when a listing was cut short", async () => {
    const from = new Date("2026-08-01T00:00:00Z");
    const to = new Date("2026-08-08T00:00:00Z");
    const asked: unknown[] = [];
    const listing = (count: number) => ({
      listEvents: async (options: unknown) => {
        asked.push(options);
        return Array.from({ length: count }, (_, i) => ({ id: `e${i}` }));
      },
    });
    expect(await googleCalendarAdapter.listIds?.(listing(2), from, to)).toEqual({
      ids: ["e0", "e1"],
      complete: true,
    });
    expect(asked[0]).toEqual({ timeMin: from, timeMax: to, maxResults: 2500 });
    expect((await googleCalendarAdapter.listIds?.(listing(2500), from, to))?.complete).toBe(false);
    expect(await outlookCalendarAdapter.listIds?.(listing(1), from, to)).toEqual({
      ids: ["e0"],
      complete: true,
    });
    expect(asked[2]).toEqual({
      start: from.toISOString(),
      end: to.toISOString(),
      maxResults: 2500,
    });
    expect((await outlookCalendarAdapter.listIds?.(listing(2500), from, to))?.complete).toBe(false);
  });
});
