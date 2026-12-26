---
title: "native-account-family"
description: "Family (stage 48; stage 163, ADRs 2230 to 2234), for the mobile app: the children on the signed-in member's account, and the parents who act for them."
editUrl: false
---

Family (stage 48; stage 163, ADRs 2230 to 2234), for the mobile app: the children on the signed-in member's account, and the parents who act for them. Drawn from the mock-ups .kim/mockups/gym/parents/ (Account, a child, Add a child). FamilyRows the children on the account's first page: age, what they hold, what is next FamilyScreen one child, Add a child, signing, a birthday too old for a plan, their own sign-in and taking them off the account; and, for a child, their parents here Who is linked, who may be added, who signs and what a birthday does are the host's answers (me.family.view and its calls). Pausing, cancelling and the card are on the website, which `onManage` opens. What is typed about a child is in this component's memory only.

<img class="cos-screen cos-screen-native" src="/screens/native-account-family.png" alt="native-account-family, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | the base layer |
| Add it | `cos add native-account-family` |
| Files | `family.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/), [native-family](/reference/blocks/native-family/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.family`](/reference/operations/me/#mefamily)
- [`me.family.view`](/reference/operations/me/#mefamilyview)
- [`me.family.add`](/reference/operations/me/#mefamilyadd)
- [`me.family.remove`](/reference/operations/me/#mefamilyremove)
- [`me.family.signIn`](/reference/operations/me/#mefamilysignin)
- [`me.family.statement`](/reference/operations/me/#mefamilystatement)
- [`me.family.sign`](/reference/operations/me/#mefamilysign)
- [`me.family.askToSign`](/reference/operations/me/#mefamilyasktosign)
- [`me.family.keepParent`](/reference/operations/me/#mefamilykeepparent)
- [`me.family.tooOldOptions`](/reference/operations/me/#mefamilytoooldoptions)
- [`me.family.tooOldAnswer`](/reference/operations/me/#mefamilytoooldanswer)

Source: [blocks/native-account-family](https://github.com/timoconnellaus/composable-os/tree/main/blocks/native-account-family).
