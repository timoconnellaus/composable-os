// The fake gatekeeper in the connections process (stage 73 step 2): a fake OAuth provider, a
// mailbox, a calendar and an outbox, on our own interface, so the connect flow, sync and outbound
// approvals run end to end in tests and local development without real accounts. Offered only
// while INTEGRATIONS_FAKE_PROVIDER is "true", never on a host of many clients.
//
// The provider's own data (each mailbox's messages, events, change feed and what it "sent") is the
// provider's, not the host's: it lives in this process's memory, keyed by address, as an outside
// provider keeps it, and is gone when the process restarts. Tests and the dev pages seed it
// (`fakeProviderStub`). What the host keeps of a connection (the account's address, the journal,
// idempotency slots) is rows in the client's schema, through the context.
//
// Not a template for production gatekeepers: no PKCE, no credentials.
import {
  AGREEMENT_FILENAME,
  agreementSummary,
  type EmailAgreement,
  isAgreementShaped,
  isHostAgreementMail,
} from "../../../../../packages/gatekeeper-email-send/src/agreement.ts";
import {
  askContact,
  parseStopLinks,
  textWithStop,
} from "../../../../../packages/gatekeeper-email-send/src/consent.ts";
import {
  type EmailInvoice,
  INVOICE_FILENAMES,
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
  unsubscribeHeaders,
} from "../../../../../packages/gatekeeper-email-send/src/routine.ts";
import {
  isHostSignInMail,
  isSignInCodeMessage,
} from "../../../../../packages/gatekeeper-email-send/src/sign-in.ts";
import { connectHandoffPageHtml, escapeHtml } from "../../integrations/pages.ts";
import {
  type AccountContext,
  type ApprovalQueue,
  type Gatekeeper,
  htmlAnswer,
  type InboundResponse,
  jsonAnswer,
  type SessionContext,
  type SupportedResource,
} from "../gatekeeper.ts";

// --- The provider's data ----------------------------------------------------------------------

export interface FakeAddress {
  email: string;
  name?: string;
}

export interface FakeMessage {
  id: string;
  messageId: string;
  inReplyTo?: string;
  references?: string[];
  from: FakeAddress;
  to: FakeAddress[];
  cc?: FakeAddress[];
  subject: string;
  text: string;
  sentAt: string;
  headers?: Record<string, string>;
  restricted?: boolean;
}

export interface FakeEvent {
  id: string;
  uid: string;
  title: string;
  description?: string;
  startsAt: string;
  endsAt?: string;
  location?: string;
  organizer?: FakeAddress;
  attendees: FakeAddress[];
  cancelled?: boolean;
  restricted?: boolean;
}

export interface FakeSent {
  action: number;
  to: string[];
  subject: string;
  text: string;
  attachments?: string[];
  headers?: Record<string, string>;
}

interface Change {
  seq: number;
  kind: "mail" | "calendar";
  id: string;
  op: "upsert" | "delete";
}

/** One fake mailbox, as the provider keeps it. */
export class FakeMailbox {
  readonly messagesById = new Map<string, FakeMessage>();
  readonly eventsById = new Map<string, FakeEvent>();
  readonly changes: Change[] = [];
  readonly sentList: FakeSent[] = [];
  /** Hooks watching it: called when it changes, as a provider's push. */
  readonly watchers = new Map<string, () => Promise<void>>();

