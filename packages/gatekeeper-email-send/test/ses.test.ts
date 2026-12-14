// sesTransport's contract (stage 71 step 4, criterion 9): the SendEmail request it builds from an
// OutgoingEmail, and what each SES answer proves, against SES v2's recorded answers. SES is faked
// at the fetch; nothing here reaches AWS.
import { describe, expect, it } from "vitest";
import {
  isRefusedBeforeSending,
  isRetryableRefusal,
  type OutgoingEmail,
  SesError,
  sesTransport,
} from "../src/transport";

const KEYS = async () => ({ accessKeyId: "AKIDTEST", secretAccessKey: "secret" });

interface Sent {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

/** A fake SES that records each request and answers with `answer`. */
function fakeSes(answer: () => Response | Promise<Response>) {
  const sent: Sent[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    sent.push({
      url,
      headers: init.headers as Record<string, string>,
      body: JSON.parse(String(init.body)) as Record<string, unknown>,
    });
    return answer();
  }) as unknown as typeof fetch;
  return { sent, fetch: fetcher };
}

/** SES v2's error answer, as its REST-JSON protocol writes it. */
function sesError(status: number, code: string, message: string): Response {
  return new Response(JSON.stringify({ message }), {
    status,
    headers: {
      "content-type": "application/json",
      "x-amzn-errortype": `${code}:http://internal.amazon.com/coral/com.amazonaws.sesv2/`,
      "x-amzn-requestid": "6f1a4c2e-0000-4000-8000-000000000000",
    },
  });
}

const OK = () =>
  Response.json({ MessageId: "0108019a2b3c4d5e-1f2e3d4c-0000-4000-8000-000000000000-000000" });

const MESSAGE: OutgoingEmail = {
  from: "Acme <noreply@acme.composableos.dev>",
  to: ["ana@example.com"],
  cc: ["ben@example.com"],
  bcc: ["audit@example.com"],
  replyTo: "office@acme.example",
  subject: "Your booking",
  text: "See you Tuesday.",
  html: "<p>See you Tuesday.</p>",
  headers: {
    "List-Unsubscribe": "<https://acme.example/stop/abc>",
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  },
  attachments: [
    {
      disposition: "attachment",
      filename: "invite.ics",
      type: "text/calendar; charset=utf-8; method=PUBLISH",
      content: "BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n",
    },
    {
      disposition: "attachment",
      filename: "agreement.pdf",
      type: "application/pdf",
      content: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0xff]),
    },
  ],
};

describe("sesTransport: the request", () => {
  it("sends SES v2 SendEmail in Sydney, signed for SES, carrying every part of the message", async () => {
    const ses = fakeSes(OK);
    const result = await sesTransport({ credentials: KEYS, fetch: ses.fetch }).send(MESSAGE);
    expect(result.messageId).toBe("0108019a2b3c4d5e-1f2e3d4c-0000-4000-8000-000000000000-000000");
    const [request] = ses.sent;
    expect(request?.url).toBe(
      "https://email.ap-southeast-2.amazonaws.com/v2/email/outbound-emails",
    );
    expect(request?.headers.authorization).toMatch(
      /^AWS4-HMAC-SHA256 Credential=AKIDTEST\/\d{8}\/ap-southeast-2\/ses\/aws4_request, SignedHeaders=content-type;host;x-amz-date, Signature=[0-9a-f]{64}$/,
    );
    expect(request?.body).toEqual({
      FromEmailAddress: "Acme <noreply@acme.composableos.dev>",
      Destination: {
        ToAddresses: ["ana@example.com"],
        CcAddresses: ["ben@example.com"],
        BccAddresses: ["audit@example.com"],
      },
      ReplyToAddresses: ["office@acme.example"],
      Content: {
        Simple: {
          Subject: { Data: "Your booking", Charset: "UTF-8" },
          Body: {
            Text: { Data: "See you Tuesday.", Charset: "UTF-8" },
            Html: { Data: "<p>See you Tuesday.</p>", Charset: "UTF-8" },
          },
          Headers: [
            { Name: "List-Unsubscribe", Value: "<https://acme.example/stop/abc>" },
            { Name: "List-Unsubscribe-Post", Value: "List-Unsubscribe=One-Click" },
          ],
          Attachments: [
            {
              FileName: "invite.ics",
              ContentType: "text/calendar; charset=utf-8; method=PUBLISH",
              ContentDisposition: "ATTACHMENT",
              ContentTransferEncoding: "BASE64",
              RawContent: btoa("BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n"),
            },
            {
              FileName: "agreement.pdf",
              ContentType: "application/pdf",
              ContentDisposition: "ATTACHMENT",
              ContentTransferEncoding: "BASE64",
              RawContent: "JVBERv8=",
            },
          ],
        },
      },
    });
  });

  it("leaves out what a plain message does not have", async () => {
    const ses = fakeSes(OK);
    await sesTransport({ credentials: KEYS, fetch: ses.fetch }).send({
      from: "noreply@acme.composableos.dev",
      to: ["ana@example.com"],
      subject: "Your code",
      text: "123456",
    });
    expect(ses.sent[0]?.body).toEqual({
      FromEmailAddress: "noreply@acme.composableos.dev",
      Destination: { ToAddresses: ["ana@example.com"] },
      Content: {
        Simple: {
          Subject: { Data: "Your code", Charset: "UTF-8" },
          Body: { Text: { Data: "123456", Charset: "UTF-8" } },
        },
      },
    });
  });

  it("uses another region when given one", async () => {
    const ses = fakeSes(OK);
    await sesTransport({ region: "us-east-1", credentials: KEYS, fetch: ses.fetch }).send(MESSAGE);
    expect(ses.sent[0]?.url).toBe("https://email.us-east-1.amazonaws.com/v2/email/outbound-emails");
    expect(ses.sent[0]?.headers.authorization).toContain("/us-east-1/ses/aws4_request");
  });
});

