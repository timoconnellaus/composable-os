---
title: "Shop: messages"
sidebar:
  label: "Messages"
  order: 5
editUrl: false
---

Routine mail is email about this pack's records that the host sends without a person's approval; an admin can turn each kind off.

## Routine message kinds

| Kind | Label | About | When and to whom | Values it fills |
| --- | --- | --- | --- | --- |
| `backInStock` | Back in stock | `wanted` | When something sold out is back, to each customer who asked to be told. Once each. | `what`, `short` |
| `readyToCollect` | Ready to collect | `shipment` | When staff mark an order ready to collect, to the customer who bought it. | `place` |
| `hireLate` | Hire not given back | `loan` | An hour after something hired was due back, to the customer who has it. Once: nothing is charged by itself. | `what`, `short`, `when` |

## Journey signals

This pack declares no journey signals.
