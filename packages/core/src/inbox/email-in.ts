// Email into the shared inbox (stage 36 step 2, ADR 0741): what the host does with one message
// the inbound gatekeeper hands it.
//
// A message is written by a stranger. Everything in it is data: its text is kept as text (an HTML
// part is reduced to text, never stored to be shown), its links are not followed, and nothing in
// it chooses where it lands. Where it lands is decided here, from what the host already holds:
//
// - **The same message twice** (a second delivery, or one a connected mailbox already synced)
//   writes nothing: `external_key` is `email:<Message-ID>`, unique.
// - **An automated sender or a bounce** writes nothing. The inbox is for people who write.
// - **The Person** is whoever holds the sender's address, if exactly one live Person does. An
//   address two people share, or nobody holds, is an unknown sender: nothing is made or guessed.
// - **Threading** is by In-Reply-To and References against the Message-IDs already in a
//   conversation, and only into a conversation that is the sender's own (its Person, or the same
//   unknown address). Quoting someone else's Message-ID starts a new conversation: it cannot put
//   words into theirs.
// - **A conversation closed longer than the reopen window** is left closed; the message starts a
//   new one.
// - **A failed sender check** still matches, and marks the conversation "unverified sender". A
//   reply goes only to the Person's own address, whatever the message claimed.
import type { CoreDatabase } from "@composable-os/db";
import type { Compilable, Kysely } from "kysely";
import { jsonList } from "../records/common.ts";
import {
  htmlToText,
  isAutomatedAddress,
  isBounce,
  normaliseEmail,
  normaliseMessageId,
  parseMessageIds,
} from "../sync/signals.ts";
import { messageStatements, newConversationStatement, senderHash } from "./index.ts";

/** A closed conversation reopens on a new message for this long; later, a new one starts. */
export const REOPEN_WINDOW_DAYS = 14;

/** At most this many Message-IDs of a References header are read and kept. */
export const MAX_REFERENCES = 50;

/** What the forwarding mailbox or the gatekeeper recorded of the sender check. */
export type SenderCheck = "pass" | "fail" | "none";

export interface InboundEmail {
  /** The inbox address the message came to. */
  inboxAddress: string;
  /** The From address, as the message states it. */
  from: string;
  subject?: string | null;
  /** The plain text part. */
  text?: string | null;
  /** The HTML part: read only when there is no text part, and only as text. */
  html?: string | null;
  /** The Message-ID header. */
  messageId?: string | null;
  inReplyTo?: string | null;
  references?: string | null;
  /** `fail` marks the conversation "unverified sender"; `none` (no result recorded) does not. */
  senderCheck?: SenderCheck;
  /** The message says a machine sent it (an Auto-Submitted header other than `no`). */
  autoSubmitted?: boolean;
  /** Where the caller stored the full body, if it did. */
  bodyRef?: string | null;
  now: string;
}

export type InboundEmailResult =
  | { outcome: "ignored"; reason: "no_sender" | "automated" | "duplicate" }
  | {
      outcome: "written";
      conversationId: string;
      activityId: string;
      /** A conversation this message started, rather than joined. */
      started: boolean;
      personId: string | null;
      unverified: boolean;
    };

const DAY_MS = 86_400_000;

/**
 * Writes one inbound email into the inbox: onto its conversation, or a new one. Nothing else is
 * made: no Person, no lead. Safe to call again with the same message.
 */
