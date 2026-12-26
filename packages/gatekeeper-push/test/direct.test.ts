// The real provider against stand-ins for both platforms (ADR 2080): an HTTP/2 server for Apple
// and a plain one for Google, in this Node process, which is what the connections process is. The
// keys are made here, for this run.
import { createPublicKey, generateKeyPairSync, verify } from "node:crypto";
import { createServer, type IncomingMessage, type Server } from "node:http";
import { createServer as createHttp2Server, type Http2Server } from "node:http2";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, expect, test, vi } from "vitest";
import { closeDirectSessions, directPushProvider, directUnavailable } from "../src/direct";
import type { PhoneAlert, PushEnv } from "../src/provider";

const ec = generateKeyPairSync("ec", { namedCurve: "P-256" });
const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
const env: PushEnv = {
  PUSH_PROVIDER: "direct",
  PUSH_APPLE_KEY: String(ec.privateKey.export({ type: "pkcs8", format: "pem" })),
  PUSH_APPLE_KEY_ID: "KEYID12345",
  PUSH_APPLE_TEAM_ID: "TEAMID1234",
  PUSH_APPLE_APP_ID: "com.example.app",
  PUSH_GOOGLE_KEY: JSON.stringify({
    project_id: "example-app",
    client_email: "push@example-app.iam.gserviceaccount.com",
    private_key: rsa.privateKey.export({ type: "pkcs8", format: "pem" }),
  }),
};

const ios = (over: Partial<PhoneAlert> = {}): PhoneAlert => ({
  platform: "ios",
  token: "ab".repeat(32),
  title: "You're in Reformer",
  body: "A place came free, today 5:30 pm.",
  open: { screen: "booking", object: "bookings.booking", id: "rec_1" },
  expiresAt: null,
  ...over,
});
const android = (over: Partial<PhoneAlert> = {}) =>
  ios({ platform: "android", token: `an_${"droid".repeat(10)}`, ...over });

let apple: Http2Server;
let google: Server;
const at = { apple: "", googleToken: "", googleSend: "" };
let appleAnswer: { status: number; reason?: string } | "cut" = { status: 200 };
let googleAnswer: { status: number; code?: string } | "cut" = { status: 200 };
const appleCalls: { headers: Record<string, unknown>; body: Record<string, unknown> }[] = [];
const googleCalls: { auth: string; url: string; body: { message: Record<string, unknown> } }[] = [];
const googleTokens: URLSearchParams[] = [];

const read = async (request: IncomingMessage) => {
  let text = "";
  for await (const chunk of request) text += chunk;
  return text;
};

beforeAll(async () => {
  apple = createHttp2Server();
  apple.on("stream", (stream, headers) => {
    let text = "";
    stream.setEncoding("utf8");
    stream.on("error", () => {});
    stream.on("data", (c) => {
      text += c;
    });
    stream.on("end", () => {
      appleCalls.push({ headers: { ...headers }, body: JSON.parse(text) });
      if (appleAnswer === "cut") return stream.session?.destroy();
      stream.respond({ ":status": appleAnswer.status });
      stream.end(appleAnswer.reason ? JSON.stringify({ reason: appleAnswer.reason }) : "");
    });
  });
  google = createServer(async (request, response) => {
    const text = await read(request);
    if (request.url === "/token") {
      googleTokens.push(new URLSearchParams(text));
      return response.end(JSON.stringify({ access_token: "ya29.test", expires_in: 3599 }));
    }
    googleCalls.push({
      auth: String(request.headers.authorization),
      url: String(request.url),
      body: JSON.parse(text),
    });
    if (googleAnswer === "cut") return request.socket.destroy();
    response.statusCode = googleAnswer.status;
    response.end(
      JSON.stringify(
        googleAnswer.code ? { error: { details: [{ errorCode: googleAnswer.code }] } } : {},
      ),
    );
  });
  await new Promise<void>((r) => apple.listen(0, "127.0.0.1", () => r()));
  await new Promise<void>((r) => google.listen(0, "127.0.0.1", () => r()));
  at.apple = `http://127.0.0.1:${(apple.address() as AddressInfo).port}`;
  const g = `http://127.0.0.1:${(google.address() as AddressInfo).port}`;
  at.googleSend = g;
  at.googleToken = `${g}/token`;
});

afterEach(() => {
  closeDirectSessions();
  appleAnswer = { status: 200 };
  googleAnswer = { status: 200 };
  appleCalls.length = 0;
  googleCalls.length = 0;
  googleTokens.length = 0;
  vi.restoreAllMocks();
});

afterAll(() => {
  apple.close();
  google.close();
});

const claimsOf = (token: string) => {
  const [head, body, signature] = token.split(".") as [string, string, string];
  return {
    header: JSON.parse(Buffer.from(head, "base64url").toString()),
    claims: JSON.parse(Buffer.from(body, "base64url").toString()),
    signed: Buffer.from(`${head}.${body}`),
    signature: Buffer.from(signature, "base64url"),
  };
};

