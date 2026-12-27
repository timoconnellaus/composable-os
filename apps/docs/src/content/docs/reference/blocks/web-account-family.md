---
title: "web-account-family"
description: "Family (stage 48; stage 163, ADRs 2230 to 2234), for the web: the children on the signed-in customer's account, each with their age, what they hold and what is next, and what waits for an answer about them: a signature, a birthday too old for a plan."
editUrl: false
---

Family (stage 48; stage 163, ADRs 2230 to 2234), for the web: the children on the signed-in customer's account, each with their age, what they hold and what is next, and what waits for an answer about them: a signature, a birthday too old for a plan. A child is added here, given a sign-in of their own, or taken off the account. A child, or someone just grown, sees the parents who act for them. Drawn from the mock-ups .kim/mockups/gym/parents/. Who is linked, who may be added, who signs and what a birthday does are the host's answers (me.family.view and its calls). What is typed about a child is in this component's memory only.

<img class="cos-screen" src="/screens/web-account-family.png" alt="web-account-family, drawn with dummy data" width="720" height="666" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add web-account-family` |
| Files | `family.tsx`, `LICENSE` |
| Depends on | [ui-birth-date](/reference/blocks/ui-birth-date/), [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-radio-group](/reference/blocks/ui-radio-group/), [ui-textarea](/reference/blocks/ui-textarea/), [web-family](/reference/blocks/web-family/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/) |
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

Source: [blocks/web-account-family](https://github.com/timoconnellaus/composable-os/tree/main/blocks/web-account-family).
