---
title: "Shop"
description: "One list of what a business sells and what it lends, with stock the host keeps, ways to get an order to its buyer, the shipments staff pack and send, and who has the gear and lockers."
sidebar:
  label: "Overview"
  order: 0
editUrl: false
---

One list of what a business sells and what it lends, with stock the host keeps, ways to get an order to its buyer, the shipments staff pack and send, and who has the gear and lockers.


## What it is for

The Shop keeps one list of the things a business sells: drinks from a fridge, branded clothing in
sizes, supplements, spare parts. Each thing is marked for where it is sold (online, in person or
both), has its prices and pictures, and the host keeps how many there are. Buyers order online and
have it posted or collect it, or buy at the gym on their own phone and take it now. A paid order to
post or collect gives staff a shipment to pack and send or hand over.

It also lends things that come back: belts for a class, a harness for a week, a locker by the month.

It requires no other pack. Counting at more than one location uses the [Stock](/packs/stockkeeping/) pack.

## Concepts

- **Item** (`shop.item`): a thing in the shop (a club hoodie), with its description, up to three
  pictures, a category, where it is sold and the names of its options (size, colour). Published as
  versions: only a published item is public.
- **Variant** (`shop.variant`): one version of an item that is bought and counted (the large black
  hoodie), with its option values, SKU, barcode, price, most per order, weight, reorder level and
  quantity, and usual supplier. Active or retired. An item with one version has one variant. Its
  name is what the buyer's order shows, so it is the whole name ("Club hoodie, Large / Black").
- **Stock**: counted or not, as staff choose for each variant; a new one is not counted, and is in stock with no
  number. Counted, it is on hand, held by orders being paid for, and available, kept by the host from a ledger
  nobody edits. A variant is counted in one place, or as one of Stock's parts.
- **Delivery option** (`shop.delivery`): a way an order reaches its buyer, of a kind: post (to an
  address in its countries, or `*` for everywhere else), collect (where to collect it), or take it
  now (bought in person). Each has a price, which may be 0, and may be free over an amount.
- **Shipment** (`shop.shipment`): what a paid post or collect order gives staff to do: to pack,
  packed, then sent (with a tracking reference) or ready to collect, then collected.
- **Hire** (`shop.hire`): something people bring back, with how long it is lent for, its price once or for each
  week or month, a price for people on a plan, and what staff can charge when it isn't brought back. Its
  numbers (`shop.hireunit`) are Locker 12, or a pile of several alike.
- **Loan** (`shop.loan`): one of them with somebody, or kept for them: since when and due back.
- **Told when it's back** (`shop.wanted`): somebody who asked about a variant that sold out.
- **Supplier**: an Organisation with the Shop's fields: marked a supplier, an account number, an
  email for orders, a lead time in days and notes. Its page's Supplies tab lists the variants it
  is the usual supplier of, and links another one to it ("Link a variant").

## How the pieces fit

- **Where something is sold is the host's.** A variant is [sellable](/reference/behaviours/#sellable)
  goods sold where its item says. The host works out an order's channel from its delivery (online
  for post and collect, in person for take it now) and refuses a line not sold there, from the
  website, the app, MCP or staff alike. A fridge drink cannot be posted; an online-only hoodie
  cannot be taken now.
- **Stock is the host's.** A variant has [stock](/reference/behaviours/#stock): an order holds its
  units while it is unpaid, sells them when the verified payment arrives, and gives them back if it
  expires or is cancelled; a refund alone leaves stock as it is. The database refuses a sale past
  what is available. Staff enter opening stock and corrections with `stock.opening` and
  `stock.adjust`. When on hand falls to the reorder level, the staff who hold `shop:stock` are told
  once.
- **One count with Stock (ADR 1930).** A business that also has the [Stock](/packs/stockkeeping/) pack
  can count a variant as one of its parts with `stock.countAs`, naming the place its sales come off
  first. What the variant has moves to the part, and from then on both show the part's numbers
  across every place. Opening stock and corrections are made on the part. `as: null` ends it: the
  count stays with the part and the variant starts at none. Without Stock nothing changes.
- **Lending is the host's (ADR 2453).** It picks a free one, says when it is due and what it costs, and puts
  that on the person's next payment. A locker by the month is charged as each month starts until it is given up.
  A late one is told once; charging for it is a person's press. [Gear](/reference/behaviours/#gear) that names a
  hire keeps one with the booking, and it is free again when the booking is cancelled (ADR 2454).
- **Each location has its own count (ADR 2452).** With more than one location, a sale comes off the shelf where
  it is sold.
- **Postage is the host's.** The buyer chooses a delivery option in `order.start`; the host adds it
  to the order, needs an address for post in one of its countries, and prices it, nothing at or
  over its free over. `order.quote` gives the same numbers for a basket without holding anything.
