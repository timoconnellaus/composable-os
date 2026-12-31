---
title: "web-guests"
description: "\"Bring a friend\" (stage 181), for the web: the free guest visits left and when they start again, who is coming and what they have still to do, and bringing somebody to a class or a room they have booked, or for a visit."
editUrl: false
---

"Bring a friend" (stage 181), for the web: the free guest visits left and when they start again, who is coming and what they have still to do, and bringing somebody to a class or a room they have booked, or for a visit. Shown in My account when the host lists the section (`me.portal`), which it does for somebody whose plan lets them. Laid out as the drawing of the phone's (.kim/mockups/gym/guests/member-app.html, screens "friends" and "guest"). Who may come and what it costs are the host's answers.

<img class="cos-screen" src="/screens/web-guests.png" alt="web-guests, drawn with dummy data" width="720" height="487" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add web-guests` |
| Files | `guests.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-radio-group](/reference/blocks/ui-radio-group/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.guests`](/reference/operations/me/#meguests)
- [`me.guests.check`](/reference/operations/me/#meguestscheck)
- [`me.guests.bring`](/reference/operations/me/#meguestsbring)
- [`me.guests.cancel`](/reference/operations/me/#meguestscancel)
- [`me.guests.link`](/reference/operations/me/#meguestslink)

Source: [blocks/web-guests](https://github.com/timoconnellaus/composable-os/tree/main/blocks/web-guests).
