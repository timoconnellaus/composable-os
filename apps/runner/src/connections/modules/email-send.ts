// The email-send gatekeeper as a module of the connections process (stage 73 step 6, ADR 1310
// decisions 17 and 22): email through Amazon SES in Sydney (stage 71's `sesTransport`). Each sender
// address is a resource (`email-send://sender/<address>`); its session turns every `send()` into an
// approval-queue action and hands the email to SES only once the action is applied. The host's own
// mail goes through it too: sign-in codes, routine mail, an order's mail and the copy of a signed
// agreement, each from the queue the host opened for it (ADR 0456, 0590, 0645), and on a host of
// many clients the host's built-in mail (`con_host_mail`, ADR 0991). The rules (the message's
// shape, the sender's domain, consent and stop links, the calendar file, the agreement's PDF) are
// packages/gatekeeper-email-send's, unchanged in what they do.
//
// What the Worker kept in its Durable Object is here rows in the client's schema, under the sender
// resource's own keys (core_connection_state): the sent history (`history:`, recipients and
// subject, later scrubbed), the idempotency slots (`idemc:`) and the scrubbed copies
// (`scrubbed:`). The journal of sends waiting for approval is core_connection_action; once a send
// is settled its row keeps only what it was (the class, the copy's key), never the message.
//
// A sender is allowed on one deployment's ALLOWED_SENDER_DOMAINS (a host of one business) or, on a
// host of many, only on the client's own verified sender domains, read from the client's
// environment (COS_SENDER_DOMAINS, the registry's verified rows) at bind, send and apply.

import { agreementPdf, invoicePdf } from "@composable-os/pdf";
import {
  domainOf,
  parseDomainList,
} from "../../../../../packages/gatekeeper-email-send/src/address.ts";
import {
  AGREEMENT_FILENAME,
  AGREEMENT_KIND,
  agreementSummary,
  isAgreementShaped,
  isHostAgreementMail,
} from "../../../../../packages/gatekeeper-email-send/src/agreement.ts";
import {
  CALENDAR_FILENAME,
  CANCEL_FILENAME,
  calendarFile,
  calendarSummary,
  type EmailCalendarEvent,
} from "../../../../../packages/gatekeeper-email-send/src/calendar.ts";
import {
  askContact,
  htmlWithStop,
  parseStopLinks,
  STOP_WORDS,
  textWithStop,
} from "../../../../../packages/gatekeeper-email-send/src/consent.ts";
import {
  buildDescription,
  sanitizeTitle,
} from "../../../../../packages/gatekeeper-email-send/src/description.ts";
import {
  INVOICE_FILENAMES,
  INVOICE_KIND,
  invoicePdfValues,
  invoiceSummary,
  isHostInvoiceMail,
  isInvoiceShaped,
} from "../../../../../packages/gatekeeper-email-send/src/invoice.ts";
import {
  AGREEMENT_KEY_PREFIX,
  HOST_PRIVATE_CLASSES,
  keySpaceOf,
  type QueueClass,
  queueClassOf,
} from "../../../../../packages/gatekeeper-email-send/src/queue-class.ts";
import {
  hostRoutineMail,
  isRoutineShaped,
  listUnsubscribeOf,
  ROUTINE_KIND,
  unsubscribeHeaders,
} from "../../../../../packages/gatekeeper-email-send/src/routine.ts";
import {
  assertSenderAllowed,
  assertSenderOfClient,
  SENDER_URL_PATTERN,
  senderFromUrl,
  senderUrl,
} from "../../../../../packages/gatekeeper-email-send/src/sender.ts";
import {
  isHostSignInMail,
  isSignInCodeMessage,
  SIGN_IN_KIND,
} from "../../../../../packages/gatekeeper-email-send/src/sign-in.ts";
import {
  type EmailTransport,
  isRefusedBeforeSending,
  isRetryableRefusal,
  type OutgoingEmail,
  sendEmail,
  sesTransportFromEnv,
} from "../../../../../packages/gatekeeper-email-send/src/transport.ts";
import type {
  EmailSendMessage,
  EmailSendReceipt,
  EmailSendRecord,
} from "../../../../../packages/gatekeeper-email-send/src/types.js";
import TYPES_CODE from "../../../../../packages/gatekeeper-email-send/src/types.txt";
import {
  type ParsedMessage,
  parseMessage,
  recipientsOf,
} from "../../../../../packages/gatekeeper-email-send/src/validate.ts";
import { applyOutcomeTag } from "../../../../../packages/gatekeeper-payments/src/errors.ts";
import { clientSenderDomains } from "../../integrations/senders.ts";
import type {
  AccountContext,
  Gatekeeper,
  ResourceContext,
  Session,
  SessionContext,
} from "../gatekeeper.ts";

