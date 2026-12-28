# ADR 2222: A pause's fee goes on the payment that starts them again

Status: accepted, 2026-12-27 (stage 162; [the spec](../stages/162-members-pause-themselves.md)).
Builds on ADRs [2201](2201-an-amount-waits-for-the-next-payment.md) and
[2310](2310-the-app-sells-what-is-used-in-person.md).

## Context

A paused subscription makes no invoices, so there is nothing for a fee to go on until it starts again.
Gyms charge one fee, an amount a week or month, or a share of the price, for pauses from a week to a
year.

## Decision

1. **The fee is worked out from the days paused**, by one function of the day it has got to. Part weeks,
   or part months, count as whole ones. A share of the price is that share of what those weeks would
   have cost.
2. **In a pause no longer than one payment, the whole fee goes on the payment that starts them again**,
   as an amount that waits for the next payment (ADR 2201). It is given to the provider in the last two
   days, so making a pause longer or shorter before then changes nothing already asked for.
3. **In a longer pause it is taken at each date a payment would have been.** Each is an order, charged to
   the card the subscription is paid with, once. If the card is declined it stays owed, as any late
   payment does, and is never tried by itself again.
4. **What is due is what the function says less every charge already made for that pause.** So coming
   back early, making it longer, or asking twice never takes the same week twice. Each charge is
   numbered, and the database keeps one of a number, so two calls at the same moment take it once.
5. **Coming back early**: what is due by then is given to the provider first, then the pause is ended. If
   giving it fails, the pause still ends and the fee waits for the next payment.
6. **Leaving while paused** owes the fee up to that day.

## Consequences

- The card is charged with nobody there. A bank that wants to confirm it will decline, and the member
  pays it from their account. This has not been run against Stripe.
