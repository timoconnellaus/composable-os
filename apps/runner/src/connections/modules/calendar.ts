// The calendar gatekeepers as modules of the connections process (stage 73 step 8, ADR 1310
// decisions 17, 29 and 36): Google's calendar first, then Microsoft's (Outlook), each a small
// gatekeeper of our own interface over its package's provider code (packages/gatekeeper-google,
// packages/gatekeeper-microsoft), in place of the vendored Workers. A staff member connects their
// account by OAuth (authorization code with PKCE), binds one of its calendars, and sync reads its
// events onto timelines (integrations/sync.ts). Read only: the sessions list calendars and events
// and read one event, each read an observation the host records.
//
// What the Worker kept in its Durable Objects is here the connection's own rows: the account's
// address under the account's keys (core_connection_state), its tokens sealed in
// core_connection_secret (`tokens`, and a connect flow's PKCE verifier under the staged account),
// opened only in this process. When the provider refuses the refresh token (the person withdrew
// access, or it lapsed), the connection is marked expired and its person reconnects; the reconnect
// replaces the tokens and sync carries on.
import { gatekeeperBaseUrl } from "@composable-os/db/callbacks";
import { clientOf } from "@composable-os/db/client-environment";
import * as google from "../../../../../packages/gatekeeper-google/src/calendar.ts";
import GOOGLE_TYPES from "../../../../../packages/gatekeeper-google/src/types.txt";
import * as microsoft from "../../../../../packages/gatekeeper-microsoft/src/calendar.ts";
import MICROSOFT_TYPES from "../../../../../packages/gatekeeper-microsoft/src/types.txt";
import { connectHandoffPageHtml, escapeHtml } from "../../integrations/pages.ts";
import {
  type AccountContext,
  type Gatekeeper,
  htmlAnswer,
  type InboundResponse,
  type SessionContext,
  type SupportedResource,
} from "../gatekeeper.ts";

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;
type Vars = Readonly<Record<string, string | undefined>>;

export interface Tokens {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number;
}

export interface CalendarInfo {
  id: string;
  name: string;
  primary: boolean;
}

/** A window of events a session asks for, as the provider reads it. */
export interface EventWindow {
  from: Date;
  to: Date;
  max: number;
  includeDescriptions: boolean;
}

/** What a calendar gatekeeper needs of its provider's code. */
export interface CalendarProvider {
  vendor: string;
  displayName: string;
  /** The settings it reads, for the message when they are missing. */
  settingNames: readonly string[];
  configured(vars: Vars): boolean;
  authorizeUrl(
    vars: Vars,
    input: { redirectUri: string; state: string; codeChallenge: string },
  ): string;
  exchangeCode(
    vars: Vars,
    fetch: Fetch,
    input: { code: string; redirectUri: string; codeVerifier: string },
  ): Promise<Tokens>;
  refresh(vars: Vars, fetch: Fetch, refreshToken: string): Promise<Tokens>;
  revoke?(fetch: Fetch, token: string): Promise<void>;
  whoAmI(fetch: Fetch, token: string): Promise<{ email: string }>;
  resource: SupportedResource;
  /** The id a link may use for the account's own calendar (`primary`, `default`). */
  ownCalendar: string;
  calendarIdOf(url: string): string;
  calendarUrl(id: string): string;
  listCalendars(fetch: Fetch, token: string): Promise<CalendarInfo[]>;
  getCalendar(fetch: Fetch, token: string, id: string): Promise<CalendarInfo>;
  /** A session's `listEvents` options, checked. */
  windowOf(options: unknown): EventWindow;
  listEvents(
    fetch: Fetch,
    token: string,
    calendarId: string,
    window: EventWindow,
  ): Promise<unknown[]>;
  getEvent(fetch: Fetch, token: string, calendarId: string, eventId: string): Promise<unknown>;
  tsType: string;
  types: string;
}

/** A provider's answer with an HTTP status and an OAuth or API error code. */
function statusOf(error: unknown): { status: number; code: string | null } | null {
  if (error && typeof error === "object" && "status" in error) {
    const e = error as { status: unknown; code?: unknown };
    if (typeof e.status === "number") {
      return { status: e.status, code: typeof e.code === "string" ? e.code : null };
    }
  }
  return null;
}

/** The most days one listing covers. */
const MAX_WINDOW_DAYS = 366;
/** A token this close to its end is refreshed first. */
const EXPIRY_MARGIN_MS = 60_000;

function instantOf(value: unknown, name: string): Date {
  const date = value instanceof Date ? value : new Date(String(value ?? ""));
  if (Number.isNaN(date.getTime())) throw new Error(`${name} must be an ISO time`);
  return date;
}

