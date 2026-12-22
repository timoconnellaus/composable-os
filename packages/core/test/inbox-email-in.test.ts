// Stage 36 step 2 (ADR 0741): email into the shared inbox, against real Postgres. The message is
// a stranger's: these tests are about where it lands and what it cannot do.

import { beforeAll, describe, expect, it } from "vitest";
import { type InboundEmail, receiveInboundEmail } from "../src/inbox/email-in.ts";
import { type ActingUser, invoke } from "../src/index.ts";
import { rawSql } from "./database.ts";
import { context, createUser, db, unique } from "./helpers.ts";

let admin: ActingUser;

beforeAll(async () => {
  admin = await createUser("admin");
});

const INBOX = "hello@inbox.example.com";

async function person(name = unique("Member")) {
  const email = `${unique("m")}@example.com`;
  const created = await invoke(
    "person.create",
    { displayName: name, emails: [{ email }] },
    context(admin),
  );
  return { id: created.id, email, name };
}

const mid = () => `<${unique("msg")}@mail.example.com>`;

function receive(mail: Partial<InboundEmail> & { from: string }) {
  return receiveInboundEmail(db.query, (statements) => db.batch(statements), {
    inboxAddress: INBOX,
    subject: "About my booking",
    text: "Hello, can I move my class?",
    messageId: mid(),
    now: new Date().toISOString(),
    ...mail,
  });
}

async function written(mail: Partial<InboundEmail> & { from: string }) {
  const result = await receive(mail);
  if (result.outcome !== "written") throw new Error(`not written: ${result.reason}`);
  return result;
}

const conversationRow = (id: string) =>
  rawSql.first<{
    person_id: string | null;
    sender_address: string | null;
    status: string;
    sender_unverified: number;
    inbox_address: string | null;
  }>(
    "SELECT person_id, sender_address, status, sender_unverified::int AS sender_unverified, inbox_address FROM core_conversation WHERE id = ?",
    id,
  );

const messageCount = async (conversationId: string) =>
  Number(
    (
      await rawSql.first<{ n: number }>(
        "SELECT count(*) AS n FROM core_activity WHERE conversation_id = ?",
        conversationId,
      )
    )?.n,
  );

