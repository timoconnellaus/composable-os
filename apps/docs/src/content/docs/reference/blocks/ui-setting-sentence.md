---
title: "ui-setting-sentence"
description: "A setting written as a sentence, with the choice or the switch inside it."
editUrl: false
---

A setting written as a sentence, with the choice or the switch inside it. A sentence of more than one choice ("Booking opens [7 days] before, at [8:00 am]") is a SettingLine holding its words and a SettingChoice for each, as the gym app's Class settings draws it (stage 153).

<img class="cos-screen" src="/screens/ui-setting-sentence.png" alt="ui-setting-sentence, drawn with dummy data" width="480" height="166" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add ui-setting-sentence` |
| Files | `setting-sentence.tsx`, `LICENSE` |
| Depends on | [ui-select](/reference/blocks/ui-select/), [ui-switch](/reference/blocks/ui-switch/), [ui-utils](/reference/blocks/ui-utils/) |
| Packages | none |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [blocks/ui-setting-sentence](https://github.com/timoconnellaus/composable-os/tree/main/blocks/ui-setting-sentence).
