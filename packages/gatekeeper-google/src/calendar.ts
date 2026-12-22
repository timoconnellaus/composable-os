// Google Calendar for the connections process (stage 73 step 8): Google's OAuth (a web client with
// PKCE and offline access) and the Calendar API's reads, over plain `fetch`, with no Worker imports.
// The calendar gatekeeper (apps/runner/src/connections/modules/calendar.ts) keeps the tokens
// sealed and calls these; nothing here stores anything.
import type { GoogleCalendarEvent, GoogleCalendarInfo } from "./types.js";

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** The settings the gatekeeper reads: the deployment's Google OAuth client for calendars. */
export interface GoogleSettings {
  GOOGLE_CALENDAR_CLIENT_ID?: string | undefined;
  GOOGLE_CALENDAR_CLIENT_SECRET?: string | undefined;
}

export const SETTING_NAMES = [
  "GOOGLE_CALENDAR_CLIENT_ID",
  "GOOGLE_CALENDAR_CLIENT_SECRET",
] as const;

const AUTHORIZE = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN = "https://oauth2.googleapis.com/token";
const REVOKE = "https://oauth2.googleapis.com/revoke";
const USERINFO = "https://openidconnect.googleapis.com/v1/userinfo";
const CALENDAR = "https://www.googleapis.com/calendar/v3";

/** What the account is asked for: who it is, and its calendars read only. */
export const SCOPES = ["openid", "email", "https://www.googleapis.com/auth/calendar.readonly"];

/** The resource a connection binds: one calendar of the account. */
export const CALENDAR_URL_PATTERN = "https://calendar.google.com/calendar/:calendarId";

/** Most events one listing reads (Google's own most for one `events.list` is 2,500). */
export const MAX_EVENTS = 2500;

/** A failed call to Google: its HTTP status and, for OAuth, its error code. */
export class GoogleError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | null = null,
  ) {
    super(message);
    this.name = "GoogleError";
  }
}

export interface Tokens {
  accessToken: string;
  refreshToken: string | null;
  /** Milliseconds since the epoch. */
  expiresAt: number;
}

function clientOf(settings: GoogleSettings): { id: string; secret: string } {
  const id = settings.GOOGLE_CALENDAR_CLIENT_ID?.trim() ?? "";
  const secret = settings.GOOGLE_CALENDAR_CLIENT_SECRET?.trim() ?? "";
  if (!id || !secret) {
    throw new Error("Google calendars are not set up on this host (its Google OAuth client)");
  }
  return { id, secret };
}

/** Whether the host has the Google OAuth client calendars need. */
export function configured(settings: GoogleSettings): boolean {
  return Boolean(
    settings.GOOGLE_CALENDAR_CLIENT_ID?.trim() && settings.GOOGLE_CALENDAR_CLIENT_SECRET?.trim(),
  );
}

/** Google's consent page for a connect flow. */
export function authorizeUrl(
  settings: GoogleSettings,
  input: { redirectUri: string; state: string; codeChallenge: string },
): string {
  const url = new URL(AUTHORIZE);
  url.search = new URLSearchParams({
    client_id: clientOf(settings).id,
    redirect_uri: input.redirectUri,
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    // A refresh token every time, so a reconnect always gets one.
    prompt: "consent select_account",
    state: input.state,
    code_challenge: input.codeChallenge,
    code_challenge_method: "S256",
  }).toString();
  return url.toString();
}

async function tokenCall(fetch: Fetch, body: Record<string, string>): Promise<Tokens> {
  const response = await fetch(TOKEN, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams(body).toString(),
  });
  const json = (await response.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error?: string;
  };
  if (!response.ok || !json.access_token) {
    throw new GoogleError(
      `Google refused the token request (${json.error ?? response.status})`,
      response.status,
      json.error ?? null,
    );
  }
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token ?? null,
    expiresAt: Date.now() + Math.max(60, Number(json.expires_in) || 3600) * 1000,
  };
}

