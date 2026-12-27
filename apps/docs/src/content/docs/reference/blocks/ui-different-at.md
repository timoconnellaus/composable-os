---
title: "ui-different-at"
description: "\"Different at a location\" (stage 168, ADR 2280; agreed mock-up: .kim/mockups/gym/more-than-one-location/index.html, \"What's different there?\"): the one way a setting says where it isn't the usual."
editUrl: false
---

"Different at a location" (stage 168, ADR 2280; agreed mock-up: .kim/mockups/gym/more-than-one-location/index.html, "What's different there?"): the one way a setting says where it isn't the usual. It goes under the setting's own control, reads "Same at every location" until something differs, and is not drawn at all while there is one location. It keeps no rule: what a location's value does is the host's.

<img class="cos-screen" src="/screens/ui-different-at.png" alt="ui-different-at, drawn with dummy data" width="520" height="256" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add ui-different-at` |
| Files | `different-at.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-dropdown-menu](/reference/blocks/ui-dropdown-menu/), [ui-utils](/reference/blocks/ui-utils/) |
| Packages | `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [blocks/ui-different-at](https://github.com/timoconnellaus/composable-os/tree/main/blocks/ui-different-at).