  async #change(kind: Change["kind"], id: string, op: Change["op"]): Promise<void> {
    this.changes.push({ seq: this.changes.length + 1, kind, id, op });
    for (const notify of this.watchers.values()) {
      try {
        await notify();
      } catch (error) {
        console.warn("fake provider: a hook failed", error);
      }
    }
  }

  async putMessage(message: FakeMessage): Promise<void> {
    this.messagesById.set(message.id, message);
    await this.#change("mail", message.id, "upsert");
  }

  /** Removes a message without recording a change, as a provider without a delete feed would. */
  async dropMessage(id: string): Promise<void> {
    this.messagesById.delete(id);
  }

  async deleteMessage(id: string): Promise<void> {
    this.messagesById.delete(id);
    await this.#change("mail", id, "delete");
  }

  async putEvent(event: FakeEvent): Promise<void> {
    this.eventsById.set(event.id, event);
    await this.#change("calendar", event.id, "upsert");
  }

  async deleteEvent(id: string): Promise<void> {
    this.eventsById.delete(id);
    await this.#change("calendar", id, "delete");
  }

  async messages(): Promise<FakeMessage[]> {
    return [...this.messagesById.values()];
  }

  async sent(): Promise<FakeSent[]> {
    return [...this.sentList];
  }

  async hookCount(): Promise<number> {
    return this.watchers.size;
  }

  listChanges(kind: Change["kind"], cursor: string | null, limit: number) {
    const after = cursor ? Number(cursor) : 0;
    const items: { id: string; op: "upsert" | "delete" }[] = [];
    let last = after;
    for (const change of this.changes.slice(after)) {
      last = change.seq;
      if (change.kind === kind) items.push({ id: change.id, op: change.op });
      if (items.length >= limit) break;
    }
    return { items, next: last > after ? String(last) : cursor };
  }

  messageIdsBetween(from: string, to: string): string[] {
    return [...this.messagesById.values()]
      .filter((m) => m.sentAt >= from && m.sentAt < to)
      .map((m) => m.id);
  }
}

const mailboxes = new Map<string, FakeMailbox>();

/** The fake provider's mailbox at `address` (tests and the dev pages seed it). */
export function fakeProviderStub(_env: unknown, address: string): FakeMailbox {
  const key = address.toLowerCase();
  let mailbox = mailboxes.get(key);
  if (!mailbox) {
    mailbox = new FakeMailbox();
    mailboxes.set(key, mailbox);
  }
  return mailbox;
}

// --- The gatekeeper ---------------------------------------------------------------------------

type FakeKind = "mailbox" | "calendar" | "outbox";

const RESOURCES: SupportedResource[] = [
  {
    urlPattern: "fake://mailbox/:address",
    title: "Mailbox",
    description: "Mail in the fake mailbox",
    grantable: true,
  },
  {
    urlPattern: "fake://calendar/:address",
    title: "Calendar",
    description: "Events in the fake calendar",
    grantable: true,
  },
  {
    urlPattern: "fake://outbox/:address",
    title: "Outbox",
    description: "Send mail from the fake mailbox (outbound actions)",
    grantable: true,
  },
];

const TYPES = `/** A fake mailbox (development and tests). */
export interface FakeMailSession {
  listChanges(cursor: string | null, limit?: number): Promise<{ items: { id: string; op: "upsert" | "delete" }[]; next: string | null }>;
  getMessage(id: string): Promise<FakeMessage>;
  searchMessages(query: string): Promise<FakeMessage[]>;
}
export interface FakeCalendarSession {
  listChanges(cursor: string | null, limit?: number): Promise<{ items: { id: string; op: "upsert" | "delete" }[]; next: string | null }>;
  getEvent(id: string): Promise<FakeEvent>;
}
/** Sending is an outbound action: it waits for approval. */
export interface FakeOutboxSession {
  /** \`purpose\` ("follow_up" or "news_and_offers") is required to email a person the CRM knows, unless a person sends it; \`dropped\` counts recipients who cannot be contacted this way. */
  send(message: { to: string[]; subject: string; text: string; internal?: boolean; relatedRecords?: string[]; purpose?: "follow_up" | "news_and_offers" }): Promise<{ id: number; status: "pending" | "sent"; dropped?: number }>;
  listSent(): Promise<{ id: number; to: string[]; subject: string; status: "pending" | "sent" | "rejected" }[]>;
}
export type FakeMessage = { id: string; messageId: string; from: { email: string; name?: string }; to: { email: string; name?: string }[]; subject: string; text: string; sentAt: string };
export type FakeEvent = { id: string; uid: string; title: string; startsAt: string; endsAt?: string; attendees: { email: string; name?: string }[] };
`;

