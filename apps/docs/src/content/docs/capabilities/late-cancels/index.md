---
title: "Late cancels and no-shows"
description: "Until when a cancel is free, what it costs after that, how many a year are free, and when too many stop somebody booking ahead."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

Until when a cancel is free, what it costs after that, how many a year are free, and when too many stop somebody booking ahead.


## What it is for

A place somebody gives back an hour before a class is hard to fill, and one they never use is lost. A
business says until when cancelling is free and what happens after that. People see the cost before they
confirm, and staff can let anyone off.

## Concepts

- **Free until**: so long before the start, or a clock time the night before for something early.
- **Late cancel** and **no-show**: a cancel after that time, and not turning up. Each uses the visit, and may
  cost a fee too.
- **Free one**: one of so many a year that cost nothing. The visit comes back.
- **Too many**: so many in so many days, and the person can't book ahead for a while. It is a
  [hold](/capabilities/on-hold/) that ends by itself.
- **Let off**: staff take back the fee, the visit and the count, with a reason.

## How the pieces fit

- An object says what its cancels cost with [`cancelRule`](/reference/behaviours/#cancelrule), naming the
  pack's own settings. Bookings declares it for classes.
- `misses.preview` answers the cost of a cancel made now, by the same rule and clock as the cancel. The fee it
  says is the most the person pays.
- The runner's minute step settles a late cancel when what was booked starts, and a no-show 30 minutes after
  it ends. Each is settled once.
- A fee is a [waiting charge](/capabilities/late-payments/): it goes on the next payment of whoever pays for
  the person's plan.
- Free ones and misses are counted from the bookings each time, so there is no number to put right.

## Main flows

- **Cancel late.** The person is told what it costs, how many free ones are left and whether the next one
  stops them booking. They choose Cancel anyway or Keep it.
- **Nothing counts.** The place came from the waitlist after a free cancel had ended, somebody else took it, the
  business changed the time, or they booked the same thing again.
- **Too many.** The person is emailed until when they can't book ahead. The business chooses whether what they
  have booked is cancelled, and whether they may take a free place on the day.
- **Let someone off.** Staff give a reason. A fee still waiting comes off, a paid one comes back as credit, the
  visit goes back, and a stop with too few misses behind it ends. The assistant and automations can't do it.

## What is built

All of the above, for Bookings' classes. Fees and stops start off, and a business should check with a lawyer
what fee it may charge. It has run on the pretend payment provider only. One to ones and rooms keep their
own late point and have no fee.


## Reference

Generated from the code:

- [Operations](/capabilities/late-cancels/operations/)
- [Permissions](/capabilities/late-cancels/permissions/)
- [Behaviours](/capabilities/late-cancels/behaviours/)
- [Screens](/capabilities/late-cancels/screens/)
- [Decisions](/capabilities/late-cancels/decisions/)

The specification is stage 164's, [164-late-cancels-and-no-shows.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/164-late-cancels-and-no-shows.md).

This page is [misses/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packages/core/src/misses/docs/overview.md), written by hand beside the code.
