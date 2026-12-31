---
title: "native-perks"
description: "\"Perks\" (stage 189), from the phone app's Account: what businesses nearby give the members, each shown at the counter or with a code, which a press shows."
editUrl: false
---

"Perks" (stage 189), from the phone app's Account: what businesses nearby give the members, each shown at the counter or with a code, which a press shows. Built from the drawing (.kim/mockups/gym/guests/member-app.html, screen "perks"). Who may have one is the host's answer.

<img class="cos-screen cos-screen-native" src="/screens/native-perks.png" alt="native-perks, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | the base layer |
| Add it | `cos add native-perks` |
| Files | `perks-screen.tsx`, `milestone-card.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.perks`](/reference/operations/me/#meperks)
- [`me.perks.code`](/reference/operations/me/#meperkscode)
- [`me.rewards`](/reference/operations/me/#merewards)
- [`me.rewards.seen`](/reference/operations/me/#merewardsseen)

Source: [blocks/native-perks](https://github.com/timoconnellaus/composable-os/tree/main/blocks/native-perks).
