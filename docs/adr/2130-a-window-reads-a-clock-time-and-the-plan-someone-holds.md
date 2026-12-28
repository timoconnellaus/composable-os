# ADR 2130: A window reads a clock time, and the plan someone holds

Status: accepted, 2026-12-25 (the owner, for all pieces of the gym app plan; stage 153). Extends
[ADR 0503](0503-time-windows-and-staff-only-on-the-transition-engine.md) (windows),
[ADR 0505](0505-window-numbers-through-two-relations-and-settings.md) (their numbers) and
[ADR 0493](0493-the-allowance-behaviour.md) (what a holder pays for).

## Context

Booking opened a number of whole days before a class, at the class's own time of day, the same for
everyone. Gyms open booking at one time of day for every class ("8:00 am, 7 days before"), and let
people on a dearer plan book earlier. Some count in half days. A member found out that booking was
not open only by pressing Book.

## Decision

1. **A window's end may name a time of day** (`atMinute`, minutes after midnight in the window's
   zone). It takes the day `daysBefore` gives and that time on it, so 8:00 am is 8:00 am on both
   sides of a clock change. Empty, it is the record's own time of day, as before. It is never later
   than the record itself: a class at 6:00 am with "0 days before, at 8:00 am" opens at 8:00 am the
   day before. `daysBefore` takes halves; half a day is twelve hours.
2. **A holder may give a window its own number** (`allowance.holds.windows`, by name, a number
   field or one through its plan). A window's number names it with `held`. The host reads the live
   holders that cover the record at its time, for whoever the write is for.
3. **The longest window wins**, among every holder that covers it and the record's own rule (a
   class type's). A holder with no number has the setting's. For a closing time, the longest is the
   latest.
4. **A holder counts whether or not it has a use left this week.** Someone who used this week's
   three visits still holds the plan. A pass with nothing left at all is over, and does not.
5. **People holding nothing that covers it may have a setting of their own** (`unheld`); empty, the
   usual setting.
6. **One reading for the refusal and the screen.** `capacity.entry` answers when a class opens and
   closes for whoever asks, from the code that judges the write. A customer may ask about
   themselves or a child they act for; the public get the usual times; staff may ask about anyone.
   The timetable tool gives each class its `opensAt`.
7. **The plan's number is on the plan**, not in a table of the Bookings settings. Changing it
   changes it for everyone on the plan at once, and a new plan has one place to set it.

## Considered

- **The host writes `opensAt` on each class** (left open in ADR 0503). It differs by person now, and
  a changed plan would mean rewriting every class ahead.
- **Taking the shortest, or the plan that pays.** Someone with a pass and a membership would lose
  the days the better one gives, for a reason they can't see.

## Consequences

- A window naming `held` costs one more read, of the person's holders. A page of classes reads them
  once.
- Staff and the host are not bound, as before. What staff read before they go on is
  [ADR 2131](2131-limits-on-how-much-one-person-books.md).

## Amended 2026-12-25 (stage 164, [ADR 2241](2241-a-free-cancel-until-the-night-before.md))

A window's moment may differ for what starts early in the day: `nightBefore`.

## Note (2026-12-25, stage 168, ADRs 2280 and 2281): by location

A window's numbers are read as they are at the class's location. A holder that does not work there
does not cover the class, so it gives it no number. A refusal for uses gone names every plan that
would pay for the class where it is (`plans`), and the offer is chosen from those.