test("Apple's phone: signed with the business's key, its words and what it opens", async () => {
  const provider = directPushProvider(env, at);
  expect(
    await provider.send(ios({ expiresAt: new Date(Date.now() + 3_600_000).toISOString() })),
  ).toEqual({ outcome: "sent" });
  const call = appleCalls[0];
  expect(call?.headers).toMatchObject({
    ":path": `/3/device/${"ab".repeat(32)}`,
    "apns-topic": "com.example.app",
    "apns-push-type": "alert",
  });
  const left = Number(call?.headers["apns-expiration"]) - Date.now() / 1000;
  expect(left).toBeGreaterThan(3500);
  expect(left).toBeLessThan(3700);
  expect(call?.body).toMatchObject({
    aps: { alert: { title: "You're in Reformer", body: "A place came free, today 5:30 pm." } },
    open: { screen: "booking", id: "rec_1" },
    body: { open: { screen: "booking", id: "rec_1" } },
  });
  const token = claimsOf(String(call?.headers.authorization).replace("bearer ", ""));
  expect(token.header).toEqual({ alg: "ES256", kid: "KEYID12345" });
  expect(token.claims.iss).toBe("TEAMID1234");
  expect(
    verify(
      "sha256",
      token.signed,
      { key: createPublicKey(ec.privateKey), dsaEncoding: "ieee-p1363" },
      token.signature,
    ),
  ).toBe(true);
  // The same signed token carries the next alert: Apple refuses one remade too often.
  await provider.send(ios());
  expect(appleCalls[1]?.headers.authorization).toBe(call?.headers.authorization);
});

test("Google's phone: one access token, then one call per phone", async () => {
  const provider = directPushProvider(env, at);
  expect(await provider.send(android())).toEqual({ outcome: "sent" });
  expect(await provider.send(android())).toEqual({ outcome: "sent" });
  expect(googleTokens).toHaveLength(1);
  const token = claimsOf(googleTokens[0]?.get("assertion") ?? "");
  expect(token.claims).toMatchObject({
    iss: "push@example-app.iam.gserviceaccount.com",
    scope: "https://www.googleapis.com/auth/firebase.messaging",
  });
  expect(verify("sha256", token.signed, createPublicKey(rsa.privateKey), token.signature)).toBe(
    true,
  );
  expect(googleCalls[0]).toMatchObject({
    auth: "Bearer ya29.test",
    url: "/v1/projects/example-app/messages:send",
  });
  const data = googleCalls[0]?.body.message.data as Record<string, string>;
  expect(data).toMatchObject({ title: "You're in Reformer", channelId: "default" });
  expect(JSON.parse(data.body as string).open.id).toBe("rec_1");
});

test.each([
  [{ status: 410, reason: "Unregistered" }, "dead"],
  // Apple says this of every phone when the app and the service don't match: none is forgotten.
  [{ status: 400, reason: "BadDeviceToken" }, "refused"],
  [{ status: 400, reason: "PayloadTooLarge" }, "refused"],
  [{ status: 429, reason: "TooManyRequests" }, "later"],
  [{ status: 503 }, "later"],
  [{ status: 403, reason: "ExpiredProviderToken" }, "later"],
  ["cut", "unknown"],
] as const)("Apple answers %o: %s", async (answer, outcome) => {
  appleAnswer = answer;
  expect((await directPushProvider(env, at).send(ios())).outcome).toBe(outcome);
});

test.each([
  [{ status: 404, code: "UNREGISTERED" }, "dead"],
  // The wrong project: says nothing of the phone.
  [{ status: 404 }, "refused"],
  [{ status: 400, code: "INVALID_ARGUMENT" }, "refused"],
  [{ status: 429, code: "QUOTA_EXCEEDED" }, "later"],
  [{ status: 503, code: "UNAVAILABLE" }, "later"],
  [{ status: 401 }, "later"],
  ["cut", "unknown"],
] as const)("Google answers %o: %s", async (answer, outcome) => {
  googleAnswer = answer;
  expect((await directPushProvider(env, at).send(android())).outcome).toBe(outcome);
});

test("a platform that cannot be reached is tried later: nothing was sent", async () => {
  const nowhere = {
    apple: "http://127.0.0.1:59981",
    googleToken: at.googleToken,
    googleSend: "http://127.0.0.1:59981",
  };
  const provider = directPushProvider(env, nowhere);
  expect((await provider.send(ios())).outcome).toBe("later");
  expect((await provider.send(android())).outcome).toBe("later");
});

test("nothing it logs or answers holds a token, a key or a word", async () => {
  const said: unknown[] = [];
  for (const level of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, level).mockImplementation((...args) => void said.push(args));
  }
  const provider = directPushProvider(env, at);
  for (const answer of [{ status: 400, reason: "x" }, { status: 503 }, "cut"] as const) {
    appleAnswer = answer;
    googleAnswer = answer === "cut" ? "cut" : { status: answer.status };
    said.push(await provider.send(ios()), await provider.send(android()));
  }
  const text = JSON.stringify(said);
  for (const secret of ["abab", "droid", "Reformer", "came free", "PRIVATE", "ya29", "KEYID"]) {
    expect(text).not.toContain(secret);
  }
});

test("a setting that is missing or wrong is named, never shown", () => {
  expect(directUnavailable(env)).toBeUndefined();
  expect(directUnavailable({})).toContain("No phone platform's keys");
  expect(directUnavailable({ PUSH_APPLE_KEY: "x" })).toBe(
    "Set PUSH_APPLE_KEY_ID, PUSH_APPLE_TEAM_ID, PUSH_APPLE_APP_ID as well.",
  );
  const wrong = directUnavailable({ ...env, PUSH_APPLE_KEY: "my-secret" });
  expect(wrong).toBe("PUSH_APPLE_KEY is not a .p8 key.");
  expect(directUnavailable({ PUSH_GOOGLE_KEY: "my-secret" })).not.toContain("my-secret");
  // One platform alone is enough; the other's phones are refused with why.
  expect(directUnavailable({ PUSH_GOOGLE_KEY: env.PUSH_GOOGLE_KEY })).toBeUndefined();
});
