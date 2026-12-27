# ADR 2420: When a pass's days start

Status: accepted, 2026-12-26 (stage 182). Builds on
[ADR 0511](0511-the-memberships-pack-and-passes.md) and
[ADR 0494](0494-which-holder-pays-and-what-happens-to-uses.md).

## Context

A pass was valid from the moment it was bought to the same time of day so many days later. Gyms sell passes
that start when someone first books, when they first come, or when a coach signs them off, and day
passes for one to 30 days in a row with the first day picked.

## Decision

1. **A holder may say when its days begin** (`allowance.holds.starts: { on, days }`): `bought`,
   `booking`, `visit` or `staff`. What is on sale says it with `grants.valid.starts`, `startWithin`
   (months) and `firstDay` (how many days ahead the buyer may pick).
2. **Until it starts, `from` is empty** and `until` is the last moment it can start, or empty. There is
   no second pair of dates and no new state: starting it writes both.
3. **Days are whole local days.** The first one counts, whatever the time, and it ends at the last moment
   of the last (11:59 pm), across a change of clocks. A thing on sale with nothing set for `starts` keeps
   today's rule, to the same time of day, so a business already running sees no change.
4. **At the first booking** the day of the booking is day one. **At the first visit** it is the day of
   the class someone is marked as having come to (the spender's `came` states), or the day a door or
   the desk lets them in with nothing booked and nothing else of theirs running.
5. **What a waiting pass pays for** must fit the days it will have: for `visit`, everything booked with
   it within so many days of the earliest; for `booking`, within so many days of today. Beyond that the
   refusal is `past_days`. One staff start pays for nothing until they do (`not_started`), and lets
   nobody in at a door. Only what is still to come counts: a class its person missed, or cancelled late or
   for a make-up, keeps its use and starts nothing, so it holds no later class to its date.
6. **One that has started is used before one that has not.** Among those started, the one that ends
   first, as before. The member may name another.
7. **Staff start a pass, or move its days, with a reason,** through a tool only a person with the
   passes permission may call (ADR 0513). Classes already booked stay booked.
8. **The first day picked** is kept on the order's line (`core_order_line.first_day`, migration 2620). A
   day that has gone by when the payment arrives becomes the day it arrives.

## Consequences

- With `visit` and a last day to start, a class on or after that last day can't be booked with a pass that
  has not started: it would start too late.
- The migration adds one empty column and can be rolled back.
