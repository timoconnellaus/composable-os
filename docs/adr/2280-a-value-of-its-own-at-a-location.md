# ADR 2280: A value of its own at a location

Status: accepted, 2026-12-25 (stage 168). Builds on ADRs
[0911](0911-located-and-agree-and-the-located-zone-default.md) (which location a record is at) and
[0513](0513-a-granted-holder-keeps-what-it-was-granted.md).

## Context

A gym's second studio is like the first except for a few numbers: a 12 hour cancel rule, a dearer
drop-in, an older age for one class. Stage 64 gave one of them, the drop-in price, a column on the
location. Doing that for each one would put Bookings' and Memberships' settings on a core table and
make a second settings page for every location.

## Decision

**A setting or a field says `byLocation: true`, and a location may then have its own value of it.**

1. **The usual value stays where it is**: the extension's settings, or the record's own column. A
   location that differs has one row in `core_location_value` (whose it is, which record, which
   field, which location). No row is the usual value, so a location follows a change to it.
2. **The first found wins**: the record's value at the location, the record's own, the setting's
   value at the location, the setting's own. A class type with a rule of its own keeps it at a
   location that only changed the usual rule.
3. **Rules read it through `pathReader`**, the one reader of windows, prices and conditions, so a
   class is judged by its location's numbers for a member, the desk, an AI client and the waiting
   list, with nothing in a pack.
4. **One plain value only**: a number, an amount, yes or no, a choice or a line of text that people
   set. The manifest check refuses the rest.
5. **`location.values.set` changes one**, and needs `settings:manage`, since a price or a rule at one
   location is part of how the business is set up. An AI's request always waits for a person.
6. **One part draws it**, `DifferentAt`: "Same at every location", then "+ Different at a location".

## What was not chosen

- A settings page for each location: two places to look, and nobody can see what differs.
- Copying every setting to every location: a change to the usual rule would then have to be made
  once for each.

## Consequences

- The `dropInPrice` stage 64 put on the location is kept and still not read by any price. A
  location's own drop-in price is a value like the others.
- A pack gets it by one word in its manifest.
- What a member has already (a booking's own price, a plan's agreed price) is not changed by a new
  value: it was copied when they booked or joined.
- A list setting, such as the inbox's hours, cannot differ this way. Opening hours are kept for each
  location already (ADR 2050).

## Note (2026-12-25): with booking windows and limits (stage 153)

When booking opens (days and time of day) and when it closes may differ at a location. A plan's own
window (ADR 2130) is the plan's, the same everywhere, and counts only where the plan works. The
limits on how much one person books (ADR 2131) are the same at every location, because they count a
person's classes at all of them. A page of classes is judged with one cache, which keeps a class
type and the settings once for each location. Class settings and a class type's own rules draw
`DifferentAt` under each sentence (ADR 2132), saved as it is picked.

## Note (2026-12-26): numbers in a business's own words

A house rule or a line that states a setting ({free cancel time},
[ADR 2392](2392-numbers-in-the-businesss-own-words.md)) states the number of the location of the
class, booking or room it is shown for. An agreement is signed once for the whole business, so it
keeps the usual number.
