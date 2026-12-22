// The one seam between this gatekeeper and the mail service: Amazon SES v2 in Sydney (stage 71
// step 4, ADR 1310 decision 22). `sesTransport` sends an approved message with SES's structured
// `SendEmail` (`Content.Simple`), which carries everything an OutgoingEmail has, the two
// unsubscribe headers and the attachments included, so no MIME is built here
// (docs/research/models-vectors-mail-spike.md, "Mail"). The request is signed with SigV4 by
// `@composable-os/aws`; tests fake SES at the fetch.
//
// What an error proves decides what the gatekeeper does next: refused before sending (safe to
// say "not sent"), refused for now (a limit: retry later), or unknown (it may have gone out). The
// map is SES_ERRORS below; test/ses.test.ts holds it to the table in the stage's spec. A recipient
// on SES's suppression list is not refused: SES accepts the message and drops it for that address.

import {
  type AwsCredentialProvider,
  AwsCredentialsError,
  awsCredentialProvider,
  awsFetch,
} from "@composable-os/aws";

/** What an approved send hands the transport: plain addresses, already validated. */
export type OutgoingEmail = {
  from: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  text?: string;
  html?: string;
  replyTo?: string;
  /** Only ever the one-tap stop's List-Unsubscribe headers of the host's routine mail (ADR 0675). */
  headers?: Record<string, string>;
  /** Only ever the calendar file (ADR 0571) or the signed agreement (ADR 0645) this gatekeeper made. */
  attachments?: {
    disposition: "attachment";
    filename: string;
    type: string;
    content: string | Uint8Array;
  }[];
};

/** Hands one message to the mail service; resolves with its message id. */
export type EmailTransport = {
  send(message: OutgoingEmail): Promise<{ messageId: string }>;
};

/** Sends through the transport and normalises its answer. */
export async function sendEmail(
  transport: EmailTransport,
  email: OutgoingEmail,
): Promise<{ messageId: string }> {
  const result = await transport.send(email);
  return { messageId: typeof result?.messageId === "string" ? result.messageId : "" };
}

/** SES's region: Sydney (ADR 1310 decision 22). */
export const SES_REGION = "ap-southeast-2";

/** What the gatekeeper can conclude from an error. */
export type SendOutcome = "refused" | "refused-for-now" | "unknown";

/**
 * SES v2 `SendEmail`'s documented errors and what each proves (the spike's table). Every one is
 * an answer to a request SES did not act on: no message was queued.
 */
export const SES_ERRORS: Readonly<Record<string, SendOutcome>> = {
  // A refused message: an unverified sender or, in the sandbox, an unverified recipient.
  MessageRejected: "refused",
  MailFromDomainNotVerifiedException: "refused",
  // The account cannot send at all.
  AccountSuspendedException: "refused",
  SendingPausedException: "refused",
  BadRequestException: "refused",
  NotFoundException: "refused",
  // The request was not let in: the keys or the role's permission (an identity of another fleet).
  AccessDeniedException: "refused",
  UnrecognizedClientException: "refused",
  InvalidSignatureException: "refused",
  SignatureDoesNotMatch: "refused",
  ExpiredTokenException: "refused",
  IncompleteSignature: "refused",
  MissingAuthenticationToken: "refused",
  // Limits: not sent, and worth trying again later.
  TooManyRequestsException: "refused-for-now",
  LimitExceededException: "refused-for-now",
  ThrottlingException: "refused-for-now",
};

/** An error SES answered, or a failure before anything reached it. */
export class SesError extends Error {
  override name = "SesError";
  readonly code: string;
  readonly status: number | null;
  readonly outcome: SendOutcome;
  constructor(code: string, status: number | null, message: string, outcome: SendOutcome) {
    super(`${code}${status ? ` (${status})` : ""}: ${message}`);
    this.code = code;
    this.status = status;
    this.outcome = outcome;
  }
}

/**
 * What an SES answer proves. A listed code says it; any other 4xx is a request SES refused
 * (nothing is queued on a 4xx), with 429 a limit; a 5xx, or no answer at all, leaves it unknown.
 */
export function outcomeOf(code: string, status: number | null): SendOutcome {
  const listed = SES_ERRORS[code];
  if (listed) return listed;
  if (status === 429) return "refused-for-now";
  if (status !== null && status >= 400 && status < 500) return "refused";
  return "unknown";
}

/** The error code of an SES answer: the `x-amzn-ErrorType` header, else the body's `__type`. */
function errorCode(response: Response, body: Record<string, unknown>): string {
  const header = response.headers.get("x-amzn-errortype");
  const raw =
    header ?? (typeof body.__type === "string" ? body.__type : null) ?? (body.code as string);
  if (typeof raw !== "string" || !raw) return `HTTP${response.status}`;
  // `MessageRejected:http://internal.amazon.com/coral/…` or `com.amazonaws…#MessageRejected`.
  return raw.split(":")[0]?.split("#").pop() ?? raw;
}

