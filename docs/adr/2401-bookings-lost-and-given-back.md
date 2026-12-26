# ADR 2401: Bookings lost in a suspension, and given back

Status: accepted, 2026-12-26 (stage 180). Amends
[ADR 2061](2061-a-hold-cancels-only-what-was-shown.md), decision 4, for suspensions.

## Context

Gyms step suspensions up: the first gives the bookings back, the next does not. Cancelling as the
business always gives the use back and refunds what an order paid. And when staff find they were wrong,
the bookings should come back, though somebody else may have the place by then.

## Decision

1. **`personRules.lose`** names the state a booking goes to when it is lost: the place is free for
   someone else, the use stays spent and no money goes back. Only a booking that spent something can be
   lost; a place on a waitlist or one being paid for is cancelled as before. Bookings' state is `lost`.
2. **`core_warning_booking`** keeps each booking a suspension cancelled, and how.
3. **Taking it back is two steps.** The first save ends the hold and turns what was lost into an
   ordinary cancellation by the business, so the use comes back. Then each booking is made again by
   itself (`warning.giveBack`), under every rule a booking made by staff meets: the class may be full,
   or something else may be booked then. Each one that can't be made is said, and the rest go on.
4. **`personRules.again`** names the fields copied to the new booking. The old record stays as history.
   One that an order paid for is not made again: its money goes back, and staff are told.
5. Ending a suspension early ("End it now") gives nothing back, as with any hold.
