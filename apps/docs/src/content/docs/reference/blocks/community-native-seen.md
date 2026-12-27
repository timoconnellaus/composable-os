---
title: "community-native-seen"
description: "\"What others see\", in Account (stage 156): reads what the person chose and saves each switch as it is pressed."
editUrl: false
---

"What others see", in Account (stage 156): reads what the person chose and saves each switch as it is pressed. Off takes them off everywhere at once: the host asks their choice at every read (ADR 2160). Someone under 18 has no such page, which is the host's answer too (`offered`). const seen = useSeenRow({ community, photos }); memberTabs({ rows: seen ? [seen] : [], … })

<img class="cos-screen cos-screen-native" src="/screens/community-native-seen.png" alt="community-native-seen, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [community](/packs/community/screens/) |
| Add it | `cos add community-native-seen` |
| Files | `seen-screen.tsx`, `seen-view.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/), [native-photos](/reference/blocks/native-photos/) |
| Packages | `@composable-os/client`, `@composable-os/pack-community` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.community.whatOthersSee`](/packs/community/tools/#whatotherssee)
- [`x.community.showMe`](/packs/community/tools/#showme)

Source: [packs/community/blocks/community-native-seen](https://github.com/timoconnellaus/composable-os/tree/main/packs/community/blocks/community-native-seen).
