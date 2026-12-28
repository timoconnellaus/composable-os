---
title: "native-account-care"
description: "Photos and emergencies (stage 178, ADRs 2382 and 2383), for the mobile app's Account: whether photos of the member may be used, in the app and in ads, each its own yes or no and never part of a waiver; whom to call in an emergency; and, for a child, what a coach needs to know."
editUrl: false
---

Photos and emergencies (stage 178, ADRs 2382 and 2383), for the mobile app's Account: whether photos of the member may be used, in the app and in ads, each its own yes or no and never part of a waiver; whom to call in an emergency; and, for a child, what a coach needs to know. The same for each child they act for, by name. An answer is saved as it is pressed and can be changed any time. Which of these the business asks, and who may answer for whom, is the host's (me.care.view, me.care.update). What is typed is in this component's memory only. Mock-up: .kim/mockups/gym/running/ (Say yes or no to photos).

<img class="cos-screen cos-screen-native" src="/screens/native-account-care.png" alt="native-account-care, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | the base layer |
| Add it | `cos add native-account-care` |
| Files | `care.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.care.view`](/reference/operations/me/#mecareview)
- [`me.care.update`](/reference/operations/me/#mecareupdate)

Source: [blocks/native-account-care](https://github.com/timoconnellaus/composable-os/tree/main/blocks/native-account-care).
