---
title: "email-send"
description: "Email sending through Amazon SES: the message rules, the SES transport, the calendar file, the agreement copy and the sender configurator, run as a module of the connections process."
editUrl: false
---

Email sending through Amazon SES: the message rules, the SES transport, the calendar file, the agreement copy and the sender configurator, run as a module of the connections process.

|  |  |
| --- | --- |
| Package | `@composable-os/gatekeeper-email-send` |
| Host module | `email-send` |
| Deployed as a Worker | no |
| Source | [packages/gatekeeper-email-send](https://github.com/timoconnellaus/composable-os/tree/main/packages/gatekeeper-email-send) |

## The contract

The types extension code sees (`packages/gatekeeper-email-send/src/types.d.ts`):

```ts
/** An email to send through `EmailSendSession.send()`. */
export interface EmailSendMessage {
  /** Recipient addresses (`name@example.com`). 1 to 50 across `to`, `cc` and `bcc` together. */
  to: string[];
  cc?: string[];
  bcc?: string[];
  /** One line, 1 to 998 characters. */
  subject: string;
  /** Plain-text body, up to 32 KiB. At least one of `text` and `html` is required. */
  text?: string;
  /** HTML body, up to 32 KiB. */
  html?: string;
  /** Address replies go to, when it is not the sender. */
  replyTo?: string;
  /**
   * CRM record ids the email is about (up to 20), shown to the approver. Provisional ids of
   * records created earlier in the same change set (such as `per_pending_…`) are fine.
   */
  relatedRecords?: string[];
  /**
   * Makes a retried send safe: a second `send()` with the same key (up to 200 letters, digits or
   * `. _ : -`) answers with the first one's receipt and queues nothing. Use one key per email,
   * stable across retries (an automation's run id and the email's place in it).
   */
  idempotencyKey?: string;
  /**
   * An "add to calendar" file of one event, attached as `invite.ics`. The gatekeeper makes the
   * file from these values (times in UTC); nothing else can be attached. Send the same `uid` with
   * a higher `sequence` for a change, and `cancelled: true` to take it off the calendar.
   */
  calendar?: EmailCalendarEventInput | EmailCalendarEventInput[];
  /**
   * What the email is for, for consent to be contacted. Required when an automation, a tool, the
   * assistant, MCP or an extension emails a person the CRM knows: `"follow_up"` (an automatic
   * message that is not an offer) or `"news_and_offers"` (promotional: only to people who said
   * yes). With a purpose each recipient gets their own copy (use `to` only, no `cc` or `bcc`),
   * ending with their own one-tap stop link, which the host adds. Recipients who cannot be
   * contacted this way are left out (the receipt says how many); when none is left the send is
   * refused with `recipient_stopped`. A person's own one-to-one email needs no purpose.
   */
  purpose?: "follow_up" | "news_and_offers";
}

/**
 * One event of an email's calendar files. Give one, or two for a move (the old event cancelled,
 * the new one added); each is its own file.
 */
export interface EmailCalendarEventInput {
  /** A stable id of what the event is, such as a record id. */
  uid: string;
  /** ISO 8601 instants; the end after the start, within 7 days. */
  start: string;
  end: string;
  /** One line, up to 200 characters. */
  title: string;
  /** One line, up to 200 characters. */
  location?: string;
  /** Up to 2,000 characters. */
  description?: string;
  /** An https link. */
  url?: string;
  /** 0 to 2,147,483,647; higher on each change. */
  sequence?: number;
  cancelled?: boolean;
}

/** What `EmailSendSession.send()` returns. */
export interface EmailSendReceipt {
  /**
   * `"pending"` until someone approves the send; `"sent"` when it was approved straight away
   * (an email to colleagues the workspace auto-approves).
   */
  status: "pending" | "sent";
  /** The send's id, as `listSent()` reports it. */
  id: number;
  /** How many recipients were left out because they cannot be contacted this way (never who). */
  dropped?: number;
}

/** One email in `EmailSendSession.listSent()`. */
export interface EmailSendRecord {
  id: number;
  to: string[];
  subject: string;
  /** `"pending"` awaits approval; `"rejected"` was turned down and never sent. */
  status: "pending" | "sent" | "rejected";
  /** ISO 8601 time the email was handed to SES. */
  sentAt?: string;
}

/**
 * Sends email from one sender address. Every send waits for approval before it goes out, except
 * that a workspace may auto-approve email whose every recipient is a colleague. Reads reflect
 * sends still awaiting approval.
 */
export interface EmailSendSession {
  /** Queues an email for approval. Throws on an invalid message. */
  send(message: EmailSendMessage): Promise<EmailSendReceipt>;
  /** Lists recent emails from this sender, newest first, including those awaiting approval. */
  listSent(): Promise<EmailSendRecord[]>;
  /** The sender address email goes out from. */
  getSender(): Promise<string>;
}
```
