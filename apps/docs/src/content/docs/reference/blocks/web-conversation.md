---
title: "web-conversation"
description: "A person's texts (stage 98, ADR 1320), for the web: every text to and from one person, with the box to write the next one under them."
editUrl: false
---

A person's texts (stage 98, ADR 1320), for the web: every text to and from one person, with the box to write the next one under them. A pack's screen places it with the person, the words to start from and what the screen offers next above the box; it reads the history and sends, and the pack never calls the text gatekeeper. It holds no rule. Whether the person can be texted, quiet hours, the limits and the count are the host's (`text.thread` says before a word is typed; `text.send` decides again in full), and a refusal is shown here in the host's terms.

<img class="cos-screen" src="/screens/web-conversation.png" alt="web-conversation, drawn with dummy data" width="560" height="688" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add web-conversation` |
| Files | `person-texts.tsx`, `texts-inbox.tsx`, `saved-texts.tsx`, `text-check.tsx`, `LICENSE` |
| Depends on | [ui-avatar](/reference/blocks/ui-avatar/), [ui-badge](/reference/blocks/ui-badge/), [ui-button](/reference/blocks/ui-button/), [ui-conversation](/reference/blocks/ui-conversation/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item](/reference/blocks/ui-item/), [ui-message-writer](/reference/blocks/ui-message-writer/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-select](/reference/blocks/ui-select/), [ui-skeleton](/reference/blocks/ui-skeleton/), [ui-toggle-group](/reference/blocks/ui-toggle-group/), [ui-utils](/reference/blocks/ui-utils/) |
| Packages | `@composable-os/client`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`text.thread`](/reference/operations/text/#textthread)
- [`text.send`](/reference/operations/text/#textsend)
- [`text.blanks`](/reference/operations/text/#textblanks)
- [`text.people`](/reference/operations/text/#textpeople)
- [`text.saved.list`](/reference/operations/text/#textsavedlist)
- [`text.saved.save`](/reference/operations/text/#textsavedsave)
- [`text.saved.remove`](/reference/operations/text/#textsavedremove)
- [`text.saved.restore`](/reference/operations/text/#textsavedrestore)
- [`text.preview`](/reference/operations/text/#textpreview)

Source: [blocks/web-conversation](https://github.com/timoconnellaus/composable-os/tree/main/blocks/web-conversation).
