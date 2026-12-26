# Stage 170: Offers and who can have them

Read first: [`AGENTS.md`](../../AGENTS.md), [`CONTEXT.md`](../../CONTEXT.md) (Offer, Who can have it, Proof),
stage [34](34-offers.md), stage [144](144-ages.md), stage [151](151-plan-prices.md), ADRs
[0693](../adr/0693-the-discount-behaviour-codes-automatic-prices-one-deal-limits-held-by-the-database.md),
[2041](../adr/2041-ages-checked-wherever-someone-books-or-buys.md) and
[2111](../adr/2111-what-a-member-agreed-is-kept-on-their-subscription.md).

## Status

**Spec agreed (owner, 2026-12-25).** Piece 30 of the gym app plan. Numbers: migrations 2500 to 2509,
ADRs 2300 to 2309.

- **All steps** — built — PR #1334 — Offers: who can have a plan, a price, a pass, a ticket or an offer; proof and the staff who check it; offers on memberships, families included; the Offers screen and its editor; member screens on the web and the phone; migration 2500, ADRs 2300-2303

Left out, and where it goes: money off a joining fee (the fee is built in stage 160; offers leave it
alone); a photo of the card from the website (the phone app sends one, the website says to show it at
the desk); locals by distance (the host has no coordinates); "once every 12 months".

## Goal

One screen makes any offer: what they get, who can have it and when. The host holds to it on the web, in
the app, at the desk and for an AI, and charges what it showed.

## What it is

1. **Who can have it**, one shared part, used by an offer, a plan, a plan's price, a pass and a ticket. More
   than one can be ticked: anyone, new people, coming back, locals, people with proof, families, people
   on a plan. Ages stay beside it.
2. **People with proof.** The business keeps its own list. The person asks and shows their card. Staff press
   Yes, with a last day. The price is theirs only then. They are told four weeks before it ends; after
   it, they pay the price the business chose, or the usual one.
3. **What they get:** a percentage off, an amount off, or something free, on first payments (1 to 12), a plan,
   passes, tickets, courses or the shop.
4. **Families:** a percentage for the second, third and later child, worked out again from the next payment
   when one joins or leaves. Whoever pays is told first.
5. **Limits:** from and to, how many in all, once each, by a code or by itself.
6. **A fixed price for a group** is a price on the plan with who can have it.
7. **Once each is by person:** a second address with the same mobile, or the same name and birthday, is the
   same person.
8. **What a member sees:** the usual price crossed out, the offer's, and what happens after. Never "free"
   without what follows.
9. **Before an intro ends,** the plan the business picked is suggested once, three days before.
10. **A list of offers** with how many used each, and what they paid after.

One deal for each purchase: the one that saves the member most.

## Words

Who can have it. New people. Coming back. Locals. People with proof. "We'll check it today." "Student
price until 31 Dec 2027."

## Not here

Free weeks for bringing a friend (piece 49), a company paying part, government vouchers, group tickets.

## Acceptance criteria

1. A past member can't buy the intro on the web, in the app, at the desk, or with a second email and the same
   name and birthday. Staff can override with a reason.
2. A student price can't be bought before the card is approved. It moves on the right day after the proof
   ends, and the person was told first.
3. Of two offers that both fit, the member pays the lower and the receipt names one.
4. 30% off a second child is right after the first child leaves.
5. Every payment's charge matches what the member was shown.
