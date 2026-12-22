// Inbound mail as a module of the connections process (stage 73 step 6; ADR 1310 decision 22).
// Amazon SES in Sydney receives mail for the deployment's domain: a receipt rule stores each
// message's raw MIME in the deployment's bucket (under `inbound-mail/`) and notifies an SNS topic,
// whose HTTPS subscription posts to `/gatekeeper/email/in/ses`. This module checks the SNS
// signature (the certificate only from SNS's own host) and the topic, confirms the subscription
// once, and stores one event per bound mailbox the message was addressed to, with its delivery
// job; the worker then reads the message from the bucket, hands it to the host's existing ingest
// (`sync.ingest`, as a synced mailbox's mail) and keeps its body in the client's part of the
// bucket (`email-bodies/`), as sync does (deliver.ts).
//
// A mailbox is a local part at the domain the deployment receives for (`EMAIL_RECEIVE_DOMAIN`),
// bound as `<base>/mailbox/<name>` (packages/gatekeeper-email, mailbox.ts). Receiving is offered on
// a host of one business only: on a host of many, one local part would be every client's.
import { createPublicKey, createVerify } from "node:crypto";
import { clientOf } from "@composable-os/db/client-environment";
import {
  localPartOf,
  mailboxFromUrl,
  mailboxPattern,
  mailboxUrl,
  validateEmailName,
} from "../../../../../packages/gatekeeper-email/src/mailbox.ts";
import TYPES_CODE from "../../../../../packages/gatekeeper-email/src/types.txt";
import type {
  AccountContext,
  Gatekeeper,
  InboundContext,
  InboundResponse,
  Session,
} from "../gatekeeper.ts";

/** Where the receipt rule stores raw messages in the deployment's bucket. */
export const INBOUND_MAIL_PREFIX = "inbound-mail/";

/** What a received message's event carries; the message itself stays in the bucket. */
export interface ReceivedMailEvent {
  /** SES's id for the message (its object's name). */
  sesMessageId: string;
  mailbox: string;
  /** The raw message in the deployment's bucket. */
  objectKey: string;
  receivedAt: string;
}

const answer = (status: number, body = ""): InboundResponse => ({
  status,
  headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  body,
});

type Vars = Readonly<Record<string, string | undefined>>;

/** The process's own settings: none on a host of many clients, where receiving is not offered. */
function ownVars(vars: Vars): Vars {
  return clientOf(vars) === null ? vars : {};
}

/** The domain mail is received for: the deployment's, else the host's own name. */
function receiveDomain(account: { baseUrl: string; vars: Vars }): string {
  const set = ownVars(account.vars).EMAIL_RECEIVE_DOMAIN?.trim().toLowerCase();
  return set || new URL(account.baseUrl).hostname;
}

/** The fetch SNS's certificate and confirmation are reached through (a test's seam). */
function fetcherOf(vars: Vars): typeof fetch {
  const seam = (vars as Record<string, unknown>).SNS_FETCHER as { fetch: typeof fetch } | undefined;
  return seam && typeof seam.fetch === "function" ? (i, init) => seam.fetch(i, init) : fetch;
}

// =======================================================================================
// SNS's signature.

interface SnsMessage {
  Type: string;
  MessageId: string;
  TopicArn: string;
  Message: string;
  Timestamp: string;
  SignatureVersion: string;
  Signature: string;
  SigningCertURL: string;
  Subject?: string;
  SubscribeURL?: string;
  Token?: string;
}

/** SNS's own host in a region, over HTTPS: the only place a certificate or confirmation is read. */
function isSnsUrl(value: string, pem: boolean): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (
    url.protocol === "https:" &&
    /^sns\.[a-z0-9-]+\.amazonaws\.com$/.test(url.hostname) &&
    (!pem || url.pathname.endsWith(".pem"))
  );
}

