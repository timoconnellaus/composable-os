---
title: "web-locations"
description: "One location's page on the company's website (stage 168, ADR 2286), for anyone: what it looks like, where it is and how to get in, what it has, and its hours."
editUrl: false
---

One location's page on the company's website (stage 168, ADR 2286), for anyone: what it looks like, where it is and how to get in, what it has, and its hours. The same facts as the phone app's (native-locations). Everything here is what the business wrote about it (`location.page`) and its hours as the host works them out (`openingHours.now`); a thing it has not said is left out, never "no". `Locations` lists them, for a business with more than one.

<img class="cos-screen" src="/screens/web-locations.png" alt="web-locations, drawn with dummy data" width="760" height="704" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add web-locations` |
| Files | `location-page.tsx`, `your-location.tsx`, `LICENSE` |
| Depends on | [ui-badge](/reference/blocks/ui-badge/), [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`location.shown`](/reference/operations/location/#locationshown)
- [`location.page`](/reference/operations/location/#locationpage)
- [`me.location.get`](/reference/operations/me/#melocationget)
- [`me.location.set`](/reference/operations/me/#melocationset)
- [`openingHours.now`](/reference/operations/openinghours/#openinghoursnow)

Source: [blocks/web-locations](https://github.com/timoconnellaus/composable-os/tree/main/blocks/web-locations).
