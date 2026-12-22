// Microsoft's provider code on Node (stage 73 step 8): the sign-in page's address, the token
// calls' refusals, events as the session gives them (times in UTC), paging, and calendar links.
// The connect flow, sync and expiry end to end are apps/runner/test/connections-calendar.test.ts.
import { describe, expect, it } from "vitest";
import {
  authorizeUrl,
  calendarIdOf,
  calendarUrl,
  configured,
  eventFromGraph,
  listEvents,
  MicrosoftError,
  refresh,
} from "../src/calendar.ts";

const SETTINGS = {
  MICROSOFT_CALENDAR_CLIENT_ID: "client-id",
  MICROSOFT_CALENDAR_CLIENT_SECRET: "client-secret",
};

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });

describe("the sign-in page", () => {
  it("asks for calendars read only, offline, with PKCE, through the tenant set", () => {
    const input = { redirectUri: "https://crm.example/cb", state: "s", codeChallenge: "c" };
    const url = new URL(authorizeUrl(SETTINGS, input));
    expect(url.origin + url.pathname).toBe(
      "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
    );
    expect(url.searchParams.get("scope")).toBe(
      "offline_access openid email User.Read Calendars.Read",
    );
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    const tenant = new URL(
      authorizeUrl({ ...SETTINGS, MICROSOFT_CALENDAR_TENANT: "contoso.example" }, input),
    );
    expect(tenant.pathname).toBe("/contoso.example/oauth2/v2.0/authorize");
    expect(() => authorizeUrl({ ...SETTINGS, MICROSOFT_CALENDAR_TENANT: "a/b" }, input)).toThrow(
      /TENANT/,
    );
    expect(configured({})).toBe(false);
  });
});

describe("tokens", () => {
  it("a refused refresh carries Microsoft's error code", async () => {
    const error = await refresh(SETTINGS, async () => json({ error: "invalid_grant" }, 400), "rt")
      .then(() => null)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(MicrosoftError);
    expect(error).toMatchObject({ status: 400, code: "invalid_grant" });
  });
});

describe("events", () => {
  it("are in UTC, and a private one keeps only its times", () => {
    expect(
      eventFromGraph({
        id: "1",
        subject: "Doctor",
        sensitivity: "private",
        start: { dateTime: "2026-12-01T09:00:00.0000000", timeZone: "UTC" },
        end: { dateTime: "2026-12-01T10:00:00.0000000", timeZone: "UTC" },
      }),
    ).toEqual({
      id: "1",
      start: "2026-12-01T09:00:00.000Z",
      end: "2026-12-01T10:00:00.000Z",
      private: true,
    });
    expect(
      eventFromGraph({
        id: "2",
        subject: "Demo",
        isCancelled: true,
        start: { dateTime: "2026-12-01T09:00:00.0000000" },
        end: { dateTime: "2026-12-01T10:00:00.0000000" },
        organizer: { emailAddress: { address: "Ada@Contoso.com", name: "Ada" } },
        attendees: [{ emailAddress: { address: "bo@ext.org" } }, {}],
      }),
    ).toMatchObject({
      subject: "Demo",
      cancelled: true,
      organizer: { address: "ada@contoso.com", name: "Ada" },
      attendees: [{ address: "bo@ext.org" }],
    });
  });

  it("follow Graph's next links up to the most asked for, in UTC", async () => {
    const asked: { url: string; prefer: string | null }[] = [];
    const fetch = async (input: string, init?: RequestInit) => {
      asked.push({ url: input, prefer: new Headers(init?.headers).get("prefer") });
      const page = asked.length;
      const value = Array.from({ length: 100 }, (_, i) => ({
        id: `e${page}-${i}`,
        start: { dateTime: "2026-12-01T09:00:00.0000000" },
        end: { dateTime: "2026-12-01T10:00:00.0000000" },
      }));
      return json({ value, "@odata.nextLink": `https://graph.microsoft.com/v1.0/next/${page}` });
    };
    const events = await listEvents(fetch, "token", "default", {
      from: new Date("2026-12-01T00:00:00Z"),
      to: new Date("2026-12-08T00:00:00Z"),
      max: 150,
    });
    expect(events).toHaveLength(150);
    expect(asked).toHaveLength(2);
    expect(asked[0]?.url).toMatch(
      /^https:\/\/graph\.microsoft\.com\/v1\.0\/me\/calendar\/calendarView\?/,
    );
    expect(asked[1]?.url).toBe("https://graph.microsoft.com/v1.0/next/1");
    expect(asked.every((a) => a.prefer === 'outlook.timezone="UTC"')).toBe(true);
  });
});

describe("calendar links", () => {
  it("name one calendar, and nothing else is one", () => {
    expect(calendarIdOf(calendarUrl("AAMkAD=="))).toBe("AAMkAD==");
    expect(calendarIdOf("https://outlook.office.com/calendar/default")).toBe("default");
    expect(() => calendarIdOf("https://outlook.office.com/mail/inbox")).toThrow(/calendar links/);
  });
});
