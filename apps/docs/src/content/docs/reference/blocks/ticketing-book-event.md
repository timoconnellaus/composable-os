---
title: "ticketing-book-event"
description: "Booking an event by name on a site (stage 183): the ticket, who's coming with what each pays, what they'd like to pay and a gift where the event asks, what giving a place up gives back, and one press."
editUrl: false
---

Booking an event by name on a site (stage 183): the ticket, who's coming with what each pays, what they'd like to pay and a gift where the event asks, what giving a place up gives back, and one press. The same choices as the phone app's page (`useEventChoice`). Drawn in .kim/mockups/gym/events/ (book-on-the-website). What must be agreed to first, a parent's signature and a date of birth are the host's answers when it is pressed: each is asked for in place and the press is tried again. Free places are had at once (ADR 2431), so nobody is sent to a payment page for nothing. What it costs, the limits and who may have a place are the host's; for a page that sells several kinds of ticket by number, use ticketing-checkout.

<img class="cos-screen" src="/screens/ticketing-book-event.png" alt="ticketing-book-event, drawn with dummy data" width="640" height="697" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [ticketing](/packs/ticketing/screens/) |
| Add it | `cos add ticketing-book-event` |
| Files | `book-event.tsx`, `who-is-booked.tsx`, `LICENSE` |
| Depends on | [ticketing-my-tickets](/reference/blocks/ticketing-my-tickets/), [ui-button](/reference/blocks/ui-button/), [ui-checkbox](/reference/blocks/ui-checkbox/), [ui-field](/reference/blocks/ui-field/), [ui-hooks](/reference/blocks/ui-hooks/), [ui-input](/reference/blocks/ui-input/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-radio-group](/reference/blocks/ui-radio-group/), [web-agree](/reference/blocks/web-agree/), [web-birth-date](/reference/blocks/web-birth-date/), [web-family](/reference/blocks/web-family/), [web-pay](/reference/blocks/web-pay/) |
| Packages | `@composable-os/client`, `@composable-os/pack-ticketing`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.ticketing.orderStart`](/packs/ticketing/tools/#orderstart)
- [`x.ticketing.tellMe`](/packs/ticketing/tools/#tellme)
- [`order.quote`](/reference/operations/order/#orderquote)
- [`order.prices`](/reference/operations/order/#orderprices)
- [`order.people`](/reference/operations/order/#orderpeople)
- [`order.checkout`](/reference/operations/order/#ordercheckout)
- [`order.pullOutQuote`](/reference/operations/order/#orderpulloutquote)
- [`order.pullOut`](/reference/operations/order/#orderpullout)
- [`me.family`](/reference/operations/me/#mefamily)
- [`me.birthDate.set`](/reference/operations/me/#mebirthdateset)
- [`me.agreements.due`](/reference/operations/me/#meagreementsdue)
- [`me.agreements.accept`](/reference/operations/me/#meagreementsaccept)
- [`agreement.guestVersions`](/reference/operations/agreement/#agreementguestversions)
- [`order.toPay`](/reference/operations/order/#ordertopay)
- [`order.applyGiftCard`](/reference/operations/order/#orderapplygiftcard)
- [`order.removeGiftCard`](/reference/operations/order/#orderremovegiftcard)

Source: [packs/ticketing/blocks/ticketing-book-event](https://github.com/timoconnellaus/composable-os/tree/main/packs/ticketing/blocks/ticketing-book-event).
