# ADR 2251: Staff offer a place by hand

Status: accepted, 2026-12-26 (the owner, for all pieces of the gym app plan; stage 165). Builds on
[ADR 2250](2250-a-free-place-is-given-asked-about-or-anyones.md).

## Context

A coach promised the next place to someone, or knows who can come at short notice. Before, staff
could only cancel and book people around the waitlist.

## Decision

1. **`waitlist.offer` asks one waiter**, wherever they are in line and whichever way the business
   chose, at any hour. It is an ordinary ask: a kept place, an end time, a yes or a no.
2. **It needs a free place**: one the waitlist holds that nobody is being asked about, or one open to
   anyone, which the offer takes into the waitlist's hands in the same batch. The counter refuses it
   when somebody booked first. With none free it says so. It never goes past the places.
3. **It is not made after the cut-off**, when a place is anyone's and staff can book them in.
4. **What was asked is kept on the booking**: when, until when, what they said and when. Staff read
   it beside the name, on the class's list and on the timetable.

## Considered

- **Staff booking the waiter in instead.** They already can (`bookFor`), but it answers for the
  member.

## Consequences

An AI may offer a place where staff would let it change bookings. Its call goes through the same
approval as any other.
