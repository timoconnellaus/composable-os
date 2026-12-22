// The one address of a many-client host's gatekeeper callbacks (stage 66 step 6, ADR 0616;
// "Gatekeeper callbacks use one address per deployment").
//
// A provider's app (Google's, Microsoft's, Slack's, Stripe's webhook endpoint) is registered once,
// with one redirect or delivery address, so every client's callbacks arrive on one hostname of
// the fleet's domain: `COS_CALLBACK_HOSTNAME`, the host's own and no client's. Every gatekeeper's
// `BASE_URL` is under it (`gatekeeperBaseUrl`, set by the deploy engine, step 7).
//
// The host chooses no client from a callback. What the callback carries (an OAuth `state`, a
// webhook's endpoint id) is checked by the gatekeeper against what it stored when the client's
// own integration host started the flow, and only then does the gatekeeper act, through the
// capability that client's integration host gave it (`ConnectCallback`, a hook): so a callback
// carrying client A's state or endpoint can only ever reach client A's connection. ADR 0616 says
// which gatekeepers hold to that today and which need work first.
//
// Which client's door a callback is handed to is named by the callback itself (ADR 1600): the
// state a connect flow sends to the provider carries the client's id and a MAC under that client's
// own derived secret (`CALLBACK_STATE_SECRET`), over the vendor, the client and the gatekeeper's
// own state. The host reads the name, checks the MAC with that client's secret and only then
// hands the request to that client's gatekeeper, which checks its own state as before. The name
// routes; it authorises nothing.
//
// Exported as `@composable-os/db/callbacks`; the app's entry (step 4) calls `isCallbackRequest`
// before deciding a client, and serves only `/gatekeeper/<vendor>/...` there, with no client.
import { canonicalHostname, isClientId } from "./registry.ts";

export const CALLBACK_HOSTNAME_VAR = "COS_CALLBACK_HOSTNAME";

/** The paths the callback hostname serves: each gatekeeper's public routes, and nothing else. */
export const CALLBACK_PATH = /^\/gatekeeper\/([a-z][a-z0-9-]{1,40})(?:\/|$)/;

/** The deployment's callback hostname, or null when it has none (a single-client deployment). */
export function callbackHostname(env: { COS_CALLBACK_HOSTNAME?: string }): string | null {
  const value = env.COS_CALLBACK_HOSTNAME;
  if (value === undefined || value === "") return null;
  const hostname = canonicalHostname(value);
  if (hostname !== value) {
    throw new Error(`${CALLBACK_HOSTNAME_VAR} must be a lowercase hostname with no port`);
  }
  return hostname;
}

/**
 * Whether a request is a gatekeeper callback on the deployment's callback hostname: its hostname
 * is exactly that one and its path is a gatekeeper's. Then the vendor it is for, else null. A
 * request to the callback hostname on any other path is no client's and no gatekeeper's: the
 * entry answers it 404.
 */
export function isCallbackRequest(
  env: { COS_CALLBACK_HOSTNAME?: string },
  url: URL,
): { vendor: string } | null {
  const own = callbackHostname(env);
  if (!own || canonicalHostname(url.hostname) !== own) return null;
  const vendor = CALLBACK_PATH.exec(url.pathname)?.[1];
  return vendor ? { vendor } : null;
}

/** Whether `hostname` is the deployment's callback hostname (never a client's). */
export function isCallbackHostname(
  env: { COS_CALLBACK_HOSTNAME?: string },
  hostname: string | null | undefined,
): boolean {
  const own = callbackHostname(env);
  return own !== null && canonicalHostname(hostname) === own;
}

/** A gatekeeper's `BASE_URL` on a many-client deployment: under the one callback address. */
export function gatekeeperBaseUrl(env: { COS_CALLBACK_HOSTNAME?: string }, vendor: string): string {
  const own = callbackHostname(env);
  if (!own) throw new Error(`${CALLBACK_HOSTNAME_VAR} is not set`);
  if (!/^[a-z][a-z0-9-]{1,40}$/.test(vendor)) throw new RangeError("Not a gatekeeper's vendor id");
  return `https://${own}/gatekeeper/${vendor}`;
}

// --- The client a callback names (ADR 1600) -----------------------------------------------------

/** The client's own secret that MACs the states its connect flows send out (`DERIVED_SECRETS`). */
export const CALLBACK_STATE_SECRET_VAR = "CALLBACK_STATE_SECRET";

