---
title: "pipelines-offers"
description: "A person's answer to offers by text (marketing, in a trade's words): yes or no with where it came from, when and the words they were shown, or not asked, with the button that records what they say now, unless they stopped these themselves."
editUrl: false
---

A person's answer to offers by text (marketing, in a trade's words): yes or no with where it came from, when and the words they were shown, or not asked, with the button that records what they say now, unless they stopped these themselves. One part, drawn wherever staff see the person: a card's sheet, a job's page.

<img class="cos-screen" src="/screens/pipelines-offers.png" alt="pipelines-offers, drawn with dummy data" width="560" height="242" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [pipelines](/packs/pipelines/screens/) |
| Add it | `cos add pipelines-offers` |
| Files | `offers.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-dialog](/reference/blocks/ui-dialog/), [ui-field](/reference/blocks/ui-field/) |
| Packages | `@composable-os/client`, `@composable-os/pack-pipelines` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`contact.offers`](/reference/operations/contact/#contactoffers)
- [`person.contact.record`](/reference/operations/person/#personcontactrecord)

Source: [packs/pipelines/blocks/pipelines-offers](https://github.com/timoconnellaus/composable-os/tree/main/packs/pipelines/blocks/pipelines-offers).
