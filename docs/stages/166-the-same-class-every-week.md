# Stage 166: The same class every week

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md),
[`docs/ui-rules.md`](../ui-rules.md), [`docs/screen-standards.md`](../screen-standards.md), ADRs
[0551](../adr/0551-staff-bound-windows-and-a-move-only-by-its-new-record.md) (moving a booking),
[0520](../adr/0520-a-waitlist-on-a-claimant.md) (the waitlist),
[2130](../adr/2130-a-window-reads-a-clock-time-and-the-plan-someone-holds.md) and
[2131](../adr/2131-limits-on-how-much-one-person-books.md) (windows and limits), and this stage's
[2260](../adr/2260-a-class-every-week-is-a-record-the-host-books-from.md) and
[2262](../adr/2262-a-customer-changes-a-booking-to-another-time.md); the skills `product-gym` and
`write-extension`; the drawings in `.kim/mockups/gym/classes/` ("class-rep", "cal-rep", "rep-one",
"cal-skip", "cal-stop", "change", "changed"); code: `packs/bookings/repeats.ts`,
`packages/core/src/repeats/`.

Status: **spec agreed (owner, 2026-12-25)**.

## Goal

A member turns on "Every Tuesday at 5:30 pm" and the class books itself each week as booking opens.
They skip a week, stop it, or change one booking to another time without losing their place first.

## What it builds

1. **Every week**, a switch on a booked class. The host books each week as it opens, people with a
   weekly booking first, in the order they set it, by every rule their own booking would meet.
2. **The next dates at once**: up to ten dates of the same class in one press.
3. **Never past what they hold.** A pack books while classes last, and says when two are left.
4. **In the calendar**, a mark on each one. Skip a week. Stop, and choose whether to keep those
   already booked.
5. **A class that moves** to another time asks people before it follows. A holiday or a cancelled
   class is a week with nothing booked.
6. **Change to another time**: the same class, where there is a place, in one step, while a cancel is
   still free.
7. **Staff** see who has a class every week, on the class and on the person, and set or stop one.

## The settings

| Setting (Class settings, Booking) | Choices | Starts as |
| --- | --- | --- |
| Members can repeat a class | Everyone, people on chosen plans, nobody | Everyone |
| Members can change to another time | On, off | On |
| Places kept for repeats | All, or a number of each class | All |

## Acceptance criteria

1. Thirty people have a class of 20 every week: the first 20 to set it get in; the other 10 are told,
   and join the waitlist if they asked to.
2. Changing to a full class changes nothing and says so.
3. The booking on the week the clocks change is at the right local time.
4. Pausing a membership pauses its weekly bookings; they start again after.
5. A member books the same class for the next 10 dates in one go.
6. Nobody reads, sets, skips, stops or changes someone else's; a parent does for their child.

## Not here

Places kept by the term, a one to one every week (piece 34), and paying the difference for a dearer
class at the change.

## Decided by this spec, open to override

- **Stopping asks first and has no Undo.** The drawing had both. The question already lets them keep
  what is booked, and a stopped one is set again with the same switch.
- **A paused membership sends no message each week.** They paused it themselves.
- **Turning repeats off** stops new ones, not those already set.
- **Change offers the same class type only**, up to 20 times, soonest first.
- **A cheaper class at the change** gives nothing back.
- **A week whose cancel would be late** can't be skipped; it is cancelled from the booking.

## Suggested build order

1. The host: the `repeats` behaviour, and a customer's move with its setting and price.
2. Bookings: the object, tools, settings and messages.
3. The screens: the phone, the website, Class settings and the desk.

## Status

Numbers used: ADRs 2260 and 2262. No migration.

- **Step 1** — built — PR #PRNUM — The host: `repeats`, booked by the minute cron; a customer's move by a
  setting (`customerIf`), at the price they paid

- **Step 2** — built — PR #PRNUM — Bookings: weekly bookings, the next dates, skip, stop, follow, change
  to another time, the settings and the Weekly bookings messages

- **Step 3** — built — PR #PRNUM — The phone's class page, calendar and booking page, the website's My
  bookings, Class settings, and "Every week" on a class and a person for the desk
