# ADR 2286: A location's own page

Status: accepted, 2026-12-25 (stage 168). Extends ADR
[0916](0916-public-reads-of-locations.md) and amends ADR
[2010](2010-five-tabs-and-the-parts-packs-put-on-them.md) with a dated note. Opens two operations to
customers and the public ([ADR 0402](0402-staff-and-customers.md)).

## Decision

1. **`location.shown` lists what may be chosen**: open locations that are shown to the public, with
   name, address and zone, and a signed-in member's home. Staff are given every open one.
2. **`location.page` gives one location's page**: phone, map link, photo, how to get there, and what
   it has from a fixed list (step-free, lift, accessible toilet, hearing loop, showers, lockers, parking).
   Never the notes staff keep. One kept off the app is not found.
3. **Whether it is open is `openingHours.now`** (ADR 2050), so there is one answer to it.
4. **With one location, `location.shown` has one item and no screen says so.** The rule is in the
   part that reads it (`IfMoreThanOne`), not in each screen.
5. The app's Book tab, a location's page and "Your location" are parts the member tabs take, as ADR
   2010 has every pack's.
6. **A time says its zone when the reader's clock is in another.**

## Consequences

- The photo is on the page only, since every page reads the list.
- What a location has is a fixed list, so an app can draw it and translate it. Anything else goes
  under how to get there.
