// Live tickets (stage 83 step 1, ADR 1030): what a live read hands its caller, and the only thing
// a live socket accepts. A ticket names the client, the caller (kind, id and, where the adapter
// knows it, the session), the topics the read named and an expiry 10 minutes away, signed with an
// HMAC key derived per client: from the client's staff auth secret (itself derived per client on
// a many-client host, ADR 0616) by HKDF under its own purpose, so a ticket of one client is
// useless at another's room and the key signs nothing else.
//
// The ticket is `<payload>.<signature>`, both base64url; the payload is JSON a client may read (to
// number the topics as the room does) but cannot change.
import { base64url, fromBase64url } from "../digest.ts";
import { isLiveTopic, LIVE_TOPICS_MAX } from "./topics.ts";

/** How long a ticket is good for. */
export const LIVE_TICKET_TTL_MS = 10 * 60_000;

/** Who a ticket was given to: the caller a read was made as. */
export interface LiveCaller {
  kind: "staff" | "customer" | "device";
  id: string;
  /** The session the call came with, where the adapter knows it: revoked, the ticket lapses. */
  session?: string;
}

/** A ticket's content. */
export interface LiveTicket {
  v: 1;
  /** The client it is for: its id on a many-client host, "" on a single client. */
  c: string;
  k: LiveCaller["kind"];
  i: string;
  s?: string;
  /** The topics, in the order the read named them. */
  t: string[];
  /** When it lapses, epoch milliseconds. */
  e: number;
}

/** What a read's answer carries beside its data: `{ ticket, expiresAt }`. */
export interface LiveAnswer {
  ticket: string;
  expiresAt: string;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const keys = new Map<string, Promise<CryptoKey>>();

/** The HMAC key of tickets for the client whose staff auth secret is `secret`. */
export function liveTicketKey(secret: string): Promise<CryptoKey> {
  if (!secret) throw new Error("liveTicketKey needs the client's staff auth secret");
  let key = keys.get(secret);
  if (!key) {
    key = (async () => {
      const base = await crypto.subtle.importKey("raw", encoder.encode(secret), "HKDF", false, [
        "deriveKey",
      ]);
      return crypto.subtle.deriveKey(
        {
          name: "HKDF",
          hash: "SHA-256",
          salt: new Uint8Array(32),
          info: encoder.encode("cos-live-ticket:v1"),
        },
        base,
        { name: "HMAC", hash: "SHA-256", length: 256 },
        false,
        ["sign", "verify"],
      );
    })();
    // A handful of clients per isolate: kept small all the same.
    if (keys.size > 64) keys.clear();
    keys.set(secret, key);
  }
  return key;
}

/** A ticket for `caller` naming `topics`, for `client`, good for 10 minutes from `now`. */
export async function signLiveTicket(
  key: CryptoKey,
  input: { client: string; caller: LiveCaller; topics: readonly string[]; now: number },
): Promise<LiveAnswer> {
  const expires = input.now + LIVE_TICKET_TTL_MS;
  const payload: LiveTicket = {
    v: 1,
    c: input.client,
    k: input.caller.kind,
    i: input.caller.id,
    ...(input.caller.session ? { s: input.caller.session } : {}),
    t: [...new Set(input.topics)].slice(0, LIVE_TOPICS_MAX),
    e: expires,
  };
  const body = base64url(encoder.encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(body));
  return {
    ticket: `${body}.${base64url(signature)}`,
    expiresAt: new Date(expires).toISOString(),
  };
}

/** The payload of a well-formed ticket, unverified; null when it is not one. */
export function readLiveTicket(ticket: unknown): LiveTicket | null {
  if (typeof ticket !== "string" || ticket.length > 20_000) return null;
  const [body, signature, extra] = ticket.split(".");
  if (!body || !signature || extra !== undefined) return null;
  try {
    const value = JSON.parse(decoder.decode(fromBase64url(body))) as Partial<LiveTicket>;
    if (
      value.v !== 1 ||
      typeof value.c !== "string" ||
      (value.k !== "staff" && value.k !== "customer" && value.k !== "device") ||
      typeof value.i !== "string" ||
      !value.i ||
      (value.s !== undefined && typeof value.s !== "string") ||
      !Array.isArray(value.t) ||
      value.t.length > LIVE_TOPICS_MAX ||
      !value.t.every(isLiveTopic) ||
      typeof value.e !== "number"
    ) {
      return null;
    }
    return value as LiveTicket;
  } catch {
    return null;
  }
}

/**
 * The ticket's payload when it is signed with `key`, for `client`, and not lapsed at `now`; null
 * otherwise. Nothing says which check failed.
 */
export async function verifyLiveTicket(
  key: CryptoKey,
  ticket: unknown,
  client: string,
  now: number,
): Promise<LiveTicket | null> {
  const payload = readLiveTicket(ticket);
  if (!payload) return null;
  const [body, signature] = (ticket as string).split(".") as [string, string];
  let good = false;
  try {
    good = await crypto.subtle.verify("HMAC", key, fromBase64url(signature), encoder.encode(body));
  } catch {
    return null;
  }
  if (!good || payload.c !== client || payload.e <= now) return null;
  return payload;
}

/** The caller a ticket names. */
export function ticketCaller(ticket: LiveTicket): LiveCaller {
  return { kind: ticket.k, id: ticket.i, ...(ticket.s ? { session: ticket.s } : {}) };
}

/** Whether two callers are the same caller (one socket holds one caller's tickets). */
export function sameLiveCaller(a: LiveCaller, b: LiveCaller): boolean {
  return a.kind === b.kind && a.id === b.id && (a.session ?? "") === (b.session ?? "");
}
