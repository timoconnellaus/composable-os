# Stage 173: On the day of a class

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md),
[`docs/ui-rules.md`](../ui-rules.md), [`docs/screen-standards.md`](../screen-standards.md), ADRs
[0431](../adr/0431-the-capacity-declaration-and-the-counter.md) (places),
[0550](../adr/0550-timed-moves-and-a-cancel-that-races-a-booking.md) (timed moves),
[2291](../adr/2291-may-they-come-in-now.md) (may they come in),
[2240](../adr/2240-what-a-late-cancel-or-a-no-show-costs.md) (no-shows), and this stage's
[2330](../adr/2330-a-move-made-before-a-moment.md),
[2331](../adr/2331-check-in-closes-and-a-place-can-go.md),
[2332](../adr/2332-a-class-with-too-few-people.md),
[2333](../adr/2333-places-a-class-keeps-back.md),
[2334](../adr/2334-who-is-here-and-who-has-stopped.md),
[2335](../adr/2335-what-goes-with-each-weeks-class.md) and
[2336](../adr/2336-ticks-made-with-no-signal.md); the skills `product-gym` and `write-extension`;
code: `packs/bookings/on-the-day*.ts`, `packages/core/src/capacity/keeps.ts`,
`packages/core/src/operations/timed-moves.ts`.

Status: **spec agreed (owner, 2026-12-25)**.

## Goal

A gym runs a class the way it does today, with the platform doing the counting. A place nobody turns
up for goes to someone who is there. A class with too few people is called off while people can still
change their plans. A coach has one list on the phone, knows who needs a word, and ticks people in
with one press, signal or not.

## What is built

1. **Check-in opens and closes** around the start, on the tablet, by a member's code or by a coach's
   tick. After it closes the tablet says "Please see the desk" and the person's phone says
   "Check-in closed at 5:45 pm". A coach can tick somebody at any time.
2. **A place can be given away.** Somebody not checked in by a set time before the start loses their
   place to the waitlist, by its own rule, or to anyone at the desk. The reminder says so, and they
   are told when it goes. It is a no-show only where the gym says so.
3. **Small classes.** With fewer than so many booked at a set time before, the class is cancelled by
   itself or staff are asked. Everyone booked is told then, never later.
4. **Places for each coach.** So many for each coach on the class. Adding a second coach adds places.
   Taking one off removes nobody and shows "2 over". Younger children have a number of their own.
5. **Just turn up.** A class type nobody books: on the timetable with no button, people are ticked in
   as they come, and a plan's weekly limit still counts.
6. **Walk-ins.** Staff add somebody to the list who has not booked: found by name, or new with a name
   and a phone number, paying or using a pass.
7. **Places kept for staff**, let go at a set time.
8. **Groups in a class**, for that class only.
9. **Somebody has stopped coming**: one line on Today for a person with a plan and no visit in so
   many days.
10. **The coach's list** has each person's photo (for a coach's account, on today's classes only),
    level, health note, first time, birthday and whether they owe money, and one press to tick them
    in.

## The settings (Class settings, On the day)

| Setting | Choices | A new gym starts with | A gym already running |
| --- | --- | --- | --- |
| Check-in opens | A time before the start | 1 hour | 1 hour |
| Check-in closes | A time after the start, or when the class ends | 15 minutes | When the class ends |
| Give away the place | Off, or a time before the start | Off | Off |
| It counts as a no-show | Yes or no | No | No |
| Too few people | Off, or fewer than a number, a time before, cancel or ask staff | Off (then 2 hours, ask staff) | Off |
| Places | The class's own, or so many for each coach | The class's own | The same |
| Places kept for staff | A number, and when they are let go | None (then 2 hours) | None |
| Walk-ins | On or off | On | On |
| Tell staff when someone stops coming | Off, or a number of days | 10 days | Off |

A class type can have its own of each but the last two and the no-show choice. Only a class type can
be "just turn up", or have a number for younger children.

## Acceptance criteria

1. At exactly five minutes before, the place of somebody not checked in goes to the next person, and
   the first can no longer check in to it.
2. A class with one booked and a limit of two is called off two hours before, once, with visits back.
3. Two coaches with four places each give eight. With one off sick it shows three over and removes
   nobody.
4. A list ticked with no signal joins up later without undoing somebody else's tick.
5. A crèche with four children under three for each adult, and ten who are older, counts a mixed room
   as parts of an adult, and never takes more than the adults there can look after.
6. A gym already running keeps what it had until it changes a setting.
7. No birth date, amount or child's birthday reaches a coach's list.
8. The same pack in a trades business has none of the gym's words.

## Not here

Late arrivals to a one to one, picking a spot in the room, booking more people than there are places.

## Decided by the build, open to override

- **"Just turn up" is a choice under "Who can book"** on a class type, beside staff only and asked for.
- **After the waitlist's cut-off a place given away is offered to everyone waiting**, and the first
  yes has it.
- **Birthdays are marked for adults only.**
- **A child with no date of birth counts as one of the younger ones.**
- **A second coach taken off "this one only" is back next week**; taken off every week, they are not.
- **Nobody is said to have stopped coming until the gym has kept visits for that many days.**
- **With walk-ins off**, staff can still tick people in to a class nobody books, and book somebody in
  from the desk.
- **A coach's account sees photos on today's classes only**; on another day's list it sees
  initials. Staff who read every member see them any day.
- **"Let in" has no Undo.** The drawing had one; the row can be unticked instead.
- **The list works with no signal once it has been opened with signal.** The phone keeps booking
  numbers and ticks for a day, and no names.
- **No place is given away in the first 5 minutes after check-in opens**, whatever the settings say.
- **Somebody whose refund has been asked for is not let back in for free**: staff add them as a
  walk-in and take the payment again.
- **"Let in" asks what any booking asks.** Somebody suspended, on hold or with something to sign
  waits until that is settled, and gear they had borrowed for the class is kept for them again.
- **A linked door shuts to a booking when its check-in closes**, but not to somebody already in.
- **Nobody is counted as away while paused or suspended**, or before their plan starts.
- **A class is called off by itself only if it had too few at its time and still does.**
- **With places for each coach, a class with no coach yet takes nobody.** The setting and the class's
  card say so.
- **A class people just turn up to still has its places.** Once they are full, staff cannot add more.

## Status

Numbers: stage 173, ADRs 2330 to 2336, no migration (2530 to 2539 were kept for this and are free).

- **Step 1** — built — PR #1427 — The host: moves before a moment, check-in closing, places kept back,
  who is here and who has stopped, a second coach every week

- **Step 2** — built — PR #1427 — Bookings: the settings, the tools, walk-ins, groups, ticks with no
  signal, the messages

- **Step 3** — built — PR #1427 — The screens: the class list on the web and the phone, Today, the
  staff timetable, Class settings, and what a member reads

Drawn: `.kim/mockups/gym/classes` (`desk.js`: the class list, giving a place away, too few people,
and the settings). Built with no drawing, for the owner to look at: the walk-in form, groups, "Also
on it" on a class's card, Today's two new lists, and what a member reads on a class nobody books.

Waits for a real phone: ticking with no signal, and the alert when a place is given away.
