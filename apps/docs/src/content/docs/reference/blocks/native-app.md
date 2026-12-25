---
title: "native-app"
description: "The phone app's shell, shared by every product (the crew app's plan of 2026-12-23): sign in by emailed code, then the product's tabs along the bottom, each drawing its own screen."
editUrl: false
---

The phone app's shell, shared by every product (the crew app's plan of 2026-12-23): sign in by emailed code, then the product's tabs along the bottom, each drawing its own screen. A product gives its tabs; the shell holds no screen of a product and calls no operation. The app passes in its session (the template's `hostSession` or `staffSession`). Signing out is the session's; the shell then forgets which tab was open and shows sign-in again, and the app clears what it kept in memory (`onSignedOut`). A session the host ended (a removed account) is noticed when the app comes back to the front or a tab is opened. The phone's own bars: the app gives the heights the phone keeps at the top and the foot (`top` and `inset`, from its safe-area insets; the template's App.tsx reads them), and the shell keeps every screen, sign-in included, clear of both. It also sets the status bar's clock and battery to the colour that reads on the theme's background. A tab may hold parts from several packs (ADR 2010): `parts` are cards and sections its own screen draws where it puts `TabParts`, and a part opens its own screen over the tab with `show`. What goes across from a tab's title (a gym's "Get in", the chat icon) is the app's `headerRight`.

<img class="cos-screen cos-screen-native" src="/screens/native-app.png" alt="native-app, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | the base layer |
| Add it | `cos add native-app` |
| Files | `app-shell.tsx`, `staff-account.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/), [native-sign-in](/reference/blocks/native-sign-in/) |
| Packages | none |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [blocks/native-app](https://github.com/timoconnellaus/composable-os/tree/main/blocks/native-app).
