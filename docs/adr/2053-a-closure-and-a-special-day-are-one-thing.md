# ADR 2053: A closure on the timetable and a special day are one thing

Status: accepted, 2026-12-25 (stage 145). Amends ADR
[0500](0500-recurring-a-weekly-rule-in-local-time.md) with a dated note. Builds on ADR
[2050](2050-opening-hours-and-special-days.md).

## Context

Bookings can already close the gym from the timetable: a closure, over one day or several, that
takes the classes off and cancels what is booked, after saying how many. A special day in Settings
says the same thing from the other side. A person who does it in one place expects to see it in the
other, and must never have classes cancelled by a settings page that did not say so.

## Decision

**The closure stays the only thing that takes classes off.** A special day that stops classes makes
one through the same behaviour, and keeps the link (`core_special_day.closures`). Bookings, refunds
and messages go exactly as when it is made on the timetable.

- **The count comes first.** `openingHours.day.get` says how many are on that day and how many
  bookings go with them, the ones the timetable has not made yet included. `openingHours.day.set`
  with `classes: "cancel"` is refused with `special_day_confirm` unless it repeats both numbers, and
  refused again if either has changed since.
- **A closure made on the timetable is listed as a special day**, closed, with no row of its own.
  When a person then gives that day other hours, the row is made and linked to it.
- **A linked row counts only while its closures are still there.** Undoing the closure on the
  timetable puts the day back to its usual hours. So does putting the day back in Settings, which
  removes the closure. Classes already cancelled stay cancelled, as they do today.
- **A closure over several days is changed on the timetable**, where its dates are. Settings shows
  it and says so (`special_day_in_closure`).
- **The reason typed on the timetable is for staff.** A visitor is told the day is closed, and its
  name only when it is a public holiday or was named in Settings. Settings does not offer the reason
  as the name, and naming the day leaves the reason as staff wrote it.
- **Only with one open location.** A closure shuts every location's timetable. While more than one
  is open, Settings neither closes nor reopens it, and says to do that there
  (`special_day_locations`). The day's own hours still change.
- **Leaving `classes` out leaves the timetable as it is.** Only `keep` said outright reopens a day.

A special day whose classes still run is said over the timetable's week, so nobody finds out from
the empty desk.

## Consequences

- An object that is a `closures` object of a `recurring` series is what counts, so the rule is not
  Bookings' alone.
- Closures for one location come with the location's own timetable (stage 64, later steps).

## Note (2026-12-25, stage 168, ADR 2285): a closure at one location

A closure may name the locations it shuts, and a special day makes one for its own location, so
closing from Settings no longer waits for one open location. A schedule whose closure cannot name
them (no `closures.at`) still does.