/** The string SNS signs for a message of its type (SNS's documented order). */
function signedString(m: SnsMessage): string | null {
  const fields =
    m.Type === "Notification"
      ? ["Message", "MessageId", ...(m.Subject !== undefined ? ["Subject"] : []), "Timestamp"]
      : m.Type === "SubscriptionConfirmation" || m.Type === "UnsubscribeConfirmation"
        ? ["Message", "MessageId", "SubscribeURL", "Timestamp", "Token"]
        : null;
  if (!fields) return null;
  const all = [...fields, "TopicArn", "Type"];
  let out = "";
  for (const name of all) {
    const value = (m as unknown as Record<string, unknown>)[name];
    if (typeof value !== "string") return null;
    out += `${name}\n${value}\n`;
  }
  return out;
}

/** Certificates by URL, kept while the process runs (SNS rotates them rarely). */
const certificates = new Map<string, string>();

async function verifySns(m: SnsMessage, fetcher: typeof fetch): Promise<boolean> {
  const text = signedString(m);
  if (!text || !isSnsUrl(m.SigningCertURL, true)) return false;
  const algorithm =
    m.SignatureVersion === "2" ? "RSA-SHA256" : m.SignatureVersion === "1" ? "RSA-SHA1" : null;
  if (!algorithm) return false;
  let pem = certificates.get(m.SigningCertURL);
  if (!pem) {
    const response = await fetcher(m.SigningCertURL, { redirect: "error" });
    if (!response.ok) return false;
    pem = await response.text();
    if (pem.length > 16_384) return false;
    certificates.set(m.SigningCertURL, pem);
  }
  try {
    return createVerify(algorithm)
      .update(text, "utf8")
      .verify(createPublicKey(pem), m.Signature, "base64");
  } catch {
    return false;
  }
}

function snsMessage(body: Uint8Array): SnsMessage | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(body));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const m = parsed as Record<string, unknown>;
  for (const name of ["Type", "MessageId", "TopicArn", "Timestamp", "SignatureVersion"]) {
    if (typeof m[name] !== "string") return null;
  }
  if (typeof m.Signature !== "string" || typeof m.SigningCertURL !== "string") return null;
  return parsed as SnsMessage;
}

// =======================================================================================
// SES's notification.

interface SesReceived {
  notificationType?: string;
  mail?: { messageId?: string; timestamp?: string };
  receipt?: {
    recipients?: string[];
    spamVerdict?: { status?: string };
    virusVerdict?: { status?: string };
    action?: { type?: string; bucketName?: string; objectKey?: string };
  };
}

/** Stores one event per bound mailbox a received message was addressed to. */
async function received(context: InboundContext, notice: SesReceived): Promise<number> {
  const sesMessageId = notice.mail?.messageId;
  const action = notice.receipt?.action;
  if (
    notice.notificationType !== "Received" ||
    typeof sesMessageId !== "string" ||
    !/^[A-Za-z0-9._-]{1,200}$/.test(sesMessageId) ||
    action?.type !== "S3" ||
    typeof action.objectKey !== "string" ||
    !action.objectKey.startsWith(INBOUND_MAIL_PREFIX) ||
    action.objectKey.includes("..")
  ) {
    return 0;
  }
  // Mail SES judged a virus is not taken in; spam is, as a mailbox's own filter would leave it.
  if (notice.receipt?.virusVerdict?.status === "FAIL") return 0;
  const mailboxes = new Set(
    (notice.receipt?.recipients ?? [])
      .map((r) => (typeof r === "string" ? localPartOf(r) : null))
      .filter((name): name is string => name !== null),
  );
  let stored = 0;
  for (const mailbox of mailboxes) {
    const resource = await context.resourceByUrl(mailboxUrl(context.baseUrl, mailbox));
    // Nobody here receives at this address: nothing is kept of it.
    if (!resource) continue;
    const event: ReceivedMailEvent = {
      sesMessageId,
      mailbox,
      objectKey: action.objectKey,
      receivedAt: notice.mail?.timestamp ?? new Date().toISOString(),
    };
    const { duplicate } = await resource.storeEvent({
      id: `${sesMessageId}:${mailbox}`,
      type: "received",
      payload: event,
    });
    if (!duplicate) stored += 1;
  }
  return stored;
}

