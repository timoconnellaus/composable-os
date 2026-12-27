---
title: "Offers"
description: "Money off or something free, for new people, locals, families, people with proof or anyone, by itself or with a promo code, each with its dates and limits, made live by a person."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

Money off or something free, for new people, locals, families, people with proof or anyone, by itself or with a promo code, each with its dates and limits, made live by a person.


## What it is for

Offers is where a business keeps what it gives away: half price for a new person's first two payments,
a price for the second child on a plan, a free pass with a membership, a promo code for a campaign
(`JANUARY26`), a batch of single-use codes for a newsletter. Each says what people get, on what, who can
have it, when and how often. One screen makes any of them. Staff, or the assistant, draft one; a person
makes it live. From then on the host takes it off every purchase it covers, on the website, in the app
and at the desk alike.

It requires no other pack. What a discount covers is named by the objects the other packs sell
(drop-ins, event tickets, class passes, courses, course bundles, shop goods); a discount for one
that is not installed covers nothing. With Memberships an offer can also be on a membership, on chosen
plans, or give a pass.

## Concepts

- **Offer** (`offers.discount`, a discount in the code): what people get (a percentage off, an amount off, a
  set price for each, or something free), how it applies (by itself, or by a shared promo code),
  [who can have it](/capabilities/who-can-have-it/), what it covers, its first and last day, and its limits (uses in total, uses per person, a minimum
  spend). Draft, live, paused or ended.
- **First payments**: on a membership, the offer is on so many of the first ones (1 to 12), then the usual
  price. Left empty it lasts for as long as they qualify, and needs something they qualify by.
- **Family**: a percentage off for the second, third and later child of a family on a plan.
- **Promo code**: the shared word on a discount, which anyone may type. The host keeps it in
  capitals without spaces and refuses one shorter than six characters or one another discount has.
- **Single-use code** (`offers.code`): one of a batch of random codes made for a discount, each good
  for a set number of orders (one, by default), switched off when voided. The host keeps only its
  hash.
- **Member's price** and **customer rate**: discounts that apply by themselves to members, or to an
  organisation's people.

## How the pieces fit

- **The host prices the order.** A discount is a record of an object with the
  [discount](/reference/behaviours/#discount) behaviour. When an order is started or quoted, the
  host weighs every live discount that applies by itself and the code given, and takes off the one
  that takes most (a tie goes to the one with no code). It keeps the limits in the order's own
  batch, so two orders at once cannot both take the last use, and gives a buyer one answer, "This
  code is not valid here", for every reason a code does not apply. Nothing in the pack works out a
  price.
- **A person makes it live.** A discount is made as a draft and applies to nobody. Making it live,
  pausing, ending it, changing its terms and voiding codes are tools a person with `offers:manage`
  calls; when the assistant asks for one, the call waits in Approvals for a person, who sees the
  discount's terms in words, and approving it is refused if they changed after it was asked. A
  change to a discount past its draft (live, paused or ended) by the assistant, an MCP client, an
  automation or code waits for a person by any path. A person's own tools are never held up by the
  approval policy. A draft, live or paused discount goes in the Trash only by a person with
  `offers:manage`, never by the assistant or an automation; an ended one like any other record.
- **Single-use codes are shown once.** A person makes a batch at the discount's page; the answer
  holds the codes, to export or send, and nothing else ever does: the host keeps only each code's
  hash, refuses anything else in its place, and hashes what a buyer types to find it. Codes are in
  no record, list, query or audit row, and a code a buyer types is kept out of the audit log too.
  The assistant cannot make codes.
- **What a buyer sees.** Discounts and codes are staff records. An offer that applies by itself is shown
  beside the usual price, with what follows it, through the host's `discount.onSale`. A code is
  answered only by `discount.check` and a quote.
- **On a membership** the host keeps the price the provider charges, and says before a payment goes up
  ([ADR 2302](/capabilities/who-can-have-it/)).
- **Members** are people holding a live subscription (one on trial or whose payment is being
  retried included). A guest never gets anything but a discount for anyone with no limit per
  person, whatever address they type; addresses with a `+tag` count as one person.

**In the admin's menu** the pack names no section of its own (ADR 1000): the Offers screen
suggests the place `people` and the list of discounts `payments`. Where they sit is the client's preset's, each place a few tabs over the routes that exist; with no preset, the menu has one place per suggested key. Its settings and set-up lists are edited in Settings → Your business, under the same place. Single-use codes are in no menu: they are reached from their
discount.

## Main flows

1. **An offer from the screen.** Offers, New offer: what they get, who can have it, how long, how many. The
   phone beside it shows what a customer reads. Save keeps a draft; Put on sale makes it live.
   The list says how many people used each and what they paid after.
2. **A campaign code.** `draftDiscount` with a name, a percentage and a `code`; check it with
   `discounts`; `activateDiscount` makes it live. A guest types the code at checkout and pays the
   discounted price. A discount that could never apply is not made live, and the answer says what
   it lacks: the percentage, amount or set price its kind needs, the organisation or tag it is
   for, or a last day on or after its first.
3. **A members' price.** `draftDiscount` with `automatic`, `who: members`, a set price and
   `appliesTo` drop-in classes; once live, a signed-in member's drop-in costs that price and a guest
   using their address pays the full one.
4. **Codes for a newsletter.** Draft a discount with no code, make it live, then `generateCodes`
   (up to 500 a batch, written 50 at a time) and keep the list it answers with. `codeBatches` shows
   how many were made, still work and were used; `voidBatch` stops a batch, and `voidCodes` (a
   person at the screen) the codes typed in. No codes are made for an ended discount. A batch made
   without a name is named for when it was made, with a number after it when that name is taken,
   so two batches made in the same minute stay two.
5. **Stop it.** `pauseDiscount` until it is made live again, or `endDiscount` for good. Orders
   already started keep their deal.
6. **See what it did.** `discounts` lists each discount's uses and the money it took off; the Offers
   dashboard shows the live discounts, the discount given, the orders and revenue with a discount,
   and each discount's share.

## What is built

The Offers screen and its editor, offers and single-use codes, offers on memberships and for families,
something given free, the views (live, drafts, members' prices and customer rates, promo
codes), the single-use codes tab, the Offers dashboard, `offers:manage`, and the tools `discounts`,
`codeBatches`, `saveOffer`, `draftDiscount`, `changeDiscount`, `activateDiscount`, `pauseDiscount`,
`endDiscount`, `generateCodes`, `voidBatch` and `voidCodes`.

Not in the code yet: gift vouchers, referrals, loyalty and money off a joining fee.


## Reference

Generated from the code:

- [Data model](/packs/offers/data-model/)
- [Operations and tools](/packs/offers/tools/)
- [Permissions and roles](/packs/offers/permissions/)
- [Screens](/packs/offers/screens/)
- [Messages](/packs/offers/messages/)
- [Settings](/packs/offers/settings/)
- [Decisions](/packs/offers/decisions/)

The specification is stage 34's, [34-offers.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/34-offers.md).

This page is [offers/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packs/offers/docs/overview.md), written by hand beside the code.
