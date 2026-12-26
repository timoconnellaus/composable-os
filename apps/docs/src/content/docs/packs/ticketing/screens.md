---
title: "Ticketing: screens"
sidebar:
  label: "Screens"
  order: 4
editUrl: false
---

Screens a shipped pack declares are built into the admin and shown to whoever could call every tool in `opens`. A screen suggests the place of the menu it goes in by a key packs share, and a record screen names the tab of the record page it is a section of. Blocks are the pack's screens for client apps, copied with `cos add`.

## Staff screens

| Screen | Label | Block | Suggested place | Opens | On a record |
| --- | --- | --- | --- | --- | --- |
| `whoIsComing` | Who's coming | [ticketing-who-is-coming](/reference/blocks/ticketing-who-is-coming/) (`WhoIsComing`) |   | [whoIsComing](/packs/ticketing/tools/#whoiscoming), [checkIn](/packs/ticketing/tools/#checkin) | `ticketing.event`, tab `going` |

## Blocks

Each drawn with dummy data.

### ticketing-book-event

Web. Booking an event by name on a site (stage 183): the ticket, who's coming with what each pays, what they'd like to pay and a gift where the event asks, what giving a place up gives back, and one press. [The block](/reference/blocks/ticketing-book-event/).

<img class="cos-screen" src="/screens/ticketing-book-event.png" alt="ticketing-book-event, drawn with dummy data" width="640" height="625" loading="lazy" decoding="async" />

### ticketing-checkout

Web. Choosing tickets and paying, for a site (stage 27): quantities per ticket type, pay in full or by deposit when every chosen type offers one, then the payment provider's page. [The block](/reference/blocks/ticketing-checkout/).

<img class="cos-screen" src="/screens/ticketing-checkout.png" alt="ticketing-checkout, drawn with dummy data" width="560" height="613" loading="lazy" decoding="async" />

### ticketing-events

Web. The events on sale, and one event's details, for a site's events page (stage 27). [The block](/reference/blocks/ticketing-events/).

<img class="cos-screen" src="/screens/ticketing-events.png" alt="ticketing-events, drawn with dummy data" width="720" height="930" loading="lazy" decoding="async" />

### ticketing-my-tickets

Web. A signed-in customer's tickets, for a site (stage 27). [The block](/reference/blocks/ticketing-my-tickets/).

<img class="cos-screen" src="/screens/ticketing-my-tickets.png" alt="ticketing-my-tickets, drawn with dummy data" width="640" height="580" loading="lazy" decoding="async" />

### ticketing-native-events

Native. The events coming up, as cards on a tab of the app (a gym's Home): a wide picture, the name, when it is, and "You're going" once a place is booked. [The block](/reference/blocks/ticketing-native-events/).

<img class="cos-screen cos-screen-native" src="/screens/ticketing-native-events.png" alt="ticketing-native-events, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### ticketing-native-my-tickets

Native. A signed-in customer's tickets, for the mobile app's Tickets tab (stage 27). [The block](/reference/blocks/ticketing-native-my-tickets/).

<img class="cos-screen cos-screen-native" src="/screens/ticketing-native-my-tickets.png" alt="ticketing-native-my-tickets, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### ticketing-native-scanner

Native. The door scanner, for the staff app (stage 27): the camera reads a code, the host checks it in, and the screen says clearly let in or not and why, with a haptic, and counts who was let in on this device. [The block](/reference/blocks/ticketing-native-scanner/).

<img class="cos-screen cos-screen-native" src="/screens/ticketing-native-scanner.png" alt="ticketing-native-scanner, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### ticketing-native-ticket

Native. One ticket with its code, for the mobile app (stage 27): a QR carrying the code alone, large on a white card, with the screen at full brightness while it is shown and as it was afterwards. [The block](/reference/blocks/ticketing-native-ticket/).

<img class="cos-screen cos-screen-native" src="/screens/ticketing-native-ticket.png" alt="ticketing-native-ticket, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

### ticketing-order

Web. The page the buyer comes back to from the payment provider (stage 27). [The block](/reference/blocks/ticketing-order/).

<img class="cos-screen" src="/screens/ticketing-order.png" alt="ticketing-order, drawn with dummy data" width="640" height="240" loading="lazy" decoding="async" />

### ticketing-who-is-coming

Web. Everybody coming to an event, on its page (stage 183): a tick for each as they arrive, who is still to sign, one line to everyone going, and calling it off. [The block](/reference/blocks/ticketing-who-is-coming/).

<img class="cos-screen" src="/screens/ticketing-who-is-coming.png" alt="ticketing-who-is-coming, drawn with dummy data" width="720" height="385" loading="lazy" decoding="async" />