/** Checks a window: both ends times, in order, at most a year apart. */
export function checkedWindow(
  from: unknown,
  to: unknown,
  max: unknown,
  includeDescriptions: unknown,
  names: [string, string],
): EventWindow {
  const start = instantOf(from, names[0]);
  const end = instantOf(to, names[1]);
  if (end <= start) throw new Error(`${names[1]} must be after ${names[0]}`);
  if (end.getTime() - start.getTime() > MAX_WINDOW_DAYS * 86_400_000) {
    throw new Error(`A listing covers at most ${MAX_WINDOW_DAYS} days`);
  }
  const most = max === undefined || max === null ? 2500 : Number(max);
  if (!Number.isInteger(most) || most < 1 || most > 2500) {
    throw new Error("maxResults is a whole number from 1 to 2500");
  }
  return { from: start, to: end, max: most, includeDescriptions: includeDescriptions === true };
}

function options(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export const googleProvider: CalendarProvider = {
  vendor: "google",
  displayName: "Google Calendar",
  settingNames: google.SETTING_NAMES,
  configured: (vars) => google.configured(vars),
  authorizeUrl: (vars, input) => google.authorizeUrl(vars, input),
  exchangeCode: (vars, fetch, input) => google.exchangeCode(vars, fetch, input),
  refresh: (vars, fetch, token) => google.refresh(vars, fetch, token),
  revoke: (fetch, token) => google.revoke(fetch, token),
  whoAmI: (fetch, token) => google.whoAmI(fetch, token),
  resource: {
    urlPattern: google.CALENDAR_URL_PATTERN,
    title: "Calendar",
    description: "One of the account's calendars, read only: its events sync to the CRM",
    grantable: true,
  },
  ownCalendar: "primary",
  calendarIdOf: google.calendarIdOf,
  calendarUrl: google.calendarUrl,
  listCalendars: (fetch, token) => google.listCalendars(fetch, token),
  getCalendar: (fetch, token, id) => google.getCalendar(fetch, token, id),
  windowOf(value) {
    const o = options(value);
    return checkedWindow(o.timeMin, o.timeMax, o.maxResults, o.includeDescriptions, [
      "timeMin",
      "timeMax",
    ]);
  },
  listEvents: (fetch, token, id, window) => google.listEvents(fetch, token, id, window),
  getEvent: (fetch, token, id, eventId) => google.getEvent(fetch, token, id, eventId),
  tsType: "GoogleCalendarSession",
  types: GOOGLE_TYPES,
};

export const microsoftProvider: CalendarProvider = {
  vendor: "microsoft",
  displayName: "Outlook calendar",
  settingNames: microsoft.SETTING_NAMES,
  configured: (vars) => microsoft.configured(vars),
  authorizeUrl: (vars, input) => microsoft.authorizeUrl(vars, input),
  exchangeCode: (vars, fetch, input) => microsoft.exchangeCode(vars, fetch, input),
  refresh: (vars, fetch, token) => microsoft.refresh(vars, fetch, token),
  // Microsoft has no per-app revocation of a refresh token; forgetting it is all there is.
  whoAmI: (fetch, token) => microsoft.whoAmI(fetch, token),
  resource: {
    urlPattern: microsoft.CALENDAR_URL_PATTERN,
    title: "Calendar",
    description: "One of the account's calendars, read only: its events sync to the CRM",
    grantable: true,
  },
  ownCalendar: "default",
  calendarIdOf: microsoft.calendarIdOf,
  calendarUrl: microsoft.calendarUrl,
  listCalendars: (fetch, token) => microsoft.listCalendars(fetch, token),
  getCalendar: (fetch, token, id) => microsoft.getCalendar(fetch, token, id),
  windowOf(value) {
    const o = options(value);
    return checkedWindow(o.start, o.end, o.maxResults, false, ["start", "end"]);
  },
  listEvents: (fetch, token, id, window) => microsoft.listEvents(fetch, token, id, window),
  getEvent: (fetch, token, id, eventId) => microsoft.getEvent(fetch, token, id, eventId),
  tsType: "OutlookCalendarSession",
  types: MICROSOFT_TYPES,
};

/** The account record a calendar connection keeps (no credentials: those are sealed). */
interface CalendarAccount {
  email: string;
}

const TOKENS = "tokens";
const PKCE = "pkce";

function base64url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64url");
}

async function challengeOf(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(digest));
}

/**
 * The settings of the provider's app and of the callback address. On a host of many clients they
 * are the operator's, one app for the deployment (ADR 0616, "What stays the operator's"), held by
 * the connections process alone and in no client's environment (ADR 1600); on a host of one
 * business they are its own.
 */
function appVars(vars: Vars, processVars: Vars | undefined): Vars {
  return clientOf(vars) !== null && processVars ? processVars : vars;
}

