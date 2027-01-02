// A reply by email from the shared inbox (stage 36 step 2, ADR 0742): what the host decides
// before a staff member's reply goes, and what it writes once it has.
//
// The staff member writes the words. The host decides everything else, from what it holds:
//
// - **Who it goes to:** the conversation's Person, at the Person's own primary address. Never an
//   address from a message, which a stranger wrote, and never one typed in the reply box. An
//   unknown sender's conversation takes no reply until staff link it to a Person.
// - **Where it comes from:** the address replies go from, with the inbox address as Reply-To, so
//   the answer comes straight back to the inbox. Both are the caller's (an admin's settings).
// - **Threading:** In-Reply-To is the last message in the conversation, References the
//   conversation's Message-IDs in order, the subject the conversation's with one "Re:".
// - **What is kept:** the reply is written as an outbound message under the Message-ID it went
//   out with, so the Person's answer finds its conversation (inbox/email-in.ts).
//
// The send itself is the caller's: the email-send gatekeeper in a deployed host, a fake in tests.
// Nothing is written when the send is refused.
import { type CoreDatabase, jsonColumnOf } from "@composable-os/db";
import type { Compilable, Kysely } from "kysely";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { newId } from "../ids.ts";
import { normaliseEmail, normaliseMessageId } from "../sync/signals.ts";
import { MAX_REFERENCES } from "./email-in.ts";
import { messageStatements } from "./index.ts";

/** A reply is at most this long. */
export const MAX_REPLY_CHARS = 50_000;

/** The reply as the host hands it to the mail gatekeeper: every field the host's, but `text`. */
export interface OutgoingReply {
  from: string;
  to: string;
  replyTo: string;
  subject: string;
  text: string;
  /** The Message-ID the host gives it, in angle brackets. */
  messageId: string;
  /** The message it answers, in angle brackets; null for the first message of a conversation. */
  inReplyTo: string | null;
  /** The conversation's Message-IDs, oldest first, in angle brackets. */
  references: string[];
}

export interface ReplyInput {
  conversationId: string;
  /** The staff member's words, as plain text. */
  text: string;
  /** The staff account sending it. */
  userId: string;
  /** The address replies go from (the business's main address). */
  fromAddress: string;
  /** The inbox address answers come back to. */
  inboxAddress: string;
  /** The version the staff member read; the reply is refused if the conversation changed since. */
  expectedVersion?: number;
  now: string;
}

/**
 * Hands the reply to the mail service. Resolves with the Message-ID the service sent it under,
 * if it changed the host's (some services set their own); rejects when the reply did not go.
 */
export type SendReply = (reply: OutgoingReply) => Promise<{ messageId?: string | null }>;

const bracket = (id: string) => `<${id}>`;

/** The subject of a reply: the conversation's, with one "Re:". Line breaks never survive. */
export function replySubject(subject: string | null): string {
  const clean = (subject ?? "").replace(/[\r\n]+/g, " ").trim();
  if (!clean) return "Re:";
  return /^re:/i.test(clean) ? clean : `Re: ${clean}`;
}

/**
 * Works out the reply to a conversation: who it goes to and its threading headers. Refuses a
 * conversation that is not email, has no Person, or whose Person has no address.
 */
