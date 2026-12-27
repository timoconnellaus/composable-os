---
title: "pipelines-campaigns"
description: "Campaigns (stage 103 step 7, ADR 1370 decision 13): one text written once for the people on a pipeline."
editUrl: false
---

Campaigns (stage 103 step 7, ADR 1370 decision 13): one text written once for the people on a pipeline. The campaigns sent; a new one in three steps (who, the message, a check of each person); and a sent campaign with who it went to, who replied and who was left out. It holds no rules. The pack's `audience` lists the people on a pipeline; the host answers, for each, whether the text may go and why not (`campaign.check`), and decides again when it sends (`campaign.send`). This page chooses the people, writes the words and shows the answers.

<img class="cos-screen" src="/screens/pipelines-campaigns.png" alt="pipelines-campaigns, drawn with dummy data" width="1024" height="715" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [pipelines](/packs/pipelines/screens/) |
| Add it | `cos add pipelines-campaigns` |
| Files | `campaigns.tsx`, `LICENSE` |
| Depends on | [ui-badge](/reference/blocks/ui-badge/), [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item-sheet](/reference/blocks/ui-item-sheet/), [ui-message-writer](/reference/blocks/ui-message-writer/), [ui-page-header](/reference/blocks/ui-page-header/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-record](/reference/blocks/ui-record/), [ui-select](/reference/blocks/ui-select/), [ui-step-track](/reference/blocks/ui-step-track/), [ui-table](/reference/blocks/ui-table/), [web-conversation](/reference/blocks/web-conversation/) |
| Packages | `@composable-os/client`, `@composable-os/pack-pipelines`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.pipelines.pipelines`](/packs/pipelines/tools/#pipelines)
- [`x.pipelines.audience`](/packs/pipelines/tools/#audience)
- [`campaign.check`](/reference/operations/campaign/#campaigncheck)
- [`campaign.send`](/reference/operations/campaign/#campaignsend)
- [`campaign.list`](/reference/operations/campaign/#campaignlist)
- [`campaign.get`](/reference/operations/campaign/#campaignget)
- [`followUp.preview`](/reference/operations/followup/#followuppreview)
- [`text.thread`](/reference/operations/text/#textthread)
- [`text.send`](/reference/operations/text/#textsend)
- [`text.saved.list`](/reference/operations/text/#textsavedlist)
- [`text.saved.save`](/reference/operations/text/#textsavedsave)

Source: [packs/pipelines/blocks/pipelines-campaigns](https://github.com/timoconnellaus/composable-os/tree/main/packs/pipelines/blocks/pipelines-campaigns).
