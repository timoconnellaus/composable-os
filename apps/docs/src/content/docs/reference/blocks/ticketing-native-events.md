---
title: "ticketing-native-events"
description: "The next event, as a card on Home among the posts (ADR 2160): a wide picture, the name, when it is, and \"You're going\" once a place is booked."
editUrl: false
---

The next event, as a card on Home among the posts (ADR 2160): a wide picture, the name, when it is, and "You're going" once a place is booked. The whole card opens the event over the tab. A business with nothing on sale has no card; the events after it are in the calendar. Follows the owner's drawing (.kim/mockups/gym/community/member-app.html#home). const events = useEventCard({ ticketing, pay, agreements }); home: [communityPart({ …, cards: events })]

<img class="cos-screen cos-screen-native" src="/screens/ticketing-native-events.png" alt="ticketing-native-events, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [ticketing](/packs/ticketing/screens/) |
| Add it | `cos add ticketing-native-events` |
| Files | `events-part.tsx`, `event-page.tsx`, `whos-coming.tsx`, `book-in-app.tsx`, `pull-out-sheet.tsx`, `calendar-opener.tsx`, `LICENSE` |
| Depends on | [native-agree](/reference/blocks/native-agree/), [native-base](/reference/blocks/native-base/), [native-birth-date](/reference/blocks/native-birth-date/), [native-calendar](/reference/blocks/native-calendar/), [native-family](/reference/blocks/native-family/), [native-pay](/reference/blocks/native-pay/) |
| Packages | `@composable-os/client`, `@composable-os/pack-ticketing` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.ticketing.eventsOnSale`](/packs/ticketing/tools/#eventsonsale)
- [`x.ticketing.myTickets`](/packs/ticketing/tools/#mytickets)
- [`x.ticketing.tellMe`](/packs/ticketing/tools/#tellme)
- [`me.family`](/reference/operations/me/#mefamily)
- [`me.family.statement`](/reference/operations/me/#mefamilystatement)
- [`me.family.sign`](/reference/operations/me/#mefamilysign)
- [`me.family.askToSign`](/reference/operations/me/#mefamilyasktosign)
- [`me.birthDate.set`](/reference/operations/me/#mebirthdateset)
- [`me.agreements.due`](/reference/operations/me/#meagreementsdue)
- [`me.agreements.accept`](/reference/operations/me/#meagreementsaccept)
- [`me.agreements.asked`](/reference/operations/me/#meagreementsasked)
- [`me.agreements.ask`](/reference/operations/me/#meagreementsask)
- [`me.agreements.askBusiness`](/reference/operations/me/#meagreementsaskbusiness)
- [`order.prices`](/reference/operations/order/#orderprices)
- [`order.quote`](/reference/operations/order/#orderquote)
- [`order.people`](/reference/operations/order/#orderpeople)
- [`order.guestLink`](/reference/operations/order/#orderguestlink)
- [`order.pullOutQuote`](/reference/operations/order/#orderpulloutquote)
- [`order.pullOut`](/reference/operations/order/#orderpullout)
- [`order.inApp`](/reference/operations/order/#orderinapp)
- [`order.inAppState`](/reference/operations/order/#orderinappstate)
- [`order.startInApp`](/reference/operations/order/#orderstartinapp)
- [`order.toPay`](/reference/operations/order/#ordertopay)
- [`order.payInApp`](/reference/operations/order/#orderpayinapp)
- [`order.chargeSavedCard`](/reference/operations/order/#orderchargesavedcard)
- [`order.letGo`](/reference/operations/order/#orderletgo)

Source: [packs/ticketing/blocks/ticketing-native-events](https://github.com/timoconnellaus/composable-os/tree/main/packs/ticketing/blocks/ticketing-native-events).