function parseResource(url: string): { kind: FakeKind; address: string } {
  const match = /^fake:\/\/(mailbox|calendar|outbox)\/([^/?#]+)$/.exec(url);
  if (!match?.[1] || !match[2]) throw new Error(`Not a fake resource URL: ${url}`);
  const address = decodeURIComponent(match[2]).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+$/.test(address)) throw new Error("Not an address");
  return { kind: match[1] as FakeKind, address };
}

/** The account record the fake keeps per connection. */
interface FakeAccount {
  address: string;
}

/** One journalled send. */
interface SendEntry {
  to: string[];
  subject: string;
  text: string;
  independent?: boolean;
  attachments?: string[];
  queue?: QueueClass;
  headers?: Record<string, string>;
  stopFor?: string[];
}

async function addressOf(account: AccountContext): Promise<string | null> {
  return (await account.account.get<FakeAccount>("account"))?.address ?? null;
}

function connectPage(suggested: string): InboundResponse {
  return htmlAnswer(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Fake provider</title>
<style>body{font-family:system-ui;max-width:28rem;margin:3rem auto;padding:0 1rem}input,button{font:inherit;padding:.5rem;width:100%;box-sizing:border-box;margin:.25rem 0}</style></head>
<body><h1>Fake provider</h1><p>The CRM wants access to your fake mailbox and calendar.</p>
<form method="post"><label for="address">Mailbox address</label>
<input id="address" name="address" type="email" required value="${escapeHtml(suggested)}">
<button type="submit">Allow</button></form></body></html>`);
}

const expired = () =>
  htmlAnswer("<h1>This link has expired</h1><p>Start the connection again.</p>", 410);

export const fakeGatekeeper: Gatekeeper = {
  vendor: "fake",
  describe: () => ({ displayName: "Fake provider", autoProvisionsAccount: false }),
  types: () => TYPES,

  async beginConnect(account, flow) {
    return {
      url: `/gatekeeper/fake/connect/${encodeURIComponent(account.connectionId)}/${flow.token}`,
    };
  },

  async describeAccount(account) {
    return { label: await addressOf(account) };
  },

  async revoke(account) {
    await account.account.delete("account");
  },

  async supportedResources() {
    return RESOURCES;
  },

  async bind(account, url) {
    const address = await addressOf(account);
    if (!address) throw new Error("This fake account is not connected");
    const parsed = parseResource(url);
    if (parsed.address !== address) throw new Error(`This account can only reach ${address}`);
    const names = { mailbox: "MAILBOX", calendar: "CALENDAR", outbox: "OUTBOX" } as const;
    const types = {
      mailbox: "FakeMailSession",
      calendar: "FakeCalendarSession",
      outbox: "FakeOutboxSession",
    } as const;
    return {
      url: `fake://${parsed.kind}/${address}`,
      pattern: `fake://${parsed.kind}/:address`,
      title: `${parsed.kind[0]?.toUpperCase()}${parsed.kind.slice(1)} ${address}`,
      tsType: types[parsed.kind],
      bindingName: names[parsed.kind],
    };
  },

  configureReads: ["address"],

  async configure(account, _pattern, method) {
    if (method === "address") return addressOf(account);
    throw new Error("Not a configurator method");
  },

  session(context) {
    const { kind, address } = parseResource(context.resource.url);
    const provider = fakeProviderStub(null, address);
    const queue = context.queue;
    const onlyFor = (want: FakeKind) => {
      if (kind !== want) throw new Error(`This session is a ${kind}`);
    };
    return {
      async listChanges(cursor: string | null, limit = 50) {
        if (kind === "outbox") throw new Error("An outbox has no changes");
        await queue.authorizeObservation({
          title: "List changes",
          description: `Changes in ${address}`,
        } as never);
        return provider.listChanges(
          kind === "mailbox" ? "mail" : "calendar",
          cursor,
          Math.min(Math.max(1, Number(limit) || 50), 200),
        );
      },
      async getMessage(id: string) {
        onlyFor("mailbox");
        const message = provider.messagesById.get(String(id));
        if (!message) throw new Error(`No message ${id}`);
        await queue.authorizeObservation({
          title: `Read "${message.subject}"`,
          description: `From ${message.from.email}`,
          ...(message.restricted ? { containsRestrictedData: true } : {}),
        } as never);
        return message;
      },
      async searchMessages(query: string) {
        onlyFor("mailbox");
        const q = String(query).toLowerCase();
        const hits = [...provider.messagesById.values()].filter(
          (m) =>
            !m.restricted &&
            (m.subject.toLowerCase().includes(q) ||
              m.from.email.includes(q) ||
              m.text.toLowerCase().includes(q)),
        );
        await queue.authorizeObservation({
          title: `Search "${query}"`,
          description: `${hits.length} messages`,
        } as never);
        return hits.slice(0, 20);
      },
      async listIdsBetween(from: string, to: string) {
        onlyFor("mailbox");
        await queue.authorizeObservation({
          title: "List message ids",
          description: `${from} to ${to}`,
        } as never);
        return provider.messageIdsBetween(String(from), String(to));
      },
      async getEvent(id: string) {
        onlyFor("calendar");
        const event = provider.eventsById.get(String(id));
        if (!event) throw new Error(`No event ${id}`);
        await queue.authorizeObservation({
          title: `Read event "${event.title}"`,
          description: event.startsAt,
          ...(event.restricted ? { containsRestrictedData: true } : {}),
        } as never);
        return event;
      },
      async subscribeChanges(hook: unknown) {
        if (kind === "outbox") throw new Error("An outbox has no hooks");
        await queue.bindHook({ address } as never, hook as never, {
          title: `Watch ${address}`,
          description: "Called when the mailbox or calendar changes",
        });
      },
      send: (message: Parameters<typeof send>[2]) => send(context, address, message),
      listSent: () => listSent(context),
      scrubAgreementCopy: (input: { key?: unknown }) => scrubAgreementCopy(context, input),
    } as never;
  },

  async apply(context, action, options) {
    const { address } = parseResource(context.resource.url);
    const provider = fakeProviderStub(null, address);
    const entry = await context.journal.get<SendEntry>(action);
    if (!entry) throw new Error(`No action ${action}`);
    if (entry.status === "applied") return;
    if (entry.status === "rejected") throw new Error(`Action ${action} was rejected`);
    const body = entry.body;
    // In order: an earlier action still pending refuses this one. The host's own mail is
    // independent of what waits, and holds back nothing.
    if (!body.independent) {
      const earlier = (await context.journal.list<SendEntry>()).find(
        (a) => a.action < action && a.status === "pending" && !a.body.independent,
      );
      if (earlier) throw new Error(`Action ${earlier.action} must be decided first`);
    }
    if (body.stopFor?.length) {
      const links = parseStopLinks(options.links, body.stopFor);
      for (const to of body.to) {
        const stop = links[to.toLowerCase()];
        provider.sentList.push({
          action,
          to: [to],
          subject: body.subject,
          text: stop ? textWithStop(body.text, stop) : body.text,
        });
      }
    } else {
      provider.sentList.push({
        action,
        to: body.to,
        subject: body.subject,
        text: body.text,
        ...(body.attachments ? { attachments: body.attachments } : {}),
        ...(body.headers ? { headers: body.headers } : {}),
      });
    }
    await context.journal.set(action, "applied");
  },

  async reject(context, action) {
    const entry = await context.journal.get(action);
    if (entry?.status === "pending") await context.journal.set(action, "rejected");
    return undefined;
  },

  async enableHook(context, hook) {
    const { address } = parseResource(context.resource.url);
    fakeProviderStub(null, address).watchers.set(hook.id, () => context.fireHook(hook.id));
  },

  async disableHook(context, hook) {
    const { address } = parseResource(context.resource.url);
    fakeProviderStub(null, address).watchers.delete(hook.id);
  },

  async inbound(context, request) {
    const url = new URL(request.url);
    // Development and e2e only (the fake is offered only then): put mail and events into a fake
    // mailbox, as the provider receiving them would, and read what it "sent".
    const seed = /^\/gatekeeper\/fake\/seed\/([^/]+)$/.exec(url.pathname);
    if (seed?.[1] && request.method === "POST") {
      const body = JSON.parse(new TextDecoder().decode(request.body) || "{}") as {
        messages?: FakeMessage[];
        events?: FakeEvent[];
      };
      const mailbox = fakeProviderStub(null, decodeURIComponent(seed[1]));
      for (const m of body.messages ?? []) await mailbox.putMessage(m);
      for (const e of body.events ?? []) await mailbox.putEvent(e);
      return jsonAnswer({ ok: true });
    }
    const sent = /^\/gatekeeper\/fake\/sent\/([^/]+)$/.exec(url.pathname);
    if (sent?.[1] && request.method === "GET") {
      return jsonAnswer(await fakeProviderStub(null, decodeURIComponent(sent[1])).sent());
    }
    const match = /^\/gatekeeper\/fake\/connect\/([A-Za-z0-9_%-]+)\/([A-Za-z0-9_-]+)$/.exec(
      url.pathname,
    );
    if (!match?.[1] || !match[2]) return { status: 404, headers: {}, body: "Not found" };
    const connectionId = decodeURIComponent(match[1]);
    const flow = match[2];
    if (!(await context.flowOpen(connectionId, flow))) return expired();
    if (request.method === "GET") {
      return connectPage(url.searchParams.get("address") ?? "you@fake.test");
    }
    if (request.method !== "POST") return { status: 405, headers: {}, body: "Method not allowed" };
    const form = new URLSearchParams(new TextDecoder().decode(request.body));
    const address = String(form.get("address") ?? "")
      .trim()
      .toLowerCase();
    if (!/^[^\s@]+@[^\s@]+$/.test(address)) return htmlAnswer("<h1>Not an address</h1>", 400);
    let handoff: { targetOrigin: string; ticket: string };
    try {
      handoff = await context.stage(connectionId, flow, async (account) => {
        await account.account.put("account", { address } satisfies FakeAccount);
      });
    } catch {
      return expired();
    }
    return htmlAnswer(connectHandoffPageHtml(handoff));
  },
};

