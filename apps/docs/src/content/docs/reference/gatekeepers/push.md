---
title: "push"
description: "Alerts to the business's own phone app: the provider interface, the fake provider, and one real provider that reaches both phone platforms, run as a module of the connections process."
editUrl: false
---

Alerts to the business's own phone app: the provider interface, the fake provider, and one real provider that reaches both phone platforms, run as a module of the connections process.

|  |  |
| --- | --- |
| Package | `@composable-os/gatekeeper-push` |
| Host module | none: a library or contract other gatekeepers use |
| Deployed as a Worker | no |
| Source | [packages/gatekeeper-push](https://github.com/timoconnellaus/composable-os/tree/main/packages/gatekeeper-push) |

## The contract

The types extension code sees (`packages/gatekeeper-push/src/types.d.ts`):

```ts
// The push gatekeeper's session (ADR 2080). Only the host's own alerts use it: its routine
// messages to a customer's phone and its notices to a staff member's. Every other caller (a
// person, an extension, an automation's own call, the assistant, MCP, Code Mode) is refused, not
// reviewed.

/** One phone the alert goes to, as the host's register of phones holds it. */
export interface PushPhone {
  /** The host's id for the phone. Every answer names the phone by it, never by its token. */
  id: string;
  platform: "ios" | "android";
  /** The phone platform's own token for the app on this phone. */
  token: string;
}

/** What pressing the alert opens: a screen of the app and the record it is about. */
export interface PushOpen {
  screen: string;
  object?: string;
  id?: string;
}

/** One alert, to every phone one account is signed in on. */
export interface PushMessage {
  phones: PushPhone[];
  /** At most 60 characters. */
  title: string;
  /** At most 140 characters; may be empty. */
  body: string;
  open: PushOpen | null;
  /** When it is no longer worth showing (an ISO time): a phone that was off is not told late. */
  expiresAt?: string | null;
  /** The host's key for this alert: one phone is never sent the same key twice. */
  idempotencyKey: string;
}

/**
 * What became of one phone's alert. `sent`: the phone platform took it. `dead`: the platform says
 * the token no longer reaches an app, so the host forgets it. `refused`: not sent, and asking
 * again would not help. `later`: not sent, worth another try with the same key. `unknown`: it may
 * have gone, so it is never sent again.
 */
export type PushOutcome = "sent" | "dead" | "refused" | "later" | "unknown";

export interface PushResult {
  phones: { id: string; outcome: PushOutcome }[];
  /** Why a phone was not reached, in words that never hold a token, a key or the alert's words. */
  why?: string;
}

export interface PushSession {
  send(message: PushMessage): Promise<PushResult>;
}
```
