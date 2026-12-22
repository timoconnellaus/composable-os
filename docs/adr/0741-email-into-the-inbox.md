# ADR 0741: Email into the inbox: where a stranger's message lands

Status: proposed, 2026-12-22 (stage 36, build step 2, the host's side; the gatekeeper's hook is
not bound yet). Builds on ADRs
[0740](0740-conversations-messages-as-activities-and-private-conversations.md) (conversations and
the host's message writer), [0112](0112-email-calendar-sync-service.md) (email activities, their
`external_key`) and [0320](0320-erase-reaches-every-store.md) (erase). No migration.

## Context

The spec decides that email reaches the inbox by forwarding (decision 3): the business forwards a
copy of its mail to an inbox address the inbound gatekeeper receives. Whoever writes to that
address chooses every word of the message, its From line and its headers. The host has to decide
which conversation the message belongs to without letting the message decide it.

## Decision

**One function writes an inbound email:** `receiveInboundEmail`
(`packages/core/src/inbox/email-in.ts`). It takes a message the gatekeeper has already parsed and
writes it with the host's message writer (ADR 0740). It makes no Person and no lead.

**The message is data.** Its text is kept as text. An HTML part is read only when there is no
text part, and is reduced to text before it is kept. The host follows no link in it.

**The same message is written once.** The activity's `external_key` is `email:<Message-ID>`, the
key synced mail uses, so a second delivery, or a message a connected mailbox already brought in,
writes nothing.

**Automated senders are left out:** an automated address or a bounce (the tests synced mail
uses), or a message that says a machine sent it. The inbox is for people who write.

**The Person is whoever holds the sender's address.** If no live Person holds it, the conversation
is an unknown sender's, and staff link it or make a Person. If two hold it, it is also unknown:
staff decide whose it is.

**A reply joins a conversation only if it is the sender's own.** Threading reads In-Reply-To and
References against the Message-IDs already in email conversations, and takes the latest
conversation that belongs to the same Person (or, for an unknown sender, the same address).
Quoting a Message-ID from someone else's conversation starts a new conversation. Without this
rule, anyone who had seen one Message-ID could put words into another person's conversation and
onto their timeline.

**A conversation closed for more than 14 days stays closed,** and the message starts a new one
(the spec's reopen window). The window is a constant until Settings → Inbox holds it.

**A failed sender check still matches, and marks the conversation "unverified sender".** The mark
stays once set: a later message that passes does not vouch for an earlier one. The caller passes
the result (`pass`, `fail` or `none`); `none`, where nothing recorded a result, does not mark,
because forwarding often removes the result and marking every forwarded message would make the
mark mean nothing. Replies go only to the Person's own address, whatever a message claimed.

## Consequences

- A member who writes from a second address they have not given the business starts as an
  unknown sender. Staff link the conversation, which is the spec's rule.
- A forged From with a failed check lands on the Person's timeline, marked. Leaving it out would
  lose real mail from badly set-up senders. This is the spec's choice and can be changed in one
  place.
- Still to build in step 2: binding the hook in the email gatekeeper and reading the forwarding
  mailbox's check result (ADR 0112 gets its dated note then), the `inbound.email` operation, full
  bodies and attachments, the reply token in the Reply-To address, and replies out (ADR 0742).
