---
title: "signage-slides"
description: "Slides (stage 83 step 5): the posters the screens turn through, a library with its editor."
editUrl: false
---

Slides (stage 83 step 5): the posters the screens turn through, a library with its editor. Each slide is HTML for a 1920 by 1080 canvas, previewed here exactly as a screen draws it (a sandboxed frame that runs no script). The check runs as you type, and the host runs it again on save, refusing a script, an event attribute, a javascript: link, a frame or a form, and a picture from outside the media library, each with what to change. Pictures are the media library's (/api/media/&lt;id&gt;).

<img class="cos-screen" src="/screens/signage-slides.png" alt="signage-slides, drawn with dummy data" width="1024" height="656" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [signage](/packs/signage/screens/) |
| Add it | `cos add signage-slides` |
| Files | `slides.tsx`, `LICENSE` |
| Depends on | [ui-badge](/reference/blocks/ui-badge/), [ui-button](/reference/blocks/ui-button/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-item](/reference/blocks/ui-item/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/), [ui-switch](/reference/blocks/ui-switch/), [ui-textarea](/reference/blocks/ui-textarea/), [ui-toggle-group](/reference/blocks/ui-toggle-group/) |
| Packages | `@composable-os/pack-signage` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.signage.slides`](/packs/signage/tools/#slides)
- [`x.signage.slideCreate`](/packs/signage/tools/#slidecreate)
- [`x.signage.slideUpdate`](/packs/signage/tools/#slideupdate)
- [`x.signage.slideRemove`](/packs/signage/tools/#slideremove)

Source: [packs/signage/blocks/signage-slides](https://github.com/timoconnellaus/composable-os/tree/main/packs/signage/blocks/signage-slides).
