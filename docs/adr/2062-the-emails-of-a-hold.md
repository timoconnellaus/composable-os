# ADR 2062: The emails of a hold

Status: accepted, 2026-12-25 (stage 146).

## Context

A person put on hold is told, in words staff can change first, and told again when they can book.
A booking pack's routine email can't carry it: a hold belongs to no pack, and its words are written
by staff for one person.

## Decision

1. Both emails are the host's own mail, as a request to a parent is
   ([ADR 0644](0644-enforcement-nobody-pays-or-books-without-what-is-due.md)): one row per send, sent
   by the runner's minute step, one idempotency key, never tried again when the outcome is unknown.
2. The first is what staff read in the preview, or what they wrote in its place. Leaving the
   message out tells nobody, now or at the end.
3. The second says "You can book again." It is sent when the hold ends, by its date or by staff.
   It is not sent when another hold still stops them, or when the hold was ended before the first
   email went.
4. A child is not written to. Their parents or guardians linked at that moment are.
5. The end of a hold does not depend on either email.
