# Stage 158: Rooms members book

Read first: [`AGENTS.md`](../../AGENTS.md), [`skills/product-gym/SKILL.md`](../../skills/product-gym/SKILL.md),
[stage 57](57-events-venue-hire.md) (venue hire, which shares the room record), ADRs
[0765](../adr/0765-occupies-the-claim-on-a-thing.md) (the claim on a room),
[0763](../adr/0763-the-customers-check-on-a-free-time.md) (a customer's free time),
[2051](../adr/2051-a-thing-that-keeps-hours.md) (a room's hours) and this stage's:
[2180](../adr/2180-a-room-shared-by-the-place.md),
[2181](../adr/2181-a-customer-books-a-rooms-free-time.md),
[2182](../adr/2182-a-plan-counts-room-bookings-apart.md) and
[2183](../adr/2183-rooms-members-book-in-bookings.md). The drawings are in
[`.kim/mockups/gym/plans/`](../../.kim/mockups/gym/plans/); code: `packs/bookings/rooms.ts`.

Status: **spec agreed** (owner, 2026-12-25). Progress is in the Status section.

## Goal

A member books a sauna, a recovery room, a studio or a court themselves, on their phone or on the
website: the whole room or a place in it, how long, and when. It is in their calendar with their
classes. The gym sets each room up on one screen and sees every room's day at the desk.

## What a member can do

- See the rooms the gym has opened, each with its photo, how many it fits and its next free time.
- Choose who it is for (themselves, or a child linked to them), how many people, how long, a day and a
  time. A price that changes through the day is on each time. A second person's extra is shown before they
  press, and "It fits 2." when no more fit.
- Check it, then book it, with Undo. What pays is said first: "Free with Unlimited", or the price to pay
  at the gym.
- Move or cancel it free until the time the gym set. After that they can do neither, and read "Too late to
  cancel or move: it starts at 5:00 pm. You can still come."

## What the gym's staff can do

- See a day of the rooms side by side, or one of them, with who has it, the classes in it and what is still
  to pay.
- Book someone in, move, cancel and mark paid. A time outside the room's rules asks first.
- Keep a time for something else, or close the room for days. Who is in the way is shown first, and nobody is
  cancelled until it is pressed again.

## What the host enforces

| Rule | Where it is |
| --- | --- |
| Two bookings, a class and a one to one never take the same room at once | `occupies` (ADR 0765) |
| By the place, never more people than fit at any moment | `occupies.people` (ADR 2180) |
| Inside the room's hours, a length of its own, on its start times | `occupies.open` (ADR 2181) |
| So far ahead, so many a day and a week, two in a row or not | `occupies.open` (ADR 2181) |
| The minutes kept free after count as part of a booking | the claim's margin (ADR 0760) |
| Its ages, for a child on the day | `agesOf` (ADR 2041) |
| A plan includes it, so many a week, counted apart from classes | `allowance` (ADR 2182) |
| Until when a cancel or a move is free | the states' windows (ADR 0503) |

## Settings

Each is on the room, in Class settings, Rooms.

| Setting | Starts as |
| --- | --- |
| Members can book it | Off |
| Booked whole, or by the place | Whole |
| Most people | 2 |
| Open | Same as the gym |
| Lengths | 30 and 60 minutes |
| Starts every | 30 minutes |
| Kept free after | 0 minutes |
| Included in plans | None, until picked |
| Price for members and for others, and each extra person, by length | None |
| A different price at chosen days and times | None |
| Book up to | 14 days ahead |
| Most a day, a week | 1 a day |
| Two in a row | No |
| Free to cancel or move until | 4 hours before |
| Pay at the gym | On |
| Ages | None |

## Messages

Two routine emails: a room booked or moved (with a calendar file), and one cancelled by the gym. As with
classes, none goes until a person connects the gym's email to them.

## The door

A booking opens the door for the person it is for, from 15 minutes before (the gym's setting) until it
ends, and checking in ticks it as here, which is one visit. It does not open it while there is money to
pay (extra people's included), or once it is cancelled or moved. Extra people are not named, so they get
no code and come in with the person who booked.

## Not here

Paying in the app or on the website (piece 31), extras, naming each player, parties and hire by
outsiders (stage 57), fees after the free time (piece 24), and what someone needs
before they can book (piece 17).

## Acceptance criteria

1. Two phones book the last place at once: one gets it.
2. A 60-minute booking at 5:30 in a room that fits 4: the count at 5:45 is right for bookings begun at 5:00
   and at 5:30.
3. A class added over an existing booking is refused, and staff are shown whose it is.
4. With 15 minutes kept free, nothing starts within 15 minutes of the last one ending.
5. $45 before 2 pm on weekdays and $60 after show right on each start time.
6. A child cannot book a sauna for 16 and over, and a parent cannot book it for them.
7. A cancelled or unpaid booking does not open the door, and a paid one opens it only for the person it
   is for.

## Suggested build order

1. **The rules underneath**: sharing by the place, free times and a room's limits.
2. **The booking actions**: the member's, the desk's, the set-up's, the plans and the emails.
3. **The member's screens**: the phone, the website, My account and the calendar.
4. **The desk's day and the set-up screen**, with the demo gym's rooms.

## Status

- **Step 1** — built — PR #1336 — Sharing a room by the place, its free times and its limits. Migrations 2380
  and 2381, ADRs 2180 and 2181.

- **Step 2** — built — PR #1336 — The booking actions, plans that include a room, prices by length and time,
  and two emails, off until a person connects the gym's email. A booked room opens the door for
  the person it is for, and checking in is a visit. ADRs 2182 and 2183.

- **Step 3** — built — PR #1336 — The phone's Book tab, the website and My account, and the calendar. A real
  phone is not tried yet.

- **Step 4** — built — PR #1336 — The day of the rooms under Timetable, and Rooms in Class settings with the
  member's phone beside it. Demo rooms: a sauna, a recovery room and a court.
