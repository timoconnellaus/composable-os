# ADR 2145: The timetable is filtered by the host

Status: accepted, 2026-12-25 (stage 154). Builds on [ADR 1350](1350-streams-group-classes.md).

## Context

The timetable loads 50 classes at a time. A filter in the browser would look through those 50 and say
"no classes with Mia" when she has one on day nine.

## Decision

1. **The filter is an input of `x.bookings.timetable`**: `classTypes`, `staffMembers`, `labels`,
   `times` and `online`. It is of every class in the window. `total` says how many match, and
   `choices` what there is to choose from, so a screen never offers a coach with no classes.
2. **Within one kind any will do; across kinds all must.** Mia or Sam, and in the evening.
3. **Labels are the gym's own records** (`bookings.label`). A class has its class type's labels and
   its own. None ship with the pack: "Women only" means what the gym means by it, and it does not
   stop anybody booking.
4. **Parts of the day** are the class's own local time: morning before 11:00, midday from 11:00,
   evening from 16:00.
5. **Days are asked for as days.** `day` and `days` are dates in the business's time zone, and `dates`
   answers which of them have classes.
6. **The strip starts today and runs for 14 days.** The drawing showed Monday to Sunday. Starting
   today, the first tap is never a day that has gone, and on a Sunday the week ahead is in sight.
7. **With a filter on, the list runs over days.** With none it shows the chosen day. With one it shows
   every match from that day on, under a heading for each day. "Show 2 classes" is then what the
   person sees next.
8. **The choice is kept on the device**, not on the account. A coach or label that no longer exists is
   dropped when it is read back.
9. **The same code does it in the app and on the website** (`useClassFinder` in the pack's client).

## Consequences

The tool reads a whole window to filter it: at most 14 days from the screens, a few hundred classes.
Its answer only gained fields; an older app keeps working.
