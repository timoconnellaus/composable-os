---
title: "native-locations"
description: "The location a tab of a customer's phone app is about (stage 168): chips to pick it under the tab's title, and the picked one with whether it is open, which opens its page."
editUrl: false
---

The location a tab of a customer's phone app is about (stage 168): chips to pick it under the tab's title, and the picked one with whether it is open, which opens its page. The pick is kept on the phone and is the same on every tab; until there is one it is the member's home. A business with one location shows none of this, and nothing under it is told a location. Drawn from .kim/mockups/gym/more-than-one-location/index.html, "Pick a location".

<img class="cos-screen cos-screen-native" src="/screens/native-locations.png" alt="native-locations, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | the base layer |
| Add it | `cos add native-locations` |
| Files | `at-location.tsx`, `location-screen.tsx`, `home-location-screen.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/), [native-opening-hours](/reference/blocks/native-opening-hours/) |
| Packages | `@composable-os/client`, `lucide-react-native` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`location.shown`](/reference/operations/location/#locationshown)
- [`location.page`](/reference/operations/location/#locationpage)
- [`me.location.get`](/reference/operations/me/#melocationget)
- [`me.location.set`](/reference/operations/me/#melocationset)
- [`openingHours.now`](/reference/operations/openinghours/#openinghoursnow)

Source: [blocks/native-locations](https://github.com/timoconnellaus/composable-os/tree/main/blocks/native-locations).