/** Trades the callback's code for tokens. */
export function exchangeCode(
  settings: GoogleSettings,
  fetch: Fetch,
  input: { code: string; redirectUri: string; codeVerifier: string },
): Promise<Tokens> {
  const client = clientOf(settings);
  return tokenCall(fetch, {
    grant_type: "authorization_code",
    code: input.code,
    redirect_uri: input.redirectUri,
    code_verifier: input.codeVerifier,
    client_id: client.id,
    client_secret: client.secret,
  });
}

/** A new access token. Google answers `invalid_grant` once the account withdrew the grant. */
export function refresh(settings: GoogleSettings, fetch: Fetch, refreshToken: string) {
  const client = clientOf(settings);
  return tokenCall(fetch, {
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: client.id,
    client_secret: client.secret,
  });
}

/** Tells Google to forget the grant. Best effort: a token already gone is fine. */
export async function revoke(fetch: Fetch, token: string): Promise<void> {
  await fetch(REVOKE, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token }).toString(),
  });
}

async function api<T>(fetch: Fetch, token: string, url: string): Promise<T> {
  const response = await fetch(url, {
    headers: { authorization: `Bearer ${token}`, accept: "application/json" },
  });
  if (!response.ok) {
    const json = (await response.json().catch(() => ({}))) as {
      error?: { message?: string; status?: string };
    };
    throw new GoogleError(
      `Google answered ${response.status}${json.error?.status ? ` (${json.error.status})` : ""}`,
      response.status,
      json.error?.status ?? null,
    );
  }
  return (await response.json()) as T;
}

/** The signed-in account's address. */
export async function whoAmI(fetch: Fetch, token: string): Promise<{ email: string }> {
  const me = await api<{ email?: string }>(fetch, token, USERINFO);
  if (!me.email) throw new GoogleError("Google did not say which account this is", 502);
  return { email: me.email.toLowerCase() };
}

interface ApiCalendar {
  id: string;
  summary?: string;
  summaryOverride?: string;
  timeZone?: string;
  accessRole?: string;
  primary?: boolean;
}

function calendarInfo(c: ApiCalendar): GoogleCalendarInfo {
  return {
    id: c.id,
    name: c.summaryOverride ?? c.summary ?? c.id,
    primary: c.primary === true,
    ...(c.timeZone ? { timeZone: c.timeZone } : {}),
    ...(c.accessRole ? { accessRole: c.accessRole } : {}),
  };
}

/** The calendars the account can read (free/busy-only ones left out), primary first. */
export async function listCalendars(fetch: Fetch, token: string): Promise<GoogleCalendarInfo[]> {
  const out: GoogleCalendarInfo[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 10; page++) {
    const url = new URL(`${CALENDAR}/users/me/calendarList`);
    url.searchParams.set("maxResults", "250");
    url.searchParams.set("minAccessRole", "reader");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const body = await api<{ items?: ApiCalendar[]; nextPageToken?: string }>(
      fetch,
      token,
      url.toString(),
    );
    out.push(...(body.items ?? []).map(calendarInfo));
    pageToken = body.nextPageToken;
    if (!pageToken) break;
  }
  return out.sort((a, b) => Number(b.primary) - Number(a.primary));
}

/** One calendar of the account; `primary` is the account's own. */
export async function getCalendar(
  fetch: Fetch,
  token: string,
  calendarId: string,
): Promise<GoogleCalendarInfo> {
  return calendarInfo(
    await api<ApiCalendar>(
      fetch,
      token,
      `${CALENDAR}/users/me/calendarList/${encodeURIComponent(calendarId)}`,
    ),
  );
}

interface ApiTime {
  date?: string;
  dateTime?: string;
  timeZone?: string;
}

interface ApiEvent {
  id: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  visibility?: string;
  start?: ApiTime;
  end?: ApiTime;
  attendees?: {
    email?: string;
    displayName?: string;
    organizer?: boolean;
    responseStatus?: string;
  }[];
  organizer?: { email?: string; displayName?: string };
}

