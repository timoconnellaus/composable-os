---
title: "Late cancels and no-shows: operations"
sidebar:
  label: "Operations"
  order: 1
editUrl: false
---

The core operations that are this capability's (named `misses.`). Each links to its full reference, with its input and output.

| Operation | What it does | Audiences | Risk | Permission |
| --- | --- | --- | --- | --- |
| [`misses.preview`](/reference/operations/misses/#missespreview) | What cancelling a booking now would cost, before anyone confirms: nothing, the visit, an amount on the next payment, one of the year's free ones, or that it can't be cancelled any more; until when it was free; and how many they have missed. By the same rule and clock as the cancel itself. A customer asks of their own bookings and their children's. Read-only. | `staff`, `customer` | `read` | `records:read` |
| [`misses.terms`](/reference/operations/misses/#missesterms) | What cancelling a booking not made yet would cost, from each moment on, for a pack's own tool to show before somebody books: the values it would be made with. By the same rule as the cancel itself. Nothing is made. Read-only. | `staff`, `customer` | `read` | `records:read` |
| [`misses.mine`](/reference/operations/misses/#missesmine) | How many of this year's free late cancels someone has used, and how many bookings they have missed lately against the number that stops them booking ahead. A customer reads their own, or a child's; staff give personId. Read-only. | `staff`, `customer` | `read` | `records:read` |
| [`misses.letOff`](/reference/operations/misses/#missesletoff) | Let someone off a late cancel or a no-show, with a reason. The fee comes off their next payment, or comes back as credit once it was taken; the visit goes back on their plan or pass; and it stops counting, so a stop on booking ahead it led to ends. A person on the staff only, from a pack's tool: never an AI, an automation or a customer. Audited. | `staff` | `write` | `records:write` |
| [`misses.settle`](/reference/operations/misses/#missessettle) | Platform use only (the minute cron, as the host): settle one late cancel or no-show that is due: a free one, a fee on the next payment, the visit used, or nothing; and stop booking ahead when it is one too many. Each is settled once. | `staff` | `write` | `records:write` |
