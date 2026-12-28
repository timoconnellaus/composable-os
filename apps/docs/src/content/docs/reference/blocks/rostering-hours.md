---
title: "rostering-hours"
description: "Hours (stage 104 step 8, ADR 1389), for someone who rosters: the week of everyone's hours, each person's line saying what they usually work, and the days that differ marked \"this week only\"."
editUrl: false
---

Hours (stage 104 step 8, ADR 1389), for someone who rosters: the week of everyone's hours, each person's line saying what they usually work, and the days that differ marked "this week only". A person's name opens their usual hours beside the page; from there, or from the button above, the usual hours are changed from a date and one day is given other hours (forms.tsx). For a business whose people work the same hours every week: there is nothing to fill, offer or take here. Which hours apply, which day differs and what a week adds up to are the tools' answers (`hoursWeek`); this screen only says them.

<img class="cos-screen" src="/screens/rostering-hours.png" alt="rostering-hours, drawn with dummy data" width="1280" height="694" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [rostering](/packs/rostering/screens/) |
| Add it | `cos add rostering-hours` |
| Files | `hours.tsx`, `forms.tsx`, `LICENSE` |
| Depends on | [ui-alert](/reference/blocks/ui-alert/), [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item](/reference/blocks/ui-item/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-select](/reference/blocks/ui-select/), [ui-side-dock](/reference/blocks/ui-side-dock/), [ui-table](/reference/blocks/ui-table/), [ui-weekly-times](/reference/blocks/ui-weekly-times/) |
| Packages | `@composable-os/client`, `@composable-os/pack-rostering` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.rostering.me`](/packs/rostering/tools/#me)
- [`x.rostering.people`](/packs/rostering/tools/#people)
- [`x.rostering.hoursWeek`](/packs/rostering/tools/#hoursweek)
- [`x.rostering.usualHours`](/packs/rostering/tools/#usualhours)
- [`x.rostering.setUsualHours`](/packs/rostering/tools/#setusualhours)
- [`x.rostering.addException`](/packs/rostering/tools/#addexception)
- [`x.rostering.undoException`](/packs/rostering/tools/#undoexception)

Source: [packs/rostering/blocks/rostering-hours](https://github.com/timoconnellaus/composable-os/tree/main/packs/rostering/blocks/rostering-hours).
