# ADR 2271: The adult's place is made with the child's

Status: accepted (owner, 2026-12-25, with the gym app plan;
[stage 167](../stages/167-an-adult-with-a-child.md)). Builds on ADRs
[2270](2270-an-adult-with-a-child.md), [0501](0501-a-record-s-states-claim-its-place.md) (places),
[0520](0520-a-waitlist-on-a-claimant.md) (the waitlist) and
[0560](0560-a-paid-line-moves-a-record-that-exists.md) (a paid class).

## Context

Where the adult needs a place, two bookings have to stand or fall together. A screen that makes one and
then the other can stop half way, and leaves a child alone or an adult paying for nothing.

## Decision

1. **The host makes the adult's booking in the child's batch.** Both are made or neither is. It is
   marked as there with a child (`agesOf.adult.as`), copies how the child's is paid, and is paid from
   what the adult holds. An adult already booked in keeps the booking they have. Whoever has the place
   agrees to what the class asks for: the host asks for the adult's signature wherever it makes their
   place, on a paid class and one booked every week too, and says it is theirs that is missing.
2. **A customer takes a place only for themselves.** Another linked adult books theirs first, since it is
   their pass that pays. Staff may take it for anybody. Somebody not on file can't have one.
3. **It is given back with the last child's.** A place made for a child goes when no other child there is
   with that adult. A booking the adult made themselves stays. Moving the child brings the place along.
   The other parent, or the child with a sign-in of their own, may cancel the child's: giving the
   adult's place back is then the host's own write, for that one booking, and they are told first whose
   place goes too.
4. **An adult can't leave a child behind.** Cancelling or moving their own booking is refused while a
   child depends on it (`adult_has_children`, naming them). The screens ask once about both. What the
   business cancels goes through.
5. **Nobody waits for two places.** A full class with a waiting list takes no child whose adult still
   needs a place: a place may come free for one and not the other.
6. **On the website it is one order of two lines** at the drop-in price, since that order pays for
   both. An offer is judged on the child for both places: money off for new people comes off both
   when the child is new, whoever comes with them.
7. **The adult is asked what their own booking would ask.** What the class needs first (ADR 2170), a hold,
   one their health answers put on them included, and how they have each must-have (ADR 2390), wherever
   the host makes their place: a pass, a paid class, one booked every week, a yes to a place that came
   free. A level is asked of them too; the class's ages are not, since those are the child's. Their gear
   is said with the child's booking (`agesOf.adult.gear`), kept for every week, and priced on their own
   line of an order. Moved to another time it goes with them, at the price agreed. Staff are never
   stopped by gear, here as elsewhere. The refusal says it is the
   adult's, and an adult without what is needed leaves neither booked.
8. **A late cancel of the two is one late cancel.** The child's has the fee, the free one and the miss.
   The place made for the adult uses their class and nothing more (ADR 2240), whoever cancels, and the
   words before the yes say so. Not turning up is still each person's own.

## Consequences

- With one place left neither is booked, and they are told so.
- A refund is of the whole order, and a person on the staff approves each one. If a second child is
  bought in later with the same adult, and the first child is cancelled, the refund offered covers the
  adult's place too, though they still have it for the second child. Staff see that before they approve.
- Changing who comes books the new adult's place and gives back the old one's, in one step.

## Proof

`apps/runner/test/bookings-adults.test.ts` ("an adult who needs a place", "an adult's
place, given back by somebody else", "what must be agreed to first") and
`apps/runner/test/bookings-adults-asked.test.ts` (needs, holds, gear, and the one fee).

## Amended

2026-12-27 (stage 182, [ADR 2422](2422-a-make-up-stands-in-place-of-the-class.md)): an adult whose place goes back
with the child's gets a make-up class of their own where their place used a class of theirs and it was said in
time, as if they had cancelled it. They are told with the child's, before the yes.