/** The email was refused before it was sent: nothing went. */
export class EmailRefusedError extends Error {}
/** SES may have sent it: the outcome is unknown, and it is never sent again. */
export class EmailOutcomeUnknownError extends Error {}

/** The one plain refusal when nobody is left to send to (ADR 0678): never why. */
const RECIPIENT_STOPPED =
  "Refused: recipient_stopped. The recipient cannot be contacted this way; nothing was sent or queued.";
const SCRUBBED_REFUSAL = "Refused: this copy's agreement was erased, and it is not sent.";
const UNKNOWN_OUTCOME =
  "SES may have sent this before the call was cut off: check the sent mail before asking again.";
const TOO_MANY_PENDING =
  "Too many pending actions; approve or reject some in the approval queue first.";

const SEND_KIND = { tag: "email.send", label: "Send email" } as const;
const INTERNAL_KIND = { tag: "email.internal", label: "Send email to colleagues" } as const;

/**
 * Sends that may wait for approval at once, per sender: callers' (and the host's routine and orders
 * mail) together, and the host's own independent mail (an agreement's copy, a sign-in code, a gift
 * card) apart, so callers' sends can never crowd those out.
 */
const MAX_PENDING_SENDS = 500;
const MAX_PENDING_HOST_SENDS = 100;
const INDEPENDENT_CLASSES: ReadonlySet<QueueClass> = new Set([
  "agreements",
  "sign-in",
  "gift-cards",
]);

/** How many sent and rejected emails `listSent()` remembers, and returns at most. */
const HISTORY_LIMIT = 200;
const LIST_LIMIT = 100;
const HISTORY_PREFIX = "history:";

const DAY_MS = 86_400_000;
/**
 * Idempotency keys (ADR 0574, ADR 0645, issue #286): `idemc:<space>:<key>`, kept this long (a
 * week of retries and more); the agreements mail's longer, bounded by acceptances.
 */
const IDEMPOTENCY_PREFIX = "idemc:";
const IDEMPOTENCY_KEEP_MS = 30 * DAY_MS;
const AGREEMENT_IDEMPOTENCY_KEEP_MS = 730 * DAY_MS;
const IDEMPOTENCY_KEY = /^[A-Za-z0-9_.:-]{1,200}$/;

/** Copies the host scrubbed (ADR 0646): `scrubbed:<copy key>` → when. */
const SCRUBBED_PREFIX = "scrubbed:";
const COPY_KEY = /^agreement-copy:[A-Za-z0-9_]{1,80}$/;
const SCRUBBED_SUBJECT = "[erased]";

type SendKind =
  | "send"
  | "sendInternal"
  | "sendSignIn"
  | "sendRoutine"
  | "sendAgreement"
  | "sendInvoice";

const KINDS: Record<
  SendKind,
  { kind: { tag: string; label: string }; autoApprovable: boolean; internal: boolean }
> = {
  send: { kind: SEND_KIND, autoApprovable: false, internal: false },
  sendInternal: { kind: INTERNAL_KIND, autoApprovable: true, internal: true },
  // The host's sign-in code (ADR 0456): auto-approvable, and an independent send.
  sendSignIn: { kind: SIGN_IN_KIND, autoApprovable: true, internal: false },
  // Routine mail (ADR 0590): the host's own decision lets it apply, never an admin's switch.
  sendRoutine: { kind: ROUTINE_KIND, autoApprovable: false, internal: false },
  // The copy of a signed agreement (ADR 0645): the host's own mail, applied by its decision.
  sendAgreement: { kind: AGREEMENT_KIND, autoApprovable: false, internal: false },
  // A quote or an invoice (ADR 1630): the host's own mail, applied by its decision.
  sendInvoice: { kind: INVOICE_KIND, autoApprovable: false, internal: false },
};

/** What the journal keeps of one send while it waits. */
type StoredEmail = {
  kind: SendKind;
  from: string;
  message: ParsedMessage;
  queue?: QueueClass;
  /** An agreement's copy: the copy's own key, by which the host scrubs it (ADR 0646). */
  copy?: string;
  /** A stoppable email (ADR 0678): the recipients whose copy ends with their own stop link. */
  stopFor?: string[];
  /** How many recipients the host left out (they cannot be contacted this way). */
  dropped?: number;
  /** Taken before SES is called: a claim found later means the outcome is unknown. */
  claimed?: boolean;
};

/** What the journal keeps once a send is settled: what it was, never the message. */
type SettledEmail = {
  kind: SendKind;
  queue?: QueueClass;
  copy?: string;
  failed?: { outcome: "refused" | "unknown"; message: string };
};

type Entry = StoredEmail | SettledEmail;

/** A settled send, as `listSent()` reports it. */
type HistoryEntry = {
  id: number;
  to: string[];
  subject: string;
  queue?: QueueClass;
  status: "sent" | "rejected";
  sentAt?: string;
  messageId?: string;
};

