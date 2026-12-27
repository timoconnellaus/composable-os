---
title: "ticketing-who-is-coming"
description: "Everybody coming to an event, on its page (stage 183): a tick for each as they arrive, who is still to sign, one line to everyone going, and calling it off."
editUrl: false
---

Everybody coming to an event, on its page (stage 183): a tick for each as they arrive, who is still to sign, one line to everyone going, and calling it off. Drawn in .kim/mockups/gym/events/ (whos-coming), from the shared parts, as a class's list is. Who may see and do each is the host's.

<img class="cos-screen" src="/screens/ticketing-who-is-coming.png" alt="ticketing-who-is-coming, drawn with dummy data" width="720" height="385" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [ticketing](/packs/ticketing/screens/) |
| Add it | `cos add ticketing-who-is-coming` |
| Files | `who-is-coming.tsx`, `LICENSE` |
| Depends on | [ui-badge](/reference/blocks/ui-badge/), [ui-button](/reference/blocks/ui-button/), [ui-checkbox](/reference/blocks/ui-checkbox/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-field](/reference/blocks/ui-field/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-textarea](/reference/blocks/ui-textarea/) |
| Packages | `@composable-os/client`, `@composable-os/pack-ticketing` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.ticketing.whoIsComing`](/packs/ticketing/tools/#whoiscoming)
- [`x.ticketing.checkIn`](/packs/ticketing/tools/#checkin)
- [`x.ticketing.undoCheckIn`](/packs/ticketing/tools/#undocheckin)
- [`x.ticketing.messageEveryone`](/packs/ticketing/tools/#messageeveryone)
- [`x.ticketing.callOff`](/packs/ticketing/tools/#calloff)

Source: [packs/ticketing/blocks/ticketing-who-is-coming](https://github.com/timoconnellaus/composable-os/tree/main/packs/ticketing/blocks/ticketing-who-is-coming).
