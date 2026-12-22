// Outlook calendars for the connections process (stage 73 step 8): Microsoft's identity platform
// (an Entra ID app, authorization code with PKCE and offline access) and Microsoft Graph's calendar
// reads, over plain `fetch`, with no Worker imports. The calendar gatekeeper
// (apps/runner/src/connections/modules/calendar.ts) keeps the tokens sealed and calls these;
// nothing here stores anything.
import type { OutlookCalendarEvent, OutlookCalendarInfo } from "./types.js";

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** The settings the gatekeeper reads: the deployment's Entra ID app for calendars. */
export interface MicrosoftSettings {
  MICROSOFT_CALENDAR_CLIENT_ID?: string | undefined;
  MICROSOFT_CALENDAR_CLIENT_SECRET?: string | undefined;
  /** The tenant accounts sign in through: a tenant id, `organizations` or `common` (default). */
  MICROSOFT_CALENDAR_TENANT?: string | undefined;
}

export const SETTING_NAMES = [
  "MICROSOFT_CALENDAR_CLIENT_ID",
  "MICROSOFT_CALENDAR_CLIENT_SECRET",
  "MICROSOFT_CALENDAR_TENANT",
] as const;

const LOGIN = "https://login.microsoftonline.com";
const GRAPH = "https://graph.microsoft.com/v1.0";

/** What the account is asked for: who it is, and its calendars read only. */
export const SCOPES = ["offline_access", "openid", "email", "User.Read", "Calendars.Read"];

/** The resource a connection binds: one calendar of the account (`default` for its own). */
export const CALENDAR_URL_PATTERN = "https://outlook.office.com/calendar/:calendarId";

/** Most events one listing reads. */
export const MAX_EVENTS = 2500;

/** A failed call to Microsoft: its HTTP status and, for OAuth, its error code. */
export class MicrosoftError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | null = null,
  ) {
    super(message);
    this.name = "MicrosoftError";
  }
}

export interface Tokens {
  accessToken: string;
  refreshToken: string | null;
  /** Milliseconds since the epoch. */
  expiresAt: number;
}

function clientOf(settings: MicrosoftSettings): { id: string; secret: string; tenant: string } {
  const id = settings.MICROSOFT_CALENDAR_CLIENT_ID?.trim() ?? "";
  const secret = settings.MICROSOFT_CALENDAR_CLIENT_SECRET?.trim() ?? "";
  if (!id || !secret) {
    throw new Error("Outlook calendars are not set up on this host (its Microsoft app)");
  }
  const tenant = settings.MICROSOFT_CALENDAR_TENANT?.trim() || "common";
  if (!/^[A-Za-z0-9.-]{1,100}$/.test(tenant)) {
    throw new Error("MICROSOFT_CALENDAR_TENANT must be a tenant id, a domain or `common`");
  }
  return { id, secret, tenant };
}

/** Whether the host has the Microsoft app calendars need. */
export function configured(settings: MicrosoftSettings): boolean {
  return Boolean(
    settings.MICROSOFT_CALENDAR_CLIENT_ID?.trim() &&
      settings.MICROSOFT_CALENDAR_CLIENT_SECRET?.trim(),
  );
}

/** Microsoft's sign-in and consent page for a connect flow. */
export function authorizeUrl(
  settings: MicrosoftSettings,
  input: { redirectUri: string; state: string; codeChallenge: string },
): string {
  const client = clientOf(settings);
  const url = new URL(`${LOGIN}/${client.tenant}/oauth2/v2.0/authorize`);
  url.search = new URLSearchParams({
    client_id: client.id,
    redirect_uri: input.redirectUri,
    response_type: "code",
    response_mode: "query",
    scope: SCOPES.join(" "),
    prompt: "select_account",
    state: input.state,
    code_challenge: input.codeChallenge,
    code_challenge_method: "S256",
  }).toString();
  return url.toString();
}

