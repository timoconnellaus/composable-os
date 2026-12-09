---
title: "programs-screen-class"
description: "A class's program on a wall screen (stage 83 step 5): today's class types to pick from, then the chosen one's session a page at a time (the warm-up, then each block), to coach from across the room."
editUrl: false
---

A class's program on a wall screen (stage 83 step 5): today's class types to pick from, then the chosen one's session a page at a time (the warm-up, then each block), to coach from across the room. Ported from the first gym's TV (its pages, every level, the remote's keys) with a page of its own: one lane per level across the page, its number in the level's colour, the block's movements as columns; each exercise's name large, its target as the coach wrote it under it, the tempo as a chip, "+" for what is done together and "or" for another choice. The type is as large as fits; a block too big for one page at a size read from the back of the room is split into parts, stepped through with the arrows before the next block (as the gym's TV split them). Each move between blocks is the screen choosing new arguments (`select`); the host reads the session for exactly them (`x.programs.screenClass`), with only the notes written for everyone. OK is the screen's: it opens the timer menu over the program (the strip under it).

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
