# ADR 2422: A make-up stands in place of the class

Status: accepted, 2026-12-26 (stage 182). Builds on ADRs
[0493](0493-the-allowance-behaviour.md), [0494](0494-which-holder-pays-and-what-happens-to-uses.md) and
[2130](2130-a-window-reads-a-clock-time-and-the-plan-someone-holds.md).

## Context

Someone on two classes a week who says in time that they can't come gets the class back this week, which
is no use to a family that comes on Tuesdays. Swim schools and kids' programs give a make-up instead: one
more class, to use by a day the business sets.

## Decision

1. **A make-up is an allowance holder of one use**, a record of the extension's own, made by the host in the
   batch of the cancel (`allowance.spends.makeUp`). So only its own person spends it, on the class types it
   names, once, until its last day, and every rule a pass meets it meets too.
2. **It stands in place of the use, never beside it.** The use stays spent. Were both given, one missed
   class would be two.
3. **The better of the two.** Where the class going back would last longer than the make-up (a pack good for
   a year), it goes back as before, and no make-up is made.
4. **Nothing for what cost nothing:** an unlimited plan, a class paid for at the desk, or a plan
   that says its classes can't be made up.
5. **Judged by the time they said it,** in minutes before the class, whatever state the cancel gives. A
   late cancel for the plan may still be in time for a make-up.
6. **The most** is counted over those held now, those given this month, or those given this term. The
   write holds it: the cancel locks the person's row and counts again, so two at once can't
   give one too many. The one that loses is refused whole and may be sent again. One staff add by hand
   is not counted.
7. **By when:** the end of next month from the class's date, the last day of the term it falls in, so many days
   after it, or never. Between terms, or with no terms set, the end of next month.
8. **A make-up cancelled in time is theirs again,** the same one with the same last day; too late, it
   is used. In time here is the make-ups' own notice, whatever the class's late-cancel time says for a
   pass, and what they are told names the make-up.
9. **Never both by another way.** Once a make-up is given for a booking, nothing gives its class back:
   not the business cancelling the class later, not letting off a late cancel.
10. **Staff add or take one off with a reason,** through a tool only a person with the permission may call. Its
    terms are read only to all other code, as a pass's are.
11. **An adult who came with a child** ([ADR 2271](2271-the-adults-place-is-made-with-the-childs.md)) whose
    place goes back with the child's is judged as if they had cancelled their own: where their place used a
    class of theirs, they get a make-up too, on the same terms. Both are said before the yes.
12. **A fee and a make-up are separate.** A late cancel ([ADR 2240](2240-what-a-late-cancel-or-a-no-show-costs.md))
    may charge a fee and still be in time for a make-up, when the make-ups' notice is the shorter. Both are said
    in one answer before the yes; a yes that was told of a make-up is refused if there is none any more. When
    the miss later costs nothing (someone else took the place, a free one, let off by staff), the fee goes and
    the make-up stays: the class is not back as well.
13. **It pays for a place from the waitlist** like anything else they hold. Its hours
    ([ADR 2424](2424-a-holder-that-pays-close-to-the-time.md)) are judged when the place comes, not when they joined.
14. **A weekly booking never spends one by itself** ([ADR 2260](2260-a-class-every-week-is-a-record-the-host-books-from.md)), on the
    class or on its waitlist. A make-up is for a class its person picks, and one used up by a class they book every
    week would be gone before they knew. When nothing else pays, that week is not booked and they are told, as
    before; they can book it with the make-up themselves.
15. **Leaving a plan takes none away.** A make-up stands for a class they paid for and missed, so it stays
    until its own last day, and so does a class booked with it. What the plan had paid for after its last day is
    cancelled as the business's, which gives none.

## Consequences

- The rules are kept once for the business, with which class types have them, not on each pass. A plan or
  a pass can only opt out.
- `core_allowance` holds one more row for each make-up. No new table.
