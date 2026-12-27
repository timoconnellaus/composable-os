---
title: "native-account-warnings"
description: "Warnings (stage 180), for the mobile app: each warning, suspension and set fee the signed-in customer or their child was given, what they were told, what was said since, and \"Tell us your side\"."
editUrl: false
---

Warnings (stage 180), for the mobile app: each warning, suspension and set fee the signed-in customer or their child was given, what they were told, what was said since, and "Tell us your side". What staff wrote down for themselves is never here (`me.warnings`). Shown in the account when the host lists the section (`me.portal`). It has no drawing of its own: laid out as credit is.

<img class="cos-screen cos-screen-native" src="/screens/native-account-warnings.png" alt="native-account-warnings, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | the base layer |
| Add it | `cos add native-account-warnings` |
| Files | `warnings.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.warnings`](/reference/operations/me/#mewarnings)
- [`me.warning.answer`](/reference/operations/me/#mewarninganswer)

Source: [blocks/native-account-warnings](https://github.com/timoconnellaus/composable-os/tree/main/blocks/native-account-warnings).
