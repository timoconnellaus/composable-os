---
title: "pipelines-board"
description: "A pipeline's board (stage 103 step 4, ADR 1370): a column for each step with its cards, the endings in a column of their own, a card opened to its person, and a new enquiry added."
editUrl: false
---

A pipeline's board (stage 103 step 4, ADR 1370): a column for each step with its cards, the endings in a column of their own, a card opened to its person, and a new enquiry added. A card is moved by dragging it to another column, or from its sheet (for a keyboard and a phone). It holds no rule. Which step a card may reach, what a move starts and stops and whether a card is quiet are the host's answers (`x.pipelines.board`, `x.pipelines.cardMove`), shown as given.

<img class="cos-screen" src="/screens/pipelines-board.png" alt="pipelines-board, drawn with dummy data" width="1280" height="535" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [pipelines](/packs/pipelines/screens/) |
| Add it | `cos add pipelines-board` |
| Files | `board.tsx`, `card-asked.tsx`, `card-next.tsx`, `card-reach.tsx`, `card-sheet.tsx`, `card-steps.tsx`, `card-texts.tsx`, `enquiry-sheet.tsx`, `LICENSE` |
| Depends on | [pipelines-offers](/reference/blocks/pipelines-offers/), [ui-avatar](/reference/blocks/ui-avatar/), [ui-badge](/reference/blocks/ui-badge/), [ui-board](/reference/blocks/ui-board/), [ui-button](/reference/blocks/ui-button/), [ui-dropdown-menu](/reference/blocks/ui-dropdown-menu/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item](/reference/blocks/ui-item/), [ui-item-sheet](/reference/blocks/ui-item-sheet/), [ui-page-header](/reference/blocks/ui-page-header/), [ui-page-layout](/reference/blocks/ui-page-layout/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-pressable](/reference/blocks/ui-pressable/), [ui-record](/reference/blocks/ui-record/), [ui-select](/reference/blocks/ui-select/), [ui-textarea](/reference/blocks/ui-textarea/), [ui-timeline](/reference/blocks/ui-timeline/), [ui-toggle](/reference/blocks/ui-toggle/), [ui-toggle-group](/reference/blocks/ui-toggle-group/), [ui-utils](/reference/blocks/ui-utils/), [web-conversation](/reference/blocks/web-conversation/) |
| Packages | `@composable-os/client`, `@composable-os/pack-pipelines`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.pipelines.board`](/packs/pipelines/tools/#board)
- [`x.pipelines.card`](/packs/pipelines/tools/#card)
- [`x.pipelines.moves`](/packs/pipelines/tools/#moves)
- [`x.pipelines.sources`](/packs/pipelines/tools/#sources)
- [`x.pipelines.cardAdd`](/packs/pipelines/tools/#cardadd)
- [`x.pipelines.cardMove`](/packs/pipelines/tools/#cardmove)
- [`x.pipelines.cardUpdate`](/packs/pipelines/tools/#cardupdate)
- [`x.pipelines.contactLog`](/packs/pipelines/tools/#contactlog)
- [`x.bookings.nextClasses`](/packs/bookings/tools/#nextclasses)
- [`x.forms.lastAsked`](/packs/forms/tools/#lastasked)
- [`user.list`](/reference/operations/user/#userlist)
- [`record.brief`](/reference/operations/record/#recordbrief)
- [`contact.offers`](/reference/operations/contact/#contactoffers)
- [`person.contact.record`](/reference/operations/person/#personcontactrecord)
- [`followUp.list`](/reference/operations/followup/#followuplist)
- [`followUp.skip`](/reference/operations/followup/#followupskip)
- [`followUp.stopGroup`](/reference/operations/followup/#followupstopgroup)
- [`followUp.send`](/reference/operations/followup/#followupsend)
- [`text.thread`](/reference/operations/text/#textthread)
- [`text.send`](/reference/operations/text/#textsend)
- [`text.saved.list`](/reference/operations/text/#textsavedlist)
- [`text.saved.save`](/reference/operations/text/#textsavedsave)

Source: [packs/pipelines/blocks/pipelines-board](https://github.com/timoconnellaus/composable-os/tree/main/packs/pipelines/blocks/pipelines-board).