/** The form's version: `c1.<client>.<mac>.<the gatekeeper's own state>`. */
const STATE_VERSION = "c1";
/** A gatekeeper's own state, as a named state may carry it: URL-safe, no longer than this. */
const INNER_STATE = /^[A-Za-z0-9_.:~-]{1,400}$/;
const NAMED_STATE = /^c1\.([a-z][a-z0-9-]{0,62})\.([A-Za-z0-9_-]{43})\.([A-Za-z0-9_.:~-]{1,400})$/;
const VENDOR = /^[a-z][a-z0-9-]{1,40}$/;

/** A state that names its client, read but not yet checked. */
export interface NamedCallbackState {
  /** The client the state says it is for: a well-formed client id, nothing more until checked. */
  client: string;
  /** The MAC it carries (base64url of 32 bytes). */
  mac: string;
  /** The gatekeeper's own state, which that client's gatekeeper checks. */
  inner: string;
}

async function stateKey(secret: string | undefined, usage: "sign" | "verify"): Promise<CryptoKey> {
  // A derived secret is 64 hex characters; anything short is no key at all.
  if (typeof secret !== "string" || secret.length < 32) {
    throw new Error(`${CALLBACK_STATE_SECRET_VAR} is not set: this client's callbacks have no key`);
  }
  return crypto.subtle.importKey(
    "raw",
    new Uint8Array(new TextEncoder().encode(secret)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    [usage],
  );
}

/** What the MAC covers: the form's version, the vendor, the client and the inner state. */
function stateMessage(vendor: string, client: string, inner: string): Uint8Array<ArrayBuffer> {
  // No part but the last can hold a line break, so no two triples give one message.
  // Copied into a buffer of its own: `encode`'s type differs between the runtimes' libraries.
  return new Uint8Array(
    new TextEncoder().encode(`cos/callback-state/v1\n${vendor}\n${client}\n${inner}`),
  );
}

function base64url(bytes: Uint8Array): string {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64url(text: string): Uint8Array<ArrayBuffer> {
  const raw = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/**
 * The state `client`'s connect flow sends to `vendor`'s provider on a host of many clients: the
 * gatekeeper's own `inner` state, named for the client and MACed with the client's own secret.
 */
export async function nameCallbackState(
  env: { CALLBACK_STATE_SECRET?: string },
  input: { vendor: string; client: string; inner: string },
): Promise<string> {
  const { vendor, client, inner } = input;
  if (!VENDOR.test(vendor)) throw new RangeError("Not a gatekeeper's vendor id");
  if (!isClientId(client)) throw new RangeError("Not a client id");
  if (!INNER_STATE.test(inner)) throw new RangeError("Not a state a callback can carry");
  const key = await stateKey(env.CALLBACK_STATE_SECRET, "sign");
  const mac = await crypto.subtle.sign("HMAC", key, stateMessage(vendor, client, inner));
  return `${STATE_VERSION}.${client}.${base64url(new Uint8Array(mac))}.${inner}`;
}

/** A callback's `state` as a named state, or null when it is not one. Checks nothing. */
export function readCallbackState(state: string | null | undefined): NamedCallbackState | null {
  if (typeof state !== "string" || state.length > 600) return null;
  const match = NAMED_STATE.exec(state);
  if (!match?.[1] || !match[2] || !match[3] || !isClientId(match[1])) return null;
  return { client: match[1], mac: match[2], inner: match[3] };
}

/**
 * Whether `named` was made for `vendor` by the client whose environment `env` is: its MAC under
 * that client's secret, compared in constant time (WebCrypto's `verify`). False, never a throw,
 * when the client has no secret.
 */
export async function callbackStateIsFrom(
  env: { CALLBACK_STATE_SECRET?: string },
  vendor: string,
  named: NamedCallbackState,
): Promise<boolean> {
  if (!VENDOR.test(vendor)) return false;
  let key: CryptoKey;
  try {
    key = await stateKey(env.CALLBACK_STATE_SECRET, "verify");
  } catch {
    return false;
  }
  let mac: Uint8Array<ArrayBuffer>;
  try {
    mac = fromBase64url(named.mac);
  } catch {
    return false;
  }
  if (mac.byteLength !== 32) return false;
  return crypto.subtle.verify("HMAC", key, mac, stateMessage(vendor, named.client, named.inner));
}