// --- The outbox -------------------------------------------------------------------------------

async function send(
  context: SessionContext,
  address: string,
  message: {
    to: string[];
    subject: string;
    text: string;
    internal?: boolean;
    relatedRecords?: string[];
    idempotencyKey?: string;
    agreement?: unknown;
    invoice?: unknown;
    listUnsubscribe?: unknown;
    replyTo?: unknown;
    purpose?: unknown;
  },
): Promise<{ id: number; status: "pending" | "sent"; dropped?: number }> {
  if (parseResource(context.resource.url).kind !== "outbox") {
    throw new Error(`This session is a ${parseResource(context.resource.url).kind}`);
  }
  const queue: ApprovalQueue = context.queue;
  let to = Array.isArray(message?.to) ? message.to.map(String).slice(0, 50) : [];
  const subject = String(message?.subject ?? "").slice(0, 500);
  const text = String(message?.text ?? "").slice(0, 20_000);
  if (!to.length || !subject) throw new Error("send needs `to` and a `subject`");
  // Internal only when every recipient is at the outbox's own domain, as email-send checks.
  const ownDomain = address.slice(address.lastIndexOf("@") + 1);
  const internal =
    message.internal === true &&
    to.every((a) => a.slice(a.lastIndexOf("@") + 1).toLowerCase() === ownDomain);
  // A retried send with the same key answers the first one's receipt (ADR 0574), per key space.
  const queueClass = await queueClassOf(queue);
  const key = typeof message.idempotencyKey === "string" ? message.idempotencyKey : null;
  if (key?.startsWith(AGREEMENT_KEY_PREFIX) && queueClass !== "agreements") {
    throw new Error(
      `Invalid email: idempotencyKey ${AGREEMENT_KEY_PREFIX}… is the host's own agreements mail's.`,
    );
  }
  if (key?.startsWith(AGREEMENT_KEY_PREFIX)) {
    const copy = key.split(":").slice(0, 2).join(":");
    if ((await context.state.get(`scrubbed:${copy}`)) !== null) {
      throw new Error("Refused: this copy's agreement was erased, and it is not sent.");
    }
  }
  const slot = key ? `idemc:${await keySpaceOf(queue, queueClass)}:${key}` : null;
  if (slot) {
    const known = await context.state.get<number>(slot);
    if (known !== null) {
      const entry = await context.journal.get(known);
      return { id: known, status: entry?.status === "applied" ? "sent" : "pending" };
    }
  }
  const agreement =
    message.agreement !== undefined && message.agreement !== null
      ? (message.agreement as EmailAgreement)
      : null;
  if (agreement) {
    if (
      internal ||
      !isAgreementShaped({ to, text }) ||
      typeof agreement.title !== "string" ||
      !(await isHostAgreementMail(queue))
    ) {
      throw new Error(
        "Invalid email: agreement is attached only by the host, to its copy of a signed agreement.",
      );
    }
  }
  // A quote or an invoice (ADR 1630): the host's invoices mail alone attaches one.
  const invoice =
    message.invoice !== undefined && message.invoice !== null
      ? (message.invoice as EmailInvoice)
      : null;
  if (invoice) {
    if (
      internal ||
      agreement ||
      !isInvoiceShaped({ to, text }) ||
      !(invoice.kind in INVOICE_FILENAMES) ||
      typeof invoice.summary !== "string" ||
      !(await isHostInvoiceMail(queue))
    ) {
      throw new Error(
        "Invalid email: invoice is attached only by the host, to its email of a quote or an invoice.",
      );
    }
  }
  const signIn =
    !agreement &&
    !invoice &&
    message.internal === undefined &&
    isSignInCodeMessage({
      to,
      subject,
      text,
      ...(Array.isArray(message.relatedRecords) && message.relatedRecords.length
        ? { relatedRecords: message.relatedRecords.map(String) }
        : {}),
    }) &&
    (await isHostSignInMail(queue));
  const routineMail = signIn || agreement || invoice ? null : await hostRoutineMail(queue);
  const routine =
    routineMail !== null &&
    message.internal === undefined &&
    isRoutineShaped(
      {
        to,
        subject,
        text,
        ...(typeof message.replyTo === "string" ? { replyTo: message.replyTo } : {}),
      },
      routineMail.siteOrigin,
      routineMail.replyTo,
    );
  let headers: Record<string, string> | undefined;
  if (message.listUnsubscribe !== undefined) {
    const link = listUnsubscribeOf(
      message.listUnsubscribe,
      routine ? (routineMail?.siteOrigin ?? null) : null,
    );
    if (!link) {
      throw new Error(
        "Invalid email: listUnsubscribe is set only by the host's routine mail, to a link on the business's site.",
      );
    }
    headers = unsubscribeHeaders(link);
  }
  // Consent to be contacted (ADR 0678), asked exactly as email-send asks it.
  let stopFor: string[] | undefined;
  let dropped = 0;
  if (queueClass === "caller" && !internal) {
    if (
      message.purpose !== undefined &&
      message.purpose !== "follow_up" &&
      message.purpose !== "news_and_offers"
    ) {
      throw new Error('Invalid email: purpose is "follow_up" or "news_and_offers".');
    }
    const answer = await askContact(queue, {
      to,
      purpose: typeof message.purpose === "string" ? message.purpose : undefined,
    });
    if (answer) {
      const allowed = new Set(answer.allowed.map((a) => a.to.toLowerCase()));
      to = to.filter((a) => allowed.has(a.toLowerCase()));
      if (!to.length) {
        throw new Error(
          "Refused: recipient_stopped. The recipient cannot be contacted this way; nothing was sent or queued.",
        );
      }
      dropped = answer.dropped;
      const links = answer.allowed.filter((a) => a.stop);
      if (links.length) stopFor = links.map((a) => a.to.toLowerCase());
    }
  }
  const id = await context.journal.add({
    to,
    subject,
    text,
    ...(signIn || routine || agreement || queueClass === "gift-cards" ? { independent: true } : {}),
    ...(agreement ? { attachments: [AGREEMENT_FILENAME] } : {}),
    ...(invoice ? { attachments: [INVOICE_FILENAMES[invoice.kind]] } : {}),
    ...(queueClass !== "caller" ? { queue: queueClass } : {}),
    ...(headers ? { headers } : {}),
    ...(stopFor ? { stopFor } : {}),
  } satisfies SendEntry);
  if (slot) await context.state.put(slot, id);
  const related = Array.isArray(message.relatedRecords) ? message.relatedRecords.map(String) : [];
  try {
    await queue.submitAction(id, {
      title: `Send email: ${subject}`,
      description: `To ${to.join(", ")}\n\n${text}`,
      fields: [
        { label: "From", value: address },
        { label: "To", value: to.join(", ") },
        { label: "Subject", value: subject },
        { label: "Body", value: text, syntax: "markdown" },
        ...(related.length ? [{ label: "Related records", value: related.join(", ") }] : []),
        ...(agreement ? [{ label: "Attachment", value: agreementSummary(agreement) }] : []),
        ...(invoice ? [{ label: "Attachment", value: invoiceSummary(invoice) }] : []),
        ...(typeof message.purpose === "string"
          ? [{ label: "Purpose", value: message.purpose }]
          : []),
        ...(stopFor
          ? [{ label: "Stop link", value: "Each recipient's own copy ends with their stop link" }]
          : []),
        ...(dropped
          ? [{ label: "Not sent to", value: `${dropped} cannot be contacted this way` }]
          : []),
      ],
      descriptionIsComplete: true,
      implementsRevert: false,
      autoApprovable: internal || signIn,
      actionKind: agreement
        ? { tag: "fake.agreement", label: "Send copies of signed agreements" }
        : invoice
          ? { tag: "fake.invoice", label: "Send quotes and invoices" }
          : signIn
            ? { tag: "fake.signin", label: "Send sign-in codes" }
            : routine
              ? { tag: "fake.routine", label: "Send routine email" }
              : internal
                ? { tag: "fake.internal", label: "Send internal mail" }
                : { tag: "fake.send", label: "Send mail" },
    } as never);
  } catch (error) {
    // Refused by the host (consent, ADR 0678): never queued, and its key forgotten.
    const entry = await context.journal.get(id);
    if (entry?.status === "pending") await context.journal.set(id, "rejected");
    if (slot) await context.state.delete(slot);
    throw error;
  }
  const entry = await context.journal.get(id);
  return {
    id,
    status: entry?.status === "applied" ? "sent" : "pending",
    ...(dropped ? { dropped } : {}),
  };
}

