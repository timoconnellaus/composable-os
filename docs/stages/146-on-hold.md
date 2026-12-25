# Stage 146: On hold

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md) (On hold, Booking limit),
stage [31](31-bookings.md), stage [44](44-agreements.md), ADRs
[0503](../adr/0503-time-windows-and-staff-only-on-the-transition-engine.md),
[0520](../adr/0520-a-waitlist-on-a-claimant.md),
[0540](../adr/0540-the-family-link.md) and
[0644](../adr/0644-enforcement-nobody-pays-or-books-without-what-is-due.md).

## Status

**Spec agreed (owner, 2026-12-25).** Piece 06 of the gym app plan. Numbers: migrations 2260 to 2269,
ADRs 2060 to 2069.

- **All steps** — built — PR #1318 — On hold: one question that says whether a person may book, holds and their emails, booking anyway, what one person can book, money owed, the staff's screens; migration 2260, ADRs 2060-2063

## Goal

A business has one way to stop a person booking, or coming in, with a reason the person can read
and an end. Every later rule that stops someone (a health answer, a suspension, missed classes, the
door) adds a reason to the same list. It never writes a refusal of its own.

## What it is

1. **A hold** (`core_person_stop`, "on hold" on screens): the person, its kind (staff, health,
   suspended, missed, owing, other), the words the person reads, a private note, from and until (a
   day, or until staff end it), what it covers (bookings, the door, or both), who set it and who
   ended it. Several can be live. The latest end wins.
2. **One question** the host answers about a person at a time: may they book, may they come in, and
   if not, the list of reasons, each with its sentence and the step that fixes it.
3. **Asked wherever someone is booked:** by the member, a parent, staff or an AI, for a class or a
   one-to-one session, a drop-in, a place on the waitlist, a move from the waitlist, and a booking
   that repeats. A member is refused with the sentence. Staff see it and can book them anyway,
   with a reason that is kept.
4. **Starting a hold says first what it does:** what they can't do and from when, each booking that
   would be cancelled, and the message they will get, which staff can change. What they pay keeps
   going, or pauses.
5. **It ends by itself** at its date, and the person is told they can book again.
6. **What one person can book:** only chosen class types, or only certain hours, until a date. Their
   membership and price don't change.
7. **It is shown** at the top of the person's page and beside their name on a class list. People
   who may not know why see "On hold" and nothing else.
8. **Money owed** as a reason the host works out, off to start: "Money owed for more than 7 days
   stops bookings."

## Words

- A member: "Bookings are on hold until Tue 16 Feb." then the reason, then what to do.
- A limit: "Talk to the desk before you book this one."

## Not here

The reasons themselves: health answers (piece 37), suspensions (40), missed classes (24) and the
door (29). Hours the business is staffed (05) can be offered as a limit once they exist.

## Acceptance criteria

1. A held member is refused everywhere with the same sentence, and can still open their account, pay
   and read messages.
2. A hold with an end date ends on the minute, and booking needs no job to have run.
3. The private note never reaches the member, a coach without the right, a tablet or an AI.
4. A child on hold doesn't stop the parent.
5. Merging two people keeps the live hold. Erasing one removes it.

## Note (2026-12-25, stage 169)

The door asks this question now, with the place and the time (ADR 2291). A hold that covers the door
stops the code and the check-in tablet.
