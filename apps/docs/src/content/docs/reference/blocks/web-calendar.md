---
title: "web-calendar"
description: "The customer's calendar (stage 142, ADR 2020), for the web: everything booked for them and the children they act for, whichever pack it is: a month to press a day of, and the list under it by day."
editUrl: false
---

The customer's calendar (stage 142, ADR 2020), for the web: everything booked for them and the children they act for, whichever pack it is: a month to press a day of, and the list under it by day. The same list and month as the phone's Calendar tab (native-calendar), from the same shared logic. Each entry downloads as a file a calendar app opens, and leads to the section of the page where its pack changes it. It names no pack, and whose entries these are is the host's (me.calendar).

<img class="cos-screen" src="/screens/web-calendar.png" alt="web-calendar, drawn with dummy data" width="1024" height="1176" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add web-calendar` |
| Files | `calendar.tsx`, `calendar-view.tsx`, `calendar-link.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-field](/reference/blocks/ui-field/), [ui-toggle](/reference/blocks/ui-toggle/), [ui-utils](/reference/blocks/ui-utils/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/) |
| Packages | `@composable-os/client`, `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.calendar`](/reference/operations/me/#mecalendar)
- [`me.calendarFeed.status`](/reference/operations/me/#mecalendarfeedstatus)
- [`me.calendarFeed.rotate`](/reference/operations/me/#mecalendarfeedrotate)
- [`me.calendarFeed.revoke`](/reference/operations/me/#mecalendarfeedrevoke)

Source: [blocks/web-calendar](https://github.com/timoconnellaus/composable-os/tree/main/blocks/web-calendar).
