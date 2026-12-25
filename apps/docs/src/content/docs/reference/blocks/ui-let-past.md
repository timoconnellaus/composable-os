---
title: "ui-let-past"
description: "\"Book anyway\" (stage 144, ADR 2041; agreed mock-up: .kim/mockups/gym/ages/gym.html, \"Book someone in\"): the host said no to someone, and a person on the staff may let them past it."
editUrl: false
---

"Book anyway" (stage 144, ADR 2041; agreed mock-up: .kim/mockups/gym/ages/gym.html, "Book someone in"): the host said no to someone, and a person on the staff may let them past it. The host's own words in orange, why they are let in, and the button. The reason is optional, but for someone on hold or limited in what they can book (stage 146). With no date of birth, it is added here and the booking goes on. The host keeps who was let past, what and why.

<img class="cos-screen" src="/screens/ui-let-past.png" alt="ui-let-past, drawn with dummy data" width="420" height="215" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add ui-let-past` |
| Files | `let-past.tsx`, `LICENSE` |
| Depends on | [ui-alert](/reference/blocks/ui-alert/), [ui-birth-date](/reference/blocks/ui-birth-date/), [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-utils](/reference/blocks/ui-utils/) |
| Packages | `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [blocks/ui-let-past](https://github.com/timoconnellaus/composable-os/tree/main/blocks/ui-let-past).
