# ADR 2260: A class every week is a record, and the host books from it as booking opens

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 166). Builds on ADRs
[0503](0503-time-windows-and-staff-only-on-the-transition-engine.md) and
[2130](2130-a-window-reads-a-clock-time-and-the-plan-someone-holds.md) (when booking opens for one
person), [0493](0493-the-allowance-behaviour.md) (what pays),
[0520](0520-a-waitlist-on-a-claimant.md) (the waitlist),
[2131](2131-limits-on-how-much-one-person-books.md) (limits) and
[0500](0500-recurring-a-weekly-rule-in-local-time.md) (weekly classes in local time).

## Context

Someone who comes every Tuesday books every Tuesday, and loses their place the week they forget.
The owner wants it to book itself as each week opens, first in the order people asked, and never
past what they pay for. A pack cannot do this: it would need to act as the member, a little before
everyone else, on a clock.

## Decision

1. **A repeat is a record of the pack's own object that declares `repeats`** (`packages/sdk/src/repeats.ts`):
   a person, what is repeated (a class type), a weekday and a local time, with optional first and last
   days, days to leave out and whether to join the waitlist. No core table: the pack's object holds
   it, so people read, export and erase it as any other record.
2. **The host makes each week's booking.** The minute cron (`runRepeatsDue`) takes the live repeats
   in the order they were set. It books each class of that type, weekday and local time that is
   about to open for that person.
3. **It books 15 minutes before booking opens for them, judged as at the opening.** Nobody can press
   Book first, and a longer window from a plan opens their repeat earlier, as it does their own press.
4. **Every rule the person's own press would meet is met**: on hold, ages, agreements, the window,
   the limits, what they hold, the places. The host is not a way past a rule. A paused membership
   books nothing, and goes on when it is live again.
5. **A class is dealt with once.** One refused is written on the repeat with the reason, which a pack
   turns into a message, and the next week is tried afresh. Nothing left to pay with, or nothing
   that covers it, is told once and then not again until the reason changes or a week is booked;
   staff see the reason all the while. Any booking the person has had on a class,
   a cancelled one included, leaves that class alone.
6. **`kept` is the most places repeats may take of one class** (a setting; empty is all). Past it they
   are told, and may still book by hand when it opens to all.
7. **When the weekly class moves, people are asked.** A repeat whose series has no class at its time
   any more waits for an answer with the new time as a suggestion. It books nothing until they say so.
   Following is the same weekly booking going on, so it is let through whatever the setting in 8 says
   by then. A class moved for one week only is told, and never counts as further than the time it
   was made for: the regular weeks up to it are still booked.
8. **Who may set one is a setting**: everyone, those whose plan gives it, nobody. Staff may always
   set one for someone. The host checks it when the record is made, not the screen.

## Consequences

- A cancelled class and a holiday are weeks with no class to book; nothing special is written.
- The repeat matches a day and time, not one series, so a class remade as a new series goes on.
  Two classes of one type at the same time in two rooms are one repeat: the first with a place.
- One tick looks at 100 repeats. A business with thousands opening in one minute books them over
  the next ones; the 15 minutes are for that.
- Turning repeats off stops new ones. Those already set go on until they are stopped.
- The steps are the host's own operations (`repeat.take`, `repeat.settle`, `repeat.ask`), which
  nobody else can call. A business whose approval policy denies them books nothing, and it is logged.
- Another product uses it for any place taken weekly. Nothing in it says class or gym.

## Proof

`packages/core/test/repeats.test.ts` (30 people and 20 places, the week the clocks change, a pack
running out, a pause and after, holds and limits, two ticks at once) and
`apps/runner/test/bookings-repeats.test.ts` on the shipped packs.

## Amended 2026-12-26 (stage 167, [ADR 2270](2270-an-adult-with-a-child.md))

A repeat keeps who comes with a child and what was ticked (`copies`), and each week's booking is made
with them. A week that needs an adult and has none is not booked, and the family is told.

## Note (2026-12-26): at a location (stage 168)

A repeat is at one location, copied from the class it was set on, and only that location's classes
are booked from it: the same class at the same time elsewhere is another repeat. Each week is asked
where the member's plan works ([ADR 2281](2281-where-a-plan-works.md)). When a weekly class moves to
another location, the repeat asks before it follows, and says which location it thinks it moved to.
Changing a booking to another time leaves out the times at a location where what paid doesn't work,
and the rules and the price are the new class's location's.
