# ADR 2291: May they come in now, with a place and a time

Status: accepted, 2026-12-25 (stage 169). Builds on
[ADR 2060](2060-one-place-that-says-whether-a-person-may-book.md) (the one question about a person)
and [ADR 2050](2050-opening-hours-and-special-days.md) (opening and staffed hours).

## Context

Whether someone may come in depends on more than a hold: their plan, the hour, whether anyone is on,
their age, what they have signed, what they owe. The phone, the tablet and the front desk must give
one answer, and the person must be told what to do about it.

## Decision

1. **One function answers** (`mayComeIn` in `packages/core/src/door/may.ts`) for a Person, a location
   and now. It gives the first reason that stops them, with one sentence and the step that fixes it,
   in this order: a hold; no plan or pass that opens here; closed; outside their plan's times; only
   when someone is on; too young when nobody is on; a document for that; a document for getting in;
   money owed.
2. **Something booked lets them in by itself**, from a few minutes before it starts (15, the
   business's to change) until it ends. The other reasons still apply.
3. **Each plan and pass says when it gets in, for each location** (`core_door_plan`): any time it is
   open, when someone is on, set hours (several stretches a day), only for their bookings, or never;
   and whether it does when nobody is on. A plan paid for every period starts at any time it is open.
   **A pass bought once starts at "only for their bookings"**, because a pass of ten would otherwise be
   unlimited visits.
4. **Hours nobody has set stop nobody, except for the code.** A code opens an empty building, so for
   the code, staffed hours that are not set mean nobody is on. Settings says so in orange.
5. **At the desk somebody is on**, whatever the hours say, when staff check someone in.
6. **Documents are asked for at two points of the host's own**, `door` and `door_alone`
   ([ADR 0641](0641-agreement-points-a-pack-declares-documents-a-person-attaches.md)): the waiver, and
   an extra agreement to be there when nobody is on. A business attaches them where it attaches every
   other document.
7. **Who hears why.** The person reads the sentence on their own phone. Staff read a few words, and why
   someone is on hold only with `people:hold`. The tablet says "Please see the desk" and nothing
   else. An AI gets the few words.
8. It is asked again every time, so a hold set a moment ago stops a code screen already open.

## Consequences

- "Nobody under 18 alone" is a setting (`alone_age`), not a rule of the product. With an age set,
  someone with no date of birth is asked for it.
- An induction, a photo and what one person may do at the door are not reasons yet: the records they
  need were not on main when this was built.
- **2026-12-25 (stage 158).** Something booked that has money still to pay lets nobody in by itself: an
  object names its own money and when it was paid (`personRules.came.paid`), and a room booking does.
  Where nothing else lets them in, the reason is `owing`: "Pay for Sauna at the desk to get in." A plan
  that opens the door still does, and staff may let them past.
- A business with no door settings goes on as it did: staff let people in.

- **2026-12-26 (stage 167, [ADR 2270](2270-an-adult-with-a-child.md)).** Somebody booked in with an adult on file gets in once that adult has:
  `with_adult`, "Priya checks in first." An adult who has already come in today counts.

## Note (2026-12-25): with more than one location (stage 168)

- A plan or pass that does not work at a location (ADR 2281) never opens its door: the answer is
  "not here", as for one set to never.
- A booking opens the door of the location it is at, and no other, and a check-in ticks only that.
- With no location named, `door.may`, `me.getIn` and `me.getIn.code` answer for the person's home. The
  app asks about the location picked on Home or Book. Settings and Who's in now pick one at the top.

## Amended 2026-12-25 (stage 157, ADR 2173)

A location may ask for a level or a skill before somebody gets in: an induction. It is the reason `needs`,
said after what their plan says and before a time with nobody on. It is not asked of somebody booked in
now. A photo of the member is still not a reason.

## Amended 2026-12-27: check-in has closed (stage 173, [ADR 2331](2331-check-in-closes-and-a-place-can-go.md))

A new reason, `checkin_closed`: a person checking themselves in after it has closed. At the tablet it
comes before the rest. On their own phone a plan that lets them in still does. Staff are not bound.

## Amended 2026-12-26 (stage 190, [ADR 2501](2501-a-doors-list-is-worked-out-ahead.md))

The same function is asked at later moments, to work out what a door that opens by itself is told ahead. A
rule added here is in a door's list without more work. One that turns by the clock adds its moment in
`door/moments.ts`, or the door hears of it up to six hours late.

## Amended 2026-12-27 (stage 190)

A pause planned ahead stops its plan opening the door from its first minute, as it stops the plan paying
for a class then (ADR 2221), whether or not the payment provider has said that it began.