/** Where the provider sends the person back: the deployment's one callback address, if it has one. */
function redirectUri(provider: CalendarProvider, vars: Vars, baseUrl: string): string {
  const base = vars.COS_CALLBACK_HOSTNAME
    ? gatekeeperBaseUrl(vars as { COS_CALLBACK_HOSTNAME?: string }, provider.vendor)
    : baseUrl;
  return `${base}/callback`;
}

async function accountOf(account: AccountContext): Promise<CalendarAccount | null> {
  return account.account.get<CalendarAccount>("account");
}

/** The words a person reads when the calendar's sign-in no longer works. */
const EXPIRED = "The calendar's sign-in has expired. Reconnect it.";

class Tokened {
  constructor(
    readonly provider: CalendarProvider,
    readonly fetch: Fetch,
    readonly account: AccountContext,
  ) {}

  async #stored(): Promise<Tokens | null> {
    const raw = await this.account.secrets.get(TOKENS);
    return raw ? (JSON.parse(raw) as Tokens) : null;
  }

  async #expired(): Promise<never> {
    await this.account.credentialsExpired?.();
    throw new Error(EXPIRED);
  }

  /** An access token, refreshed first when it is at its end (or `force`). */
  async token(force = false): Promise<string> {
    const tokens = await this.#stored();
    if (!tokens) throw new Error("This calendar connection is not connected");
    if (!force && tokens.expiresAt - EXPIRY_MARGIN_MS > Date.now()) return tokens.accessToken;
    if (!tokens.refreshToken) return this.#expired();
    let fresh: Tokens;
    try {
      fresh = await this.provider.refresh(
        appVars(this.account.vars, this.account.processVars),
        this.fetch,
        tokens.refreshToken,
      );
    } catch (error) {
      const status = statusOf(error);
      if (status?.code === "invalid_grant") {
        return this.#expired();
      }
      throw error;
    }
    await this.account.secrets.put(
      TOKENS,
      JSON.stringify({ ...fresh, refreshToken: fresh.refreshToken ?? tokens.refreshToken }),
    );
    return fresh.accessToken;
  }

  /** Runs a read with a token; a refused token is refreshed once and the read tried again. */
  async read<T>(run: (token: string) => Promise<T>): Promise<T> {
    try {
      return await run(await this.token());
    } catch (error) {
      if (statusOf(error)?.status !== 401) throw error;
    }
    try {
      return await run(await this.token(true));
    } catch (error) {
      if (statusOf(error)?.status === 401) return this.#expired();
      throw error;
    }
  }
}

