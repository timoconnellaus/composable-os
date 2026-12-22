// Inbound mail through the connections process (stage 73 step 6, criterion 5): SES's receipt rule
// stores a message in the deployment's bucket and SNS posts its notification to
// `/gatekeeper/email/in/ses`; the email module checks SNS's signature and topic and stores one
// event per bound mailbox; the worker's delivery job hands the message to the host's ingest as the
// mailbox's owner and keeps its body in the client's part of the bucket. SNS is faked here with a
// key made for the run (its "certificate" a public key), reached through the `SNS_FETCHER` seam.
import { createSign, generateKeyPairSync } from "node:crypto";
import type { ActingUser, InvocationContext } from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import Runner from "../src/runner.ts";
import { rawSql } from "./database.ts";
import { executionContext } from "./execution-context.ts";
import { createAdmin, db, host, run } from "./helpers.ts";
import { drainJobs } from "./jobs.ts";

const TOPIC = "arn:aws:sns:ap-southeast-2:000000000000:cos-mail-in";
const CERT_URL = "https://sns.ap-southeast-2.amazonaws.com/SimpleNotificationService-test.pem";
const SUBSCRIBE_URL =
  "https://sns.ap-southeast-2.amazonaws.com/?Action=ConfirmSubscription&TopicArn=x&Token=t";
const BASE = "http://crm.test/gatekeeper/email";

const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
const publicPem = keys.publicKey.export({ type: "spki", format: "pem" }).toString();
const fetched: string[] = [];

/** SNS's host as the module reaches it: the signing key, and a subscription's confirmation. */
const fakeSns = {
  async fetch(input: RequestInfo | URL): Promise<Response> {
    const url = String(input instanceof Request ? input.url : input);
    fetched.push(url);
    if (url === CERT_URL) return new Response(publicPem);
    if (url === SUBSCRIBE_URL) return new Response("<ConfirmSubscriptionResponse/>");
    return new Response("not found", { status: 404 });
  },
};

const bindings = env as unknown as Record<string, unknown>;
bindings.EMAIL_SNS_TOPIC_ARN = TOPIC;
bindings.EMAIL_RECEIVE_DOMAIN = "gym.example";
bindings.SNS_FETCHER = fakeSns;

const runner = new Runner(executionContext(), env as unknown as Env);
const integrations = integrationRuntime(env as unknown as Env);
let admin: ActingUser;
let connection: string;
let mailbox: string;
const staff = (): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  integrations,
  extensionHost: host,
});

/** An SNS message signed as SNS signs (signature version 2). */
function signed(fields: Record<string, string>, type: string): Record<string, string> {
  const message: Record<string, string> = {
    Type: type,
    MessageId: crypto.randomUUID(),
    TopicArn: TOPIC,
    Timestamp: new Date().toISOString(),
    SignatureVersion: "2",
    SigningCertURL: CERT_URL,
    ...fields,
  };
  const order =
    type === "Notification"
      ? ["Message", "MessageId", "Subject", "Timestamp", "TopicArn", "Type"]
      : ["Message", "MessageId", "SubscribeURL", "Timestamp", "Token", "TopicArn", "Type"];
  const text = order
    .filter((name) => message[name] !== undefined)
    .map((name) => `${name}\n${message[name]}\n`)
    .join("");
  message.Signature = createSign("RSA-SHA256").update(text).sign(keys.privateKey, "base64");
  return message;
}

function post(body: unknown): Promise<Response> {
  return runner.gatekeeperFetch(
    "email",
    new Request(`${BASE}/in/ses`, {
      method: "POST",
      headers: { "content-type": "text/plain; charset=UTF-8" },
      body: JSON.stringify(body),
    }),
  );
}

/** SES's notification for a message stored at `objectKey`, addressed to `recipients`. */
function notification(sesMessageId: string, objectKey: string, recipients: string[]) {
  return signed(
    {
      Subject: "Amazon SES Email Receipt Notification",
      Message: JSON.stringify({
        notificationType: "Received",
        mail: { messageId: sesMessageId, timestamp: new Date().toISOString() },
        receipt: {
          recipients,
          spamVerdict: { status: "PASS" },
          virusVerdict: { status: "PASS" },
          action: { type: "S3", bucketName: "cos-fleet", objectKey },
        },
      }),
    },
    "Notification",
  );
}

