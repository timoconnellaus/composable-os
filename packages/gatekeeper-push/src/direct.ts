// The real push provider (ADR 2080): Apple's and Google's own push services, called straight from
// the connections process with the business's own keys. No third party sees a token or a word.
//
// - Apple (APNs): HTTP/2 with a token signed by the business's .p8 key (ES256), remade every 40
//   minutes (Apple refuses one older than an hour, and one remade more than every 20 minutes). One
//   connection is kept while alerts go out and closed after a quiet minute, as Apple asks.
// - Google (FCM HTTP v1): an access token for the business's service account (RS256), then one
//   POST per phone. The alert goes as data, which the app's notification library shows.
//
// Neither answer is ever logged or passed on: what went wrong becomes a fixed line that names the
// platform and its status, so no token, key or word can reach a log. A call cut off after it was
// written may have gone: `unknown`, and the host never sends it again.

import { createPrivateKey, type KeyObject, sign } from "node:crypto";
import { type ClientHttp2Session, connect } from "node:http2";
import type { PhoneAlert, PushEnv, PushProvider, Sent } from "./provider.js";

/** The services' addresses; a test stands in for them. */
export interface Endpoints {
  apple: string;
  googleToken: string;
  googleSend: string;
}

const APPLE_LIVE = "https://api.push.apple.com";
const APPLE_SANDBOX = "https://api.sandbox.push.apple.com";
const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";
const GOOGLE_SEND = "https://fcm.googleapis.com";
const TIMEOUT_MS = 10_000;
const IDLE_MS = 60_000;
const APPLE_TOKEN_MS = 40 * 60_000;
/** An alert with no moment of its own is not worth showing a phone that was off for a day. */
const KEEP_SECONDS = 86_400;

const base64url = (value: string | Buffer) => Buffer.from(value).toString("base64url");