function waiting(entry: Entry): entry is StoredEmail {
  return "message" in entry;
}

function settled(entry: StoredEmail): SettledEmail {
  return {
    kind: entry.kind,
    ...(entry.queue ? { queue: entry.queue } : {}),
    ...(entry.copy ? { copy: entry.copy } : {}),
  };
}

function tagged(error: unknown): Error {
  const outcome =
    error instanceof EmailRefusedError
      ? "refused"
      : error instanceof EmailOutcomeUnknownError
        ? "unknown"
        : "retryable";
  return new Error(
    `${applyOutcomeTag(outcome)}${error instanceof Error ? error.message : String(error)}`,
  );
}

function calendarsOf(message: ParsedMessage): EmailCalendarEvent[] {
  const c = message.calendar;
  return (c ? (Array.isArray(c) ? c : [c]) : []) as EmailCalendarEvent[];
}

function historyKey(id: number): string {
  return HISTORY_PREFIX + String(id).padStart(12, "0");
}

/** The copy's own key of an agreement send's key (a retry's `:<n>` suffix dropped). */
function copyKeyOf(key: string): string | null {
  if (!key.startsWith(AGREEMENT_KEY_PREFIX)) return null;
  const [prefix, id] = key.split(":");
  const base = `${prefix}:${id}`;
  return COPY_KEY.test(base) ? base : null;
}

function splitIdempotencyKey(input: unknown): { key: string | null; rest: unknown } {
  if (!input || typeof input !== "object" || !("idempotencyKey" in input)) {
    return { key: null, rest: input };
  }
  const { idempotencyKey, ...rest } = input as { idempotencyKey?: unknown };
  if (typeof idempotencyKey !== "string" || !IDEMPOTENCY_KEY.test(idempotencyKey)) {
    throw new TypeError(
      "Invalid email: idempotencyKey must be 1 to 200 letters, digits or . _ : -.",
    );
  }
  return { key: idempotencyKey, rest };
}

// =======================================================================================
// The deployment's settings, as a client may read them.

/** The client's verified sender domains (a host of many), or null: one deployment's list. */
function clientDomains(account: AccountContext): string[] | null {
  return clientSenderDomains(account.vars as object);
}

/** Throws unless the sender may send now: the client's own domains, or the deployment's. */
function checkSender(account: AccountContext, sender: string): void {
  const domains = clientDomains(account);
  if (domains !== null) assertSenderOfClient(sender, domains);
  else assertSenderAllowed(sender, account.vars.ALLOWED_SENDER_DOMAINS);
}

/** The deployment's colleagues' domains; a host of many has none (they would be every client's). */
function internalDomains(account: AccountContext): string | undefined {
  return clientDomains(account) === null ? account.vars.INTERNAL_DOMAINS : undefined;
}

function isInternal(message: EmailSendMessage, account: AccountContext): boolean {
  const internal = parseDomainList(internalDomains(account));
  if (internal.length === 0) return false;
  return recipientsOf(message).every((address) => internal.includes(domainOf(address)));
}

/**
 * SES in Sydney, with the process's own keys (a client's environment carries none); a test's fake
 * SES when it binds one.
 */
function transportOf(account: AccountContext): EmailTransport {
  const own = account.processVars ?? account.vars;
  const fake = (own as Record<string, unknown>).SES_FETCHER as { fetch: typeof fetch } | undefined;
  return sesTransportFromEnv(
    own as Record<string, string | undefined>,
    fake && typeof fake.fetch === "function" ? (input, init) => fake.fetch(input, init) : undefined,
  );
}

// =======================================================================================
// The sender's own keys.

type Stamped<T> = { at: number; value: T };

function keepOf(space: string): number {
  return space === "agreements" ? AGREEMENT_IDEMPOTENCY_KEEP_MS : IDEMPOTENCY_KEEP_MS;
}

/** The send a key already made, "busy" while one is being made (ADR 0574). */
async function recall(
  resource: ResourceContext,
  space: string,
  key: string,
): Promise<number | "busy" | null> {
  const row = await resource.state.get<Stamped<number | "busy">>(
    `${IDEMPOTENCY_PREFIX}${space}:${key}`,
  );
  if (!row || Date.now() - row.at > keepOf(space)) return null;
  if (row.value !== "busy") return row.value;
  // A send being made, unless it was left so by a crash long enough ago to try again.
  return Date.now() - row.at < 300_000 ? "busy" : null;
}

async function remember(
  resource: ResourceContext,
  space: string,
  key: string,
  id: number | "busy" | null,
): Promise<void> {
  const slot = `${IDEMPOTENCY_PREFIX}${space}:${key}`;
  if (id === null) await resource.state.delete(slot);
  else await resource.state.put(slot, { at: Date.now(), value: id } satisfies Stamped<unknown>);
}