function base64(content: string | Uint8Array): string {
  const bytes = typeof content === "string" ? new TextEncoder().encode(content) : content;
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/** The `SendEmail` request body for one message (SES v2, `Content.Simple`). */
export function sendEmailRequest(message: OutgoingEmail): Record<string, unknown> {
  const body: Record<string, { Data: string; Charset: string }> = {};
  if (message.text !== undefined) body.Text = { Data: message.text, Charset: "UTF-8" };
  if (message.html !== undefined) body.Html = { Data: message.html, Charset: "UTF-8" };
  const simple: Record<string, unknown> = {
    Subject: { Data: message.subject, Charset: "UTF-8" },
    Body: body,
  };
  const headers = Object.entries(message.headers ?? {});
  if (headers.length) simple.Headers = headers.map(([Name, Value]) => ({ Name, Value }));
  if (message.attachments?.length) {
    simple.Attachments = message.attachments.map((a) => ({
      FileName: a.filename,
      ContentType: a.type,
      ContentDisposition: "ATTACHMENT",
      ContentTransferEncoding: "BASE64",
      RawContent: base64(a.content),
    }));
  }
  return {
    FromEmailAddress: message.from,
    Destination: {
      ToAddresses: message.to,
      ...(message.cc?.length ? { CcAddresses: message.cc } : {}),
      ...(message.bcc?.length ? { BccAddresses: message.bcc } : {}),
    },
    ...(message.replyTo ? { ReplyToAddresses: [message.replyTo] } : {}),
    Content: { Simple: simple },
  };
}

export interface SesSettings {
  region?: string;
  /** Another endpoint than SES's own (tests). */
  endpoint?: string;
  credentials: AwsCredentialProvider;
  fetch?: typeof fetch;
}

/** SES v2 in Sydney as the gatekeeper's transport. */
export function sesTransport(settings: SesSettings): EmailTransport {
  const region = settings.region || SES_REGION;
  const endpoint = (settings.endpoint || `https://email.${region}.amazonaws.com`).replace(
    /\/+$/,
    "",
  );
  return {
    async send(message) {
      let response: Response;
      try {
        response = await awsFetch(
          {
            service: "ses",
            region,
            credentials: settings.credentials,
            ...(settings.fetch ? { fetch: settings.fetch } : {}),
          },
          {
            method: "POST",
            url: `${endpoint}/v2/email/outbound-emails`,
            headers: { "content-type": "application/json" },
            body: JSON.stringify(sendEmailRequest(message)),
          },
        );
      } catch (error) {
        // No keys: nothing was sent. Anything else (a dropped connection) may have reached SES.
        if (error instanceof AwsCredentialsError) {
          throw new SesError("NoCredentials", null, error.message, "refused");
        }
        throw new SesError(
          "NoAnswer",
          null,
          error instanceof Error ? error.message : String(error),
          "unknown",
        );
      }
      const text = await response.text().catch(() => "");
      let body: Record<string, unknown> = {};
      try {
        body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
      } catch {
        // A proxy's or a load balancer's page: no code, judged by its status.
      }
      if (!response.ok) {
        const code = errorCode(response, body);
        const detail =
          (typeof body.message === "string" && body.message) ||
          (typeof body.Message === "string" && body.Message) ||
          text.slice(0, 200);
        throw new SesError(code, response.status, detail, outcomeOf(code, response.status));
      }
      const messageId = typeof body.MessageId === "string" ? body.MessageId : "";
      return { messageId };
    },
  };
}

/** What the gatekeeper's Worker reads to reach SES. Keys are secrets, never vars. */
export interface SesEnv {
  /** Var: SES's region; Sydney when unset. */
  SES_REGION?: string;
  /** Secrets: a sending user's keys while this runs as a Worker (stage 73 moves it to the box). */
  AWS_ACCESS_KEY_ID?: string;
  AWS_SECRET_ACCESS_KEY?: string;
  AWS_SESSION_TOKEN?: string;
  /** On the box: the fleet's host-role credentials file (stage 70), read before the box's role. */
  COS_AWS_CREDENTIALS_FILE?: string;
}

/** The transport for an environment: SES with its keys, or, on the box, the fleet's role. */
export function sesTransportFromEnv(env: SesEnv, fetcher?: typeof fetch): EmailTransport {
  return sesTransport({
    ...(env.SES_REGION ? { region: env.SES_REGION } : {}),
    credentials: awsCredentialProvider({ env, ...(fetcher ? { fetch: fetcher } : {}) }),
    ...(fetcher ? { fetch: fetcher } : {}),
  });
}

function outcome(error: unknown): SendOutcome {
  if (error instanceof SesError) return error.outcome;
  return "unknown";
}

/**
 * Whether an error proves the message was refused before it was sent: SES refused the request
 * (the sender, the account, the request) or it never reached SES for want of keys. Anything
 * else (a 5xx, a dropped connection) leaves the outcome unknown.
 */
export function isRefusedBeforeSending(error: unknown): boolean {
  return outcome(error) === "refused";
}

/** Rate and quota refusals: known not sent, and worth retrying later. */
export function isRetryableRefusal(error: unknown): boolean {
  return outcome(error) === "refused-for-now";
}
