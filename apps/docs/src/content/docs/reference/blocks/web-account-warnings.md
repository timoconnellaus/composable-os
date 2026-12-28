---
title: "web-account-warnings"
description: "Warnings (stage 180), for the web: each warning, suspension and set fee the signed-in customer or their child was given, what they were told, what was said since, and \"Tell us your side\"."
editUrl: false
---

Warnings (stage 180), for the web: each warning, suspension and set fee the signed-in customer or their child was given, what they were told, what was said since, and "Tell us your side". What staff wrote down for themselves is never here (`me.warnings`). Shown in My account when the host lists the section (`me.portal`). It has no drawing of its own: laid out as the credit section.

<img class="cos-screen" src="/screens/web-account-warnings.png" alt="web-account-warnings, drawn with dummy data" width="720" height="601" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add web-account-warnings` |
| Files | `warnings.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-textarea](/reference/blocks/ui-textarea/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.warnings`](/reference/operations/me/#mewarnings)
- [`me.warning.answer`](/reference/operations/me/#mewarninganswer)

Source: [blocks/web-account-warnings](https://github.com/timoconnellaus/composable-os/tree/main/blocks/web-account-warnings).