function time(t: ApiTime | undefined): GoogleCalendarEvent["start"] {
  if (t?.date) return { kind: "date", date: t.date };
  return {
    kind: "dateTime",
    dateTime: new Date(t?.dateTime ?? 0).toISOString(),
    ...(t?.timeZone ? { timeZone: t.timeZone } : {}),
  };
}

/**
 * An event as the session gives it. A private or confidential event keeps only its times and
 * `private: true`: its title, place, people and notes stay in the calendar.
 */
export function eventFromGoogle(e: ApiEvent, includeDescription: boolean): GoogleCalendarEvent {
  const status: GoogleCalendarEvent["status"] =
    e.status === "cancelled" || e.status === "tentative" ? e.status : "confirmed";
  const base = { id: e.id, start: time(e.start), end: time(e.end), status };
  if (e.visibility === "private" || e.visibility === "confidential") {
    return { ...base, title: "Private event", private: true };
  }
  const attendees = (e.attendees ?? [])
    .filter((a): a is typeof a & { email: string } => typeof a.email === "string")
    .map((a) => ({
      email: a.email.toLowerCase(),
      ...(a.displayName ? { displayName: a.displayName } : {}),
      ...(a.organizer ? { organizer: true as const } : {}),
    }));
  return {
    ...base,
    title: e.summary ?? "(no title)",
    ...(e.location ? { location: e.location } : {}),
    ...(includeDescription && e.description ? { description: e.description } : {}),
    ...(e.htmlLink ? { htmlLink: e.htmlLink } : {}),
    ...(attendees.length ? { attendees } : {}),
    ...(e.organizer?.email
      ? {
          organizer: {
            email: e.organizer.email.toLowerCase(),
            ...(e.organizer.displayName ? { displayName: e.organizer.displayName } : {}),
          },
        }
      : {}),
  };
}

/** The events of [from, to), recurring ones as their single occurrences, at most `max`. */
export async function listEvents(
  fetch: Fetch,
  token: string,
  calendarId: string,
  window: { from: Date; to: Date; max: number; includeDescriptions: boolean },
): Promise<GoogleCalendarEvent[]> {
  const out: GoogleCalendarEvent[] = [];
  const max = Math.min(Math.max(1, window.max), MAX_EVENTS);
  let pageToken: string | undefined;
  while (out.length < max) {
    const url = new URL(`${CALENDAR}/calendars/${encodeURIComponent(calendarId)}/events`);
    url.searchParams.set("timeMin", window.from.toISOString());
    url.searchParams.set("timeMax", window.to.toISOString());
    url.searchParams.set("singleEvents", "true");
    url.searchParams.set("orderBy", "startTime");
    url.searchParams.set("maxResults", String(Math.min(250, max - out.length)));
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const body = await api<{ items?: ApiEvent[]; nextPageToken?: string }>(
      fetch,
      token,
      url.toString(),
    );
    for (const e of body.items ?? []) out.push(eventFromGoogle(e, window.includeDescriptions));
    pageToken = body.nextPageToken;
    if (!pageToken) break;
  }
  return out.slice(0, max);
}

/** One event of the calendar. */
export async function getEvent(
  fetch: Fetch,
  token: string,
  calendarId: string,
  eventId: string,
): Promise<GoogleCalendarEvent> {
  return eventFromGoogle(
    await api<ApiEvent>(
      fetch,
      token,
      `${CALENDAR}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    ),
    true,
  );
}

/** The calendar a resource URL names (`primary` for the account's own). */
export function calendarIdOf(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Not a calendar link");
  }
  const parts = parsed.pathname.split("/").filter(Boolean);
  if (parsed.origin !== "https://calendar.google.com" || parts[0] !== "calendar" || !parts[1]) {
    throw new Error("Google calendar links look like https://calendar.google.com/calendar/<id>");
  }
  const id = decodeURIComponent(parts[1]);
  if (!id || id.length > 300 || /[\s/]/.test(id)) throw new Error("Not a calendar id");
  return id;
}

export function calendarUrl(calendarId: string): string {
  return `https://calendar.google.com/calendar/${encodeURIComponent(calendarId)}`;
}
