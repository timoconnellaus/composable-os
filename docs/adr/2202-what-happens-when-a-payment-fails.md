# ADR 2202: What happens when a payment fails

Status: accepted, 2026-12-25 (stage 160; [the spec](../stages/160-joining-fees-and-late-payments.md)).
Builds on ADRs [1750](1750-a-members-own-payments-and-notice-on-cancel.md),
[2060](2060-one-place-that-says-whether-a-person-may-book.md) and
[2201](2201-an-amount-waits-for-the-next-payment.md).

## Context

When a card is refused, the provider tries it again on its own days. The member heard nothing from the
business, went on booking, and staff had to notice. ADR 2060 made "money owed" a reason to be on hold,
worked out from a failed payment, without the invoice, the amount or a way to pay.

## Decision

1. **A renewal that fails is kept as owed** (`core_owed_payment`), one row for each invoice, with the
   amount, how often it was tried, the next try and the provider's page to pay it on. It is settled in
   the batch of the payment that pays it. The first payment of a plan that never started is not owed,
   nor is an upgrade nobody paid for.
2. **What happens then is the business's**: a fee (none, or up to 100.00), bookings on hold after some
   days (never, at once, or a number), whether the children on the account are held too, whether the
   hold also stops them getting in, and when staff are told. They are on one card in Settings,
   Orders.
3. **Nothing new happens until a business has set one of them.** A business that is running today
   sends no new email, adds no fee and holds nobody. A new gym starts with 7 days, no fee, children
   not held, getting in stopped too, and staff told after 14 days.
4. **The person is emailed once for each failed payment**, at once: the amount, a link to pay it, and
   where to change the card. It goes through the host's own mail queue, so a business that has its
   mail approved approves it.
5. **The hold is worked out, never stored** (ADR 2060). It ends the moment the money arrives, with
   nothing to clear. A held person can still open their account, pay, change their card and write to
   the business.
6. **A fee for a failed payment waits for the next payment** (ADR 2201), once for each invoice. It is
   off by default and the settings card warns that a business should check that it may charge one. A
   lawyer has not looked at it.
7. **In a family, what the payer owes holds the payer.** A child whose own plan was not paid for is
   held only when the business has turned on "Hold their children too".
8. **Staff can stop asking** (`owing.writeOff`, with a reason). The host then counts it as not owed.
   The provider may still try the card, and the dialog says so.

## Consequences

- The provider's retries are untouched.
- An order that is owed (an amount for someone with no payment coming, ADR 2201) counts as money owed
  in the same list and the same hold.

## Not done

Ending a membership by itself when it stays unpaid, a different fee for each try, sending a debt to
somebody else to collect, and the message as a text or on the phone: it is an email.

## Note, 2026-12-25: the door reads the same debts

A location's own rule for money owed ([ADR 2291](2291-may-they-come-in-now.md)) reads what is owed from the
same place, with its own number of days. It follows "Hold their children too": a child is not turned
away for what a parent owes unless the business holds children.
