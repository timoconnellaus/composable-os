---
title: "native-guests"
description: "\"Bring a friend\" (stage 181), from the phone app's Account: the free guest visits left and when they start again, who is coming and what they have still to do, and the way to bring somebody."
editUrl: false
---

"Bring a friend" (stage 181), from the phone app's Account: the free guest visits left and when they start again, who is coming and what they have still to do, and the way to bring somebody. Built from the drawing (.kim/mockups/gym/guests/member-app.html, screen "friends"). Shown when the host lists the section (`me.portal`), which it does for somebody whose plan lets them. With `friends` it also holds what a member gets when a friend joins, and a visit to give away (friends-part.tsx).

<img class="cos-screen cos-screen-native" src="/screens/native-guests.png" alt="native-guests, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | the base layer |
| Add it | `cos add native-guests` |
| Files | `guests-screen.tsx`, `friends-part.tsx`, `bring-someone.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.guests`](/reference/operations/me/#meguests)
- [`me.guests.check`](/reference/operations/me/#meguestscheck)
- [`me.guests.bring`](/reference/operations/me/#meguestsbring)
- [`me.guests.cancel`](/reference/operations/me/#meguestscancel)
- [`me.guests.link`](/reference/operations/me/#meguestslink)
- [`me.friends`](/reference/operations/me/#mefriends)
- [`me.friends.link`](/reference/operations/me/#mefriendslink)
- [`me.friends.visit`](/reference/operations/me/#mefriendsvisit)
- [`me.rewards`](/reference/operations/me/#merewards)

Source: [blocks/native-guests](https://github.com/timoconnellaus/composable-os/tree/main/blocks/native-guests).