export async function receiveInboundEmail(
  db: Kysely<CoreDatabase>,
  batch: (statements: Compilable[]) => Promise<unknown>,
  mail: InboundEmail,
): Promise<InboundEmailResult> {
  const from = normaliseEmail(mail.from);
  if (!from) return { outcome: "ignored", reason: "no_sender" };
  if (mail.autoSubmitted || isAutomatedAddress(from) || isBounce(from, mail.subject)) {
    return { outcome: "ignored", reason: "automated" };
  }

  const messageId = normaliseMessageId(mail.messageId);
  const externalKey = messageId ? `email:${messageId}` : null;
  const written = async () =>
    externalKey
      ? await db
          .selectFrom("core_activity")
          .select("id")
          .where("external_key", "=", externalKey)
          .executeTakeFirst()
      : undefined;
  if (await written()) return { outcome: "ignored", reason: "duplicate" };

  const people = await db
    .selectFrom("core_person_emails as e")
    .innerJoin("core_person as p", "p.id", "e.person_id")
    .select(["p.id", "p.display_name"])
    .where("e.email", "=", from)
    .where("e.live", "=", 1)
    .limit(2)
    .execute();
  // An address two people hold names neither: staff decide whose it is.
  const person = people.length === 1 ? people[0] : undefined;
  const unverified = mail.senderCheck === "fail";

  const referenced = [
    ...new Set([...parseMessageIds(mail.inReplyTo), ...parseMessageIds(mail.references)]),
  ].slice(-MAX_REFERENCES);
  const conversation = await threadOf(db, referenced, person?.id ?? null, from, mail.now);

  const statements: Compilable[] = [];
  let target: Parameters<typeof messageStatements>[1]["conversation"];
  if (conversation) {
    target = conversation;
  } else {
    const created = await newConversationStatement(db, {
      channel: "email",
      personId: person?.id ?? null,
      senderAddress: person ? null : from,
      inboxAddress: normaliseEmail(mail.inboxAddress),
      subject: mail.subject ?? null,
      senderUnverified: unverified,
      now: mail.now,
    });
    statements.push(created.statement);
    target = {
      id: created.id,
      version: 0,
      person_id: person?.id ?? null,
      assignee_id: null,
      status: "open",
    };
  }

  const message = await messageStatements(db, {
    conversation: target,
    type: "email",
    direction: "inbound",
    subject: mail.subject ?? null,
    body: textOf(mail),
    payload: {
      from,
      messageId,
      references: referenced,
      senderCheck: mail.senderCheck ?? "none",
    },
    externalKey,
    bodyRef: mail.bodyRef ?? null,
    senderName: person?.display_name ?? null,
    now: mail.now,
  });
  statements.push(...message.statements);
  // The mark stays once set: a later message that passes does not vouch for an earlier one.
  if (conversation && unverified && !conversation.sender_unverified) {
    statements.push(
      db
        .updateTable("core_conversation")
        .set({ sender_unverified: 1, version: message.version + 1 })
        .where("id", "=", conversation.id),
    );
  }

  try {
    await batch(statements);
  } catch (error) {
    // The same message delivered twice at once: the other delivery won the unique key.
    if (await written()) return { outcome: "ignored", reason: "duplicate" };
    throw error;
  }
  return {
    outcome: "written",
    conversationId: target.id,
    activityId: message.activityId,
    started: !conversation,
    personId: person?.id ?? null,
    unverified,
  };
}

/** The message's words as plain text: the text part, else the HTML part reduced to text. */
function textOf(mail: InboundEmail): string | null {
  const text = mail.text?.trim() ? mail.text : mail.html ? htmlToText(mail.html) : "";
  return text.trim() ? text : null;
}

/**
 * The conversation a reply belongs to: the latest email conversation holding one of the
 * Message-IDs it answers, if it is the sender's own and not closed past the reopen window.
 */
async function threadOf(
  db: Kysely<CoreDatabase>,
  referenced: readonly string[],
  personId: string | null,
  from: string,
  now: string,
) {
  if (!referenced.length) return undefined;
  const rows = await db
    .selectFrom("core_activity as a")
    .innerJoin("core_conversation as c", "c.id", "a.conversation_id")
    .select([
      "c.id",
      "c.version",
      "c.person_id",
      "c.assignee_id",
      "c.status",
      "c.sender_hash",
      "c.sender_unverified",
      "c.closed_at",
    ])
    .where("a.external_key", "in", jsonList(referenced.map((id) => `email:${id}`)))
    .where("c.channel", "=", "email")
    .orderBy("a.occurred_at", "desc")
    .limit(MAX_REFERENCES)
    .execute();
  if (!rows.length) return undefined;
  const hash = personId ? null : await senderHash(from);
  const cutoff = Date.parse(now) - REOPEN_WINDOW_DAYS * DAY_MS;
  return rows.find((c) => {
    const own = personId ? c.person_id === personId : !c.person_id && c.sender_hash === hash;
    const open = c.status !== "closed" || !c.closed_at || new Date(c.closed_at).getTime() >= cutoff;
    return own && open;
  });
}
