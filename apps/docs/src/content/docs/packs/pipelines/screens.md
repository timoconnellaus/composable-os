---
title: "Pipelines: screens"
sidebar:
  label: "Screens"
  order: 4
editUrl: false
---

Screens a shipped pack declares are built into the admin and shown to whoever could call every tool in `opens`. A screen suggests the place of the menu it goes in by a key packs share, and a record screen names the tab of the record page it is a section of. Blocks are the pack's screens for client apps, copied with `cos add`.

## Staff screens

| Screen | Label | Block | Suggested place | Opens | On a record |
| --- | --- | --- | --- | --- | --- |
| `board` | Pipelines | [pipelines-board](/reference/blocks/pipelines-board/) (`PipelinesBoard`) | `people`, 10 | [board](/packs/pipelines/tools/#board), [cardMove](/packs/pipelines/tools/#cardmove) writes `pipelines.card` |   |
| `setup` | Pipeline settings | [pipelines-setup](/reference/blocks/pipelines-setup/) (`PipelinesSetup`) |   | [pipelines](/packs/pipelines/tools/#pipelines), [pipelineSave](/packs/pipelines/tools/#pipelinesave) |   |
| `followUps` | Follow-ups | [pipelines-setup](/reference/blocks/pipelines-setup/) (`FollowUpsLog`) |   | [board](/packs/pipelines/tools/#board), [cardMove](/packs/pipelines/tools/#cardmove) |   |
| `campaigns` | Campaigns | [pipelines-campaigns](/reference/blocks/pipelines-campaigns/) (`PipelinesCampaigns`) | `people`, 20 | [pipelines](/packs/pipelines/tools/#pipelines), [audience](/packs/pipelines/tools/#audience) |   |

## Blocks

Each drawn with dummy data.

### pipelines-board

Web. A pipeline's board (stage 103 step 4, ADR 1370): a column for each step with its cards, the endings in a column of their own, a card opened to its person, and a new enquiry added. [The block](/reference/blocks/pipelines-board/).

<img class="cos-screen" src="/screens/pipelines-board.png" alt="pipelines-board, drawn with dummy data" width="1280" height="535" loading="lazy" decoding="async" />

### pipelines-campaigns

Web. Campaigns (stage 103 step 7, ADR 1370 decision 13): one text written once for the people on a pipeline. [The block](/reference/blocks/pipelines-campaigns/).

<img class="cos-screen" src="/screens/pipelines-campaigns.png" alt="pipelines-campaigns, drawn with dummy data" width="1024" height="715" loading="lazy" decoding="async" />

### pipelines-offers

Web. A person's answer to offers by text (marketing, in a trade's words): yes or no with where it came from, when and the words they were shown, or not asked, with the button that records what they say now, unless they stopped these themselves. [The block](/reference/blocks/pipelines-offers/).

<img class="cos-screen" src="/screens/pipelines-offers.png" alt="pipelines-offers, drawn with dummy data" width="560" height="242" loading="lazy" decoding="async" />

### pipelines-setup

Web. Pipeline set-up (stage 103 step 5, ADR 1370): the business's pipelines, a new one from a template or blank, one pipeline's steps and the follow-ups on each, the sources people arrive from, what moves a card by itself and how messages go out. [The block](/reference/blocks/pipelines-setup/).

<img class="cos-screen" src="/screens/pipelines-setup.png" alt="pipelines-setup, drawn with dummy data" width="1024" height="928" loading="lazy" decoding="async" />
