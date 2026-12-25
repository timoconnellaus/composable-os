# Stage 154: A timetable members can read

Read first: [`AGENTS.md`](../../AGENTS.md), [stage 31](31-bookings.md) (Bookings),
[stage 102](102-classes-set-up-in-streams.md) and ADRs
[1350](../adr/1350-streams-group-classes.md) (streams),
[0438](../adr/0438-the-public-scope.md) (what the public reads),
[0433](../adr/0433-what-outsiders-are-told-about-places.md) (places left) and
[0501](../adr/0501-a-record-s-states-claim-its-place.md) (a booking holds a place). New:
[2140](../adr/2140-what-the-public-reads-can-follow-a-setting.md),
[2141](../adr/2141-a-link-only-people-booked-are-given.md),
[2142](../adr/2142-a-booking-that-holds-no-place.md),
[2143](../adr/2143-a-cancelled-class-stays-on-the-timetable.md),
[2144](../adr/2144-a-stand-in-is-shown-and-telling-people-is-a-setting.md) and
[2145](../adr/2145-the-timetable-is-filtered-by-the-host.md).

Status: **spec agreed (owner, 2026-12-25)**. Progress is in the Status section.

## Goal

A member finds the right class in a few taps. They pick a day, filter by coach, time or the gym's
own labels, see at once that a class was called off and when the next one is, and join online when
they can't come in.

Drawings: `.kim/mockups/gym/classes/index.html`, `#book`, `#filter`, `#cancelled`, `#online` and
`#class`; for staff `#type`, `#type-pick` and `#week`.

## What is built

1. **Labels** (`bookings.label`): the gym's own words, such as Beginner, Low impact, Women only or
   Silent. Staff pick them on a class or on one date of it, and add a new one from the same picker.
   None ship with the pack.
2. **The Classes list**, in the app and on the website: a strip of days with a dot on the days the
   member is booked, then a row for each class with its stream's colour, time, length, name, coach,
   places left and Book.
3. **The filter**: Class, Coach, Time (morning, midday, evening) and Label. The button says how many
   classes match before the sheet is closed ("Show 2 classes"). What is chosen shows as chips with
   Clear, and is remembered on that phone.
4. **Cancelled classes stay on the list**, crossed out, with the reason the gym wrote for members
   and the next class of that kind to book.
5. **A stand-in shows as "Sam for Mia".**
6. **Places left** show always, only when 3 or fewer are left, or never.
7. **A class can be online**, as well as here or only online. The link is pasted on the class or on
   one date of it. The page says when the link opens. Only people booked are given it.
8. **A note on one class** that members read, and where it moves in wet weather.
9. **A one-off class** from Add class, "One day" beside "Every week".
10. **A class can be left off the public website**, and the whole timetable kept for members.

### Who can read what

| | Everyone on the website | Signed-in customer | Booked on it | Staff |
| --- | --- | --- | --- | --- |
| A class | yes, unless one of the two settings below hides it | yes | yes | yes |
| A class left off the website | no | yes | yes | yes |
| The timetable, when it is for members | no | yes | yes | yes |
| The reason written for members | yes | yes | yes | yes |
| The reason written for staff | no | no | no | yes |
| That a class can be joined online | yes | yes | yes | yes |
| When the link opens | yes | yes | yes | yes |
| The link | no | no | from 15 minutes before until the class ends | yes |

"Members" is anyone signed in as a customer. The host holds each of these for every read: the
website, the app, the assistant and other packs.

### Words

"Filter", "Any coach", "Any time", "Clear", "Cancelled. Mia is away today.", "Next Spin, Wed 3 Feb,
5:30 pm", "Here or online", "Link opens 6:15 pm". They are in `packs/bookings/messages/en.ts`.

## Settings (Settings, Your business, Classes)

| Setting | Choices | Starts as |
| --- | --- | --- |
| Labels | the gym's own words | none |
| Places left | always, only when nearly full, never | always |
| Tell people booked when the coach changes | on, off | off |
| Online link opens | minutes before | 15 |
| The timetable is for | everyone, members | everyone |

A gym already running sees no change it did not choose, with one exception the piece asks for: a
class it cancels stays on the timetable, crossed out. The reason staff wrote before this stage is
never shown.

## Not here

Who is going (piece 16), picking a bike or a mat, gear and what is good to know (piece 39), booking
the same class every week (piece 26).

## Done when

1. Filtering by coach and label shows the right classes over the whole two weeks, not only the ones
   loaded.
2. Someone whose class is cancelled sees it crossed out with a next one to book, and nobody outside
   the staff ever sees the private reason.
3. Someone not booked cannot read the online link by any tool.
4. A class that is over leaves the list. One running now stays until it ends, with no Book button.

## Suggested build order

1. The host: conditions on a public read, a value given to people booked, a booking that holds no
   place, a closure's reason copied to its classes.
2. Bookings: labels, the filter, online classes, notes, stand-ins, cancelled classes, one-off
   classes, settings and messages.
3. The screens in the app, on the website and for staff.
4. The demo gym, the docs, and the try in a trade business (ADR 1910).

## Status

- **Step 1** — built — PR #1315 — The host: conditions on a public read, a value given to people booked, a booking that holds no
  place, and a closure's words copied to its classes (ADRs 2140 to 2143; no migration)

- **Step 2** — built — PR #1315 — Bookings: labels, the filter, online classes, notes, stand-ins, cancelled classes, one-off classes, the five
  settings and the coach-changed message (ADRs 2143 to 2145)

- **Step 3** — built — PR #1315 — The screens in the app, on the website and for staff. The
  settings are the section "The timetable" of the Class settings page (stage 153)

- **Step 4** — built — PR #1315 — The demo gym, the docs, and Bookings' journey in a trades business
