// Fake Google and Microsoft for the calendar gatekeepers' tests (stage 73 step 8): each answers the
// requests the provider code makes (OAuth's consent, token and revoke endpoints, who the account is,
// its calendars and their events) as `fetch`, from accounts the test seeds. It checks what the real
// ones check: the client's id and secret, the redirect address, the PKCE verifier against the
// challenge, single-use codes, and bearer tokens. `withdraw()` plays a person removing the app's
// access: their tokens stop working and a refresh answers `invalid_grant`.
import { createHash, randomBytes } from "node:crypto";

export type Vendor = "google" | "microsoft";

export const CLIENT = { id: "test-calendar-client", secret: "test-calendar-secret" };

/** The settings a calendar gatekeeper reads, set to the fake's client. */
export function calendarVars(vendor: Vendor): Record<string, string> {
  return vendor === "google"
    ? { GOOGLE_CALENDAR_CLIENT_ID: CLIENT.id, GOOGLE_CALENDAR_CLIENT_SECRET: CLIENT.secret }
    : {
        MICROSOFT_CALENDAR_CLIENT_ID: CLIENT.id,
        MICROSOFT_CALENDAR_CLIENT_SECRET: CLIENT.secret,
        MICROSOFT_CALENDAR_TENANT: "common",
      };
}

export interface SeedEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  attendees?: string[];
  organizer?: string;
  location?: string;
  description?: string;
  private?: boolean;
}

interface Account {
  email: string;
  calendars: { id: string; name: string; primary: boolean }[];
  events: Map<string, SeedEvent[]>;
}

interface Code {
  email: string;
  challenge: string;
  redirect: string;
}

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });

const token = () => randomBytes(18).toString("base64url");

export class FakeCalendarProvider {
  readonly accounts = new Map<string, Account>();
  readonly #codes = new Map<string, Code>();
  readonly #refresh = new Map<string, string>();
  readonly #access = new Map<string, string>();
  /** Every request the provider code made: method and URL. */
  readonly requests: string[] = [];
  /** Refresh tokens the provider was asked to revoke. */
  readonly revoked: string[] = [];

  constructor(readonly vendor: Vendor) {}

  /** An account with its own calendar (and `others`). */
  account(email: string, others: { id: string; name: string }[] = []): Account {
    const own = this.vendor === "google" ? email : `cal-${email.split("@")[0]}`;
    const account: Account = {
      email,
      calendars: [
        { id: own, name: this.vendor === "google" ? email : "Calendar", primary: true },
        ...others.map((c) => ({ ...c, primary: false })),
      ],
      events: new Map(),
    };
    this.accounts.set(email, account);
    return account;
  }

  /** The id of the account's own calendar. */
  ownCalendar(email: string): string {
    const own = this.accounts.get(email)?.calendars.find((c) => c.primary);
    if (!own) throw new Error(`No account ${email}`);
    return own.id;
  }

  addEvent(email: string, event: SeedEvent, calendarId = this.ownCalendar(email)): void {
    const account = this.accounts.get(email);
    if (!account) throw new Error(`No account ${email}`);
    const list = account.events.get(calendarId) ?? [];
    list.push(event);
    account.events.set(calendarId, list);
  }

