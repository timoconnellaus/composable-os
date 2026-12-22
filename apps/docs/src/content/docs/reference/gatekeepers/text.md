---
title: "text"
description: "Text messages through the business's own text provider account: the provider interface, the fake provider, the webhook route and the words' rules, run as a module of the connections process."
editUrl: false
---

Text messages through the business's own text provider account: the provider interface, the fake provider, the webhook route and the words' rules, run as a module of the connections process.

|  |  |
| --- | --- |
| Package | `@composable-os/gatekeeper-text` |
| Host module | none: a library or contract other gatekeepers use |
| Deployed as a Worker | no |
| Source | [packages/gatekeeper-text](https://github.com/timoconnellaus/composable-os/tree/main/packages/gatekeeper-text) |

## The contract

The types extension code sees (`packages/gatekeeper-text/src/types.d.ts`):

```ts
// The text gatekeeper's session (ADR 0672). Only the host's own queues use it: its routine
// messages send a text, its phone check sends and checks a code, and its event hook receives the
// provider's verified receipts and replies. Every other caller (a person, an extension, an
// automation's own call, the assistant, MCP, Code Mode) is refused, not reviewed.

/** One text: one number, plain words. */
export interface TextMessage {
  /** The number in international form: `+` and 8 to 15 digits. */
  to: string;
  /** The words as sent, plain text, at most two segments. */
  text: string;
  /** The business's name the words begin with; HELP's answer names it. At most 30 characters. */
  business?: string;
  /** The host's key for this text: the same key never sends twice, and receipts carry it back. */
  idempotencyKey?: string;
}

export interface TextReceipt {
  /** `sent` once the provider took it; `pending` while it waits for a person. */
  status: "sent" | "pending";
  id: number;
  /** How many segments it is billed as. */
  segments: number;
}

/**
 * What the provider reported, verified, for the host (ADR 0672). A receipt never carries a text's
 * words; a reply carries its own (ADR 1320).
 */
export type TextEvent =
  | {
      kind: "receipt";
      eventId: string;
      provider: string;
      /** The host's key the text was sent with, when the gatekeeper knows it. */
      ref: string | null;
      providerRef: string;
      status: "delivered" | "failed";
      at: string;
      /** What the provider charged, in minor units, when it says. */
      costMinor?: number;
    }
  | {
      kind: "reply";
      eventId: string;
      provider: string;
      /** The number the reply came from, international form. */
      from: string;
      /**
       * STOP (all texts off), START (back on), HELP (answered here with a fixed text); null for
       * any other reply, which the host keeps on the person's history (ADR 1320).
       */
      keyword: "stop" | "start" | "help" | null;
      /** The reply's words, as the provider gave them, at most 2,000 characters. */
      body: string;
      at: string;
      /** HELP's answer, when one was sent: its segments, for the month's spend. */
      answeredSegments?: number;
    };

export interface TextEventHook {
  receiveEvent(event: TextEvent): Promise<void>;
}

export interface TextSession {
  /** Sends one routine text: only the host's routine messages' queue. */
  send(message: TextMessage): Promise<TextReceipt>;
  /**
   * Sends one text a staff member wrote to one person: only the host's `person-text` queue,
   * after the host decided it may go (ADR 1320). No business name, no stop line; sent at once,
   * once per `idempotencyKey`, which is required.
   */
  sendPerson(message: {
    to: string;
    text: string;
    idempotencyKey: string;
  }): Promise<{ status: "sent"; segments: number }>;
  /** Sends a checking code to a number: only the host's phone check queue. */
  startCheck(input: { to: string }): Promise<{ started: true }>;
  /** Checks a code a member typed: only the host's phone check queue. */
  check(input: { to: string; code: string }): Promise<{ checked: boolean }>;
  /** Receives verified receipts and replies: only the host's text events queue. */
  subscribe(hook: TextEventHook): Promise<void>;
}
```
