---
title: "ui-places"
description: "What the time zone picker shows (ADR 0023, amended 2026-12-01): the country each zone is in, for finding a zone by its country, and its place and offset."
editUrl: false
---

What the time zone picker shows (ADR 0023, amended 2026-12-01): the country each zone is in, for finding a zone by its country, and its place and offset. Names of countries are the browser's (`Intl.DisplayNames`); the regions' codes and names are the host's (`@composable-os/core`, fields/places.ts), passed to the pickers. Only the staff app and the blocks carry this; the host and the runner never import it.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add ui-places` |
| Files | `places.ts`, `LICENSE` |
| Depends on | nothing |
| Packages | none |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [blocks/ui-places](https://github.com/timoconnellaus/composable-os/tree/main/blocks/ui-places).