  /** The person removes the app's access: every token of theirs stops working. */
  withdraw(email: string): void {
    for (const map of [this.#refresh, this.#access]) {
      for (const [key, owner] of map) if (owner === email) map.delete(key);
    }
  }

  /** The access tokens stop working (they expired); the refresh token still does. */
  expireAccess(email: string): void {
    for (const [key, owner] of this.#access) if (owner === email) this.#access.delete(key);
  }

  /**
   * The person signs in as `email` on the consent page at `authorizeUrl` and allows: the address
   * the provider sends their browser back to, with a code and the flow's state.
   */
  consent(authorizeUrl: string, email: string): string {
    const url = new URL(authorizeUrl);
    const expected =
      this.vendor === "google"
        ? "https://accounts.google.com/o/oauth2/v2/auth"
        : "https://login.microsoftonline.com/common/oauth2/v2.0/authorize";
    if (`${url.origin}${url.pathname}` !== expected) throw new Error(`Not a consent page: ${url}`);
    const p = url.searchParams;
    if (p.get("client_id") !== CLIENT.id) throw new Error("Unknown client");
    if (p.get("code_challenge_method") !== "S256" || !p.get("code_challenge")) {
      throw new Error("No PKCE challenge");
    }
    const scope = p.get("scope") ?? "";
    const wanted =
      this.vendor === "google"
        ? "https://www.googleapis.com/auth/calendar.readonly"
        : "Calendars.Read";
    if (!scope.split(" ").includes(wanted)) throw new Error(`Calendar scope not asked: ${scope}`);
    if (!this.accounts.has(email)) this.account(email);
    const code = token();
    const redirect = p.get("redirect_uri") ?? "";
    this.#codes.set(code, { email, challenge: p.get("code_challenge") ?? "", redirect });
    const back = new URL(redirect);
    back.searchParams.set("code", code);
    back.searchParams.set("state", p.get("state") ?? "");
    return back.toString();
  }

  /** The person refuses on the consent page. */
  refuse(authorizeUrl: string): string {
    const p = new URL(authorizeUrl).searchParams;
    const back = new URL(p.get("redirect_uri") ?? "");
    back.searchParams.set("error", "access_denied");
    back.searchParams.set("state", p.get("state") ?? "");
    return back.toString();
  }

  #issue(email: string, refresh: boolean) {
    const access = token();
    this.#access.set(access, email);
    const out: Record<string, unknown> = { access_token: access, expires_in: 3600 };
    if (refresh) {
      const rt = token();
      this.#refresh.set(rt, email);
      out.refresh_token = rt;
    }
    return out;
  }

  #token(form: URLSearchParams): Response {
    if (form.get("client_id") !== CLIENT.id || form.get("client_secret") !== CLIENT.secret) {
      return json({ error: "invalid_client" }, 401);
    }
    if (form.get("grant_type") === "authorization_code") {
      const code = this.#codes.get(form.get("code") ?? "");
      this.#codes.delete(form.get("code") ?? "");
      if (!code || code.redirect !== form.get("redirect_uri")) {
        return json({ error: "invalid_grant" }, 400);
      }
      const challenge = createHash("sha256")
        .update(form.get("code_verifier") ?? "")
        .digest("base64url");
      if (challenge !== code.challenge) return json({ error: "invalid_grant" }, 400);
      return json(this.#issue(code.email, true));
    }
    if (form.get("grant_type") === "refresh_token") {
      const email = this.#refresh.get(form.get("refresh_token") ?? "");
      if (!email) return json({ error: "invalid_grant" }, 400);
      // Microsoft rotates the refresh token; Google keeps it.
      return json(this.#issue(email, this.vendor === "microsoft"));
    }
    return json({ error: "unsupported_grant_type" }, 400);
  }

  #who(request: { headers: Headers }): Account | null {
    const bearer = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
    const email = bearer ? this.#access.get(bearer) : undefined;
    return email ? (this.accounts.get(email) ?? null) : null;
  }

  readonly fetch = async (input: string, init: RequestInit = {}): Promise<Response> => {
    const method = (init.method ?? "GET").toUpperCase();
    this.requests.push(`${method} ${input}`);
    const url = new URL(input);
    const headers = new Headers(init.headers);
    const body = typeof init.body === "string" ? init.body : "";
    if (this.vendor === "google") return this.#google(method, url, headers, body);
    return this.#microsoft(method, url, headers, body);
  };

  #window(account: Account, calendarId: string, from: string, to: string): SeedEvent[] {
    return (account.events.get(calendarId) ?? [])
      .filter((e) => e.end > from && e.start < to)
      .sort((a, b) => (a.start < b.start ? -1 : 1));
  }

