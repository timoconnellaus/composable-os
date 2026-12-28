---
title: "native-get-in"
description: "Get in, for a customer's phone app (stage 169, ADR 2291): the small button across from a tab's title (the shell's `headerRight`), which opens the door code or says why the door won't open yet."
editUrl: false
---

Get in, for a customer's phone app (stage 169, ADR 2291): the small button across from a tab's title (the shell's `headerRight`), which opens the door code or says why the door won't open yet. Agreed drawing: .kim/mockups/gym/getting-in/index.html, screen 1. The host says whether there is a button at all: none where staff let people in, and none for someone with nothing to come in for.

<img class="cos-screen cos-screen-native" src="/screens/native-get-in.png" alt="native-get-in, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | the base layer |
| Add it | `cos add native-get-in` |
| Files | `get-in-button.tsx`, `get-in-screen.tsx`, `LICENSE` |
| Depends on | [native-agreements-due](/reference/blocks/native-agreements-due/), [native-base](/reference/blocks/native-base/), [native-birth-date](/reference/blocks/native-birth-date/) |
| Packages | `@composable-os/client`, `lucide-react-native` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.getIn`](/reference/operations/me/#megetin)
- [`me.getIn.code`](/reference/operations/me/#megetincode)
- [`me.door.open`](/reference/operations/me/#medooropen)
- [`me.door.code`](/reference/operations/me/#medoorcode)
- [`me.agreements.due`](/reference/operations/me/#meagreementsdue)
- [`me.agreements.accept`](/reference/operations/me/#meagreementsaccept)
- [`me.birthDate.set`](/reference/operations/me/#mebirthdateset)
- [`openingHours.now`](/reference/operations/openinghours/#openinghoursnow)

Source: [blocks/native-get-in](https://github.com/timoconnellaus/composable-os/tree/main/blocks/native-get-in).
