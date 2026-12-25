# ADR 2391: A reminder says what somebody still needs

Status: accepted, 2026-12-25 (stage 179). Amends [ADR 0590](0590-routine-mail.md) and builds on
[ADR 2390](2390-a-business-says-what-to-bring-and-the-host-asks.md).

## Context

A reminder that lists everything a class needs is read once and ignored after. Somebody who said they
have socks should not be told to bring socks. A routine email shows only values a person wrote, and
its slots could show a field but not work anything out.

## Decision

1. **A slot may be `{ bring: "gear" | "know" }`.** The host words it from the record's `bringOf`.
   `gear` lists only what this person still needs: what they have not said, and what is waiting for
   them at the desk with what it costs. It never lists what they said they have, or what they said
   they would go without. `know` is the "Good to know" lines, with today's numbers in them.
2. **`of`** names the relation to follow where the record keeps no answers (a ticket's `event`).
3. **`setting`** names a true or false setting of the pack. Off, the slot is empty. "Say what to bring
   in the reminder" is on to begin with.
4. **An empty slot leaves its part of the message out**, as any optional part does.
5. **Every name and line shown carries a person's mark**, as ADR 0590 asks of every value. A document
   given whole to a tool a person used (the "Good to know" lines) is now marked as one value, and a
   document is compared with its keys in one order, because the database gives them back in its own.

## Consequences

Gear added to a class after somebody booked shows in their reminder as not said yet. Lines written by
an automation or the assistant do not reach an email until a person saves them.
