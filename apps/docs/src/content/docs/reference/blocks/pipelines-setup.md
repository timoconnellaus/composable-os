---
title: "pipelines-setup"
description: "Pipeline set-up (stage 103 step 5, ADR 1370): the business's pipelines, a new one from a template or blank, one pipeline's steps and the follow-ups on each, the sources people arrive from, what moves a card by itself and how messages go out."
editUrl: false
---

Pipeline set-up (stage 103 step 5, ADR 1370): the business's pipelines, a new one from a template or blank, one pipeline's steps and the follow-ups on each, the sources people arrive from, what moves a card by itself and how messages go out. Reached from a board's Pipeline settings. The templates, the sources and what moves a card are the business's records: a product's setup makes the first ones and the business changes them. It holds no rule. A step in use is not removed, a plan is an admin's to save and what may be sent to whom is decided when it is due: all the host's, shown here as it answers.

<img class="cos-screen" src="/screens/pipelines-setup.png" alt="pipelines-setup, drawn with dummy data" width="1024" height="928" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [pipelines](/packs/pipelines/screens/) |
| Add it | `cos add pipelines-setup` |
| Files | `setup.tsx`, `pipeline-edit.tsx`, `step-follow-ups.tsx`, `sources.tsx`, `moves.tsx`, `messages.tsx`, `follow-ups-log.tsx`, `LICENSE` |
| Depends on | [ui-alert-dialog](/reference/blocks/ui-alert-dialog/), [ui-button](/reference/blocks/ui-button/), [ui-checkbox](/reference/blocks/ui-checkbox/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item](/reference/blocks/ui-item/), [ui-item-sheet](/reference/blocks/ui-item-sheet/), [ui-message-writer](/reference/blocks/ui-message-writer/), [ui-page-header](/reference/blocks/ui-page-header/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-select](/reference/blocks/ui-select/), [ui-setting-sentence](/reference/blocks/ui-setting-sentence/), [ui-table](/reference/blocks/ui-table/), [ui-tabs](/reference/blocks/ui-tabs/), [ui-textarea](/reference/blocks/ui-textarea/), [ui-toggle-group](/reference/blocks/ui-toggle-group/) |
| Packages | `@composable-os/client`, `@composable-os/pack-pipelines`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.pipelines.pipelines`](/packs/pipelines/tools/#pipelines)
- [`x.pipelines.sources`](/packs/pipelines/tools/#sources)
- [`x.pipelines.pipelineSave`](/packs/pipelines/tools/#pipelinesave)
- [`x.pipelines.stepRemove`](/packs/pipelines/tools/#stepremove)
- [`x.pipelines.sourceSave`](/packs/pipelines/tools/#sourcesave)
- [`x.pipelines.moves`](/packs/pipelines/tools/#moves)
- [`x.pipelines.moveSave`](/packs/pipelines/tools/#movesave)
- [`x.pipelines.moveRemove`](/packs/pipelines/tools/#moveremove)
- [`x.pipelines.templates`](/packs/pipelines/tools/#templates)
- [`journey.signals`](/reference/operations/journey/#journeysignals)
- [`user.list`](/reference/operations/user/#userlist)
- [`followUp.list`](/reference/operations/followup/#followuplist)
- [`followUp.skip`](/reference/operations/followup/#followupskip)
- [`followUp.send`](/reference/operations/followup/#followupsend)
- [`followUp.plan.get`](/reference/operations/followup/#followupplanget)
- [`followUp.plan.save`](/reference/operations/followup/#followupplansave)
- [`followUp.preview`](/reference/operations/followup/#followuppreview)
- [`followUp.settings.get`](/reference/operations/followup/#followupsettingsget)
- [`followUp.settings.update`](/reference/operations/followup/#followupsettingsupdate)
- [`text.saved.list`](/reference/operations/text/#textsavedlist)

Source: [packs/pipelines/blocks/pipelines-setup](https://github.com/timoconnellaus/composable-os/tree/main/packs/pipelines/blocks/pipelines-setup).