function page(title: string, text: string, status: number): InboundResponse {
  return htmlAnswer(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head>` +
      `<body><h1>${escapeHtml(title)}</h1><p>${escapeHtml(text)}</p></body></html>`,
    status,
  );
}

/** A calendar gatekeeper over `provider`; `fetch` is the network (tests give a fake provider's). */
export function calendarGatekeeper(
  provider: CalendarProvider,
  network: { fetch?: Fetch } = {},
): Gatekeeper {
  const fetch: Fetch = network.fetch ?? ((input, init) => globalThis.fetch(input, init));
  const tokened = (account: AccountContext) => new Tokened(provider, fetch, account);

  return {
    vendor: provider.vendor,
    describe: () => ({ displayName: provider.displayName, autoProvisionsAccount: false }),
    types: () => provider.types,
    offered: (vars, processVars) => provider.configured(appVars(vars, processVars)),

    async beginConnect(account, flow) {
      const app = appVars(account.vars, account.processVars);
      if (!provider.configured(app)) {
        throw new Error(
          `${provider.displayName} is not set up on this host (${provider.settingNames.join(", ")})`,
        );
      }
      const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
      await account.secrets.put(PKCE, verifier);
      return {
        url: provider.authorizeUrl(app, {
          redirectUri: redirectUri(provider, app, account.baseUrl),
          state: await flow.state(`${account.connectionId}.${flow.token}`),
          codeChallenge: await challengeOf(verifier),
        }),
      };
    },

    async describeAccount(account) {
      return { label: (await accountOf(account))?.email ?? null };
    },

    async revoke(account) {
      const raw = await account.secrets.get(TOKENS);
      if (raw && provider.revoke) {
        const tokens = JSON.parse(raw) as Tokens;
        try {
          await provider.revoke(fetch, tokens.refreshToken ?? tokens.accessToken);
        } catch (error) {
          console.warn(
            `connections: ${provider.vendor} revoke failed`,
            String(error).slice(0, 200),
          );
        }
      }
      await account.secrets.delete(TOKENS);
      await account.secrets.delete(PKCE);
      await account.account.delete("account");
    },

    async supportedResources() {
      return [provider.resource];
    },

    async bind(account, url) {
      const own = await accountOf(account);
      if (!own) throw new Error("This calendar connection is not connected");
      const asked = provider.calendarIdOf(url);
      const calendar = await tokened(account).read(async (token) =>
        asked === provider.ownCalendar
          ? ((await provider.listCalendars(fetch, token)).find((c) => c.primary) ??
            provider.getCalendar(fetch, token, asked))
          : provider.getCalendar(fetch, token, asked),
      );
      return {
        url: provider.calendarUrl(calendar.id),
        pattern: provider.resource.urlPattern,
        title: `${calendar.name} (${own.email})`,
        tsType: provider.tsType,
        bindingName: "CALENDAR",
      };
    },

    configureReads: ["listCalendars"],

    async configure(account, _pattern, method, args) {
      if (method !== "listCalendars") throw new Error("Not a configurator method");
      const query = String(args[0] ?? "")
        .trim()
        .toLowerCase();
      const calendars = await tokened(account).read((token) =>
        provider.listCalendars(fetch, token),
      );
      return calendars
        .filter((c) => !query || c.name.toLowerCase().includes(query) || c.id.includes(query))
        .slice(0, 50)
        .map((c) => ({ value: c.id, title: c.name, ...(c.primary ? { meta: "Yours" } : {}) }));
    },

    session(context: SessionContext) {
      const calendarId = provider.calendarIdOf(context.resource.url);
      const reads = tokened(context);
      const where = context.resource.title;
      return {
        async listCalendars() {
          const list = await reads.read((token) => provider.listCalendars(fetch, token));
          await context.queue.authorizeObservation({
            title: "List calendars",
            description: `${list.length} calendars`,
          } as never);
          return list;
        },
        async listEvents(value: unknown) {
          const window = provider.windowOf(value);
          const events = await reads.read((token) =>
            provider.listEvents(fetch, token, calendarId, window),
          );
          // One listing is one observation.
          await context.queue.authorizeObservation({
            title: `List events in ${where}`,
            description: `${window.from.toISOString()} to ${window.to.toISOString()}: ${events.length} events`,
          } as never);
          return events;
        },
        async getEvent(eventId: unknown) {
          const id = String(eventId ?? "");
          if (!id || id.length > 1024) throw new Error("Not an event id");
          const event = await reads.read((token) =>
            provider.getEvent(fetch, token, calendarId, id),
          );
          await context.queue.authorizeObservation({
            title: `Read an event in ${where}`,
            description: id,
          } as never);
          return event;
        },
      } as never;
    },

    async apply() {
      throw new Error("A calendar connection reads only: it has no actions");
    },

    async reject() {
      return undefined;
    },

    async inbound(context, request) {
      const url = new URL(request.url);
      if (url.pathname !== `/gatekeeper/${provider.vendor}/callback` || request.method !== "GET") {
        return { status: 404, headers: {}, body: "Not found" };
      }
      const state = url.searchParams.get("state") ?? "";
      const match = /^([A-Za-z0-9_:-]{1,100})\.([A-Za-z0-9_-]{16,100})$/.exec(state);
      if (!match?.[1] || !match[2]) {
        return page("This link is not valid", "Start the connection again.", 400);
      }
      const [, connectionId, flow] = match;
      if (!(await context.flowOpen(connectionId, flow))) {
        return page("This link has expired", "Start the connection again.", 410);
      }
      const code = url.searchParams.get("code");
      if (!code) {
        // Refused or cancelled on the provider's page: the flow stays open to try again.
        return page(
          "The calendar was not connected",
          `${provider.displayName} did not give access. Close this window and try again.`,
          400,
        );
      }
      let handoff: { targetOrigin: string; ticket: string };
      try {
        handoff = await context.stage(connectionId, flow, async (account) => {
          const verifier = await account.secrets.get(PKCE);
          if (!verifier) throw new Error("No connect flow is waiting for this account");
          const app = appVars(account.vars, account.processVars);
          const tokens = await provider.exchangeCode(app, fetch, {
            code,
            redirectUri: redirectUri(provider, app, account.baseUrl),
            codeVerifier: verifier,
          });
          if (!tokens.refreshToken) {
            throw new Error(`${provider.displayName} gave no refresh token`);
          }
          const me = await provider.whoAmI(fetch, tokens.accessToken);
          await account.secrets.delete(PKCE);
          await account.secrets.put(TOKENS, JSON.stringify(tokens));
          await account.account.put("account", { email: me.email } satisfies CalendarAccount);
        });
      } catch (error) {
        console.warn(
          `connections: ${provider.vendor} connect failed`,
          String(error instanceof Error ? error.message : error).slice(0, 200),
        );
        return page("The calendar was not connected", "Start the connection again.", 400);
      }
      return htmlAnswer(connectHandoffPageHtml(handoff));
    },
  };
}

export const googleGatekeeper = calendarGatekeeper(googleProvider);
export const microsoftGatekeeper = calendarGatekeeper(microsoftProvider);
