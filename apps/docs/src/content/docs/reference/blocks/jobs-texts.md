---
title: "jobs-texts"
description: "The office's texts with customers and tenants (stage 98 step 5, ADR 1320): everyone the business has texts with and each person's whole history, and the page its saved messages are edited on."
editUrl: false
---

The office's texts with customers and tenants (stage 98 step 5, ADR 1320): everyone the business has texts with and each person's whole history, and the page its saved messages are edited on. Both are the shared conversation block (blocks/web-conversation); this names the moments a Jobs screen starts the box written, and nothing here knows the trade: no message names a plumber or an electrician. The host gives every staff screen the texts hooks as `texts` (the host decides each call: admins and members read and send; a technician's account is refused).

<img class="cos-screen" src="/screens/jobs-texts.png" alt="jobs-texts, drawn with dummy data" width="900" height="604" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [jobs](/packs/jobs/screens/) |
| Add it | `cos add jobs-texts` |
| Files | `texts.tsx`, `LICENSE` |
| Depends on | [web-conversation](/reference/blocks/web-conversation/), [ui-button](/reference/blocks/ui-button/) |
| Packages | `@composable-os/client`, `@composable-os/pack-jobs`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`text.thread`](/reference/operations/text/#textthread)
- [`text.send`](/reference/operations/text/#textsend)
- [`text.people`](/reference/operations/text/#textpeople)
- [`text.saved.list`](/reference/operations/text/#textsavedlist)
- [`text.saved.save`](/reference/operations/text/#textsavedsave)
- [`text.saved.remove`](/reference/operations/text/#textsavedremove)
- [`text.saved.restore`](/reference/operations/text/#textsavedrestore)

Source: [packs/jobs/blocks/jobs-texts](https://github.com/timoconnellaus/composable-os/tree/main/packs/jobs/blocks/jobs-texts).
