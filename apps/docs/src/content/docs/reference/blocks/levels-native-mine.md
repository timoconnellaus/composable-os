---
title: "levels-native-mine"
description: "A person's levels in the business's app (agreed mock-up: .kim/mockups/gym/levels-and-skills/mock.html, #a-childs-level): the level they are at, what is left for the next, and a parent's children under their names."
editUrl: false
---

A person's levels in the business's app (agreed mock-up: .kim/mockups/gym/levels-and-skills/mock.html, #a-childs-level): the level they are at, what is left for the next, and a parent's children under their names. Read only. Two ways in: `MyLevelsScreen` is the Levels section of My account, and `levelsPart` is the part an app passes to its Training tab (stage 141, the slots), which draws nothing for someone with no level.

<img class="cos-screen cos-screen-native" src="/screens/levels-native-mine.png" alt="levels-native-mine, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [levels](/packs/levels/screens/) |
| Add it | `cos add levels-native-mine` |
| Files | `my-levels.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/pack-levels`, `lucide-react-native` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.levels.mine`](/packs/levels/tools/#mine)

Source: [packs/levels/blocks/levels-native-mine](https://github.com/timoconnellaus/composable-os/tree/main/packs/levels/blocks/levels-native-mine).