export async function prepareReply(
  db: Kysely<CoreDatabase>,
  input: ReplyInput,
): Promise<{
  reply: OutgoingReply;
  conversation: Parameters<typeof messageStatements>[1]["conversation"];
}> {
  const text = input.text.replace(/\r\n/g, "\n").trim();
  if (!text) throw new ValidationError("Write a reply first", { field: "text" });
  if (text.length > MAX_REPLY_CHARS) {
    throw new ValidationError("The reply is too long", { field: "text" });
  }
  const from = normaliseEmail(input.fromAddress);
  const replyTo = normaliseEmail(input.inboxAddress);
  if (!from || !replyTo) {
    throw new ValidationError("Set the inbox's addresses before replying by email", {
      reason: "inbox_address_missing",
    });
  }
  const conversation = await db
    .selectFrom("core_conversation")
    .select(["id", "version", "person_id", "assignee_id", "status", "channel", "subject"])
    .where("id", "=", input.conversationId)
    .executeTakeFirst();
  if (!conversation) throw new NotFoundError("conversation", input.conversationId);
  if (input.expectedVersion !== undefined && input.expectedVersion !== conversation.version) {
    throw new ConflictError("The conversation changed since you read it. Read it again.", {
      reason: "conversation_changed",
      version: conversation.version,
    });
  }
  if (conversation.channel !== "email") {
    throw new ValidationError("This conversation is not by email", { reason: "not_email" });
  }
  if (!conversation.person_id) {
    throw new ValidationError("Link this conversation to a person before you reply", {
      reason: "unknown_sender",
    });
  }
  // The Person's own address, as the business holds it. Never the address a message came from.
  const address = await db
    .selectFrom("core_person_emails")
    .select("email")
    .where("person_id", "=", conversation.person_id)
    .where("live", "=", 1)
    .orderBy("is_primary", "desc")
    .orderBy("position")
    .limit(1)
    .executeTakeFirst();
  const to = normaliseEmail(address?.email);
  if (!to) {
    throw new ValidationError("This person has no email address", { reason: "no_address" });
  }

  const messages = await db
    .selectFrom("core_activity")
    .select(["external_key", "payload"])
    .where("conversation_id", "=", conversation.id)
    .where("type", "=", "email")
    .where("external_key", "like", "email:%")
    .orderBy("occurred_at", "desc")
    .orderBy("id", "desc")
    .limit(MAX_REFERENCES)
    .execute();
  const ids = messages
    .map((m) => normaliseMessageId(m.external_key?.slice("email:".length)))
    .filter((id): id is string => id !== null)
    .reverse();
  // What the first message itself referred to opens the chain, so a mail app that threads by
  // References alone still joins the reply to the Person's own thread.
  const first = messages.at(-1);
  const earlier = first ? referencesOf(jsonColumnOf(db, first.payload)) : [];
  const references = [...new Set([...earlier, ...ids])].slice(-MAX_REFERENCES);

  const domain = from.slice(from.lastIndexOf("@") + 1);
  return {
    conversation,
    reply: {
      from,
      to,
      replyTo,
      subject: replySubject(conversation.subject),
      text,
      messageId: bracket(`${newId("activity").toLowerCase()}@${domain}`),
      inReplyTo: ids.length ? bracket(ids[ids.length - 1] as string) : null,
      references: references.map(bracket),
    },
  };
}

/** The Message-IDs an inbound message's payload kept of its References (written by the host). */
function referencesOf(payload: unknown): string[] {
  const list = (payload as { references?: unknown } | null)?.references;
  if (!Array.isArray(list)) return [];
  return list
    .map((id) => (typeof id === "string" ? normaliseMessageId(id) : null))
    .filter((id): id is string => id !== null);
}

/**
 * Sends a staff member's reply and writes it on the conversation. The send comes first: a reply
 * that was refused is not written. Returns the message's id and what went out.
 */
export async function sendReply(
  db: Kysely<CoreDatabase>,
  batch: (statements: Compilable[]) => Promise<unknown>,
  send: SendReply,
  input: ReplyInput,
): Promise<{ activityId: string; reply: OutgoingReply; version: number }> {
  const { reply, conversation } = await prepareReply(db, input);
  const sent = await send(reply);
  // The Message-ID it really went out under: the Person's answer will name that one.
  const messageId = normaliseMessageId(sent.messageId) ?? normaliseMessageId(reply.messageId);
  const written = await messageStatements(db, {
    conversation,
    type: "email",
    direction: "outbound",
    subject: reply.subject,
    body: reply.text,
    payload: {
      from: reply.from,
      messageId,
      references: reply.references.map((id) => normaliseMessageId(id)),
      delivery: "sent",
    },
    externalKey: messageId ? `email:${messageId}` : null,
    authorUserId: input.userId,
    authorActor: "human",
    now: input.now,
  });
  await batch(written.statements);
  return { activityId: written.activityId, reply, version: written.version };
}
