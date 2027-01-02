// Stage 36 step 2 (ADR 0742): a reply by email from the shared inbox, against real Postgres and a
// fake mail service. The host chooses the recipient and the headers; the staff member the words.

import { beforeAll, describe, expect, it } from "vitest";
import { type InboundEmail, receiveInboundEmail } from "../src/inbox/email-in.ts";
import {
  type OutgoingReply,
  type ReplyInput,
  replySubject,
  sendReply,
} from "../src/inbox/email-out.ts";
import { type ActingUser, ConflictError, invoke, ValidationError } from "../src/index.ts";
import { rawSql } from "./database.ts";
import { context, createUser, db, unique } from "./helpers.ts";

let admin: ActingUser;

beforeAll(async () => {
  admin = await createUser("admin");
});

const INBOX = "hello@inbox.example.com";
const MAIN = "hello@gym.example.com";
const mid = () => `<${unique("msg")}@mail.example.com>`;
const batch = (statements: Parameters<typeof db.batch>[0]) => db.batch(statements);

async function person() {
  const email = `${unique("m")}@example.com`;
  const created = await invoke(
    "person.create",
    { displayName: unique("Member"), emails: [{ email }] },
    context(admin),
  );
  return { id: created.id, email };
}

async function receive(mail: Partial<InboundEmail> & { from: string }) {
  const result = await receiveInboundEmail(db.query, batch, {
    inboxAddress: INBOX,
    subject: "About my booking",
    text: "Hello, can I move my class?",
    messageId: mid(),
    now: new Date().toISOString(),
    ...mail,
  });
  if (result.outcome !== "written") throw new Error(`not written: ${result.reason}`);
  return result;
}

/** A fake mail service: keeps what it was handed. */
function outbox(answer: { messageId?: string } = {}) {
  const sent: OutgoingReply[] = [];
  return {
    sent,
    send: async (reply: OutgoingReply) => {
      sent.push(reply);
      return answer;
    },
  };
}

const reply = (conversationId: string, more: Partial<ReplyInput> = {}): ReplyInput => ({
  conversationId,
  text: "Yes, I have moved you to Thursday.",
  userId: admin.id,
  fromAddress: MAIN,
  inboxAddress: INBOX,
  now: new Date().toISOString(),
  ...more,
});

describe("a reply by email", () => {
  it("goes to the Person from the business's address, threaded, and is written on the conversation", async () => {
    const member = await person();
    const firstId = mid();
    const first = await receive({
      from: member.email,
      messageId: firstId,
      references: "<earlier@their.example>",
    });
    const mail = outbox();
    const result = await sendReply(db.query, batch, mail.send, reply(first.conversationId));
    expect(mail.sent).toHaveLength(1);
    expect(mail.sent[0]).toMatchObject({
      from: MAIN,
      to: member.email,
      replyTo: INBOX,
      subject: "Re: About my booking",
      text: "Yes, I have moved you to Thursday.",
      inReplyTo: firstId,
      references: ["<earlier@their.example>", firstId],
    });
    expect(mail.sent[0]?.messageId).toMatch(/^<[^<>\s]+@gym\.example\.com>$/);
    const row = await rawSql.first<{ author_user_id: string; body: string; payload: unknown }>(
      "SELECT author_user_id, body, payload FROM core_activity WHERE id = ?",
      result.activityId,
    );
    expect(row).toMatchObject({ author_user_id: admin.id, body: mail.sent[0]?.text });
    const conversation = await rawSql.first<{ replied: boolean }>(
      "SELECT first_reply_at IS NOT NULL AND last_reply_at IS NOT NULL AS replied FROM core_conversation WHERE id = ?",
      first.conversationId,
    );
    expect(conversation?.replied).toBe(true);
  });

  it("brings the member's answer back to the same conversation", async () => {
    const member = await person();
    const first = await receive({ from: member.email });
    const mail = outbox();
    await sendReply(db.query, batch, mail.send, reply(first.conversationId));
    const answer = await receive({ from: member.email, inReplyTo: mail.sent[0]?.messageId });
    expect(answer).toMatchObject({ started: false, conversationId: first.conversationId });
    // The next reply answers their answer and carries the whole chain.
    await sendReply(db.query, batch, mail.send, reply(first.conversationId));
    expect(mail.sent[1]?.references).toHaveLength(3);
    expect(mail.sent[1]?.references[1]).toBe(mail.sent[0]?.messageId);
  });

  it("threads on the Message-ID the mail service sent it under", async () => {
    const member = await person();
    const first = await receive({ from: member.email });
    const service = `<${unique("ses")}@mail-service.example>`;
    const mail = outbox({ messageId: service });
    await sendReply(db.query, batch, mail.send, reply(first.conversationId));
    const answer = await receive({ from: member.email, inReplyTo: service });
    expect(answer.conversationId).toBe(first.conversationId);
  });

  it("goes to the Person's own address, not the address a message came from", async () => {
    const member = await person();
    const firstId = mid();
    const first = await receive({ from: member.email, messageId: firstId });
    // A forged message joins the conversation, marked; the reply still goes to the member.
    const forged = await receive({ from: member.email, senderCheck: "fail", inReplyTo: firstId });
    expect(forged.conversationId).toBe(first.conversationId);
    const mail = outbox();
    await sendReply(db.query, batch, mail.send, reply(first.conversationId));
    expect(mail.sent[0]?.to).toBe(member.email);
  });

  it("refuses an unknown sender's conversation, an empty reply and a stale read, and sends nothing", async () => {
    const stranger = await receive({ from: `${unique("stranger")}@example.com` });
    const mail = outbox();
    await expect(
      sendReply(db.query, batch, mail.send, reply(stranger.conversationId)),
    ).rejects.toBeInstanceOf(ValidationError);
    const member = await person();
    const known = await receive({ from: member.email });
    await expect(
      sendReply(db.query, batch, mail.send, reply(known.conversationId, { text: "  \n " })),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      sendReply(db.query, batch, mail.send, reply(known.conversationId, { expectedVersion: 0 })),
    ).rejects.toBeInstanceOf(ConflictError);
    await expect(
      sendReply(db.query, batch, mail.send, reply(known.conversationId, { fromAddress: "" })),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(mail.sent).toHaveLength(0);
  });

  it("writes nothing when the mail service refuses the reply", async () => {
    const member = await person();
    const first = await receive({ from: member.email });
    const refuse = async () => {
      throw new Error("refused");
    };
    await expect(sendReply(db.query, batch, refuse, reply(first.conversationId))).rejects.toThrow(
      "refused",
    );
    const count = await rawSql.first<{ n: number }>(
      "SELECT count(*) AS n FROM core_activity WHERE conversation_id = ?",
      first.conversationId,
    );
    expect(Number(count?.n)).toBe(1);
  });

  it("keeps a subject to one line with one Re:", () => {
    expect(replySubject("Re: Hello")).toBe("Re: Hello");
    expect(replySubject("Hello\r\nBcc: someone@example.com")).toBe(
      "Re: Hello Bcc: someone@example.com",
    );
    expect(replySubject(null)).toBe("Re:");
  });
});
