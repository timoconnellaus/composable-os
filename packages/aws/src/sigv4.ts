// AWS Signature Version 4 (stage 71), over Web Crypto so it runs in Node and in a Worker alike.
// https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_sigv-create-signed-request.html
//
// Built from the stage 71 spike's signer (`scripts/spikes/bedrock/bedrock.mjs` on the unmerged
// branch `aws/COS-120-spike`), checked against AWS's own test suite (test/sigv4.test.ts). For the
// services this repository calls itself (SES; Bedrock is signed by its AI SDK provider), never S3:
// S3 encodes the path once and wants `x-amz-content-sha256`, which this does not send.

/** Keys to sign with: an access key pair, and the session token of temporary credentials. */
export interface AwsCredentials {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string | undefined;
}

export interface SignInput {
  method: string;
  /** The URL as it is sent: its path already percent-encoded once. */
  url: string;
  headers?: Record<string, string>;
  body?: string | Uint8Array;
  /** The signing name: `ses`, `bedrock`, … */
  service: string;
  region: string;
  credentials: AwsCredentials;
  /** The signing time; now unless a test fixes it. */
  now?: Date;
}

const encoder = new TextEncoder();

function bytes(data: string | Uint8Array): Uint8Array<ArrayBuffer> {
  return (
    typeof data === "string" ? encoder.encode(data) : new Uint8Array(data)
  ) as Uint8Array<ArrayBuffer>;
}

function hex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256(data: string | Uint8Array): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", bytes(data)));
}

async function hmac(key: string | Uint8Array, data: string): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey(
    "raw",
    bytes(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, bytes(data)));
}

/** RFC 3986 percent-encoding, as SigV4 wants it: every character but A-Z a-z 0-9 - _ . ~. */
export function rfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

/**
 * The canonical path for a service other than S3: the path as sent (encoded once) encoded again,
 * segment by segment. A Bedrock model id's colon is sent as `%3A` and signed as `%253A`.
 */
export function canonicalPath(pathname: string): string {
  if (pathname === "" || pathname === "/") return "/";
  return pathname
    .split("/")
    .map((segment) => rfc3986(segment))
    .join("/");
}

function canonicalQuery(url: URL): string {
  return [...url.searchParams.entries()]
    .map(([k, v]) => [rfc3986(k), rfc3986(v)] as const)
    .sort(([a, x], [b, y]) => (a === b ? (x < y ? -1 : x > y ? 1 : 0) : a < b ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
}

/** `20150830T123600Z`: the request's time as SigV4 writes it. */
export function amzDate(now: Date): string {
  return now.toISOString().replace(/[:-]|\.\d{3}/g, "");
}

/**
 * Signs one request. Returns every header to send: the given ones (lower-cased), `host`,
 * `x-amz-date`, `x-amz-security-token` for temporary credentials, and `authorization`. Every
 * header given is signed, so pass only what is sent.
 */
export async function signRequest(input: SignInput): Promise<Record<string, string>> {
  const url = new URL(input.url);
  const date = amzDate(input.now ?? new Date());
  const day = date.slice(0, 8);
  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries(input.headers ?? {})) {
    headers[name.toLowerCase()] = value;
  }
  headers.host = url.host;
  headers["x-amz-date"] = date;
  if (input.credentials.sessionToken) {
    headers["x-amz-security-token"] = input.credentials.sessionToken;
  }
  const names = Object.keys(headers).sort();
  const canonicalHeaders = names
    .map((name) => `${name}:${String(headers[name]).trim().replace(/\s+/g, " ")}\n`)
    .join("");
  const signedHeaders = names.join(";");
  const payloadHash = await sha256(input.body ?? "");
  const canonicalRequest = [
    input.method.toUpperCase(),
    canonicalPath(url.pathname),
    canonicalQuery(url),
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");
  const scope = `${day}/${input.region}/${input.service}/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", date, scope, await sha256(canonicalRequest)].join("\n");
  let key = await hmac(`AWS4${input.credentials.secretAccessKey}`, day);
  key = await hmac(key, input.region);
  key = await hmac(key, input.service);
  key = await hmac(key, "aws4_request");
  const signature = hex((await hmac(key, stringToSign)).buffer as ArrayBuffer);
  headers.authorization =
    `AWS4-HMAC-SHA256 Credential=${input.credentials.accessKeyId}/${scope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;
  return headers;
}