async function tokenCall(
  settings: MicrosoftSettings,
  fetch: Fetch,
  body: Record<string, string>,
): Promise<Tokens> {
  const client = clientOf(settings);
  const response = await fetch(`${LOGIN}/${client.tenant}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams({
      ...body,
      client_id: client.id,
      client_secret: client.secret,
      scope: SCOPES.join(" "),
    }).toString(),
  });
  const json = (await response.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error?: string;
  };
  if (!response.ok || !json.access_token) {
    throw new MicrosoftError(
      `Microsoft refused the token request (${json.error ?? response.status})`,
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
  settings: MicrosoftSettings,
  fetch: Fetch,
  input: { code: string; redirectUri: string; codeVerifier: string },
): Promise<Tokens> {
  return tokenCall(settings, fetch, {
    grant_type: "authorization_code",
    code: input.code,
    redirect_uri: input.redirectUri,
    code_verifier: input.codeVerifier,
  });
}

/** A new access token. Microsoft answers `invalid_grant` once the grant is withdrawn or expired. */
export function refresh(settings: MicrosoftSettings, fetch: Fetch, refreshToken: string) {
  return tokenCall(settings, fetch, { grant_type: "refresh_token", refresh_token: refreshToken });
}

async function graph<T>(fetch: Fetch, token: string, url: string): Promise<T> {
  const response = await fetch(url.startsWith("https://") ? url : `${GRAPH}${url}`, {
    headers: {
      authorization: `Bearer ${token}`,
      accept: "application/json",
      // Every time in UTC, so an event's times need no zone table.
      prefer: 'outlook.timezone="UTC"',
    },
  });
  if (!response.ok) {
    const json = (await response.json().catch(() => ({}))) as { error?: { code?: string } };
    throw new MicrosoftError(
      `Microsoft Graph answered ${response.status}${json.error?.code ? ` (${json.error.code})` : ""}`,
      response.status,
      json.error?.code ?? null,
    );
  }
  return (await response.json()) as T;
}

/** The signed-in account's address. */
export async function whoAmI(fetch: Fetch, token: string): Promise<{ email: string }> {
  const me = await graph<{ mail?: string | null; userPrincipalName?: string }>(
    fetch,
    token,
    "/me?$select=mail,userPrincipalName",
  );
  const email = me.mail ?? me.userPrincipalName;
  if (!email) throw new MicrosoftError("Microsoft did not say which account this is", 502);
  return { email: email.toLowerCase() };
}

interface ApiCalendar {
  id: string;
  name?: string;
  isDefaultCalendar?: boolean;
  canEdit?: boolean;
}

function calendarInfo(c: ApiCalendar): OutlookCalendarInfo {
  return { id: c.id, name: c.name ?? c.id, primary: c.isDefaultCalendar === true };
}

/** The account's calendars, its own first. */
export async function listCalendars(fetch: Fetch, token: string): Promise<OutlookCalendarInfo[]> {
  const out: OutlookCalendarInfo[] = [];
  let next: string | undefined = "/me/calendars?$select=id,name,isDefaultCalendar&$top=100";
  for (let page = 0; next && page < 10; page++) {
    const body: { value?: ApiCalendar[]; "@odata.nextLink"?: string } = await graph(
      fetch,
      token,
      next,
    );
    out.push(...(body.value ?? []).map(calendarInfo));
    next = body["@odata.nextLink"];
  }
  return out.sort((a, b) => Number(b.primary) - Number(a.primary));
}

/** Graph's path of a calendar: `default` is the account's own. */
function calendarPath(calendarId: string): string {
  return calendarId === "default"
    ? "/me/calendar"
    : `/me/calendars/${encodeURIComponent(calendarId)}`;
}

/** One calendar of the account. */
export async function getCalendar(
  fetch: Fetch,
  token: string,
  calendarId: string,
): Promise<OutlookCalendarInfo> {
  return calendarInfo(
    await graph<ApiCalendar>(
      fetch,
      token,
      `${calendarPath(calendarId)}?$select=id,name,isDefaultCalendar`,
    ),
  );
}

interface ApiAddress {
  emailAddress?: { address?: string; name?: string };
}

interface ApiEvent {
  id: string;
  subject?: string;
  bodyPreview?: string;
  start?: { dateTime?: string; timeZone?: string };
  end?: { dateTime?: string; timeZone?: string };
  isAllDay?: boolean;
  isCancelled?: boolean;
  sensitivity?: string;
  location?: { displayName?: string };
  webLink?: string;
  organizer?: ApiAddress;
  attendees?: ApiAddress[];
}

const EVENT_FIELDS =
  "id,subject,bodyPreview,start,end,isAllDay,isCancelled,sensitivity,location,webLink,organizer,attendees";

/** Graph's time in UTC (asked for with `Prefer`), as an ISO instant. */
function instant(t: { dateTime?: string } | undefined): string {
  const raw = t?.dateTime ?? "";
  const parsed = Date.parse(/[zZ]|[+-]\d\d:\d\d$/.test(raw) ? raw : `${raw}Z`);
  return new Date(Number.isNaN(parsed) ? 0 : parsed).toISOString();
}

function address(a: ApiAddress | undefined): { address: string; name?: string } | null {
  const email = a?.emailAddress?.address;
  if (!email) return null;
  return {
    address: email.toLowerCase(),
    ...(a?.emailAddress?.name ? { name: a.emailAddress.name } : {}),
  };
}

/**
 * An event as the session gives it. A private or confidential event keeps only its times and
 * `private: true`: its subject, place, people and notes stay in the calendar.
 */
export function eventFromGraph(e: ApiEvent): OutlookCalendarEvent {
  const base = {
    id: e.id,
    start: instant(e.start),
    end: instant(e.end),
    ...(e.isAllDay ? { allDay: true as const } : {}),
    ...(e.isCancelled ? { cancelled: true as const } : {}),
  };
  if (e.sensitivity === "private" || e.sensitivity === "confidential") {
    return { ...base, private: true };
  }
  const organizer = address(e.organizer);
  const attendees = (e.attendees ?? []).map(address).filter((a) => a !== null);
  return {
    ...base,
    ...(e.subject ? { subject: e.subject } : {}),
    ...(e.bodyPreview ? { preview: e.bodyPreview } : {}),
    ...(e.location?.displayName ? { location: e.location.displayName } : {}),
    ...(e.webLink ? { webLink: e.webLink } : {}),
    ...(organizer ? { organizer } : {}),
    ...(attendees.length ? { attendees } : {}),
  };
}

/** The events of [from, to), recurring ones as their occurrences, at most `max`. */
export async function listEvents(
  fetch: Fetch,
  token: string,
  calendarId: string,
  window: { from: Date; to: Date; max: number },
): Promise<OutlookCalendarEvent[]> {
  const out: OutlookCalendarEvent[] = [];
  const max = Math.min(Math.max(1, window.max), MAX_EVENTS);
  const query = new URLSearchParams({
    startDateTime: window.from.toISOString(),
    endDateTime: window.to.toISOString(),
    $select: EVENT_FIELDS,
    $orderby: "start/dateTime",
    $top: String(Math.min(100, max)),
  });
  let next: string | undefined = `${calendarPath(calendarId)}/calendarView?${query}`;
  while (next && out.length < max) {
    const body: { value?: ApiEvent[]; "@odata.nextLink"?: string } = await graph(
      fetch,
      token,
      next,
    );
    out.push(...(body.value ?? []).map(eventFromGraph));
    next = body["@odata.nextLink"];
  }
  return out.slice(0, max);
}

/** One event of the calendar. */
export async function getEvent(
  fetch: Fetch,
  token: string,
  calendarId: string,
  eventId: string,
): Promise<OutlookCalendarEvent> {
  return eventFromGraph(
    await graph<ApiEvent>(
      fetch,
      token,
      `${calendarPath(calendarId)}/events/${encodeURIComponent(eventId)}?$select=${EVENT_FIELDS}`,
    ),
  );
}

/** The calendar a resource URL names (`default` for the account's own). */
export function calendarIdOf(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Not a calendar link");
  }
  const parts = parsed.pathname.split("/").filter(Boolean);
  if (parsed.origin !== "https://outlook.office.com" || parts[0] !== "calendar" || !parts[1]) {
    throw new Error("Outlook calendar links look like https://outlook.office.com/calendar/<id>");
  }
  const id = decodeURIComponent(parts[1]);
  if (!id || id.length > 500 || /[\s/]/.test(id)) throw new Error("Not a calendar id");
  return id;
}

export function calendarUrl(calendarId: string): string {
  return `https://outlook.office.com/calendar/${encodeURIComponent(calendarId)}`;
}