// =======================================================================================
// The gatekeeper.

const NO_ACTIONS = "Inbound email has no actions to apply.";

export const emailGatekeeper: Gatekeeper = {
  vendor: "email",

  describe() {
    return { displayName: "Email", autoProvisionsAccount: true };
  },

  types() {
    return TYPES_CODE;
  },

  async provision() {
    // Nothing to make: SES receives for the deployment's domain; a mailbox is bound as a resource.
  },

  async describeAccount(account) {
    return { label: `Mail to ${receiveDomain(account)}` };
  },

  async revoke() {},

  async supportedResources(account) {
    return [
      {
        urlPattern: mailboxPattern(account.baseUrl),
        title: "Email Mailbox",
        description: `Receive mail at an address @${receiveDomain(account)}.`,
        grantable: true,
      },
    ];
  },

  async bind(account, url) {
    const name = mailboxFromUrl(account.baseUrl, url);
    return {
      url: mailboxUrl(account.baseUrl, name),
      pattern: mailboxPattern(account.baseUrl),
      title: `Mail to ${name}@${receiveDomain(account)}`,
      tsType: "EmailSession",
      bindingName: "EMAIL",
    };
  },

  configureReads: ["resourceUrl"],

  /** The mailbox configurator: the URL for a name, checked here. */
  async configure(account: AccountContext, pattern, method, args) {
    if (pattern !== mailboxPattern(account.baseUrl)) {
      throw new Error(`Unsupported resource configurator type: ${String(pattern).slice(0, 200)}`);
    }
    if (method !== "resourceUrl") throw new Error("Not a configurator method");
    const checked = validateEmailName(typeof args[0] === "string" ? args[0] : null);
    if (!checked.ok) throw new Error(checked.message);
    return mailboxUrl(account.baseUrl, checked.emailName);
  },

  session(context) {
    const name = mailboxFromUrl(context.baseUrl, context.resource.url);
    const session = {
      async getAddress() {
        return `${name}@${receiveDomain(context)}`;
      },
      /**
       * Kept for agents: mail received here goes to the host's activities as a synced mailbox's
       * does, whether or not anything subscribed, and no extension hook is called.
       */
      async subscribe() {},
    };
    return session as unknown as Session;
  },

  async apply() {
    throw new Error(NO_ACTIONS);
  },

  async reject() {
    return undefined;
  },

  async inbound(context, request) {
    const url = new URL(request.url);
    if (url.pathname !== new URL(`${context.baseUrl}/in/ses`).pathname) return answer(404);
    if (request.method !== "POST") return answer(405);
    const vars = ownVars(context.vars);
    const topic = vars.EMAIL_SNS_TOPIC_ARN?.trim();
    // Receiving is not set up here.
    if (!topic) return answer(404);
    const message = snsMessage(request.body);
    if (!message || message.TopicArn !== topic) return answer(400);
    const fetcher = fetcherOf(vars);
    if (!(await verifySns(message, fetcher))) return answer(401);
    if (message.Type === "SubscriptionConfirmation") {
      if (!message.SubscribeURL || !isSnsUrl(message.SubscribeURL, false)) return answer(400);
      const confirmed = await fetcher(message.SubscribeURL, { redirect: "error" });
      return confirmed.ok ? answer(200, "confirmed") : answer(502);
    }
    if (message.Type !== "Notification") return answer(200);
    let notice: SesReceived;
    try {
      notice = JSON.parse(message.Message) as SesReceived;
    } catch {
      return answer(400);
    }
    const stored = await received(context, notice);
    return answer(200, `stored ${stored}`);
  },
};