async function listSent(context: SessionContext) {
  if (parseResource(context.resource.url).kind !== "outbox") {
    throw new Error(`This session is a ${parseResource(context.resource.url).kind}`);
  }
  await context.queue.authorizeObservation({ title: "List sent mail", description: "" } as never);
  const viewer = await queueClassOf(context.queue);
  return (await context.journal.list<SendEntry>())
    .filter(
      (a) => !a.body.queue || !HOST_PRIVATE_CLASSES.has(a.body.queue) || a.body.queue === viewer,
    )
    .map((a) => ({
      id: a.action,
      to: a.body.to,
      subject: a.body.subject,
      status: a.status === "applied" ? "sent" : a.status,
    }));
}

/** The host's agreements mail only (ADR 0646): a copy's sends are dropped and redacted. */
async function scrubAgreementCopy(
  context: SessionContext,
  input: { key?: unknown },
): Promise<{ done: true; found: boolean; dropped: number; redacted: number }> {
  if (parseResource(context.resource.url).kind !== "outbox") {
    throw new Error(`This session is a ${parseResource(context.resource.url).kind}`);
  }
  if ((await queueClassOf(context.queue)) !== "agreements") {
    throw new Error("Refused: only the host's own agreements mail scrubs a copy.");
  }
  const key = input?.key;
  if (typeof key !== "string" || !/^agreement-copy:[A-Za-z0-9_]{1,80}$/.test(key)) {
    throw new TypeError("Invalid scrub: key must be agreement-copy:<acceptance id>.");
  }
  await context.state.put(`scrubbed:${key}`, Date.now());
  let dropped = 0;
  let redacted = 0;
  const slot = `idemc:agreements:${key}`;
  for (const [name, id] of await context.state.list<number>(slot)) {
    const rest = name.slice(slot.length);
    if (rest !== "" && !/^:\d+$/.test(rest)) continue;
    const entry = await context.journal.get<SendEntry>(id);
    if (!entry) continue;
    if (entry.status === "pending") dropped += 1;
    await context.journal.set(id, entry.status === "pending" ? "rejected" : entry.status, {
      ...entry.body,
      to: [],
      subject: "[erased]",
      text: "",
    });
    redacted += 1;
  }
  return { done: true, found: redacted > 0, dropped, redacted };
}
