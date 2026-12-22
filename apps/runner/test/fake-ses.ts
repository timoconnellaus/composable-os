// Stands in for SES v2 in Sydney on the Node suite (stage 73 step 6), where the email-send module's
// transport sends (stage 71's `sesTransport`, reached through its `SES_FETCHER` test seam): each
// SendEmail is kept as the message it carries, and tests read them as the outbox. What
// vitest.gatekeepers.ts's FakeSes Worker was for the Workers suite.

export interface OutboxMessage {
  from: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  text?: string;
  html?: string;
  replyTo?: string;
  headers?: Record<string, string>;
  attachments?: {
    disposition: "attachment";
    filename: string;
    type: string;
    content: string | Uint8Array;
  }[];
}

type SesBody = {
  FromEmailAddress: string;
  Destination: { ToAddresses: string[]; CcAddresses?: string[]; BccAddresses?: string[] };
  ReplyToAddresses?: string[];
  Content: {
    Simple: {
      Subject: { Data: string };
      Body: { Text?: { Data: string }; Html?: { Data: string } };
      Headers?: { Name: string; Value: string }[];
      Attachments?: { FileName: string; ContentType: string; RawContent: string }[];
    };
  };
};

function decode(type: string, raw: string): string | Uint8Array {
  const bytes = Uint8Array.from(Buffer.from(raw, "base64"));
  return type.startsWith("text/") ? new TextDecoder().decode(bytes) : bytes;
}

function fromSendEmail(body: SesBody): OutboxMessage {
  const simple = body.Content.Simple;
  const message: OutboxMessage = {
    from: body.FromEmailAddress,
    to: body.Destination.ToAddresses,
    subject: simple.Subject.Data,
  };
  if (body.Destination.CcAddresses) message.cc = body.Destination.CcAddresses;
  if (body.Destination.BccAddresses) message.bcc = body.Destination.BccAddresses;
  if (simple.Body.Text) message.text = simple.Body.Text.Data;
  if (simple.Body.Html) message.html = simple.Body.Html.Data;
  if (body.ReplyToAddresses?.[0]) message.replyTo = body.ReplyToAddresses[0];
  if (simple.Headers) {
    message.headers = Object.fromEntries(simple.Headers.map((h) => [h.Name, h.Value]));
  }
  if (simple.Attachments) {
    message.attachments = simple.Attachments.map((a) => ({
      disposition: "attachment",
      filename: a.FileName,
      type: a.ContentType,
      content: decode(a.ContentType, a.RawContent),
    }));
  }
  return message;
}

const sent: OutboxMessage[] = [];
/** What the fake SES answers next instead of accepting (a test of a refusal), once each. */
const failures: { status: number; code: string }[] = [];

/**
 * The box's instance role, as IMDSv2 answers it: the transport takes its keys from there when the
 * environment has none, as on the fleet's box (no AWS keys in the suite's environment, so nothing
 * else in it reaches AWS).
 */
function instanceMetadata(request: Request, url: URL): Response {
  if (url.pathname === "/latest/api/token" && request.method === "PUT") {
    return new Response("fake-imds-token");
  }
  if (request.headers.get("x-aws-ec2-metadata-token") !== "fake-imds-token") {
    return new Response("unauthorized", { status: 401 });
  }
  const base = "/latest/meta-data/iam/security-credentials/";
  if (url.pathname === base) return new Response("cos-box");
  if (url.pathname === `${base}cos-box`) {
    return Response.json({
      AccessKeyId: "ASIATESTBOXROLE",
      SecretAccessKey: "test-box-role-secret",
      Token: "test-box-role-token",
      Expiration: new Date(Date.now() + 3_600_000).toISOString(),
    });
  }
  return new Response("not found", { status: 404 });
}

/** The fake SES (and the box's metadata service), as the transport's fetch. */
export const fakeSes = {
  async fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.hostname === "169.254.169.254") return instanceMetadata(request, url);
    if (request.method !== "POST" || url.pathname !== "/v2/email/outbound-emails") {
      return new Response("not SES", { status: 404 });
    }
    if (!request.headers.get("authorization")?.startsWith("AWS4-HMAC-SHA256 ")) {
      return Response.json({ message: "unsigned" }, { status: 403 });
    }
    const failure = failures.shift();
    if (failure) {
      return Response.json(
        { message: failure.code },
        { status: failure.status, headers: { "x-amzn-ErrorType": failure.code } },
      );
    }
    sent.push(fromSendEmail((await request.json()) as SesBody));
    return Response.json({ MessageId: `fake-${Date.now()}-${sent.length}` });
  },
};

/** What the fake SES accepted, oldest first: the suite's outbox. */
export const outbox = {
  async list(): Promise<OutboxMessage[]> {
    return structuredClone(sent);
  },
  /** The next send is refused with `code` (and `status`), as SES would. */
  failNext(code: string, status = 400): void {
    failures.push({ status, code });
  },
};
