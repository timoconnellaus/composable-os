# ADR 2341: The same time every week with one coach

Status: accepted, 2026-12-27 (stage 174; [the spec](../stages/174-one-to-one-extras.md)).
Builds on ADRs [0762](0762-open-hours-and-free-times.md),
[0763](0763-the-customers-check-on-a-free-time.md) and
[2260](2260-a-class-every-week-is-a-record-the-host-books-from.md).

## Context

A class every week is a record the host books from (ADR 2260). A class exists in the timetable; a one to
one does not until it is booked. So the time itself has to be kept from other people before the
week can be booked.

## Decision

1. **An object may keep times** (`staffed.open.held`): its records name one staff member, one client, a
   weekday, a minute and a zone, from a date until a date or no end. A kept time is free for its client
   alone, in `staffing.free` and in the check on a customer's write. Staff may still book over it.
   A coach can't keep two that overlap, the minutes kept free around each one to one included.
2. **The pack books each week as its booking opens**, in an hourly automation, as an ordinary one to one:
   the host judges it and a pass or membership pays. There is no second way to book. A run takes them in
   ten steps of up to 25, and one that fails stops no other. Each hour starts ten further on
   in the list, as many as the slowest run looks at, so all have their turn.
3. **A week that can't be booked is left out and told once**: the coach is away, the business is closed, or
   something else is on. `staffing.free` answers `why` for one start (`at`), to a person or a pack's
   automation and never to an assistant. The client reads that the coach is away, never the reason.
   Where a rule of the business or about the person stopped it, they read that it could not be booked and
   to ask, never which rule.
4. **When nothing pays, or the person is on hold**, they are told once, the time is let go so others can
   book it, and it is tried again each hour. It is kept again when it can be booked.
5. **A pause ends it, unless the coach said to keep it**: one that has started, or one planned when a week
   inside it opens. Either way the person is told.
6. **When two are left on a pass** the person is told, once.
7. **Stopping leaves what is booked.** The coach, the client or a manager may stop it.

## Consequences

- No migration: the record is the pack's.
- `staffing.free` and `staffing.away` answer a shipped pack's automation as well as its tools. Whether
  everybody's time off was read is in the answer (`everyone`), so an empty list can't be mistaken for one.
- An older release does not keep the times. Nothing is lost: the weeks already booked are bookings, and
  the rest are booked when the new release is back.
