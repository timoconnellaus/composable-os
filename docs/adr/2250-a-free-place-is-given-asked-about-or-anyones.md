# ADR 2250: A free place is given, asked about, or open to the first yes

Status: accepted, 2026-12-26 (the owner, for all pieces of the gym app plan; stage 165). Amends
[ADR 0520](0520-a-waitlist-on-a-claimant.md) (the waitlist) and
[ADR 0590](0590-routine-mail.md) (mail sent without approval), and decisions
4 and 6 of [stage 31](../stages/31-bookings.md).

## Context

When a place came free, the host booked the next person in without asking. Some gyms want them
asked first: a class someone joined the waitlist for on Monday may not suit them on Thursday. Others
want everyone told, and the quickest to have it. An ask needs a kept place, an end time, and
somebody to pass the place on when no answer comes, at a sensible hour.

## Decision

1. **`claims.waitlist.offers` names a choice of three ways**, a class type's over the
   organisation's: `next` (the host moves the first waiter in, as before), `ask` and `all`. A
   business that changes nothing keeps `next`.
2. **Someone asked is still a waiter.** They hold and spend nothing. The waitlist's own hold keeps
   the place, so it counts as taken and nobody booking directly gets it. The rule to keep is one
   count: never more people being asked than places held. The batch that asks checks it as it
   commits (`askGuard`), and giving holds back leaves one for each person being asked.
3. **An ask is answered once.** Yes moves them into the place and spends the use. No, or the end of
   their time, passes it to the next, and they stay on the waitlist for a later one. Two answers at
   once, or an answer and the clock, are settled by whichever commits first (`answerGuard`).
4. **Nobody is asked who could not be booked.** The move is tried first with nothing written. If it
   would be refused (no plan, their age, on hold) they are passed over with the reason and told why.
   The yes is judged again, since things change in an hour, and as the person's own booking though
   the host makes the move: what is to be signed, what the class needs first and its gear too.
5. **Quiet hours hold the ask, not the place.** Nobody is asked between two times of day, by the
   class's own clock. The place waits, and the time to answer starts when they are asked. An ask
   already open runs out at its time, and the next person is asked when quiet hours end.
6. **The cut-off ends every ask.** An ask is never open past it. From then on the place is anyone's,
   and whoever still waits is told once for each place, except someone who just said no.
7. **`all` keeps no place.** Everyone waiting is told. A yes is a move onto a free place, which the
   counter settles: one gets it, and the others are told it is gone and stay on the waitlist.
8. **A bell is not a waiter.** `offers.watch` names an object of the pack for somebody who only wants
   to know when a place opens. It holds no place in line, spends nothing and counts towards no limit.
   Who may be told is decided for each class before its people are read, so a cancelled class, or
   one whose places go to the next person, never uses up a minute's messages.
9. **Times the host works out may go in routine mail.** "Say yes by 11:20 am" is a sum of a person's
   setting and the clock. ADR 0590 holds a value nobody stands behind, so the two times of a waitlist
   (`waitlistTimes`) are allowed on the waiter's own record, and only there. In return the contract
   check refuses a pack whose lengths of time an AI could set (`personApproves`).

10. **A coach reads that someone was passed over, never what they lack.** The front desk's list has
    the reason. "On hold" is said to a coach where the list says it already (ADR 2060).

## Considered

- **A state of its own for someone asked.** Every list, limit and rule that knows `waiting` would
  have to learn it, and a running host's bookings would change shape. A waiter with an end time is
  the same thing in two fields.
- **A new kind of hold.** The waitlist's hold already does this, and the counter knows it.
- **Skipping someone who does not answer from then on.** One missed message should not cost them
  their turn. They stay where they are and are asked about the next place.

## Consequences

- No migration: the choices and answers are pack fields and settings.
- An ask, and an end of one, happen within about a minute of their time (the minute cron).
- A pack with a waitlist of its own can offer places by declaring `offers`; the host knows nothing
  about classes.
- The two new messages (asked, and the bell's) are automations. In a business already running they
  wait until a person connects them, as every new automation does.

## Amended 2026-12-27: a place given away (stage 173, [ADR 2331](2331-check-in-closes-and-a-place-can-go.md))

A place nobody checked in to is handed on by the way the business chose. Where that is after the
cut-off, everyone waiting is told and the first yes has it.
