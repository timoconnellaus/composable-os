---
title: "web-account-care"
description: "Photos and emergencies (stage 178, ADRs 2382 and 2383), for the web's My account: whether photos of the customer may be used, in the app and in ads, each its own yes or no and never part of a waiver; whom to call in an emergency; and, for a child, what a coach needs to know."
editUrl: false
---

Photos and emergencies (stage 178, ADRs 2382 and 2383), for the web's My account: whether photos of the customer may be used, in the app and in ads, each its own yes or no and never part of a waiver; whom to call in an emergency; and, for a child, what a coach needs to know. The same for each child they act for, by name. An answer is saved as it is pressed and can be changed any time. Which of these the business asks, and who may answer for whom, is the host's (me.care.view, me.care.update). What is typed is in this component's memory only. Mock-up: .kim/mockups/gym/running/ (Say yes or no to photos).

<img class="cos-screen" src="/screens/web-account-care.png" alt="web-account-care, drawn with dummy data" width="720" height="770" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add web-account-care` |
| Files | `care.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-textarea](/reference/blocks/ui-textarea/), [ui-toggle-group](/reference/blocks/ui-toggle-group/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.care.view`](/reference/operations/me/#mecareview)
- [`me.care.update`](/reference/operations/me/#mecareupdate)

Source: [blocks/web-account-care](https://github.com/timoconnellaus/composable-os/tree/main/blocks/web-account-care).
