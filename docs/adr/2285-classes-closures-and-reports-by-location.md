# ADR 2285: Classes, closures and reports by location

Status: accepted, 2026-12-25 (stage 168). Amends ADRs
[0057](0057-dashboards-params-cache-and-click-through.md),
[0871](0871-day-windows-in-the-business-zone.md), [1350](1350-streams-group-classes.md) and
[2053](2053-a-closure-and-a-special-day-are-one-thing.md) with dated notes.

## Decision

1. **Bookings' rooms, weekly classes, classes, one to ones and bookings are located.** A business
   with one location has the field filled and never sees it. Its existing records go to the main
   location when the pack updates.
2. **A closure names the locations it shuts, or none for every one** (`recurring.closures.at`). It
   makes no classes there and offers no free times there. A special day in Settings makes one for
   its own location, so ADR 2053's wait for "one open location" is lifted.
3. **Opening one location's day again leaves the others shut**: a closure that shut several is
   changed to name the ones still closed.
4. **A dashboard's `location` filter** takes one open or closed location, or all. Its zone is then
   the zone the dates are read in. A location that is not there is not found; it never reads as
   everything.
5. **A class counts where it was held, a member at their home, money where its order belongs.**
6. **Working hours for one to ones may name a location** (`core_staff_hours.location`). None is
   anywhere they work.

## Consequences

- The whole business's dates stay in the organisation's zone.
- Finance, bookkeeping periods and pay stay the whole business's.
- Whose reports a member of the staff may read is unchanged: the filter is a choice, not a limit
  (stage 64 step 5).

## Note (2026-12-25): with one to ones a member books (stage 152)

- A member books a one to one at the location their app is on, or the one picked on the website; with
  none named, at their home. Its free times are in that location's time zone, and its price, the
  price of each length, when it opens and closes, and how late is free to cancel are that location's
  (ADR 2280). `oneToOneCheck` names the location before they book.
- "Not offered" at a location (`notHere`) leaves the one to one out of what that location lists, and
  the host refuses a booking there, staff's included.
- A move, and the next one a coach books, stay at the location the first was at. The extra a coach
  costs is the same everywhere.
- These are set on the one to one's own page, saved with the rest and put back by the same Undo.
