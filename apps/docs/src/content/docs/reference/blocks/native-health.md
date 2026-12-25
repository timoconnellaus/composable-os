---
title: "native-health"
description: "Your health (stage 177, ADR 2372), in a member's phone app: what staff need before they, or their child, can train, sent from here, and once it is read, until when they are OK to train and the one line their coaches see."
editUrl: false
---

Your health (stage 177, ADR 2372), in a member's phone app: what staff need before they, or their child, can train, sent from here, and once it is read, until when they are OK to train and the one line their coaches see. Agreed drawing: .kim/mockups/gym/health-holds/index.html, #health-3 to #health-5. The answers themselves are not here (they are under Agreements, for whoever gave them), and a letter is never kept on the phone: AddPhoto sends it to the host as a private file, which only the staff who read health answers can open.

<img class="cos-screen cos-screen-native" src="/screens/native-health.png" alt="native-health, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | the base layer |
| Add it | `cos add native-health` |
| Files | `health-screen.tsx`, `letter-form.ts`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/), [native-photos](/reference/blocks/native-photos/) |
| Packages | `@composable-os/client`, `expo-file-system`, `expo-sharing` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.health`](/reference/operations/me/#mehealth)
- [`me.health.send`](/reference/operations/me/#mehealthsend)
- [`photo.checkUpload`](/reference/operations/photo/#photocheckupload)

Source: [blocks/native-health](https://github.com/timoconnellaus/composable-os/tree/main/blocks/native-health).