function jwt(
  header: Record<string, string>,
  claims: Record<string, unknown>,
  key: KeyObject,
): string {
  const text = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(claims))}`;
  const signature = sign("sha256", Buffer.from(text), { key, dsaEncoding: "ieee-p1363" });
  return `${text}.${base64url(signature)}`;
}

interface GoogleKey {
  project_id: string;
  client_email: string;
  private_key: string;
}

function appleKey(env: PushEnv): KeyObject | null {
  try {
    // A setting may hold the file's line breaks as `\n`.
    const key = createPrivateKey((env.PUSH_APPLE_KEY ?? "").replaceAll("\\n", "\n"));
    return key.asymmetricKeyType === "ec" ? key : null;
  } catch {
    return null;
  }
}

function googleKey(env: PushEnv): GoogleKey | null {
  try {
    const k = JSON.parse(env.PUSH_GOOGLE_KEY ?? "") as Partial<GoogleKey>;
    if (typeof k.client_email !== "string" || typeof k.private_key !== "string") return null;
    if (typeof k.project_id !== "string" || !/^[a-z0-9:.-]{4,60}$/.test(k.project_id)) return null;
    createPrivateKey(k.private_key);
    return k as GoogleKey;
  } catch {
    return null;
  }
}

/** Why the provider cannot run here: names the setting, never its value. */
export function directUnavailable(env: PushEnv): string | undefined {
  const apple = [
    "PUSH_APPLE_KEY",
    "PUSH_APPLE_KEY_ID",
    "PUSH_APPLE_TEAM_ID",
    "PUSH_APPLE_APP_ID",
  ] as const;
  const missing = apple.filter((name) => !env[name]);
  const hasApple = missing.length < apple.length;
  if (!hasApple && !env.PUSH_GOOGLE_KEY) {
    return "No phone platform's keys are set: PUSH_APPLE_KEY and its three ids, or PUSH_GOOGLE_KEY.";
  }
  if (hasApple && missing.length) return `Set ${missing.join(", ")} as well.`;
  if (hasApple && !appleKey(env)) return "PUSH_APPLE_KEY is not a .p8 key.";
  if (env.PUSH_GOOGLE_KEY && !googleKey(env)) {
    return "PUSH_GOOGLE_KEY is not a service account's key file.";
  }
  return undefined;
}

/** Each platform's current token, by the key it was made with: remade before it runs out. */
const tokens = new Map<string, { value: string; until: number }>();
/** Apple's open connection, by its address. */
const sessions = new Map<string, ClientHttp2Session>();

function appleToken(env: PushEnv, key: KeyObject, now: number): string {
  const slot = `apple:${env.PUSH_APPLE_TEAM_ID}:${env.PUSH_APPLE_KEY_ID}`;
  const held = tokens.get(slot);
  if (held && held.until > now) return held.value;
  const value = jwt(
    { alg: "ES256", kid: env.PUSH_APPLE_KEY_ID as string },
    { iss: env.PUSH_APPLE_TEAM_ID, iat: Math.floor(now / 1000) },
    key,
  );
  tokens.set(slot, { value, until: now + APPLE_TOKEN_MS });
  return value;
}

function appleSession(address: string): ClientHttp2Session {
  const open = sessions.get(address);
  if (open && !open.closed && !open.destroyed) return open;
  const session = connect(address);
  sessions.set(address, session);
  const forget = () => {
    if (sessions.get(address) === session) sessions.delete(address);
  };
  // A failure is each request's own to report; the session only stops being used.
  session.on("error", forget);
  session.on("close", forget);
  session.on("goaway", forget);
  session.setTimeout(IDLE_MS, () => {
    forget();
    session.close();
  });
  session.unref();
  return session;
}

/** Closes Apple's open connections (a test's stand-in goes away). */
export function closeDirectSessions(): void {
  for (const session of sessions.values()) session.close();
  sessions.clear();
  tokens.clear();
}

function requestApple(
  address: string,
  headers: Record<string, string>,
  body: string,
): Promise<{ status: number; reason: string } | "unsent" | "cut off"> {
  return new Promise((resolve) => {
    let written = false;
    const lost = () => resolve(written ? "cut off" : "unsent");
    try {
      const session = appleSession(address);
      const stream = session.request(headers);
      let status = 0;
      let text = "";
      stream.setTimeout(TIMEOUT_MS, () => stream.close());
      stream.setEncoding("utf8");
      stream.on("ready", () => {
        written = !session.connecting;
      });
      stream.on("response", (h) => {
        status = Number(h[":status"] ?? 0);
      });
      stream.on("data", (chunk: string) => {
        if (text.length < 2000) text += chunk;
      });
      stream.on("error", lost);
      stream.on("close", () => {
        if (!status) return lost();
        let reason = "";
        try {
          reason = String((JSON.parse(text) as { reason?: unknown }).reason ?? "");
        } catch {}
        resolve({ status, reason });
      });
      stream.end(body);
    } catch {
      lost();
    }
  });
}

/**
 * Apple's words for a phone whose app is gone. Not `BadDeviceToken`, which Apple also answers for
 * every phone when the app was built for its other service (`PUSH_APPLE_SANDBOX`).
 */
const DEAD_APPLE = new Set(["Unregistered", "ExpiredToken"]);

async function sendApple(env: PushEnv, alert: PhoneAlert, address: string): Promise<Sent> {
  const key = appleKey(env);
  if (!key) return { outcome: "refused", why: "no key is set for Apple's phones" };
  const now = Date.now();
  const answer = await requestApple(
    address,
    {
      ":method": "POST",
      ":path": `/3/device/${alert.token}`,
      authorization: `bearer ${appleToken(env, key, now)}`,
      "apns-topic": env.PUSH_APPLE_APP_ID as string,
      "apns-push-type": "alert",
      "apns-priority": "10",
      "apns-expiration": String(until(alert, now)),
      "content-type": "application/json",
    },
    JSON.stringify({
      aps: { alert: { title: alert.title, body: alert.body }, sound: "default" },
      ...(alert.open ? { open: alert.open, body: { open: alert.open } } : {}),
    }),
  );
  if (answer === "unsent") return { outcome: "later", why: "Apple could not be reached" };
  if (answer === "cut off") return { outcome: "unknown", why: "the call to Apple was cut off" };
  const { status, reason } = answer;
  if (status === 200) return { outcome: "sent" };
  if (DEAD_APPLE.has(reason)) return { outcome: "dead", why: "the app is gone" };
  const why = `Apple answered ${status}`;
  if (status === 403 && /ProviderToken/.test(reason)) {
    // The signed token is stale or the key is wrong: a fresh one is made for the next try.
    tokens.clear();
    return { outcome: "later", why };
  }
  if (status === 429 || status >= 500) return { outcome: "later", why };
  return { outcome: "refused", why };
}

async function googleToken(key: GoogleKey, address: string, now: number): Promise<string | null> {
  const slot = `google:${key.client_email}`;
  const held = tokens.get(slot);
  if (held && held.until > now) return held.value;
  const seconds = Math.floor(now / 1000);
  const assertion = jwt(
    { alg: "RS256", typ: "JWT" },
    {
      iss: key.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: GOOGLE_TOKEN,
      iat: seconds,
      exp: seconds + 3600,
    },
    createPrivateKey(key.private_key),
  );
  try {
    const answer = await fetch(address, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!answer.ok) return null;
    const body = (await answer.json()) as { access_token?: unknown; expires_in?: unknown };
    if (typeof body.access_token !== "string") return null;
    const lives = Math.min(Number(body.expires_in) || 0, 3600);
    tokens.set(slot, { value: body.access_token, until: now + Math.max(0, lives - 300) * 1000 });
    return body.access_token;
  } catch {
    return null;
  }
}

/** What went wrong, from Google's error body: its own code, never its words. */
function googleCode(body: unknown): string {
  const details = (body as { error?: { details?: { errorCode?: unknown }[] } } | null)?.error
    ?.details;
  const code = Array.isArray(details) ? details.find((d) => d?.errorCode)?.errorCode : undefined;
  return typeof code === "string" ? code : "";
}

async function sendGoogle(env: PushEnv, alert: PhoneAlert, at: Endpoints): Promise<Sent> {
  const key = googleKey(env);
  if (!key) return { outcome: "refused", why: "no key is set for Android phones" };
  const now = Date.now();
  const token = await googleToken(key, at.googleToken, now);
  if (!token) return { outcome: "later", why: "Google did not accept the key just now" };
  const open = JSON.stringify({ open: alert.open });
  let answer: Response;
  try {
    answer = await fetch(`${at.googleSend}/v1/projects/${key.project_id}/messages:send`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({
        message: {
          token: alert.token,
          // Every value of `data` is text; `body` is the app's own part of it.
          data: { title: alert.title, message: alert.body, channelId: "default", body: open },
          android: {
            priority: "HIGH",
            ttl: `${Math.max(0, until(alert, now) - Math.floor(now / 1000))}s`,
          },
        },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    // Refused before a byte was sent is the one failure known not to have gone.
    const code = (error as { cause?: { code?: unknown } } | null)?.cause?.code;
    return code === "ECONNREFUSED" || code === "ENOTFOUND"
      ? { outcome: "later", why: "Google could not be reached" }
      : { outcome: "unknown", why: "the call to Google was cut off" };
  }
  const body = await answer.json().catch(() => null);
  if (answer.ok) return { outcome: "sent" };
  // Only Google's own word for it: a 404 alone may be the wrong project, which says nothing of phones.
  if (googleCode(body) === "UNREGISTERED") {
    return { outcome: "dead", why: "the app is gone" };
  }
  const why = `Google answered ${answer.status}`;
  if (answer.status === 401) {
    tokens.delete(`google:${key.client_email}`);
    return { outcome: "later", why };
  }
  return { outcome: answer.status === 429 || answer.status >= 500 ? "later" : "refused", why };
}

/** When the platform stops trying a phone that is off, in seconds since 1970. */
function until(alert: PhoneAlert, now: number): number {
  const seconds = Math.floor(now / 1000);
  const moment = alert.expiresAt ? Math.floor(Date.parse(alert.expiresAt) / 1000) : Number.NaN;
  return Number.isFinite(moment)
    ? Math.min(Math.max(moment, seconds), seconds + KEEP_SECONDS)
    : seconds + KEEP_SECONDS;
}

export function directPushProvider(env: PushEnv, endpoints?: Partial<Endpoints>): PushProvider {
  const at: Endpoints = {
    apple: env.PUSH_APPLE_SANDBOX === "true" ? APPLE_SANDBOX : APPLE_LIVE,
    googleToken: GOOGLE_TOKEN,
    googleSend: GOOGLE_SEND,
    ...endpoints,
  };
  return {
    name: "direct",
    async send(alert) {
      try {
        return alert.platform === "ios"
          ? await sendApple(env, alert, at.apple)
          : await sendGoogle(env, alert, at);
      } catch {
        return { outcome: "unknown", why: "the send failed part way" };
      }
    },
  };
}
