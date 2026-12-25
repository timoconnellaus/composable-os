---
title: "web-who-can"
description: "What opens a price that is not for everyone (stage 170, ADRs 2300 and 2301), asked for in place by a web block that sells something: which card they have, which staff then check, or their postcode."
editUrl: false
---

What opens a price that is not for everyone (stage 170, ADRs 2300 and 2301), asked for in place by a web block that sells something: which card they have, which staff then check, or their postcode. The price is theirs once staff say yes, so a card asked for is never bought here and now; a postcode is, and the caller tries again. Who it is for, and what counts, is the host's.

<img class="cos-screen" src="/screens/web-who-can.png" alt="web-who-can, drawn with dummy data" width="480" height="224" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add web-who-can` |
| Files | `who-can-step.tsx`, `promo-code.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-input](/reference/blocks/ui-input/), [ui-radio-group](/reference/blocks/ui-radio-group/) |
| Packages | `@composable-os/client`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.proof.send`](/reference/operations/me/#meproofsend)
- [`me.postcode.set`](/reference/operations/me/#mepostcodeset)

Source: [blocks/web-who-can](https://github.com/timoconnellaus/composable-os/tree/main/blocks/web-who-can).