/** Drops idempotency keys past their keeping, at most once a day. */
async function sweepKeys(resource: ResourceContext): Promise<void> {
  const last = await resource.state.get<number>("swept:idemc");
  if (last !== null && Date.now() - last < DAY_MS) return;
  await resource.state.put("swept:idemc", Date.now());
  for (const [slot, row] of await resource.state.list<Stamped<unknown>>(IDEMPOTENCY_PREFIX)) {
    const space = slot.slice(IDEMPOTENCY_PREFIX.length).split(":")[0] ?? "";
    if (!row || typeof row.at !== "number" || Date.now() - row.at > keepOf(space)) {
      await resource.state.delete(slot);
    }
  }
}

async function isScrubbed(resource: ResourceContext, copy: string): Promise<boolean> {
  return (await resource.state.get(SCRUBBED_PREFIX + copy)) !== null;
}

async function wasSent(resource: ResourceContext, id: number): Promise<boolean> {
  if ((await resource.journal.get(id))?.status === "applied") return true;
  return (await resource.state.get<HistoryEntry>(historyKey(id)))?.status === "sent";
}

/** Sends waiting in `queueClass`'s pool: the host's independent mail, or everyone else's. */
async function pendingIn(resource: ResourceContext, queueClass: QueueClass): Promise<number> {
  const independent = INDEPENDENT_CLASSES.has(queueClass);
  return (await resource.journal.list<Entry>("pending")).filter(
    (a) =>
      a.status === "pending" && INDEPENDENT_CLASSES.has(a.body.queue ?? "caller") === independent,
  ).length;
}

async function record(
  resource: ResourceContext,
  id: number,
  email: StoredEmail,
  outcome: Pick<HistoryEntry, "status" | "sentAt" | "messageId">,
): Promise<void> {
  // A scrubbed copy's line keeps that it was sent or turned down, never to whom or what.
  const scrubbed = email.copy !== undefined && (await isScrubbed(resource, email.copy));
  await resource.state.put(historyKey(id), {
    id,
    to: scrubbed ? [] : recipientsOf(email.message),
    subject: scrubbed ? SCRUBBED_SUBJECT : email.message.subject,
    ...(email.queue && email.queue !== "caller" ? { queue: email.queue } : {}),
    ...outcome,
  } satisfies HistoryEntry);
  // Bounded: the oldest lines past the limit go.
  const lines = await resource.state.list<HistoryEntry>(HISTORY_PREFIX);
  for (const [key] of lines.slice(0, Math.max(0, lines.length - HISTORY_LIMIT))) {
    await resource.state.delete(key);
  }
}

/** History plus the sends still awaiting approval, newest first, as `viewer` may see them. */
async function listSent(resource: ResourceContext, viewer: QueueClass): Promise<EmailSendRecord[]> {
  const visible = (queue: QueueClass | undefined) =>
    !queue || !HOST_PRIVATE_CLASSES.has(queue) || queue === viewer;
  const lines = (await resource.state.list<HistoryEntry>(HISTORY_PREFIX))
    .map(([, entry]) => entry)
    .filter((entry) => visible(entry.queue))
    .map(
      (entry): EmailSendRecord => ({
        id: entry.id,
        to: entry.to,
        subject: entry.subject,
        status: entry.status,
        ...(entry.sentAt ? { sentAt: entry.sentAt } : {}),
      }),
    );
  const waitingSends = (await resource.journal.list<Entry>("pending"))
    .filter((a) => a.status === "pending" && waiting(a.body) && visible(a.body.queue))
    .map(({ action, body }): EmailSendRecord => {
      const email = body as StoredEmail;
      return {
        id: action,
        to: recipientsOf(email.message),
        subject: email.message.subject,
        status: "pending",
      };
    });
  return [...waitingSends, ...lines].sort((a, b) => b.id - a.id).slice(0, LIST_LIMIT);
}

// =======================================================================================
// Describing and delivering a send.

