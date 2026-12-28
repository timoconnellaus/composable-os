# ADR 2150: Credit is a ledger that only grows

Status: accepted, 2026-12-25 (stage 155; [the spec](../stages/155-gym-credit-and-gift-cards.md)).
Builds steps 7 and 8 of [stage 34](../stages/34-offers.md) in one shape. Amends
[ADR 0694](0694-an-order-paid-another-way.md): the method `stored_value` it reserved is now taken.

## Context
A person's money with the business comes from refunds, gifts, prizes and gift cards, and is spent in
several places at once: two tills, a phone and a payment page. A single number that is read and
written back loses one of two changes, and cannot say why it is what it is.

## Decision

**One balance for each person and currency** (`core_stored_value`, kind `credit`) and one for each
gift card (kind `gift_card`). General code and staff words say "credit"; a product's glossary makes
it "Gym credit".

**Entries only** (`core_stored_value_entry`): `issue`, `hold`, `spend`, `release`, `refund`,
`expire`, `void`, each with a `rule`, who, why, and the order, payment or refund it belongs to. A
trigger refuses an edit or a delete. The one change allowed is blanking `why`, by an erase.

**Amounts put in are kept apart** (`core_stored_value_lot`), because each runs out on its own day.
What runs out first is used first. A day an amount runs out is a whole day in the business's time
zone: it is lost as the next day starts, and every read gives the last day it can be used.

**The database keeps the balance.** The entry's trigger locks the row, then changes the balance and
the amount's `remaining`; a check refuses either below zero. The host reads first so it can say
what is wrong in words; the trigger is what holds when two spend at once.

**A merge** moves the other person's row to the one who stays, marked not `main`. Their balance is
the sum of both rows, and no entry is rewritten. **An erase** takes what is left (`void`), removes
the person and the words staff wrote, and keeps the ledger. A later refund to an erased person's
credit is taken off by the minute's sweep.

## Consequences
- Migration 2350 adds tables only, but replaces three trigger functions
  (`core_order_payment_ledger`, `core_order_refund_ledger`, `core_order_checkout_amount`). Existing
  rows pass; it was run on a filled database first. It cannot be rolled back once credit has paid
  for something, since the release before refuses to read a `stored_value` row.
- Rewards (stage 34 step 11) and a plan's proration can add their own `rule` and need no new table.

## Amended 2026-12-27 (stage 184, [ADR 2443](2443-credit-from-a-packs-tool.md))

A pack's tool that a person pressed may give credit, as that person's gift: their permission, their
limit.
