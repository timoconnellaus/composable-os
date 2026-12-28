# ADR 2122: What pays, and what cancelling costs, are told before the press

Status: accepted (owner, 2026-12-25, with the gym app plan; stage 152 steps 1, 2 and 4). Builds on
ADR [0494](0494-which-holder-pays-and-what-happens-to-uses.md). Amends ADR
[0435](0435-sellable-what-may-be-bought-and-what-a-paid-line-grants.md).

## Context

A class spends whichever pass or plan the host picks (ADR 0494), and the member finds out after. A
one to one costs more, and a pack may be nearly used up or belong to a child.

## Decision

1. **The host can be asked what would pay** (`allowance.options`, a pack's tool only). For a record
   not made yet it lists what that person holds: the one it would choose first, then the others in its
   order, each with what is left now and after, then those that cannot pay and why. It judges each as
   the booking itself would, and changes nothing.
2. **The member may choose another.** The booking names the holder, and the host still refuses one
   that is not that person's or does not cover it.
3. **A cancel is asked for twice.** The first call says whether it is free or uses the session. The
   second carries what the member was told (`expect`). If the free time ended in between, nothing is
   cancelled and they are asked again.
4. **An object with a price a caller can read is answered with the currency**, as a sellable one is.
5. **The phone app shows prices and sells nothing.** With nothing that covers a one to one and no
   paying at the gym, the member reads that and is pointed to the gym. There is no link to buy.

## Consequences

- The check and the booking are two calls, so a pass can run out between them. The booking is then
  refused with the reason and the check is read again.
- The phone app's block is not marked `noPurchase` (that mark also forbids showing a price). Nothing in
  it opens a checkout. Card payment in the app is piece 31's.

## Amended 2026-12-27: what a cancel will cost (stage 174, [ADR 2340](2340-what-cancelling-a-one-to-one-costs.md))

What is told before booking now includes each step of what a cancel costs, from `misses.terms`.