/** The approver's view of one send: who it goes to, from where, and exactly what it says. */
function describeSend(email: StoredEmail) {
  const { message } = email;
  const internal = KINDS[email.kind].internal;
  const count = recipientsOf(message).length;
  const builder = buildDescription(
    `Sends an email from the sender address to ${count} ${count === 1 ? "recipient" : "recipients"}` +
      (internal ? ", all of them colleagues." : "."),
  )
    .inline("From", email.from)
    .list("To", message.to);
  if (message.cc) builder.list("Cc", message.cc);
  if (message.bcc) builder.list("Bcc", message.bcc);
  if (message.replyTo) builder.inline("Reply-To", message.replyTo);
  builder.inline("Subject", message.subject);
  if (message.text !== undefined) builder.verbatim("Body", message.text);
  if (message.html !== undefined) builder.verbatim("HTML body", message.html, "html");
  if (message.relatedRecords) builder.list("Related records", message.relatedRecords);
  if (message.listUnsubscribe) builder.inline("One-tap stop", message.listUnsubscribe);
  if (message.purpose) {
    builder.inline(
      "Purpose",
      message.purpose === "news_and_offers" ? "News and offers" : "Follow-up",
    );
  }
  if (email.stopFor?.length) {
    builder.inline(
      "Stop link",
      `Each recipient gets their own copy, ending with "${STOP_WORDS}" and their own one-tap stop link.`,
    );
  }
  if (email.dropped) {
    builder.inline(
      "Not sent to",
      `${email.dropped} ${email.dropped === 1 ? "recipient who cannot" : "recipients who cannot"} be contacted this way`,
    );
  }
  for (const event of calendarsOf(message)) {
    builder.inline("Calendar file", calendarSummary(event));
    if (event.url) builder.inline("Calendar link", event.url);
    if (event.description) builder.verbatim("Calendar description", event.description);
  }
  if (message.agreement) builder.inline("Attachment", agreementSummary(message.agreement));
  if (message.invoice) builder.inline("Attachment", invoiceSummary(message.invoice));
  return {
    title: sanitizeTitle(`Send email: ${message.subject}`),
    ...builder.finish(),
    implementsRevert: false,
    autoApprovable: KINDS[email.kind].autoApprovable,
    actionKind: KINDS[email.kind].kind,
  };
}

function calendarAttachments(message: ParsedMessage, from: string, to: string[]) {
  return calendarsOf(message).map((event) => ({
    disposition: "attachment" as const,
    filename: event.cancelled ? CANCEL_FILENAME : CALENDAR_FILENAME,
    type: `text/calendar; charset=utf-8; method=${event.cancelled ? "CANCEL" : "PUBLISH"}`,
    content: calendarFile(event, { address: from, to }, new Date()),
  }));
}

function sesFailure(error: unknown, sent: number, of: number): Error {
  const detail = error instanceof Error ? error.message : String(error);
  // Rate and quota limits: refused, so a later retry is safe.
  if (sent === 0 && isRetryableRefusal(error)) return new Error(`SES refused for now: ${detail}`);
  if (sent === 0 && isRefusedBeforeSending(error)) {
    return new EmailRefusedError(`SES refused this email: ${detail}`);
  }
  return new EmailOutcomeUnknownError(
    of > 1
      ? `SES failed after ${sent} of ${of} copies, so some may not have gone out: ${detail}`
      : `SES failed while sending, so the email may or may not have gone out: ${detail}`,
  );
}

async function deliver(
  resource: ResourceContext,
  id: number,
  email: StoredEmail,
  links: Record<string, string> | undefined,
): Promise<void> {
  try {
    // The domains as they are now (not when it was queued): a domain unverified or moved since
    // is refused.
    checkSender(resource, email.from);
  } catch (error) {
    throw new EmailRefusedError(error instanceof Error ? error.message : String(error));
  }
  if (email.copy && (await isScrubbed(resource, email.copy))) {
    throw new EmailRefusedError(SCRUBBED_REFUSAL);
  }
  const { message } = email;
  const transport = transportOf(resource);
  // A stoppable email (ADR 0678): one copy per recipient, each ending with its own stop link.
  if (email.stopFor?.length) {
    let stops: Record<string, string>;
    try {
      stops = parseStopLinks(links, email.stopFor);
    } catch (error) {
      throw new EmailRefusedError(error instanceof Error ? error.message : String(error));
    }
    let messageId = "";
    let sent = 0;
    for (const to of message.to) {
      const stop = stops[to.toLowerCase()];
      const copy: OutgoingEmail = {
        from: email.from,
        to: [to],
        subject: message.subject,
        ...(message.text !== undefined
          ? { text: stop ? textWithStop(message.text, stop) : message.text }
          : {}),
        ...(message.html !== undefined
          ? { html: stop ? htmlWithStop(message.html, stop) : message.html }
          : {}),
        ...(message.replyTo ? { replyTo: message.replyTo } : {}),
        ...(calendarsOf(message).length
          ? { attachments: calendarAttachments(message, email.from, [to]) }
          : {}),
      };
      try {
        ({ messageId } = await sendEmail(transport, copy));
        sent += 1;
      } catch (error) {
        throw sesFailure(error, sent, message.to.length);
      }
    }
    await record(resource, id, email, {
      status: "sent",
      sentAt: new Date().toISOString(),
      messageId,
    });
    return;
  }
  let messageId: string;
  try {
    ({ messageId } = await sendEmail(transport, {
      from: email.from,
      to: message.to,
      ...(message.cc ? { cc: message.cc } : {}),
      ...(message.bcc ? { bcc: message.bcc } : {}),
      subject: message.subject,
      ...(message.text !== undefined ? { text: message.text } : {}),
      ...(message.html !== undefined ? { html: message.html } : {}),
      ...(message.replyTo ? { replyTo: message.replyTo } : {}),
      // Checked when it was queued: the host's routine mail's one-tap stop (ADR 0675).
      ...(message.listUnsubscribe ? { headers: unsubscribeHeaders(message.listUnsubscribe) } : {}),
      ...(calendarsOf(message).length || message.agreement || message.invoice
        ? {
            attachments: [
              ...calendarAttachments(message, email.from, message.to),
              // The signed agreement, made here from the checked values (ADR 0645).
              ...(message.agreement
                ? [
                    {
                      disposition: "attachment" as const,
                      filename: AGREEMENT_FILENAME,
                      type: "application/pdf",
                      content: agreementPdf(message.agreement),
                    },
                  ]
                : []),
              // The quote or invoice, made here from the checked values (ADR 1630).
              ...(message.invoice
                ? [
                    {
                      disposition: "attachment" as const,
                      filename: INVOICE_FILENAMES[message.invoice.kind],
                      type: "application/pdf",
                      content: invoicePdf(invoicePdfValues(message.invoice)),
                    },
                  ]
                : []),
            ],
          }
        : {}),
    }));
  } catch (error) {
    throw sesFailure(error, 0, 1);
  }
  await record(resource, id, email, {
    status: "sent",
    sentAt: new Date().toISOString(),
    messageId,
  });
}