describe("email into the inbox", () => {
  it("puts a known member's email on a new open conversation and on their timeline", async () => {
    const member = await person();
    const result = await written({ from: `  ${member.email.toUpperCase()} ` });
    expect(result).toMatchObject({ started: true, personId: member.id, unverified: false });
    expect(await conversationRow(result.conversationId)).toMatchObject({
      person_id: member.id,
      sender_address: null,
      status: "open",
      sender_unverified: 0,
      inbox_address: INBOX,
    });
    const read = await invoke("conversation.get", { id: result.conversationId }, context(admin));
    expect(read.conversation.person?.id).toBe(member.id);
    const link = await rawSql.first(
      "SELECT 1 AS found FROM core_activity_links WHERE activity_id = ? AND object_type = 'person' AND record_id = ?",
      result.activityId,
      member.id,
    );
    expect(link).not.toBeNull();
  });

  it("makes an unknown sender's conversation and no Person", async () => {
    const from = `${unique("stranger")}@example.com`;
    const result = await written({ from });
    expect(result.personId).toBeNull();
    expect(await conversationRow(result.conversationId)).toMatchObject({
      person_id: null,
      sender_address: from,
    });
    const made = await rawSql.first(
      "SELECT 1 AS found FROM core_person_emails WHERE email = ?",
      from,
    );
    expect(made).toBeNull();
  });

  it("writes the same message once", async () => {
    const member = await person();
    const messageId = mid();
    const first = await written({ from: member.email, messageId });
    expect(await receive({ from: member.email, messageId })).toEqual({
      outcome: "ignored",
      reason: "duplicate",
    });
    expect(await messageCount(first.conversationId)).toBe(1);
  });

  it("ignores automated senders, bounces and messages with no sender", async () => {
    expect(await receive({ from: "no-reply@example.com" })).toMatchObject({ reason: "automated" });
    expect(
      await receive({ from: "someone@example.com", subject: "Undeliverable: hello" }),
    ).toMatchObject({ reason: "automated" });
    expect(await receive({ from: "someone@example.com", autoSubmitted: true })).toMatchObject({
      reason: "automated",
    });
    expect(await receive({ from: "not an address" })).toMatchObject({ reason: "no_sender" });
  });

  it("joins the member's answer to its conversation and reopens it", async () => {
    const member = await person();
    const firstId = mid();
    const first = await written({ from: member.email, messageId: firstId });
    await rawSql.batch([
      rawSql.statement(
        "UPDATE core_conversation SET status = 'closed', closed_at = now(), version = version + 1 WHERE id = ?",
        first.conversationId,
      ),
    ]);
    const answer = await written({
      from: member.email,
      inReplyTo: firstId,
      references: `<other@x.example> ${firstId}`,
    });
    expect(answer).toMatchObject({ started: false, conversationId: first.conversationId });
    expect((await conversationRow(first.conversationId))?.status).toBe("open");
    expect(await messageCount(first.conversationId)).toBe(2);
  });

  it("starts a new conversation after the reopen window", async () => {
    const member = await person();
    const firstId = mid();
    const first = await written({ from: member.email, messageId: firstId });
    await rawSql.batch([
      rawSql.statement(
        "UPDATE core_conversation SET status = 'closed', closed_at = now() - interval '15 days', version = version + 1 WHERE id = ?",
        first.conversationId,
      ),
    ]);
    const later = await written({ from: member.email, inReplyTo: firstId });
    expect(later.started).toBe(true);
    expect(later.conversationId).not.toBe(first.conversationId);
    expect((await conversationRow(first.conversationId))?.status).toBe("closed");
  });

  it("does not let a stranger write into someone else's conversation by quoting its Message-ID", async () => {
    const member = await person();
    const firstId = mid();
    const first = await written({ from: member.email, messageId: firstId });
    const stranger = await written({
      from: `${unique("stranger")}@example.com`,
      inReplyTo: firstId,
      references: firstId,
    });
    expect(stranger.started).toBe(true);
    expect(stranger.conversationId).not.toBe(first.conversationId);
    expect(await messageCount(first.conversationId)).toBe(1);
    // Another member cannot either.
    const otherMember = await person();
    const other = await written({ from: otherMember.email, inReplyTo: firstId });
    expect(other.conversationId).not.toBe(first.conversationId);
  });

  it("threads an unknown sender's answer to their own conversation only", async () => {
    const from = `${unique("stranger")}@example.com`;
    const firstId = mid();
    const first = await written({ from, messageId: firstId });
    const answer = await written({ from, inReplyTo: firstId });
    expect(answer.conversationId).toBe(first.conversationId);
  });

  it("marks a failed sender check, and keeps the mark", async () => {
    const member = await person();
    const firstId = mid();
    const first = await written({ from: member.email, messageId: firstId });
    expect((await conversationRow(first.conversationId))?.sender_unverified).toBe(0);
    const forged = await written({ from: member.email, inReplyTo: firstId, senderCheck: "fail" });
    expect(forged).toMatchObject({ conversationId: first.conversationId, unverified: true });
    expect((await conversationRow(first.conversationId))?.sender_unverified).toBe(1);
    await written({ from: member.email, inReplyTo: firstId, senderCheck: "pass" });
    expect((await conversationRow(first.conversationId))?.sender_unverified).toBe(1);
    const fresh = await written({ from: member.email, senderCheck: "fail" });
    expect((await conversationRow(fresh.conversationId))?.sender_unverified).toBe(1);
  });

  it("keeps an HTML-only message as text", async () => {
    const member = await person();
    const result = await written({
      from: member.email,
      text: null,
      html: '<p>Hello <b>there</b></p><script>alert(1)</script><img src="https://x.example/p.png">',
    });
    const row = await rawSql.first<{ body: string }>(
      "SELECT body FROM core_activity WHERE id = ?",
      result.activityId,
    );
    expect(row?.body).toContain("Hello");
    expect(row?.body).not.toMatch(/<\s*(script|img|p|b)\b/i);
  });
});
