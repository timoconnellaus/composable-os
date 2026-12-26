# Stage 185: Shop, hire and lockers

Read first: [`AGENTS.md`](../../AGENTS.md), [stage 37](37-shop.md) (Shop),
[stage 105](105-stock-and-stocktakes.md) (Stock), [stage 168](168-more-than-one-location.md) (locations),
[stage 171](171-pay-in-the-phone-app.md) (paying in the app) and
[stage 179](179-house-rules-gear-and-good-to-know.md) (gear). New:
[2450](../adr/2450-told-when-there-is-one-to-be-had.md),
[2451](../adr/2451-a-shop-counts-what-it-chooses-to.md),
[2452](../adr/2452-each-location-has-its-own-stock.md),
[2453](../adr/2453-things-lent-and-brought-back.md) and
[2454](../adr/2454-lent-and-bought-with-a-booking.md).

Status: **spec agreed (owner, 2026-12-25)**. Progress is in the Status section.

## Goal

A gym knows how many it has left, who has the gear that comes back, and whose locker is whose. The last
hoodie is sold once, whether at the desk or in the app.

Drawings: `.kim/mockups/gym/community/gym-screens.html#gear` (Gear and hire) and
`member-app.html#class` (gear while booking). Hire and lockers in Settings, Count, Sell and the app's shop
had no drawing. They are made of the shared parts, for the owner to look at.

## What is built

1. **Stock**: counting is on or off for each version of a product, and starts off. Selling takes one, a
   return gives one back. Count is a screen for a phone: big numbers, plus and minus, Save. What is saved
   is the change each person made, so two people counting at once both keep theirs. Staff are told at a
   number, 3 to start with.
2. **Sold out** shows in the app and on the website and can't be bought. "Tell me when it's back" tells
   people once.
3. **Hire**: something people bring back, by number ("Glove set 4") or by how many there are; for a visit,
   hours, days or weeks; a price or free, with a price for some plans; and what staff can charge when it
   isn't brought back.
4. **From a booking or the desk**: Borrow while booking keeps one for the class. Gear and hire lists what
   to hand out, and the class list says who borrows what.
5. **What's out**: who has it, since when, due back. "It's back" is one press, with Undo. A late one is
   told once. Staff can then charge for it, once.
6. **Lockers** are hire by number: for a visit, or by the week or month with the plan's payment. Free ones
   are shown to pick from, each with its location. Members give theirs up in the app or on the website, and
   staff are told to clear it. Gear kept by the week is given up the same way, but stays on What's out until
   it is back.
7. **Each location has its own count.** A sale comes off the shelf where it is sold.
8. **The app's shop**, under Account: photo, versions, price, the price with your plan, a basket, paying by
   card and collecting at the desk, then "Ready to collect".
9. **Sell**, at the desk: a basket, who is buying, their credit, then card, cash or transfer.

### Who can read what

| | Everyone | Signed-in customer | Staff |
| --- | --- | --- | --- |
| What is on sale, its price, and "4 left" or "Sold out" | yes | yes | yes |
| What can be hired, and its numbers | yes | yes | yes |
| Which ones are free, and what each costs them | no | yes | yes |
| What somebody has on hire | no | their own | yes, with the lending permission |
| Who asked to be told | no | their own | how many |

### Words

"4 left", "Sold out", "What's out", "Due back today", "Given back", "Locker 12 is yours", "It's back",
"Tell me when it's back". They are in `packs/shop/messages/en.ts`.

## Settings

| Setting | Where | Starts as |
| --- | --- | --- |
| Count this | Count, on the product | off |
| Tell us at | Count, on the product | 3 |
| How many, how long, price, plans it is cheaper with | Settings, Hire and lockers | none |
| Not brought back | Settings, Hire and lockers | none |
| Members can take one in the app | Settings, Hire and lockers | off |

A gym that sets none of these sees no change.

## Not here

Food with extras and pick-up times, bundles, pre-orders, delivery, machines a plan unlocks, buying from
suppliers, and giving money back for a return (stage 37 step 4).

## Done when

1. The last one can't be sold twice from the desk and the app at once.
2. A hire that is part of a cancelled booking goes back to free.
3. A count on two phones at once doesn't lose either's change.
4. A locker on a plan stops being charged the day it is given up.

## Suggested build order

1. The host: counting on and off, locations, being told, lending, and lending with a booking.
2. The Shop pack: hire, lockers, the tools and the permission.
3. The screens for staff, in the app and on the website.
4. The demo gym, the docs, and the try in a trades business (ADR 1910).

## Status

- **Step 1** — built — PR #1390 — The host: `stock.startsOff`, `stock.count`, `stock.return`,
  `stock.placesAt`, `states.after` with `ifFree`, `lends`, and `gear.lend` (ADRs 2450 to 2454;
  migration 2650)

- **Step 2** — built — PR #1390 — Shop: hire, numbers, loans, people waiting, their tools, and the
  permission `shop:lend`

- **Step 3** — built — PR #1390 — Gear and hire, Hire and lockers, Count and Sell for staff; the shop,
  lockers and hire in the app; "Tell me" and what somebody has on the website

- **Step 4** — built — PR #1390 — The demo gym, the docs, and hire in a trades business