// =======================================================================================
// The session.

function emailSession(context: SessionContext): Session {
  const queue = context.queue;
  const sender = senderFromUrl(context.resource.url);

  /** The answer to a send its key already made (the agreements mail re-drives a waiting one). */
  const again = async (id: number, queueClass: QueueClass): Promise<EmailSendReceipt> => {
    if (await wasSent(context, id)) return { status: "sent", id };
    if (queueClass === "agreements") {
      const entry = await context.journal.get<Entry>(id);
      if (!entry || entry.status !== "pending" || !waiting(entry.body)) {
        throw new Error("Refused: this email was turned down or failed, and is not sent again.");
      }
      // Its first submission may have been cut off before the host applied it: the queue decides
      // it again, and finds a person's pending approval if there is one.
      await queue.submitAction(id, describeSend(entry.body));
      return { status: (await wasSent(context, id)) ? "sent" : "pending", id };
    }
    return { status: "pending", id };
  };

  const session = {
    /** Validates the message and queues it for approval. */
    async send(input: EmailSendMessage): Promise<EmailSendReceipt> {
      const { key, rest } = splitIdempotencyKey(input);
      // Who is sending, from how the host opened the queue (ADR 0645).
      const queueClass = await queueClassOf(queue);
      if (key?.startsWith(AGREEMENT_KEY_PREFIX) && queueClass !== "agreements") {
        throw new TypeError(
          `Invalid email: idempotencyKey ${AGREEMENT_KEY_PREFIX}… is the host's own agreements mail's.`,
        );
      }
      const parsed = parseMessage(rest);
      checkSender(context, sender);
      if (parsed.agreement) {
        if (!isAgreementShaped(parsed) || !(await isHostAgreementMail(queue))) {
          throw new TypeError(
            "Invalid email: agreement is attached only by the host, to its copy of a signed agreement.",
          );
        }
      }
      if (parsed.invoice) {
        if (!isInvoiceShaped(parsed) || !(await isHostInvoiceMail(queue))) {
          throw new TypeError(
            "Invalid email: invoice is attached only by the host, to its email of a quote or an invoice.",
          );
        }
      }
      const routine = parsed.agreement || parsed.invoice ? null : await hostRoutineMail(queue);
      const kind: SendKind = parsed.agreement
        ? "sendAgreement"
        : parsed.invoice
          ? "sendInvoice"
          : isSignInCodeMessage(parsed) && (await isHostSignInMail(queue))
            ? "sendSignIn"
            : routine && isRoutineShaped(parsed, routine.siteOrigin, routine.replyTo)
              ? "sendRoutine"
              : isInternal(parsed, context)
                ? "sendInternal"
                : "send";
      // The one-tap stop's headers (ADR 0675) only on the host's own routine mail.
      if (
        parsed.listUnsubscribe !== undefined &&
        !listUnsubscribeOf(
          parsed.listUnsubscribe,
          kind === "sendRoutine" ? (routine?.siteOrigin ?? null) : null,
        )
      ) {
        throw new TypeError(
          "Invalid email: listUnsubscribe is set only by the host's routine mail, to a link on the business's site.",
        );
      }
      const copy = parsed.agreement && key ? copyKeyOf(key) : null;
      if (copy && (await isScrubbed(context, copy))) throw new Error(SCRUBBED_REFUSAL);
      const space = key ? await keySpaceOf(queue, queueClass) : null;
      if (key && space) {
        const known = await recall(context, space, key);
        if (known === "busy") throw new Error("A send with this idempotency key is in progress.");
        if (known !== null) return again(known, queueClass);
      }
      // Consent to be contacted (ADR 0678): a caller's email asks the host first.
      let outgoing = parsed;
      let stopFor: string[] | undefined;
      let dropped = 0;
      if (queueClass === "caller" && kind !== "sendInternal") {
        if (parsed.purpose !== undefined && (parsed.cc || parsed.bcc)) {
          throw new TypeError(
            "Invalid email: an email with a purpose goes to each recipient on their own: put every recipient in to, with no cc or bcc.",
          );
        }
        const answer = await askContact(queue, {
          to: recipientsOf(parsed),
          purpose: parsed.purpose,
        });
        if (answer) {
          const allowed = new Set(answer.allowed.map((a) => a.to.toLowerCase()));
          const keep = (list: string[] | undefined) =>
            list?.filter((a) => allowed.has(a.toLowerCase()));
          const to = keep(parsed.to) ?? [];
          if (!to.length) throw new Error(RECIPIENT_STOPPED);
          const cc = keep(parsed.cc);
          const bcc = keep(parsed.bcc);
          const { cc: _cc, bcc: _bcc, ...others } = parsed;
          outgoing = {
            ...others,
            to,
            ...(cc?.length ? { cc } : {}),
            ...(bcc?.length ? { bcc } : {}),
          };
          dropped = answer.dropped;
          const stoppable = answer.allowed.filter((a) => a.stop).map((a) => a.to.toLowerCase());
          if (stoppable.length) stopFor = stoppable;
        }
      }
      const independent = INDEPENDENT_CLASSES.has(queueClass);
      if (
        (await pendingIn(context, queueClass)) >=
        (independent ? MAX_PENDING_HOST_SENDS : MAX_PENDING_SENDS)
      ) {
        throw new Error(TOO_MANY_PENDING);
      }
      if (key && space) await remember(context, space, key, "busy");
      const email: StoredEmail = {
        kind,
        from: sender,
        message: outgoing,
        queue: queueClass,
        ...(copy ? { copy } : {}),
        ...(stopFor ? { stopFor } : {}),
        ...(dropped ? { dropped } : {}),
      };
      let id: number;
      try {
        id = await context.journal.add(email);
        try {
          await queue.submitAction(id, describeSend(email));
        } catch (error) {
          // Refused by the host: never queued, and nothing to apply.
          await context.journal.set(id, "rejected", settled(email));
          throw error;
        }
      } catch (error) {
        if (key && space) await remember(context, space, key, null);
        throw error;
      }
      if (key && space) {
        await remember(context, space, key, id);
        await sweepKeys(context);
      }
      // An auto-approved send may already have been applied while the submission was in flight.
      return {
        status: (await wasSent(context, id)) ? "sent" : "pending",
        id,
        ...(dropped ? { dropped } : {}),
      };
    },

    /**
     * Lists recent sends, pending ones included, after recording the read. The host's own
     * agreements, sign-in and orders mail is listed only to that same queue (ADR 0645).
     */
    async listSent(): Promise<EmailSendRecord[]> {
      const rows = await listSent(context, await queueClassOf(queue));
      await queue.authorizeObservation({
        title: "List sent email",
        description: `Listed ${rows.length} recent ${rows.length === 1 ? "email" : "emails"} from the sender address.`,
        fields: [{ label: "Sender", kind: "inline", value: sender }],
      } as never);
      return rows;
    },

    /**
     * The host's own agreements mail only (ADR 0646): scrubs what this sender holds of one copy of
     * a signed agreement whose acceptance was erased. Not in the agent-facing types.
     */
    async scrubAgreementCopy(input: { key?: unknown }) {
      if ((await queueClassOf(queue)) !== "agreements") {
        throw new Error("Refused: only the host's own agreements mail scrubs a copy.");
      }
      const key = input && typeof input === "object" ? input.key : undefined;
      if (typeof key !== "string" || !COPY_KEY.test(key)) {
        throw new TypeError("Invalid scrub: key must be agreement-copy:<acceptance id>.");
      }
      if (!(await isScrubbed(context, key))) {
        await context.state.put(SCRUBBED_PREFIX + key, Date.now());
      }
      const ids = new Set<number>();
      // Sends made under the copy's key or a retry's (`<key>:<n>`).
      const slot = `${IDEMPOTENCY_PREFIX}agreements:${key}`;
      for (const [name, row] of await context.state.list<Stamped<number | "busy">>(slot)) {
        const tail = name.slice(slot.length);
        if ((tail === "" || /^:\d+$/.test(tail)) && typeof row?.value === "number") {
          ids.add(row.value);
        }
      }
      // And any the journal holds for it, remembered under a key or not yet.
      for (const { action, body } of await context.journal.list<Entry>()) {
        if (body?.copy === key) ids.add(action);
      }
      let dropped = 0;
      let redacted = 0;
      for (const id of ids) {
        const entry = await context.journal.get<Entry>(id);
        if (entry && waiting(entry.body)) {
          await context.journal.set(id, "rejected", settled(entry.body));
          dropped += 1;
        }
        const line = await context.state.get<HistoryEntry>(historyKey(id));
        if (line && (line.to.length || line.subject !== SCRUBBED_SUBJECT)) {
          await context.state.put(historyKey(id), { ...line, to: [], subject: SCRUBBED_SUBJECT });
          redacted += 1;
        }
      }
      return { done: true as const, found: ids.size > 0, dropped, redacted };
    },

    /** The sender address; resource configuration, not provider data, so no observation. */
    async getSender(): Promise<string> {
      return sender;
    },
  };
  return session as unknown as Session;
}

