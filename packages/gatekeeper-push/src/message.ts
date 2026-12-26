// An alert's shape, checked before a provider sees it (ADR 2080): who it goes to, the bounds of its
// words, and what it opens. An error names the field, never what it held.
import type { PushMessage, PushOpen, PushPhone } from "./types.js";

/** The bounds of the routine message contract (packages/sdk/src/routine-mail.ts). */
export const TITLE_MAX = 60;
export const BODY_MAX = 140;
/** The most phones one alert goes to: far more than one person signs in on. */
export const PHONES_MAX = 20;

const ID = /^[A-Za-z0-9_.:-]{1,200}$/;
const NAME = /^[A-Za-z0-9_.-]{1,120}$/;
/** Apple's token is hex, Google's letters, digits and `_ : -`: neither can leave its URL or JSON. */
const TOKENS = { ios: /^[0-9a-fA-F]{64,200}$/, android: /^[A-Za-z0-9_:-]{20,4096}$/ } as const;

const bad = (why: string) => new TypeError(`Invalid alert: ${why}.`);

/** Whether `token` can be a token of `platform` at all. */
export function isToken(platform: "ios" | "android", token: string): boolean {
  return TOKENS[platform].test(token);
}

function phone(input: unknown): PushPhone {
  const p = input as Partial<PushPhone> | null;
  if (!p || typeof p.id !== "string" || !ID.test(p.id)) throw bad("a phone needs an id");
  if (p.platform !== "ios" && p.platform !== "android") throw bad("a phone is ios or android");
  if (typeof p.token !== "string" || !isToken(p.platform, p.token)) {
    throw bad("a phone's token is not one");
  }
  return { id: p.id, platform: p.platform, token: p.token };
}

function openOf(input: unknown): PushOpen | null {
  if (input === null || input === undefined) return null;
  const o = input as Partial<PushOpen>;
  if (typeof o.screen !== "string" || !NAME.test(o.screen)) throw bad("open.screen is not a name");
  if (o.object !== undefined && (typeof o.object !== "string" || !NAME.test(o.object))) {
    throw bad("open.object is not a name");
  }
  if (o.id !== undefined && (typeof o.id !== "string" || !ID.test(o.id))) {
    throw bad("open.id is not an id");
  }
  return {
    screen: o.screen,
    ...(o.object ? { object: o.object } : {}),
    ...(o.id ? { id: o.id } : {}),
  };
}

export function parseMessage(input: unknown): PushMessage {
  const m = input as Partial<PushMessage> | null;
  if (!m || typeof m !== "object") throw bad("nothing to send");
  if (!Array.isArray(m.phones) || !m.phones.length || m.phones.length > PHONES_MAX) {
    throw bad(`phones holds 1 to ${PHONES_MAX}`);
  }
  if (typeof m.title !== "string" || !m.title.trim() || m.title.length > TITLE_MAX) {
    throw bad(`the title is 1 to ${TITLE_MAX} characters`);
  }
  if (typeof m.body !== "string" || m.body.length > BODY_MAX) {
    throw bad(`the body is at most ${BODY_MAX} characters`);
  }
  if (typeof m.idempotencyKey !== "string" || !ID.test(m.idempotencyKey)) {
    throw bad("idempotencyKey is 1 to 200 letters, digits or . _ : -");
  }
  const expiresAt = m.expiresAt ?? null;
  if (expiresAt !== null && !Number.isFinite(Date.parse(expiresAt))) {
    throw bad("expiresAt is not a time");
  }
  const phones = m.phones.map(phone);
  if (new Set(phones.map((p) => p.id)).size !== phones.length) throw bad("a phone is named twice");
  return {
    phones,
    title: m.title,
    body: m.body,
    open: openOf(m.open),
    expiresAt,
    idempotencyKey: m.idempotencyKey,
  };
}
