# ADR 0742: Replies by email from the inbox: the host chooses everything but the words

Status: proposed, 2026-12-22 (stage 36, build step 2, the host's side; the send gatekeeper's
headers and the `message.send` operation are not built yet). Builds on ADRs
[0740](0740-conversations-messages-as-activities-and-private-conversations.md) (the host's
message writer), [0741](0741-email-into-the-inbox.md) (email in) and
[0111](0111-outbound-actions-in-the-approval-queue.md) (a person's own send is not queued). No
migration.

## Context

A staff member answers a conversation from the inbox. The spec's rule is that the reply goes on
the conversation's channel, from the inbox's own address, to the conversation's Person, never to
an address typed in the box. The messages in the conversation were written by strangers, so
nothing in them may choose where a reply goes either.

## Decision

**One function sends a reply and writes it:** `sendReply` (`packages/core/src/inbox/email-out.ts`).
The staff member gives the words. The host decides the rest.

**The recipient is the Person's own primary address,** as the business holds it. It is never the
From of a message in the conversation: a forged message that joined the conversation (ADR 0741)
cannot draw a reply to its sender. An unknown sender's conversation takes no reply until staff
link it to a Person.

**It goes from the business's address, with the inbox address as Reply-To,** so the answer comes
back to the inbox. Both addresses are the caller's, from an admin's settings.

**Threading is the host's.** In-Reply-To names the last email in the conversation. References
lists what the first message referred to, then the conversation's Message-IDs in order, at most
50. The subject is the conversation's with one "Re:", on one line.

**The reply is kept under the Message-ID it went out with.** The host makes a Message-ID on the
sending address's domain. A mail service that sends under its own Message-ID answers with it, and
that one is kept instead. The Person's answer names it, and joins the conversation.

**The send comes first.** A refused reply is not written. The mail service is passed in: the
email-send gatekeeper in a deployed host, a fake in tests.

## Consequences

- A Person with no address cannot be replied to by email; staff add one first.
- If the send succeeds and the write then fails, the reply went out but is not on the
  conversation. The operation built around this function should report that to the sender. A
  retry would send it twice, so it must not retry by itself.
- A send whose result is unknown (the service did not answer) is treated as refused here. The
  operation should say "it may have gone", as the gatekeeper's outcome allows.
- Still to build: In-Reply-To, References and Reply-To in `packages/gatekeeper-email-send` with
  a kind for inbox replies (ADR 0111 gets its dated note then), the `message.send` and
  `conversation.start` operations for a person only, `delivery.update`, refusing a hard-bounced
  address, and the auto-acknowledgement.
