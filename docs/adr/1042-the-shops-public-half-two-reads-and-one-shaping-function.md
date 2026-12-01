# ADR 1042: The shop's public half: two reads, one shaping function, the host's own buying

Status: accepted, 2026-12-01 (stage 84 build step 1; the spec is
[`docs/stages/84-what-you-sell.md`](../stages/84-what-you-sell.md), part G, agreed by the owner the
same day).
Builds on ADRs [0402](0402-staff-and-customers.md) (audiences),
[0438](0438-the-public-scope.md) and
[0689](0689-the-shop-pack-and-public-reads-through-a-public-record.md) (what the public reads),
[0680](0680-the-stock-behaviour.md) (stock),
[0682](0682-goods-on-an-order-where-sold-the-channel-and-the-delivery.md) and
[0683](0683-order-quote-a-public-dry-run-of-the-host-s-prices.md) (goods, delivery and the quote), and
[1041](1041-a-clients-brand-and-the-pages-it-hosts-for-buyers.md) (buyers buy on the client's own
site, the shop first).

## Context

The first gym's shop is to be rendered on the server on its own website, through the typed client,
with the platform's blocks (ADR 1041). The Shop pack declared what the public may read of items,
variants and delivery options (stage 37 step 5), but the public reaches records only through a
tool a pack opens to them (`public.list` is tool-only), and the Shop had no such tool. The host
already prices a basket for anyone (`order.quote`, ADR 0683), starts an order for a guest
(`order.start`) and opens the provider's page (`order.checkout`). The item editor's preview (stage
84 step 5) must show exactly what buyers get.

## Decision

- **Two Shop tools are opened to `customer` and `public`, both read only** (a reviewed change,
  ADR 0402, listed in `packages/core/open-operations.json`):
  - `x.shop.itemsOnSale`: the published items sold online (`whereSold` online or both), by name,
    or one by its address, id or category, each with its pictures, description, category, the
    options a buyer picks from and its active variants with their prices, most per order and what
    `stock.get` tells an outsider of their stock. The seam decides which items and variants and
    which of their fields; the tool asks only for the online shop's. An item sold only in person is
    the "At the gym" page's (stage 37 step 8), not this one's.
  - `x.shop.deliveryOptions`: the active post and collect options, for the checkout's choice.
    "Take it now" is for buying at the gym and is left out.
- **No buying tool.** The basket is priced by the host's `order.quote`, the order started by
  `order.start` with the delivery and, for post, the address, and paid on the provider's page
  through `order.checkout`: all three already open to the public. Ticketing's wrapper
  (`x.ticketing.orderStart`) is not repeated.
- **One shaping function, `toItemOnSale`,** turns an item and its variants as the public reads them
  into what a shop page draws. It sits at the pack's root (`packs/shop/shape.ts`), imports nothing,
  and is exported by `@composable-os/pack-shop/client`; the public tool calls it on the host and
  the editor's preview will call it with the draft. It sits outside `client/` because a pack's
  `client/` is never shipped to the host, the same way Courses shares `outline.ts`.
- **The basket is the buyer's, on their device** (localStorage, `cos.shop.basket`): variant ids and
  counts, nothing else; a price is never kept or read from it. It is read after the page is drawn,
  so a page rendered on the server never depends on it.
- **Four web blocks**, `shop-items`, `shop-item`, `shop-basket` and `shop-checkout`, over
  `createShopHooks`. They draw only with tokens, link with real `<a href>`s so the shop works before
  any script runs, and render on the server.

## Considered and rejected

- **A shop `orderStart` tool like Ticketing's.** It would open a second write to the public that
  only renames the host's own; `order.start` already takes goods and a delivery.
- **The shaping function in `client/`, with the runner made to ship it.** It would make a pack's
  client folder partly host code; a root file shared by both is the existing pattern.
- **Reading items with the generic public read from the page.** `public.list` is tool-only by
  design (ADR 0438): what the public may call is a pack's reviewed choice.
- **The basket on the host** (a pending order kept open). An unpaid order holds stock and expires
  in minutes; a basket is kept for days and holds nothing.

## Consequences

- Two new public reads, rate limited per address as every public read is. No write is opened.
- The item editor's preview (step 5) uses `toItemOnSale` and the `shop-items` and `shop-item`
  blocks; their `ItemTile` and `ItemView` draw an item already in hand for it.
- Stage 37 step 8 keeps the native blocks, "At the gym", "my orders", the staff screens and its
  own e2e test.
