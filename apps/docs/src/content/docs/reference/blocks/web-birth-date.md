---
title: "web-birth-date"
description: "A date of birth asked for in place (stage 144, ADR 2041), for a web block that books, buys or joins: shown when the host refused the call for want of one (`birth_date_needed`)."
editUrl: false
---

A date of birth asked for in place (stage 144, ADR 2041), for a web block that books, buys or joins: shown when the host refused the call for want of one (`birth_date_needed`). The member gives their own, or their child's, once; then the caller tries again and carries on. What was chosen is in this component's memory only, never the URL or storage. Who may give whose, and what the ages then say, are the host's.

<img class="cos-screen" src="/screens/web-birth-date.png" alt="web-birth-date, drawn with dummy data" width="420" height="188" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add web-birth-date` |
| Files | `birth-date-step.tsx`, `LICENSE` |
| Depends on | [ui-birth-date](/reference/blocks/ui-birth-date/), [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.birthDate.set`](/reference/operations/me/#mebirthdateset)

Source: [blocks/web-birth-date](https://github.com/timoconnellaus/composable-os/tree/main/blocks/web-birth-date).
