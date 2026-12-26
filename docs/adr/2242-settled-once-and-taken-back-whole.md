# ADR 2242: A miss is settled once, and taken back whole

Status: accepted, 2026-12-25 (stage 164; [the spec](../stages/164-late-cancels-and-no-shows.md)).

## Context

At the moment of a late cancel it is not known whether somebody else will take the place. At the end of a
class the list may still be put right. Charging at once would mean many fees taken back. And staff must be
able to forgive, before the fee is paid or after.

## Decision

1. **A late cancel is settled when what was booked starts, a no-show 30 minutes after it ends**, by the
   minute step that marks no-shows. One that can never count is settled on the next minute.
2. **Once.** A fee's occasion is the booking and the moment it was missed (ADR 2201). The batch also fails
   when the booking, or another of the same person's, was settled meanwhile, so two can't both be the free
   one. The first cancelled is the free one, whichever class starts first. Letting off, and putting a mistake
   right, fail the same way when what it came to has changed since it was read, so no fee is left standing
   and no credit is given twice.
3. **Letting off undoes all of it in one batch**: the fee, the visit, and the count. A fee still waiting
   comes off the next payment. An unpaid order for it is cancelled. One already on a payment, or paid,
   comes back as credit, because the host never sends card money back by itself.
4. **A stop with too few misses left behind it ends.** The misses still there go on counting.
5. **Only a person on the staff lets someone off, with a reason**, through a pack's tool that says who may.
   For classes that is the front desk (`bookings:desk`). It is on the booking and in the audit log.
6. **Putting a mistake right does the same**: a no-show who was there, or a class the business cancels.
   Credit already given for part of a price stays with the person: the refund that follows is for the rest,
   and there is none when all of it came back.

7. **The email with what it came to is routine** (ADR [0590](0590-routine-mail.md)): the amount is the
   host's own sum of settings only a person may change.

## Consequences

- A member is told the cost at once and gets the email with what it came to after the class.
- What was missed more than 14 days ago is never settled, so a host that was off for long does not send
  old fees.
- Bookings a stop cancelled stay cancelled when it ends: the places may be somebody else's.

## Not done

Undoing "let off". Marking somebody as there after their visit was given back.
