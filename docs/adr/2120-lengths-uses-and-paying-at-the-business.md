# ADR 2120: A service has several lengths, a longer one uses more, and one may be paid for on the day

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 152 step 1). Amends ADRs
[0493](0493-the-allowance-behaviour.md), [0506](0506-a-spender-paid-another-way.md) and
[0764](0764-appointments-in-the-bookings-pack.md).

## Context

A service had one length and one price, and an appointment spent one use of a pass. A gym sells personal
training in 30, 45 and 60 minutes, each at its own price, and says the hour uses two sessions. It
also lets someone book now and pay when they come. A customer now makes the booking, so none of
these may be what the caller says it is.

## Decision

1. **A kind of shift may have more than one length** (`staffed.open.length.choice`). The other
   lengths are records of their own (`bookings.servicelength`: minutes, price, uses). The kind's own
   length stays where it was and is the first one, so every service set up before this works
   unchanged. A shift names a length or none. The host reads its minutes and refuses, for
   every writer, a length of another kind.
2. **A spender says how many uses it spends** (`allowance.spends.units`). It names a read-only field
   and where to read it from. The host sets it when the record is made and keeps it, so changing what
   a length uses changes nothing already booked. A give-back returns as many as were spent. The host
   counts them all in one write, and the database still refuses a count past the limit.
3. **A booking may be owed** (`allowance.spends.owed`). It spends nothing, as one paid at the desk
   does, and is marked as to be paid. A customer's tool may ask for it, unlike `waived`, because the
   host allows it only where the business's own field says so (`service.payThere`, off by default).
4. **What is owed is the host's price, kept on the booking,** with what the coach costs on top. A
   customer who was shown another amount is told the new one and asked again.
5. **A coach may cost more** (`bookings.serviceextra`: a service, a coach, an amount). It is added to
   a price in money only. A pass pays for the session whoever gives it.

## Considered

- **A list of lengths in one field of the service.** Rejected: the host could not check a booking's
  length by relation, and two people editing would overwrite each other's rows.
- **A separate service for each length.** What a gym would have to do today. Rejected: a member would
  read "Personal training" three times, and who gives it would be set three times.
- **Taking `units` from the caller.** Rejected: a customer's client would decide what it costs.

## Consequences

- Migration 2320 adds `core_allowance_use.units`, one for every use there is, and shows it in the view
  reports read. An older release keeps working beside it, since a use it writes counts as one. Rolling back after two-session bookings exist would lose how many each
  used, so treat it as one way.
- Paying by card in the app is not here. A one to one is paid by what the member holds, or on the day.

## Amended 2026-12-25: a move keeps them too

A move makes a new record in place of the old one, so it read the length and the uses afresh. A service
changed from 60 minutes to 75 left its booked sessions with no time to move to, and one whose length was
taken away could not be moved at all. **A move is the same booking at another time:** it stays as long, and
uses as many sessions, as when it was booked, whoever moves it. The host judges a customer's time by the
length of the one it replaces (`keptByMove`), and `staffing.free` takes `moving` to offer times that long.
It holds for the same person, kind and chosen length; naming another length is judged as a new booking.
A length taken away is no longer named on the moved one. What was to pay moves with it, as before. A
coach's "book the next" is a new booking, so it lasts, costs and uses what the length does now.

## Amended 2026-12-27: paid to the coach (stage 174, [ADR 2345](2345-a-coach-whose-clients-pay-them.md))

`allowance.spends.owed.when` may name up to four fields, and one of them on is enough: the one to one lets
people pay at the business, or the coach is paid directly.
