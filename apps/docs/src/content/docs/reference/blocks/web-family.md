---
title: "web-family"
description: "A parent or guardian signs that a child may join (stage 163, ADR 2232), for the web: shown in place when the host refused a booking or a plan until it is done (`guardian_signs`), or from Family."
editUrl: false
---

A parent or guardian signs that a child may join (stage 163, ADR 2232), for the web: shown in place when the host refused a booking or a plan until it is done (`guardian_signs`), or from Family. A parent reads the sentence, says what they are to the child and types their name. Someone who joins alone gives a parent's name and email instead, and that parent is sent a link. Who has to sign, the sentence and the link are the host's; what is typed is in this component's memory only.

<img class="cos-screen" src="/screens/web-family.png" alt="web-family, drawn with dummy data" width="720" height="439" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add web-family` |
| Files | `sign-step.tsx`, `who-for.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-radio-group](/reference/blocks/ui-radio-group/), [ui-select](/reference/blocks/ui-select/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.family.statement`](/reference/operations/me/#mefamilystatement)
- [`me.family.sign`](/reference/operations/me/#mefamilysign)
- [`me.family.askToSign`](/reference/operations/me/#mefamilyasktosign)

Source: [blocks/web-family](https://github.com/timoconnellaus/composable-os/tree/main/blocks/web-family).
