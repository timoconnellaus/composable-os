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
| `gear` | Gear and hire | [shop-gear](/reference/blocks/shop-gear/) (`GearAndHire`) | `shop`, 20 | [whatsOut](/packs/shop/tools/#whatsout), [giveBack](/packs/shop/tools/#giveback), [lendOne](/packs/shop/tools/#lendone) |   |
| `hireSetup` | Hire and lockers | [shop-hire-setup](/reference/blocks/shop-hire-setup/) (`HireSetUp`) | `shop`, 21 | [saveHire](/packs/shop/tools/#savehire) writes `shop.hire` |   |
| `count` | Count | [shop-count](/reference/blocks/shop-count/) (`CountShelf`) | `shop`, 13 | [shelf](/packs/shop/tools/#shelf) writes `shop.variant` |   |
| `sell` | Sell | [shop-sell](/reference/blocks/shop-sell/) (`SellAtDesk`) | `shop`, 9 | [shelf](/packs/shop/tools/#shelf), [findPeople](/packs/shop/tools/#findpeople) writes `shop.shipment` |   |

## Blocks

Each drawn with dummy data.

### shop-basket

Web. The basket for a site (stage 84 step 1): what the buyer has put in it, kept on their device, each line priced by the host (`order.quote`), with how many and a way to take it out, the goods' total and the way on to checkout. [The block](/reference/blocks/shop-basket/).

<img class="cos-screen" src="/screens/shop-basket.png" alt="shop-basket, drawn with dummy data" width="640" height="409" loading="lazy" decoding="async" />

### shop-checkout

Web. Checkout for a site (stage 84 step 1): how the basket gets to the buyer (posted or collected), the address for post, their email when they are not signed in, what must be agreed to first, then the payment provider's page and back. [The block](/reference/blocks/shop-checkout/).

<img class="cos-screen" src="/screens/shop-checkout.png" alt="shop-checkout, drawn with dummy data" width="640" height="948" loading="lazy" decoding="async" />

### shop-count

Web. Counting the shelf on a phone (stage 185): how many of each there are in big numbers, a plus, a minus and one Save. [The block](/reference/blocks/shop-count/).

<img class="cos-screen" src="/screens/shop-count.png" alt="shop-count, drawn with dummy data" width="390" height="889" loading="lazy" decoding="async" />

### shop-gear

Web. Gear and hire (agreed mock-up: .kim/mockups/gym/community/gym-screens.html, #gear): who has something of ours and when it is due back, with one press when it is back, and what is kept for a class to hand out. [The block](/reference/blocks/shop-gear/).

<img class="cos-screen" src="/screens/shop-gear.png" alt="shop-gear, drawn with dummy data" width="1280" height="603" loading="lazy" decoding="async" />

### shop-hire-setup

Web. What people can hire (stage 185): each kind of gear or set of lockers with how many are out, and the panel one is added or changed in. [The block](/reference/blocks/shop-hire-setup/).

<img class="cos-screen" src="/screens/shop-hire-setup.png" alt="shop-hire-setup, drawn with dummy data" width="1280" height="380" loading="lazy" decoding="async" />

### shop-item

Web. An item's page for a site (stage 84 step 1): its pictures, name, price and description, a choice for each of its options (Size, Colour), how many, whether the version chosen is low or sold out, and "Add to basket". [The block](/reference/blocks/shop-item/).

<img class="cos-screen" src="/screens/shop-item.png" alt="shop-item, drawn with dummy data" width="900" height="567" loading="lazy" decoding="async" />

### shop-items

Web. The shop page for a site (stage 84 step 1): the items on sale online as tiles, a picture, the name, the price and whether it has sold out, with a filter by category. [The block](/reference/blocks/shop-items/).

<img class="cos-screen" src="/screens/shop-items.png" alt="shop-items, drawn with dummy data" width="900" height="467" loading="lazy" decoding="async" />

### shop-mine

Web. Lockers and hire in My account on the website (stage 185): what somebody has, when it is due or next paid, and giving a locker up. [The block](/reference/blocks/shop-mine/).

<img class="cos-screen" src="/screens/shop-mine.png" alt="shop-mine, drawn with dummy data" width="1024" height="199" loading="lazy" decoding="async" />

### shop-native-mine

Native. Lockers and hire in the app (stage 185): what somebody has now with when it is due or next paid, giving a locker up, and taking a free one. [The block](/reference/blocks/shop-native-mine/).

<img class="cos-screen cos-screen-native" src="/screens/shop-native-mine.png" alt="shop-native-mine, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### shop-native-parts

Native. A page of the shop in the app: its way back and title, what was refused, what it holds, and the button along the foot with the line that goes with it. [The block](/reference/blocks/shop-native-parts/).

<img class="cos-screen cos-screen-native" src="/screens/shop-native-parts.png" alt="shop-native-parts, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### shop-native-shop

Native. The shop in the app (stage 185): what is on sale, the basket, paying by card and collecting at the desk, how each order stands ("Ready to collect"), and the way in to lockers and hire. [The block](/reference/blocks/shop-native-shop/).

<img class="cos-screen cos-screen-native" src="/screens/shop-native-shop.png" alt="shop-native-shop, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### shop-parts

Web. Parts the shop's staff screens share (stage 185): what was just done with its Undo, finding a person, and which location is looked at. [The block](/reference/blocks/shop-parts/).

<img class="cos-screen" src="/screens/shop-parts.png" alt="shop-parts, drawn with dummy data" width="480" height="264" loading="lazy" decoding="async" />

### shop-sell

Web. A sale at the desk (stage 185): press what they are buying, choose who, take the payment. [The block](/reference/blocks/shop-sell/).

<img class="cos-screen" src="/screens/shop-sell.png" alt="shop-sell, drawn with dummy data" width="1280" height="385" loading="lazy" decoding="async" />
