---
title: "ui-birth-date"
description: "A date of birth, given as Day, Month and Year (stage 144; agreed mock-up: .kim/mockups/gym/ages/member.html, \"Add a child\")."
editUrl: false
---

A date of birth, given as Day, Month and Year (stage 144; agreed mock-up: .kim/mockups/gym/ages/member.html, "Add a child"). Three lists and never a calendar: nobody scrolls back thirty years. What is held stays in the screen's own state, and `onChange` says a whole date or none. Whether it may be given, and whether it is in the past, are the host's.

<img class="cos-screen" src="/screens/ui-birth-date.png" alt="ui-birth-date, drawn with dummy data" width="420" height="196" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add ui-birth-date` |
| Files | `birth-date.tsx`, `LICENSE` |
| Depends on | [ui-field](/reference/blocks/ui-field/), [ui-select](/reference/blocks/ui-select/), [ui-utils](/reference/blocks/ui-utils/) |
| Packages | none |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [blocks/ui-birth-date](https://github.com/timoconnellaus/composable-os/tree/main/blocks/ui-birth-date).
