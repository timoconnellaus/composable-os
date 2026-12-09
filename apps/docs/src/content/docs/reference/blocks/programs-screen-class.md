---
title: "programs-screen-class"
description: "A class's program on a wall screen (stage 83 step 5): today's class types to pick from, then the chosen one's session a page at a time (the warm-up, then each block), large enough to coach from across the room."
editUrl: false
---

A class's program on a wall screen (stage 83 step 5): today's class types to pick from, then the chosen one's session a page at a time (the warm-up, then each block), large enough to coach from across the room. The arrows page through it and pick a class; staff page it from the admin too. Each move is the screen choosing new arguments (`select`); the host reads the session for exactly them (`x.programs.screenClass`), with only the notes written for everyone.

<img class="cos-screen" src="/screens/programs-screen-class.png" alt="programs-screen-class, drawn with dummy data" width="1248" height="723" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [programs](/packs/programs/screens/) |
| Add it | `cos add programs-screen-class` |
| Files | `class-program.tsx`, `LICENSE` |
| Depends on | [ui-wall](/reference/blocks/ui-wall/) |
| Packages | `@composable-os/client`, `@composable-os/pack-signage` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.programs.screenClass`](/packs/programs/tools/#screenclass)

Source: [packs/programs/blocks/programs-screen-class](https://github.com/timoconnellaus/composable-os/tree/main/packs/programs/blocks/programs-screen-class).
