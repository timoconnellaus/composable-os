# ADR 2454: Lent and bought with a booking

Status: accepted, 2026-12-26 (stage 185). Amends ADR
[2390](2390-a-business-says-what-to-bring-and-the-host-asks.md): borrowing there kept no count.

## Context

A class asks "Got grip socks?" and somebody answers Borrow or Buy. Nothing said whether there was a pair
left. Twelve people could borrow eight.

## Decision

1. **Gear may name what is lent**: `gear.lend`, a relation to something whose loans declare `lends`. Gear
   that names nothing works as before.
2. **One is kept in the batch that writes the booking**, for the time of the class. The one bought comes
   off the shelf in the same batch. So the last pair is promised once, whoever books first.
3. **It is charged with the booking alone.** The loan carries no price of its own.
4. **It goes when the booking goes.** Cancelled, moved or called off, what was kept is free again and what
   was bought is back on the shelf. What is already in somebody's hands stays out until it is given back.
5. **A class that moves takes what was kept with it.** Each keeps its own one where that is free at the
   new time. The others get what is left, and what does not fit is let go, and staff are told how many. So
   a class can always be moved, however many people borrowed.
6. **Something kept and never handed out frees itself** when it would have been due back.

## Consequences

- The question shows Borrow only while one is free for that time, and Buy only while there is one.
- Refunding money for a cancelled booking is the booking's rule, as before.

## Proof

`packages/core/test/lends.test.ts`, "with a booking", and `apps/runner/test/shop-hire.test.ts`.