// =======================================================================================
// The gatekeeper.

export const emailSendGatekeeper: Gatekeeper = {
  vendor: "email-send",

  describe() {
    return { displayName: "Email sending", autoProvisionsAccount: true };
  },

  types() {
    return TYPES_CODE;
  },

  async provision() {
    // Nothing to make: SES is called with the box's role; a sender is bound as a resource.
  },

  async describeAccount() {
    return { label: "Email sending" };
  },

  async revoke() {},

  async supportedResources() {
    return [
      {
        urlPattern: SENDER_URL_PATTERN,
        title: "Sender address",
        description:
          "Send email from one address through Amazon SES. Every email waits for approval, " +
          "except email to colleagues when your workspace auto-approves it.",
        grantable: true,
      },
    ];
  },

  /** A sender on an allowed domain: the client's own verified ones on a host of many. */
  async bind(account, url) {
    const sender = senderFromUrl(url);
    checkSender(account, sender);
    return {
      url: senderUrl(sender),
      pattern: SENDER_URL_PATTERN,
      title: `Email from ${sender}`,
      tsType: "EmailSendSession",
      bindingName: "EMAIL_SEND",
    };
  },

  configureReads: ["allowedDomains"],

  /** The sender configurator: the domains a sender may use here. */
  async configure(account, pattern, method) {
    if (pattern !== SENDER_URL_PATTERN) {
      throw new Error(`Unsupported resource configurator type: ${String(pattern).slice(0, 200)}`);
    }
    if (method === "allowedDomains") {
      return clientDomains(account) ?? parseDomainList(account.vars.ALLOWED_SENDER_DOMAINS);
    }
    throw new Error("Not a configurator method");
  },

  session: emailSession,

  /**
   * Sends an approved email, exactly once; a stoppable one with the stop links the host made for
   * it just now (`links`, never stored). A failure is thrown with what came of it in front of its
   * message (`[apply-outcome:<outcome>] `).
   */
  async apply(context, action, options) {
    const entry = await context.journal.get<Entry>(action);
    if (!entry) throw tagged(new Error(`Unknown pending action: ${action}`));
    if (entry.status === "applied") return;
    const body = entry.body;
    if (!waiting(body)) {
      const failed = body.failed;
      throw tagged(
        failed?.outcome === "unknown"
          ? new EmailOutcomeUnknownError(failed.message)
          : new EmailRefusedError(failed?.message ?? `Action ${action} is no longer pending.`),
      );
    }
    if (entry.status === "rejected") {
      throw tagged(new EmailRefusedError(`Action ${action} is no longer pending.`));
    }
    if (body.claimed) {
      await context.journal.set(action, "rejected", {
        ...settled(body),
        failed: { outcome: "unknown", message: UNKNOWN_OUTCOME },
      } satisfies SettledEmail);
      throw tagged(new EmailOutcomeUnknownError(UNKNOWN_OUTCOME));
    }
    // A crash between handing the email to SES and recording it must not send it twice.
    await context.journal.set(action, "pending", { ...body, claimed: true });
    try {
      await deliver(context, action, body, options.links);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (error instanceof EmailRefusedError || error instanceof EmailOutcomeUnknownError) {
        await context.journal.set(action, "rejected", {
          ...settled(body),
          failed: {
            outcome: error instanceof EmailRefusedError ? "refused" : "unknown",
            message,
          },
        } satisfies SettledEmail);
      } else {
        await context.journal.set(action, "pending", { ...body, claimed: false });
      }
      throw tagged(error);
    }
    await context.journal.set(action, "applied", settled(body));
  },

  /** Drops a rejected email; it is never sent, and its history line says so. */
  async reject(context, action) {
    const entry = await context.journal.get<Entry>(action);
    if (!entry) return undefined;
    if (entry.status === "applied") throw new Error(`Action ${action} is no longer pending.`);
    if (entry.status === "pending" && waiting(entry.body)) {
      await record(context, action, entry.body, { status: "rejected" });
      await context.journal.set(action, "rejected", settled(entry.body));
    }
    return undefined;
  },
};
