# ADR 2215: The host emails the terms, a contract's end and the last day

Status: accepted, 2026-12-25 (stage 161; [the spec](../stages/161-contracts-notice-and-leaving.md)).
Follows [0645](0645-the-copy-and-the-signed-pdf-host-mail-and-a-second-attachment.md) and
[2202](2202-what-happens-when-a-payment-fails.md).

## Decision

1. **Four emails**, sent by the host: a copy of the terms after joining, a contract about to end, the
   last day with every payment until it, and staff's no with their reason.
2. **Each is a row** (`core_subscription_mail`) written with what it is about, once. It is worded when it
   is sent, and one that is no longer true (they left, or stayed) isn't sent.
3. **They are about somebody's own contract, not news.** Turning marketing off doesn't stop them.
4. **The copy of the terms goes only to somebody with terms**: a contract, notice or a later start.

## Consequences

- They wait, and staff are told, until the business has a way to send email.
- Text messages and phone alerts aren't built for them.
