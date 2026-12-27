---
title: "levels-native-mine"
description: "A certificate as it is on paper, and the way to save it (drawn in .kim/mockups/gym/coaching/mock.html, #a-childs-level)."
editUrl: false
---

A certificate as it is on paper, and the way to save it (drawn in .kim/mockups/gym/coaching/mock.html, #a-childs-level). Read from the record each time, so the name is the one they have today, and it opens for whoever may see the level (ADR 2351). It is white in the dark too: it is the page that will be printed.

<img class="cos-screen cos-screen-native" src="/screens/levels-native-mine.png" alt="levels-native-mine, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [levels](/packs/levels/screens/) |
| Add it | `cos add levels-native-mine` |
| Files | `certificate-screen.tsx`, `gradings.tsx`, `mark.tsx`, `my-levels.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/pack-levels`, `lucide-react-native` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.levels.mine`](/packs/levels/tools/#mine)
- [`x.levels.myGradings`](/packs/levels/tools/#mygradings)
- [`x.levels.answerInvitation`](/packs/levels/tools/#answerinvitation)
- [`x.levels.nextClasses`](/packs/levels/tools/#nextclasses)
- [`record.certificate`](/reference/operations/record/#recordcertificate)

Source: [packs/levels/blocks/levels-native-mine](https://github.com/timoconnellaus/composable-os/tree/main/packs/levels/blocks/levels-native-mine).
