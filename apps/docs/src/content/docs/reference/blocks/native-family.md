---
title: "native-family"
description: "A page of the family screens, for the mobile app: its way back, what went wrong, and its buttons at the bottom."
editUrl: false
---

A page of the family screens, for the mobile app: its way back, what went wrong, and its buttons at the bottom. One with buttons is a step to finish, so it has the whole phone.

<img class="cos-screen cos-screen-native" src="/screens/native-family.png" alt="native-family, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | the base layer |
| Add it | `cos add native-family` |
| Files | `page.tsx`, `sign-step.tsx`, `who-for.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.family.statement`](/reference/operations/me/#mefamilystatement)
- [`me.family.sign`](/reference/operations/me/#mefamilysign)
- [`me.family.askToSign`](/reference/operations/me/#mefamilyasktosign)

Source: [blocks/native-family](https://github.com/timoconnellaus/composable-os/tree/main/blocks/native-family).