- **What outsiders read.** The public reads published items, the active variants of published
  items (never a draft's or a retired one), and the delivery options. Buyers are told "In stock" or
  "Sold out", never a count. Cost price, supplier, SKU, barcode and reorder numbers are for staff.
  A buyer reads their own shipments. A shop page reads them through two tools open to customers
  and the public, both read only: `itemsOnSale` (the published items sold online, with their
  options, active variants, prices and stock as a buyer is told it; or one item by its address)
  and `deliveryOptions` (the active post and collect options). One function, `toItemOnSale`
  (`shape.ts`, exported by the pack's client), lays an item out for both the tool and, later, the
  item editor's preview.
- **The basket is the buyer's.** It is kept on their device: which variants and how many, nothing
  else. The host prices it with `order.quote` each time it is shown and refuses, at `order.start`,
  anything no longer on sale or sold out.
- **A shipment is made by the host** when a post or collect order is paid, with its order, buyer,
  option, kind and where to collect; take it now makes none. A full refund before it is sent voids
  it. Erasing the buyer clears the shipment's buyer and keeps the shipment.
- **Prices are a person's to change.** A variant's price, and an option's price, free over,
  countries and whether it is on, wait for a person when the assistant, an automation or code
  changes them. Publishing an item is a person's too.
- **Who may do what.** Ordinary staff do all of it. The **stockroom** role reads items, variants
  and stock levels and nothing else. A coach or desk account may be granted `shop:read` (stock
  levels), `shop:fulfil` (shipments) or `shop:lend` (gear and lockers).

**In the admin's menu** the pack names no section of its own (ADR 1000): its lists (items, variants,
shipments) suggest the place `shop`, which its settings and its set-up list (delivery options) are
about too. Where they sit is the client's preset's (the gym's Shop), each place a few tabs over the routes that exist; with no preset, the menu has one place per suggested key. Its settings and set-up lists are edited in Settings → Your business, under the same place.

## Main flows

1. **Set up the shop.** A new shop has "Collect at the business" (in a gym, "Collect at the gym") and "Take it now" at no charge, and
   "Standard post" and "International post", off until the business gives them a price (and
   Standard post its country, also the `country` setting new post options start with) and turns
   them on.
2. **Add an item.** Staff create an item, mark where it is sold, add its variants with prices,
   enter opening stock with `stock.opening`, and publish the item.
3. **Sell online.** On the business's own website, rendered on the server through the typed
   client, the shop page (`shop-items`) shows the items as tiles linked to their pages; the item
   page (`shop-item`) has a choice for each option, how many, and "Add to basket", which keeps the
   variant on the buyer's device; the basket (`shop-basket`) is priced with `order.quote`; checkout
   (`shop-checkout`) asks how it gets to them (posted or collected), the address for post (the one
   address field, which suggests addresses as they are typed when the app passes the host's lookup), their
   email when they are not signed in and anything to agree to first, then `order.start` holds the
   stock and `order.checkout` opens the provider's page. Paying there sells it and makes the
   shipment; the page they come back to (`OrderPlaced`) shows the order's real state and empties
   the basket once it is paid.
4. **Sell at the gym.** A member, or a visitor as a guest, picks an in-person item on their phone
   and pays with take it now; the stock goes down and nothing is shipped.
5. **Send and hand over.** Staff list what is left with `shipmentsToSend`, then `markPacked`,
   `markSent` (with the tracking reference), `markReady` and `markCollected`.
6. **Count.** On a phone, staff press plus and minus and save. Each save is the change made, so two people
   counting at once both keep theirs. What sold out says who is waiting; they are told once it is back.
7. **Lend.** Gear and hire lists what is out and what a class needs. "It's back" is one press, with Undo.
   Members take a free locker in the app, where each says which location it is at, and give it up there or
   on the website. Gear they keep by the week is charged no more once they give it up, and is due back when
   what they paid for ends.
8. **Sell at the desk.** Sell has the same things as a basket: who is buying, their credit, then card, cash or
   transfer.
9. **Buy in the app.** The shop is under Account: a version, the basket, paying by card, and collecting at the
   desk.
10. **Watch the stock.** `stockLevels` lists every active variant's numbers, lowest first, or only
   the low ones, by category or supplier; the Shop dashboard shows what is low by supplier, what is
   waiting to be packed or collected, and what sold.

## What is built

Items, variants, delivery options with their seeds, shipments, the supplier fields, the stockroom
role and the two grantable permissions, the `country` setting, the views (sold online, sold in
person, stock, to pack and send, ready to collect), the variants tab on an item, shipments in a Person's `payments` tab and supplies in an organisation's `supplies` tab, the
Shop dashboard, and the tools `stockLevels`, `shipmentsToSend`, `markPacked`, `markSent`,
`markReady` and `markCollected`. For a business's own website: the public reads `itemsOnSale` and
`deliveryOptions`, the shaping function `toItemOnSale`, the hooks (`createShopHooks` in
`@composable-os/pack-shop/client`) and the web blocks `shop-items`, `shop-item`, `shop-basket` and
`shop-checkout`.

Since stage 185: hire, lockers and loans; counting on and off; people waiting; the staff screens Gear and hire,
Hire and lockers, Count and Sell; the app's shop with Lockers and hire (`shop-native-shop`, `shop-native-mine`);
and what somebody has on hire on the website (`shop-mine`).

Not in the code yet: purchase orders, receipts, quick stock-in and write-offs; giving money
back for a return, and the buyer's emails; the page for buying on the spot (in a gym, "At the gym"); the item editor; the import from a spreadsheet; postage by weight; a tax
setting per item; carriers.


## Reference

Generated from the code:

- [Data model](/packs/shop/data-model/)
- [Operations and tools](/packs/shop/tools/)
- [Permissions and roles](/packs/shop/permissions/)
- [Screens](/packs/shop/screens/)
- [Messages](/packs/shop/messages/)
- [Settings](/packs/shop/settings/)
- [Decisions](/packs/shop/decisions/)

The specification is stage 185's, [185-shop-hire-and-lockers.md](https://github.com/timoconnellaus/composable-os/blob/main/docs/stages/185-shop-hire-and-lockers.md).

This page is [shop/docs/overview.md](https://github.com/timoconnellaus/composable-os/blob/main/packs/shop/docs/overview.md), written by hand beside the code.
