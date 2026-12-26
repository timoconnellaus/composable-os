# ADR 2131: Limits on how much one person books

Status: accepted, 2026-12-25 (the owner, for all pieces of the gym app plan; stage 153). Builds on
[ADR 0501](0501-claimants-a-booking-holds-its-own-place.md) (a booking holds a place),
[ADR 0502](0502-declared-uniqueness.md) (one booking a class) and
[ADR 0520](0520-a-waitlist-on-a-claimant.md) (the waitlist).

## Context

Gyms stop one person holding too much: eight classes at once, three in a day, two at the same time,
two in a row. Nothing in the host could say it. Checked only in the tool, two phones booking in the
same second would both pass.

## Decision

1. **An object may declare `limits`**: whom its records are counted for, the states that count, when
   each is, and the settings holding the numbers (`atOnce`, `inDay`, `inRow`, `overlap`). An empty
   setting is no limit. Bookings count when booked, waiting, or held while someone pays.
2. **The database holds them.** The write counts the person's others inside its own batch
   (`core_limit_guard`, migration 2330) and fails past the limit, after whatever committed before
   it. The loser of a race is run again on what is there now, so it is refused with the limit's own
   words and numbers.
3. **Judged when a record comes to count.** A waiter moved into a place was counted already, so the
   move is never refused by a limit.
4. **Customers are bound, staff and the host are not.** `bookFor` and `move` first answer
   `confirm` with every rule the booking passes, in words. A person on the staff calls
   again with `anyway: { rules, reason? }`, the one shape every such rule has
   ([ADR 2041](2041-ages-checked-wherever-someone-books-or-buys.md)): it passes only the rules they
   were shown, and a new one is asked about. The booking keeps the reason (`anywayReason`) and the
   codes (`anywayRules`), and the audit log has the call. An AI is told the rules and cannot pass
   them.
5. **A class moved over another booking keeps both.** `capacity.clashes` names who is then in two
   at once; the tools that move a class say so before the move where one class moves, and after it.
6. **Where these come among the refusals.** For a customer the order is
   [ADR 2060](2060-one-place-that-says-whether-a-person-may-book.md)'s, with these limits last: on
   hold, the windows, ages, agreements, what this one person can book, then how much one person
   books. Staff are not refused by the windows and limits but asked about them, together, before the
   booking is tried: a hold is still said first, and ages, agreements and what this one person can
   book come after.
7. **Each limit has its own code and sentence.** `overlap`, `in_row`, `most_in_day`,
   `most_at_once`. `used_up` says what the plan covers and names the plan on sale that covers the
   next most.
8. **Two at the same time stays allowed for a business already running.** The setting starts as
   allowed. The gym's setup turns it off for a new gym, with no `upgrade`, so a running one is
   untouched.

## Considered

- **An exclusion constraint for overlaps.** It would bind staff, and could not follow a setting.
- **A counter per person.** The count depends on the time now and on classes that move.
- **A rule on the plan** ("up to eight booked at once"). What a plan pays for is its uses. A limit
  for one person is piece 06's.

## Consequences

- An AI client or an API caller that books someone past a rule is asked first, where it was not
  before. With no limit set and booking open, nothing changes.
- A visitor who pays with no account cannot be counted: they are nobody until they pay.
- One-to-ones have their own object and are not counted against classes.
- Migration 2330 adds a table, a function and a trigger. A release before it runs on the schema.

## Amended 2026-12-25 (stage 166, [ADR 2262](2262-a-customer-changes-a-booking-to-another-time.md))

A booking made in place of another (`movedFrom`) does not count the one it replaces.

## Amended 2026-12-25: a week, and a room's own limits (stage 158, [ADR 2181](2181-a-customer-books-a-rooms-free-time.md))

The guard counts a week as well as a day (`in_week`, migration 2380). A room carries its own limits for
room bookings, counted apart from the limits on classes.

## Amended 2026-12-26 (stage 167, [ADR 2270](2270-an-adult-with-a-child.md))

The guard's table also counts the children one adult brings to one class or room. An operation that
loses the race for the last of a limit is run once more, so the person gets the words of the refusal.
