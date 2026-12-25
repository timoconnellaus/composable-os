# Stage 152: One to ones a member books

Read first: [`AGENTS.md`](../../AGENTS.md), [`skills/product-gym/SKILL.md`](../../skills/product-gym/SKILL.md),
[stage 49](49-appointments.md) (appointments; this is its step 6), ADRs
[0762](../adr/0762-open-hours-and-free-times.md) (free times),
[0764](../adr/0764-appointments-in-the-bookings-pack.md) (appointments),
[0494](../adr/0494-which-holder-pays-and-what-happens-to-uses.md) (what pays) and
[0503](../adr/0503-time-windows-and-staff-only-on-the-transition-engine.md) (what a customer may do to their own),
and this stage's: [2120](../adr/2120-lengths-uses-and-paying-at-the-business.md),
[2121](../adr/2121-a-customer-picks-the-time-and-moves-their-own.md),
[2122](../adr/2122-what-pays-is-told-before-booking.md) and
[2123](../adr/2123-one-to-ones-in-bookings.md). The drawings are in
[`.kim/mockups/gym/coaching/`](../../.kim/mockups/gym/coaching/); code: `packs/bookings/one-to-ones.ts`.

Status: **spec agreed** (owner, 2026-12-25). Progress is in the Status section.

## Goal

A member books personal training, an assessment, a private lesson or a massage themselves, on their
phone or on the website: which one, how long, which coach, a time, and what pays. Their pack or
membership pays, or they pay at the gym when the gym allows it. A coach sees their own day and marks
it. The gym sets each one to one up on one screen. One already set up for the desk stays the desk's
until the gym turns it on.

## What a member can do

- See the one to ones the gym has opened, each with its photo, words, lengths and "from" price.
- Choose who it is for (themselves, or a child linked to them), how long, and a coach or "Anyone
  free". A coach who costs more says so ("$10 more").
- See the days that have a time and the times on each. A day without one says so and offers the
  next day that has one.
- Check it before booking: what it uses ("10 pack, 6 left, 5 after this"), or what to pay at the gym,
  and until when it is free to cancel.
- Move or cancel it. Both are free until the same moment. After it a cancel uses the session, which
  is said before they confirm, and a move is refused.

## What the host enforces

The same for the app, the website, the desk and the assistant:

| Rule | Where it is |
| --- | --- |
| A coach teaching, off shift, on time off or with someone else is never offered or booked | `staffed` (ADRs 0763, 0764) |
| Two people press Book on one time: one gets it | The shift's claim, a unique index |
| The length is one of the service's own, and its minutes and price are read, not sent | `staffed.open.length.choice` (ADR 2120) |
| A longer one uses more than one session, and gives back as many | `allowance.spends.units` (ADR 2120) |
| Paid at the gym only where the service allows it | `allowance.spends.owed` (ADR 2120) |
| Only for themselves or a child staff linked to them, from what that person holds | `customer`, the allowance (ADRs 0540, 0494) |
| On hold, outside what they can book, or the wrong age: neither booked nor moved, and what is booked stays. No date of birth held: asked for in place. A coach is told to ask the desk, which may go ahead | `personRules`, `agesOf` (ADRs 2060, 2041) |
| How far ahead, how late, and until when a cancel or a move is free | `states` windows (ADRs 0503, 2121) |

## Settings

Each is on the one to one; empty uses the gym's own, set in Class settings.

| Setting | Starts as |
| --- | --- |
| Lengths and prices, and how many sessions each uses | One length, no price, one session |
| Who gives it, and what each costs on top | Nobody |
| Booked in the app and on the website | Off until the gym saves it as on |
| How far ahead | 28 days |
| How late | 12 hours before |
| Free to cancel or move until | 24 hours before; after that it uses the session |
| Paid by | A pass or membership that covers it. Pay at the gym is off |
| Room, gap after, by video and its link | None, none, off |

## Messages

One to one messages are three routine emails, each also a text and a push where the gym turns them on:
booked or moved (with a calendar file), changed or cancelled by the gym, and a reminder. As with
classes, none goes until a person connects the gym's email to them.

## Not here

Steps in a late cancel, a price for two, a member price, a weekly repeat and covering a coach (piece
34); ages (piece 04) and a member's status (piece 06), which the host checks as a one to one is made;
paying by card in the app or on the website (stage 49 step 8, piece 31); what someone needs before
they can book (piece 17).

## Acceptance criteria

1. Two members press Book on the last 6:30 am at the same moment: one gets it, the other is told and
   shown what is left that day.
2. A coach who is teaching, on time off or off shift is never offered.
3. A 60-minute booking on a 10 pack that says "uses 2" takes 2, and gives 2 back when it is cancelled
   in time.
4. A parent books for their child, with the child's pack, and nobody else's child.
5. A coach cannot open, mark or list another coach's one to ones.
6. A one to one set up before this stage is not offered to members until a person turns it on.
7. Someone who has never been a member books one the gym lets people pay for at the gym.
8. A one to one is priced on its own and included for those whose membership covers it.

## Suggested build order

1. **The rules underneath**: lengths, sessions used, paid at the business, a customer's own move, and
   what pays told before booking.
2. **The booking actions**: the member's, the coach's, the desk's and the set-up's.
3. **Messages**: booked, moved, changed, cancelled and the reminder.
4. **The screens**: the phone, the website, the coach's day and the set-up.

## Status

- **Step 1** — built — PR #1322 — The rules underneath: more than one length, sessions used, paid on the
  day, a customer's own move and what pays told first. Migration 2320, ADRs 2120 to 2122.

- **Step 2** — built — PR #1322 — The booking actions: the member's, the coach's own, the desk's and the
  set-up's. Only a person at the screen saves a set-up. ADR 2123.

- **Step 3** — built — PR #1322 — Messages: booked or moved with a calendar file, changed or cancelled by
  the gym, and the reminder. Off until a person connects the gym's email, as a class's are.

- **Step 4** — built — PR #1322 — The screens: the phone, the website and My account, the coach's day and the
  set-up under Class settings; demo data. On the phone one
  already booked opens from the Calendar tab (stage 142). A real phone is not tried yet.
