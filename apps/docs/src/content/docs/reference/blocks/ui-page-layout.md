---
title: "ui-page-layout"
description: "The frame of every signed-in page: a fixed header region (back link, title, live count, actions, then optional tabs and toolbar rows) that never scrolls away, and a body that is the page's only scroll region."
editUrl: false
---

The frame of every signed-in page: a fixed header region (back link, title, live count, actions, then optional tabs and toolbar rows) that never scrolls away, and a body that is the page's only scroll region. The app shell is viewport-high (h-dvh) and the window itself never scrolls, so there is exactly one vertical scroller per page and no nested-scroll trap on phones. &lt;PageLayout title="People" width="wide" count={&lt;PageCount value={6000} /&gt;} actions={…}&gt; …scrolling content… &lt;/PageLayout&gt; `width` is the page's width, one of three by the page's kind (PAGE_WIDTHS): the header, the body and the save bar all read it. `scroll="none"` hands the body's height to a child that scrolls itself (DataTable, the record page's two panels). `footer` pins a bar under the body (a dirty form's save bar). The part knows no router: `back` is the caller's own link (a `PageBack`, `asChild` over the router's Link), and `bodyRef` is the scrolling body's element, for the caller's scroll memory. It moved here from the app in stage 95, so a block's page can use it.

<img class="cos-screen" src="/screens/ui-page-layout.png" alt="ui-page-layout, drawn with dummy data" width="640" height="304" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add ui-page-layout` |
| Files | `page-layout.tsx`, `LICENSE` |
| Depends on | [ui-utils](/reference/blocks/ui-utils/) |
| Packages | `lucide-react`, `radix-ui` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [blocks/ui-page-layout](https://github.com/timoconnellaus/composable-os/tree/main/blocks/ui-page-layout).
