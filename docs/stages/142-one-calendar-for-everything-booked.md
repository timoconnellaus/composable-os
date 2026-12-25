# Stage 142: One calendar for everything booked

Read first: [`AGENTS.md`](../../AGENTS.md), [`skills/product-gym/SKILL.md`](../../skills/product-gym/SKILL.md),
ADRs [2020](../adr/2020-one-calendar-for-everything-booked.md) and
[2021](../adr/2021-a-client-reads-their-own-appointments.md) (this stage's), ADRs
[0890](../adr/0890-the-customer-calendar-feed-and-the-shared-feed-module.md) and
[0891](../adr/0891-calendar-entry-packs-declare-what-a-customer-feed-shows.md) (the private link and
`calendarEntry`), stage [141](141-five-tabs-and-one-look.md) (the tab it fills); the drawings in
[`.kim/mockups/gym/one-calendar/`](../../.kim/mockups/gym/one-calendar/); code:
`packages/core/src/customers/calendar.ts`, `packages/client/src/calendar.ts`,
`blocks/native-calendar/`, `blocks/web-calendar/`, `packs/bookings/blocks/bookings-native-calendar/`.

Status: **spec agreed** (owner, 2026-12-25). Progress is in the Status section.

## Goal

A member sees everything booked for them and their children in one month and one list: classes, one to
ones and event tickets now; rooms, and whatever a later pack books, without a change here.

## What a member sees

1. **The month.** Its name with an arrow each side, a grid that starts on Monday, a dot under each day
   with something on (lime for them, lavender for a child), today ringed. A key under it: "You", "Leo and
   Ava". Someone with no children has no key. A day pressed shows only that day; pressed again, all.
2. **The list,** by day: "Today, Tue 2 Feb", then "6:00 am · Barbell Basics", "60 min · Main floor", and the
   child's name in lavender when it is not theirs. A place waited for and one still to pay say so.
3. **A booking,** opened by pressing its row: when, for whom, coach, where, "Free to change: Until 2:00 pm
   that day", then "Add to phone calendar", and "Cancel booking" along the foot. After a cancel the calendar
   says "Cancelled: Mobility, Mon 7:00 pm", with Undo while the place can be taken back.
4. **The past.** A month back shows what they came to, missed and cancelled.
5. **Keep my phone calendar up to date,** in Account: the private link of stage 62, shown once as it is
   made, replaced or turned off.
6. **No signal.** The last list, with "No signal. This is from 9:12 am."
7. **On the website,** the account shows the same month and list, with the same words. An entry
   downloads as a calendar file.

Nothing on: "Nothing booked", or "Nothing on Thu 4 Feb", with "Book a class".

## Not here

Repeats and moving a booking to another class (piece 26 of the gym app plan); rooms (piece 18);
one to ones booked or cancelled by a member (piece 12); cancelled classes on the timetable (piece 14). No
setting and no migration.

## Acceptance criteria

1. A parent sees their own class, a child's class, a one to one and an event ticket in one list, in order,
   with the right names, whichever pack each is from.
2. Nobody sees an entry that is not theirs or a live dependant's.
3. A class on the night the clocks change shows its right local time.
4. The month fits a phone 320 wide with days 44 by 44.
5. With no signal the last list shows and says from when; a refusal never shows a kept list.
6. The private link shows what it did before: nothing waited for, unpaid or past its window.
7. A client reads their own appointment, and never the staff's note, what paid for it or who booked it.

## Suggested build order

1. **The calendar**: the read, the shared logic, the phone's tab, the website's section, the phone
   calendar link.

## Status

- **Step 1** — built — PR #1317 — The calendar: `me.calendar`, the app's Calendar tab, the website's account
  section and the phone calendar link. ADRs 2020 and 2021, no migration. Left for a real phone: adding an
  event, opening the link, and no signal.
