# Stage 179: House rules, gear and good to know

Read first: [`AGENTS.md`](../../AGENTS.md), [stage 31](31-bookings.md) (Bookings),
[stage 152](152-one-to-ones-a-member-books.md) (one to ones),
[stage 153](153-when-and-how-much-people-book.md) (the Class settings page) and ADRs
[0590](../adr/0590-routine-mail.md) (reminders) and
[0640](../adr/0640-agreement-documents-versions-nobody-changes-published-by-a-person.md) (papers).
New: [2390](../adr/2390-a-business-says-what-to-bring-and-the-host-asks.md),
[2391](../adr/2391-a-reminder-says-what-is-still-needed.md) and
[2392](../adr/2392-numbers-in-the-businesss-own-words.md).

Status: **spec agreed (owner, 2026-12-25)**. Progress is in the Status section.

## Goal

People turn up with what they need. A gym writes its house rules once, says what a class needs, and
the app asks "Got grip socks?" while somebody books. The coach's list says how many to put out.

Drawings: `.kim/mockups/gym/running/index.html`, `#warning-1` (the list of rules and where each
shows), `#before-3`, `#before-4` and `#before-5`; `.kim/mockups/gym/community/member-app.html#class`
and `gym-screens.html#gear`; `.kim/mockups/gym/classes/index.html#class`.

## What is built

1. **House rules**: a list, each one line and a sentence more if it needs one. The gym adds its own
   or ticks from six common ones (weights, wiping down, phones, chalk, clothes and shoes, filming).
   Each shows everywhere, in one room or on one class type. Members read them in Account, under
   House rules; the ones for a class show on its page. A website can show them too.
2. **Good to know** on a class type, a one to one, a room or an event: short lines, some with a time
   ("No shaving in the 12 hours before", "Arrive 10 minutes early"). Shown on the page, on the booking
   and in the reminder.
3. **Gear** on a class type, a one to one or a room (for what is held in it, and for whoever books it
   for themselves): a thing that is a must-have or nice to have, that
   people can borrow (free or at a price) or buy (something from the shop), free with the plans the
   gym picks.
4. **The question while booking**: "Got grip socks?" with I have some, Borrow $3.00, Buy $15.00.
   What was said last time is picked, marked "Same as last time". It is added to the payment, or owed
   at the desk. A must-have with nothing picked stops the booking: Book always works, and goes to what
   was missed. Answered for a child, the question names them: "Has Leo got grip socks?"
5. **The class list** says who needs what: "3 to borrow, 1 to buy". The desk marks what is paid, and
   does the same on its day of rooms.
6. **Written once**: `{free cancel time}` in a rule, a line or a paper is the setting's number. Signed
   papers keep the words they were signed with, and staff are told a paper needs a new version.
7. **The order on a page**: gear, then good to know, then house rules. What a class needs of a person
   first (a level, piece 17) goes above them.

### Who can read what

| | Everyone | Signed-in customer | Staff |
| --- | --- | --- | --- |
| House rules | yes | yes | yes |
| What a class or a one to one they can see needs, and its prices | yes | yes | yes |
| What somebody said they have | no | their own, and their child's | yes |
| What somebody owes for gear | no | their own, and their child's | the desk; a coach sees who needs what, and no money |

### Words

"House rules", "Gear", "Good to know", "Got grip socks?", "I have some", "Borrow", "Buy", "I'll go
without", "Same as last time", "Free with your plan". They are in `packs/bookings/messages/en.ts`.

## Settings (Settings, Your business, Classes)

| Setting | Choices | Starts as |
| --- | --- | --- |
| House rules and gear (its own page) | the gym's own lists | empty |
| Say what to bring in the reminder | on, off | on |

A gym that adds nothing sees no change.

## Not here

Counting what is borrowed (piece 45), gear on event tickets (piece 43), rules about uniform by level,
members agreeing to house rules when they join, and what happens when somebody breaks one.

## Done when

1. Grip socks at $3.50 added to everyone by default can be taken off by someone who has a pair.
2. A plan with free towels shows $0.00 and charges nothing.
3. Changing the free cancel time from 4 hours to 6 changes every place that states it, and no signed
   paper.
4. The reminder lists what this person still needs, and not what they said they have.

## Suggested build order

1. The host: gear asked, priced and refused; the reminder's two slots; numbers in words and papers.
2. Bookings: gear, house rules, the fields, tools and set-up; good to know lines on events.
3. The screens in the app, on the website and for staff.
4. The demo gym, the docs, and the try in a trades business (ADR 1910).

## Status

- **Step 1** — built — PR #1340 — The host: `gear`, `bring` and `bringOf`, the reminder's `bring` slots, and the
  numbers settings let words state (ADRs 2390 to 2392; no migration)

- **Step 2** — built — PR #1340 — Bookings: gear, house rules, the fields, tools and settings; "Good to know" on
  Ticketing's events; the cooling off time Memberships lets words state

- **Step 3** — built — PR #1340 — The screens in the app, on the website and for staff, and "Needs a new version" on
  agreements

- **Step 4** — built — PR #1340 — The demo gym, the docs, and Bookings' journey in a trades business