// The table of the spec's step 4 (docs/research/models-vectors-mail-spike.md, "The error map").
const TABLE: [
  string,
  () => Response | Promise<Response>,
  "refused" | "refused-for-now" | "unknown",
][] = [
  [
    "an unverified sender",
    () =>
      sesError(
        400,
        "MessageRejected",
        "Email address is not verified. The following identities failed the check in region AP-SOUTHEAST-2: noreply@acme.composableos.dev",
      ),
    "refused",
  ],
  [
    "a recipient not verified while the account is in the sandbox",
    () =>
      sesError(
        400,
        "MessageRejected",
        "Email address is not verified. The following identities failed the check in region AP-SOUTHEAST-2: ana@example.com",
      ),
    "refused",
  ],
  [
    "an unverified MAIL FROM domain",
    () => sesError(400, "MailFromDomainNotVerifiedException", "MAIL FROM domain is not verified"),
    "refused",
  ],
  [
    "a suspended account",
    () => sesError(400, "AccountSuspendedException", "The account is suspended"),
    "refused",
  ],
  [
    "a paused account",
    () => sesError(400, "SendingPausedException", "Sending is paused for this account"),
    "refused",
  ],
  ["a bad request", () => sesError(400, "BadRequestException", "Invalid header"), "refused"],
  ["an unknown resource", () => sesError(404, "NotFoundException", "Not found"), "refused"],
  [
    "another fleet's identity (the role may not send through it)",
    () =>
      sesError(
        403,
        "AccessDeniedException",
        "User is not authorized to perform ses:SendEmail on resource identity/acme.example",
      ),
    "refused",
  ],
  [
    "a bad signature",
    () =>
      sesError(403, "SignatureDoesNotMatch", "The request signature we calculated does not match"),
    "refused",
  ],
  [
    "an expired token",
    () => sesError(403, "ExpiredTokenException", "The security token expired"),
    "refused",
  ],
  [
    "another 4xx with a code SES has not documented",
    () => sesError(400, "SomethingNewException", "new"),
    "refused",
  ],
  [
    "the sending rate",
    () => sesError(429, "TooManyRequestsException", "Maximum sending rate exceeded"),
    "refused-for-now",
  ],
  [
    "the daily quota",
    () => sesError(400, "LimitExceededException", "Daily message quota exceeded"),
    "refused-for-now",
  ],
  ["throttling", () => sesError(400, "ThrottlingException", "Rate exceeded"), "refused-for-now"],
  ["a 429 with no code", () => new Response("slow down", { status: 429 }), "refused-for-now"],
  [
    "an internal failure",
    () => sesError(500, "InternalFailure", "The request processing has failed"),
    "unknown",
  ],
  [
    "a 503 page from in between",
    () => new Response("<html>503</html>", { status: 503 }),
    "unknown",
  ],
  [
    "a dropped connection",
    () => {
      throw new TypeError("fetch failed: connection reset");
    },
    "unknown",
  ],
];

describe("sesTransport: what each answer proves", () => {
  it.each(TABLE)("%s: %s", async (_name, answer, expected) => {
    const ses = fakeSes(answer);
    const error = await sesTransport({ credentials: KEYS, fetch: ses.fetch })
      .send(MESSAGE)
      .then(
        () => null,
        (e: unknown) => e,
      );
    expect(error).toBeInstanceOf(SesError);
    expect((error as SesError).outcome).toBe(expected);
    expect(isRefusedBeforeSending(error)).toBe(expected === "refused");
    expect(isRetryableRefusal(error)).toBe(expected === "refused-for-now");
  });

  it("reads the code from the body when the header is not there", async () => {
    const ses = fakeSes(
      () =>
        new Response(
          JSON.stringify({ __type: "com.amazonaws.sesv2#MessageRejected", message: "x" }),
          {
            status: 400,
          },
        ),
    );
    const error = await sesTransport({ credentials: KEYS, fetch: ses.fetch })
      .send(MESSAGE)
      .catch((e: unknown) => e as SesError);
    expect((error as SesError).code).toBe("MessageRejected");
  });

  it("a recipient on SES's suppression list is accepted: SES drops it, not the request", async () => {
    const ses = fakeSes(OK);
    await expect(
      sesTransport({ credentials: KEYS, fetch: ses.fetch }).send({
        ...MESSAGE,
        to: ["suppressed@example.com"],
      }),
    ).resolves.toEqual({ messageId: expect.any(String) });
  });

  it("no keys: refused before anything is sent", async () => {
    const ses = fakeSes(OK);
    const { AwsCredentialsError } = await import("@composable-os/aws");
    const error = await sesTransport({
      credentials: async () => {
        throw new AwsCredentialsError("No AWS keys");
      },
      fetch: ses.fetch,
    })
      .send(MESSAGE)
      .catch((e: unknown) => e);
    expect(isRefusedBeforeSending(error)).toBe(true);
    expect(ses.sent).toEqual([]);
  });

  it("anything that is not an SES error leaves the outcome unknown", () => {
    expect(isRefusedBeforeSending(new Error("E_SENDER_NOT_VERIFIED"))).toBe(false);
    expect(
      isRetryableRefusal(Object.assign(new Error("x"), { code: "E_RATE_LIMIT_EXCEEDED" })),
    ).toBe(false);
  });
});