/** A message as SES stores it, raw. */
function raw(messageId: string, from: string, body: string): string {
  return [
    `From: Ana Member <${from}>`,
    "To: desk@gym.example",
    "Subject: Moving my class",
    "Date: Tue, 15 Dec 2026 09:30:00 +1100",
    `Message-ID: <${messageId}>`,
    "Content-Type: text/plain; charset=utf-8",
    "",
    body,
    "",
  ].join("\r\n");
}

beforeAll(async () => {
  admin = await createAdmin();
  // The sender is someone the business knows, so the message lands on their timeline.
  await run(
    "person.create",
    { givenName: "Ana", emails: [{ email: "ana@customer.test" }] },
    staff(),
  );
  await run("integration.setVendor", { vendor: "email", enabled: true }, staff());
  const created = await run<{ connection: { id: string } }>(
    "connection.create",
    { vendor: "email", scope: "org", sharingLevel: "full" },
    staff(),
  );
  connection = created.connection.id;
  const bound = await run<{ resource: { key: string } }>(
    "connection.bindResource",
    { id: connection, url: `${BASE}/mailbox/desk` },
    staff(),
  );
  mailbox = bound.resource.key;
});

describe("receiving mail", () => {
  it("confirms SNS's subscription once its signature checks out", async () => {
    const response = await post(
      signed(
        { Message: "You have chosen to subscribe", SubscribeURL: SUBSCRIBE_URL, Token: "t" },
        "SubscriptionConfirmation",
      ),
    );
    expect(response.status).toBe(200);
    expect(fetched).toContain(SUBSCRIBE_URL);
  });

  it("refuses what SNS did not sign, another topic, and a certificate from anywhere else", async () => {
    const good = notification("ses-refused-1", "inbound-mail/ses-refused-1", ["desk@gym.example"]);
    expect((await post({ ...good, Signature: Buffer.from("x").toString("base64") })).status).toBe(
      401,
    );
    expect((await post({ ...good, TopicArn: `${TOPIC}-other` })).status).toBe(400);
    expect(
      (
        await post({
          ...good,
          SigningCertURL: "https://evil.example/SimpleNotificationService.pem",
        })
      ).status,
    ).toBe(401);
    expect(
      await rawSql.first("SELECT event_id FROM core_connection_event WHERE vendor = 'email'"),
    ).toBeNull();
  });

  it("reaches the host's ingest, with its body in the client's part of the bucket", async () => {
    const id = "ses-msg-0001";
    const objectKey = `inbound-mail/${id}`;
    const blobs = (env as unknown as Env).BLOBS;
    const body = "Hi, could I move Tuesday's class to Thursday?";
    await blobs.put(objectKey, raw("move-1@customer.test", "ana@customer.test", body));
    const response = await post(
      notification(id, objectKey, ["desk@gym.example", "nobody@gym.example"]),
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("stored 1");
    // SNS delivers again: stored once.
    expect(await (await post(notification(id, objectKey, ["desk@gym.example"]))).text()).toBe(
      "stored 0",
    );
    await drainJobs();
    const item = await rawSql.first<{ external_key: string; activity_id: string | null }>(
      "SELECT external_key, activity_id FROM core_sync_item WHERE connection_id = ?",
      connection,
    );
    expect(item?.external_key).toBe("email:move-1@customer.test");
    expect(item?.activity_id).toEqual(expect.any(String));
    const stored = await blobs.get(
      `email-bodies/${encodeURIComponent("email:move-1@customer.test")}`,
    );
    expect(await stored?.text()).toBe(`${body}\n`);
    // The raw message is gone from where SES put it.
    expect(await blobs.get(objectKey)).toBeNull();
  });

  it("keeps nothing of mail to an address nobody here receives at", async () => {
    const response = await post(
      notification("ses-msg-0002", "inbound-mail/ses-msg-0002", ["nobody@gym.example"]),
    );
    expect(await response.text()).toBe("stored 0");
  });

  it("gives the mailbox's address to code that binds it", async () => {
    const result = await integrations.call({
      connectionId: connection,
      resource: mailbox,
      method: "getAddress",
      args: [],
      caller: {
        actor: "human",
        userId: admin.id,
        userName: admin.name,
        role: admin.role,
        origin: { surface: "ui" },
      },
    });
    expect(result.value).toBe("desk@gym.example");
  });
});