  #google(method: string, url: URL, headers: Headers, body: string): Response {
    if (url.href === "https://oauth2.googleapis.com/token" && method === "POST") {
      return this.#token(new URLSearchParams(body));
    }
    if (url.href === "https://oauth2.googleapis.com/revoke" && method === "POST") {
      const revoked = new URLSearchParams(body).get("token") ?? "";
      this.revoked.push(revoked);
      const email = this.#refresh.get(revoked);
      if (email) this.withdraw(email);
      return json({});
    }
    const account = this.#who({ headers });
    if (!account) return json({ error: { code: 401, status: "UNAUTHENTICATED" } }, 401);
    if (url.href === "https://openidconnect.googleapis.com/v1/userinfo") {
      return json({ email: account.email, email_verified: true });
    }
    const list = /^\/calendar\/v3\/users\/me\/calendarList(?:\/([^/]+))?$/.exec(url.pathname);
    if (list) {
      const item = (c: Account["calendars"][number]) => ({
        id: c.id,
        summary: c.name,
        accessRole: "owner",
        ...(c.primary ? { primary: true } : {}),
      });
      if (!list[1]) return json({ items: account.calendars.map(item) });
      const id = decodeURIComponent(list[1]);
      const found = account.calendars.find((c) => c.id === id || (id === "primary" && c.primary));
      return found ? json(item(found)) : json({ error: { status: "NOT_FOUND" } }, 404);
    }
    const events = /^\/calendar\/v3\/calendars\/([^/]+)\/events(?:\/([^/]+))?$/.exec(url.pathname);
    if (events?.[1]) {
      const calendarId = decodeURIComponent(events[1]);
      if (!account.calendars.some((c) => c.id === calendarId)) {
        return json({ error: { status: "NOT_FOUND" } }, 404);
      }
      const asGoogle = (e: SeedEvent) => ({
        id: e.id,
        status: "confirmed",
        summary: e.title,
        ...(e.description ? { description: e.description } : {}),
        ...(e.location ? { location: e.location } : {}),
        htmlLink: `https://calendar.google.com/event?eid=${e.id}`,
        ...(e.private ? { visibility: "private" } : {}),
        start: { dateTime: e.start },
        end: { dateTime: e.end },
        attendees: (e.attendees ?? []).map((email) => ({
          email,
          ...(email === e.organizer ? { organizer: true } : {}),
        })),
        ...(e.organizer ? { organizer: { email: e.organizer } } : {}),
      });
      if (events[2]) {
        const found = (account.events.get(calendarId) ?? []).find(
          (e) => e.id === decodeURIComponent(events[2] ?? ""),
        );
        return found ? json(asGoogle(found)) : json({ error: { status: "NOT_FOUND" } }, 404);
      }
      const p = url.searchParams;
      const all = this.#window(account, calendarId, p.get("timeMin") ?? "", p.get("timeMax") ?? "");
      const offset = Number(p.get("pageToken") ?? 0);
      const size = Number(p.get("maxResults") ?? 250);
      const page = all.slice(offset, offset + size);
      return json({
        items: page.map(asGoogle),
        ...(offset + size < all.length ? { nextPageToken: String(offset + size) } : {}),
      });
    }
    return json({ error: { status: "NOT_FOUND" } }, 404);
  }

  #microsoft(method: string, url: URL, headers: Headers, body: string): Response {
    if (
      url.href === "https://login.microsoftonline.com/common/oauth2/v2.0/token" &&
      method === "POST"
    ) {
      return this.#token(new URLSearchParams(body));
    }
    if (url.origin !== "https://graph.microsoft.com") return json({}, 404);
    const account = this.#who({ headers });
    if (!account) return json({ error: { code: "InvalidAuthenticationToken" } }, 401);
    if (headers.get("prefer") !== 'outlook.timezone="UTC"') {
      return json({ error: { code: "NotInUtc" } }, 400);
    }
    const path = url.pathname.replace(/^\/v1\.0/, "");
    const calendar = (c: Account["calendars"][number]) => ({
      id: c.id,
      name: c.name,
      isDefaultCalendar: c.primary,
    });
    if (path === "/me") return json({ mail: account.email, userPrincipalName: account.email });
    if (path === "/me/calendars") return json({ value: account.calendars.map(calendar) });
    const one = /^\/me\/(?:calendar|calendars\/([^/]+))(\/calendarView|\/events\/([^/]+))?$/.exec(
      path,
    );
    if (!one) return json({ error: { code: "NotFound" } }, 404);
    const found = one[1]
      ? account.calendars.find((c) => c.id === decodeURIComponent(one[1] ?? ""))
      : account.calendars.find((c) => c.primary);
    if (!found) return json({ error: { code: "ErrorItemNotFound" } }, 404);
    const asGraph = (e: SeedEvent) => ({
      id: e.id,
      subject: e.title,
      ...(e.description ? { bodyPreview: e.description } : {}),
      start: { dateTime: e.start.replace(/Z$/, "").replace(/\.000$/, ".0000000"), timeZone: "UTC" },
      end: { dateTime: e.end.replace(/Z$/, "").replace(/\.000$/, ".0000000"), timeZone: "UTC" },
      isAllDay: false,
      isCancelled: false,
      sensitivity: e.private ? "private" : "normal",
      ...(e.location ? { location: { displayName: e.location } } : {}),
      webLink: `https://outlook.office.com/calendar/item/${e.id}`,
      ...(e.organizer ? { organizer: { emailAddress: { address: e.organizer } } } : {}),
      attendees: (e.attendees ?? []).map((address) => ({ emailAddress: { address } })),
    });
    if (!one[2]) return json(calendar(found));
    if (one[3]) {
      const event = (account.events.get(found.id) ?? []).find(
        (e) => e.id === decodeURIComponent(one[3] ?? ""),
      );
      return event ? json(asGraph(event)) : json({ error: { code: "ErrorItemNotFound" } }, 404);
    }
    const p = url.searchParams;
    const all = this.#window(
      account,
      found.id,
      p.get("startDateTime") ?? "",
      p.get("endDateTime") ?? "",
    );
    const skip = Number(p.get("$skip") ?? 0);
    const top = Number(p.get("$top") ?? 10);
    const next = new URL(url.href);
    next.searchParams.set("$skip", String(skip + top));
    return json({
      value: all.slice(skip, skip + top).map(asGraph),
      ...(skip + top < all.length ? { "@odata.nextLink": next.toString() } : {}),
    });
  }
}
