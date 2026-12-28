# ADR 2240: What a late cancel or a no-show costs is one rule

Status: accepted, 2026-12-25 (stage 164; [the spec](../stages/164-late-cancels-and-no-shows.md)).
Amends stage 31's decision 11 (a no-show has no other consequence). Builds on ADRs
[0503](0503-time-windows-and-staff-only-on-the-transition-engine.md),
[0550](0550-timed-moves-and-a-cancel-that-races-a-booking.md),
[2060](2060-one-place-that-says-whether-a-person-may-book.md) and
[2201](2201-an-amount-waits-for-the-next-payment.md).

## Context

A late cancel kept the visit it used and nothing else. Businesses also charge a fee, forgive one or two a
year, refuse late cancels, or stop people who miss many. Classes, one to ones and rooms need the same
thing with different numbers. The member must see the cost before they agree to it, and the number they
see must be the number they pay.

## Decision

1. **An object declares `cancelRule`**: its late and missed states, where each goes when the visit comes
   back, when what was booked starts and ends, and one to four steps. A step begins at a moment and says
   what a cancel costs from then: the visit, a fee, part of the price back, or that it can't be cancelled.
   Every number is a setting of the pack, or a field of the record's kind. It holds money, so only a pack
   shipped with the platform may declare it.
2. **One reading of it** (`packages/core/src/misses/rule.ts`) answers the preview, the write and the
   settling. A pack or a screen never works the cost out.
3. **What was quoted is kept.** The booking is written with the fee and the credit it was told about.
   Settling reads those, not the settings of the day. So is that it was a free one: it is settled as one,
   even when the business has since given fewer. The screen sends the fee it showed (`expectFee`), and
   a cancel that would cost more is refused, to ask again.
4. **Counts are read from the bookings.** No table holds a number that could drift. Free ones and misses
   are counted each time, so letting someone off changes them by itself. No migration is needed: the fields
   are the pack's own.
5. **Too many becomes a hold** (`core_person_stop`, kind `missed`): it is refused, emailed and ended as
   any other. A miss counts towards one stop only.
6. **What isn't the person's doing never counts.** The host works out why and keeps the reason.
7. **Everything starts off.** An empty fee is no fee, an empty "too many" is never.

## Consequences

- One to ones and rooms get this by declaring their own steps. The host, the emails' amounts and "let
  off" are ready for them.
- The one thing that changes for a business already running: a late cancel whose place somebody else took
  gives the class back. `exemptGivesBack` turns that off.
- Fees need the order currency. Without one there is none.
- Counting is a query over one person's bookings, and the settling asks for it once per miss.
- An older release ignores the new states' reasons and settings, so a rollback is safe. Late cancels made
  meanwhile are settled when the new release is back, up to 14 days on.

## Not done

A rule that differs by the plan somebody holds, and stops counted apart for classes and rooms.

## Amended 2026-12-27: a place given away can be a no-show (stage 173, [ADR 2331](2331-check-in-closes-and-a-place-can-go.md))

`cancelRule.gone` names the state of a no-show whose place went to somebody else, and the state it
goes to when it is forgiven. It costs what a no-show costs.

## Amended 2026-12-27: a part of the price in place of the visit (stage 174, [ADR 2340](2340-what-cancelling-a-one-to-one-costs.md))

A step may cost a `share` of the price or a set `amount`. The visit goes back and the charge takes its place. A
value may come from a field alone, with no setting behind it. Something booked by one person alone is
settled on the next minute, not when it would have started.

## Amended

2026-12-27 (stage 167, [ADR 2271](2271-the-adults-place-is-made-with-the-childs.md)): a place the host made
for an adult with a child goes back with the child's. Cancelled late, it uses the adult's class and has no
fee, takes no free one and counts towards no stop: the child's booking has all three.

2026-12-27 (stage 182, [ADR 2422](2422-a-make-up-stands-in-place-of-the-class.md)): a late cancel may also give a
make-up class in place of the class it used. It is said with the fee, before the yes. When the miss then costs
nothing, or is let off, the make-up stays and the class does not come back as well.
