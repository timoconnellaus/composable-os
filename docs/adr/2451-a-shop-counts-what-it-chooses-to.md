# ADR 2451: A shop counts what it chooses to

Status: accepted, 2026-12-26 (stage 185). Amends ADR [0680](0680-the-stock-behaviour.md) (stock) and
builds half of what stage 37 step 4 named `order.return`.

## Context

A record with `stock` was always counted: a new product had none, so it was sold out until somebody
typed an opening number. A gym that sells water from a fridge doesn't want to count it. It wants to
count hoodies.

## Decision

1. **`stock.startsOff`**: a new record of the object is not counted until somebody starts. The Shop
   declares it. Records that were counted before stay counted.
2. **Not counted is a counter with no number of places**, the way a class with no limit is. The
   database then holds any sale, and nothing in the sale's path asks whether a thing is counted. There
   is no second flag to disagree with it, and no migration.
3. **Its ledger's sum stays 0.** A sale of a thing nobody counts writes no movement, and stopping a
   count takes what is left out of the ledger. On hand is always the ledger's sum or not known.
4. **`stock.count` starts and stops it**, and any first movement (opening stock, a delivery, a count)
   starts it too. Starting asks how many there are, those somebody is paying for included.
5. **`stock.return` puts back what somebody brought back**: a `returned` movement on the order's line,
   never more than it sold. It moves no money: a refund stays `order.refund`, with its own approval.

## Consequences

- Staff see empty numbers for a thing that is not counted, never 0.
- The money half of a return (the refund of a line's share) is still to build in stage 37 step 4.

## Proof

`packages/core/test/stock-count.test.ts`.
