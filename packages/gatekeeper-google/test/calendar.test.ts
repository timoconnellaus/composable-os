// Google's provider code on Node (stage 73 step 8): the consent page's address, the token calls'
// refusals, events as the session gives them, paging, and calendar links. The connect flow, sync
// and expiry end to end are apps/runner/test/connections-calendar.test.ts.
import { describe, expect, it } from "vitest";
import {
  authorizeUrl,
  calendarIdOf,
  calendarUrl,
  configured,
  eventFromGoogle,
  GoogleError,
  listEvents,
  refresh,
} from "../src/calendar.ts";

const SETTINGS = {
  GOOGLE_CALENDAR_CLIENT_ID: "client-id",
  GOOGLE_CALENDAR_CLIENT_SECRET: "client-secret",
};

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });

describe("the consent page", () => {
  it("asks for calendars read only, offline, with PKCE", () => {
    const url = new URL(
      authorizeUrl(SETTINGS, {
        redirectUri: "https://crm.example/gatekeeper/google/callback",
        state: "con_1.flow",
        codeChallenge: "challenge",
      }),
    );
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: "client-id",
      response_type: "code",
      access_type: "offline",
      code_challenge: "challenge",
      code_challenge_method: "S256",
      state: "con_1.flow",
      scope: "openid email https://www.googleapis.com/auth/calendar.readonly",
    });
  });

  it("needs the host's OAuth client", () => {
    expect(configured({})).toBe(false);
    expect(configured(SETTINGS)).toBe(true);
    expect(() =>
      authorizeUrl({}, { redirectUri: "https://x", state: "s", codeChallenge: "c" }),
    ).toThrow(/not set up/);
  });
});

describe("tokens", () => {
  it("a refused refresh carries Google's error code", async () => {
    const error = await refresh(SETTINGS, async () => json({ error: "invalid_grant" }, 400), "rt")
      .then(() => null)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GoogleError);
    expect(error).toMatchObject({ status: 400, code: "invalid_grant" });
  });
});

describe("events", () => {
  it("keep only the times of a private event", () => {
    const event = eventFromGoogle(
      {
        id: "e1",
        summary: "Doctor",
        location: "Clinic",
        visibility: "private",
        start: { dateTime: "2026-12-01T09:00:00Z" },
        end: { dateTime: "2026-12-01T10:00:00Z" },
        attendees: [{ email: "dr@clinic.test" }],
      },
      true,
    );
    expect(event).toEqual({
      id: "e1",
      title: "Private event",
      private: true,
      status: "confirmed",
      start: { kind: "dateTime", dateTime: "2026-12-01T09:00:00.000Z" },
      end: { kind: "dateTime", dateTime: "2026-12-01T10:00:00.000Z" },
    });
  });

  it("give the description only when asked, and all-day dates as dates", () => {
    const raw = {
      id: "e2",
      summary: "Offsite",
      description: "Notes",
      start: { date: "2026-12-02" },
      end: { date: "2026-12-03" },
      attendees: [{ email: "Bo@Ext.org", organizer: true }],
    };
    expect(eventFromGoogle(raw, false)).not.toHaveProperty("description");
    expect(eventFromGoogle(raw, true)).toMatchObject({
      description: "Notes",
      start: { kind: "date", date: "2026-12-02" },
      attendees: [{ email: "bo@ext.org", organizer: true }],
    });
  });

  it("are read page by page up to the most asked for", async () => {
    const urls: URL[] = [];
    const fetch = async (input: string) => {
      const url = new URL(input);
      urls.push(url);
      const offset = Number(url.searchParams.get("pageToken") ?? 0);
      const size = Number(url.searchParams.get("maxResults"));
      const items = Array.from({ length: size }, (_, i) => ({
        id: `e${offset + i}`,
        start: { dateTime: "2026-12-01T09:00:00Z" },
        end: { dateTime: "2026-12-01T10:00:00Z" },
      }));
      return json({ items, nextPageToken: String(offset + size) });
    };
    const events = await listEvents(fetch, "token", "me@example.com", {
      from: new Date("2026-12-01T00:00:00Z"),
      to: new Date("2026-12-08T00:00:00Z"),
      max: 300,
      includeDescriptions: false,
    });
    expect(events).toHaveLength(300);
    expect(urls.map((u) => u.searchParams.get("maxResults"))).toEqual(["250", "50"]);
    expect(urls[0]?.pathname).toBe("/calendar/v3/calendars/me%40example.com/events");
    expect(urls[0]?.searchParams.get("singleEvents")).toBe("true");
  });
});

describe("calendar links", () => {
  it("name one calendar, and nothing else is one", () => {
    expect(calendarIdOf(calendarUrl("team@group.calendar.google.com"))).toBe(
      "team@group.calendar.google.com",
    );
    expect(calendarIdOf("https://calendar.google.com/calendar/primary")).toBe("primary");
    expect(() => calendarIdOf("https://mail.google.com/mail/u/0")).toThrow(/calendar links/);
    expect(() => calendarIdOf("not a link")).toThrow(/Not a calendar link/);
  });
});
