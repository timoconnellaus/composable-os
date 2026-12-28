---
title: "ticketing-my-tickets"
description: "A signed-in customer's tickets, for a site (stage 27)."
editUrl: false
---

A signed-in customer's tickets, for a site (stage 27). Which tickets are theirs, and what of them they may see, is the host's (`useMyTickets` reads through the seam). One still to come can be given up here, for what the host says it gives back then (stage 183).

<img class="cos-screen" src="/screens/ticketing-my-tickets.png" alt="ticketing-my-tickets, drawn with dummy data" width="640" height="580" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [ticketing](/packs/ticketing/screens/) |
| Add it | `cos add ticketing-my-tickets` |
| Files | `my-tickets.tsx`, `pull-out.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-checkbox](/reference/blocks/ui-checkbox/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-field](/reference/blocks/ui-field/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-skeleton](/reference/blocks/ui-skeleton/) |
| Packages | `@composable-os/pack-ticketing` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.ticketing.myTickets`](/packs/ticketing/tools/#mytickets)
- [`order.pullOutQuote`](/reference/operations/order/#orderpulloutquote)
- [`order.pullOut`](/reference/operations/order/#orderpullout)

Source: [packs/ticketing/blocks/ticketing-my-tickets](https://github.com/timoconnellaus/composable-os/tree/main/packs/ticketing/blocks/ticketing-my-tickets).
