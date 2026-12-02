---
title: "Shop: screens"
sidebar:
  label: "Screens"
  order: 4
editUrl: false
---

Screens a shipped pack declares are built into the admin and shown to whoever could call every tool in `opens`. A screen suggests the place of the menu it goes in by a key packs share, and a record screen names the tab of the record page it is a section of. Blocks are the pack's screens for client apps, copied with `cos add`.

## Staff screens

| Screen | Label | Block | Suggested place | Opens | On a record |
| --- | --- | --- | --- | --- | --- |
| `orders` | Orders to send | [shop-orders](/reference/blocks/shop-orders/) (`OrdersToSend`) | `shop`, 5 | [shipmentsToSend](/packs/shop/tools/#shipmentstosend), [markPacked](/packs/shop/tools/#markpacked) |   |

## Blocks

Each drawn with dummy data.

### shop-basket

Web. The basket for a site (stage 84 step 1): what the buyer has put in it, kept on their device, each line priced by the host (`order.quote`), with how many and a way to take it out, the goods' total and the way on to checkout. [The block](/reference/blocks/shop-basket/).

<img class="cos-screen" src="/screens/shop-basket.png" alt="shop-basket, drawn with dummy data" width="640" height="409" loading="lazy" decoding="async" />

### shop-checkout

Web. Checkout for a site (stage 84 step 1): how the basket gets to the buyer (posted or collected), the address for post, their email when they are not signed in, what must be agreed to first, then the payment provider's page and back. [The block](/reference/blocks/shop-checkout/).

<img class="cos-screen" src="/screens/shop-checkout.png" alt="shop-checkout, drawn with dummy data" width="640" height="1099" loading="lazy" decoding="async" />

### shop-item

Web. An item's page for a site (stage 84 step 1): its pictures, name, price and description, a choice for each of its options (Size, Colour), how many, whether the version chosen is low or sold out, and "Add to basket". [The block](/reference/blocks/shop-item/).

<img class="cos-screen" src="/screens/shop-item.png" alt="shop-item, drawn with dummy data" width="900" height="534" loading="lazy" decoding="async" />

### shop-items

Web. The shop page for a site (stage 84 step 1): the items on sale online as tiles, a picture, the name, the price and whether it has sold out, with a filter by category. [The block](/reference/blocks/shop-items/).

<img class="cos-screen" src="/screens/shop-items.png" alt="shop-items, drawn with dummy data" width="900" height="467" loading="lazy" decoding="async" />

### shop-orders

Web. Orders to send, for staff (stage 86 step 2; the queue pattern, U35): the paid orders left to pack, post or hand over, oldest first. [The block](/reference/blocks/shop-orders/).

<img class="cos-screen" src="/screens/shop-orders.png" alt="shop-orders, drawn with dummy data" width="760" height="550" loading="lazy" decoding="async" />
