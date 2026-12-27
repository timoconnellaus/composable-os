---
title: "web-account-details"
description: "Your details (stage 48), for the web: the signed-in customer's name and phone, to change, and the address they sign in with."
editUrl: false
---

Your details (stage 48), for the web: the signed-in customer's name and phone, to change, and the address they sign in with. What is saved, and what the business sees, is the host's (me.get, me.update): only what changed is sent, and the host checks it again. Their birthday, day and month only (stage 53: me.birthday.get, me.birthday.set), where the client holds them. Changing the address they sign in with is `web-account-email`'s, under the address (ADR 0712).

<img class="cos-screen" src="/screens/web-account-details.png" alt="web-account-details, drawn with dummy data" width="720" height="609" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add web-account-details` |
| Files | `details.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-input](/reference/blocks/ui-input/), [web-account-email](/reference/blocks/web-account-email/), [ui-select](/reference/blocks/ui-select/), [ui-field](/reference/blocks/ui-field/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.get`](/reference/operations/me/#meget)
- [`me.update`](/reference/operations/me/#meupdate)
- [`me.birthday.get`](/reference/operations/me/#mebirthdayget)
- [`me.birthday.set`](/reference/operations/me/#mebirthdayset)
- [`me.email.change`](/reference/operations/me/#meemailchange)
- [`me.email.confirm`](/reference/operations/me/#meemailconfirm)

Source: [blocks/web-account-details](https://github.com/timoconnellaus/composable-os/tree/main/blocks/web-account-details).
