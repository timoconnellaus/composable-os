---
title: "Signage: operations and tools"
sidebar:
  label: "Operations and tools"
  order: 2
editUrl: false
---

Each tool is called as `x.signage.<tool>`. Its description is the one a model reads. Input and output are the tool's schemas.

## Tools

### slides

The slides the business's screens turn through: each one's title, HTML, whether it is on, its place in the turn, its dates, how long it shows, and anything a screen would refuse in it. Staff who run the screens. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Core permission | `screens:control` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `slides` | array of object | yes |   |   |
| `slides[].id` | string | yes |   |   |
| `slides[].title` | string | yes |   |   |
| `slides[].html` | string | yes |   |   |
| `slides[].enabled` | boolean | yes |   | Shown on the screens (between its dates, when it has them) |
| `slides[].order` | number | yes |   | Where it comes in the turn: lower first |
| `slides[].startsOn` | string or null | yes |   | The first day it shows, a local date |
| `slides[].endsOn` | string or null | yes |   | The last day it shows, a local date |
| `slides[].seconds` | number or null | yes |   | How long it shows; empty: each screen's interval |
| `slides[].problems` | array of object | yes |   | What a screen would refuse in it now (never shown while there is one) |
| `slides[].problems[].rule` | string | yes |   |   |
| `slides[].problems[].message` | string | yes |   |   |

### slideCheck

Check a slide's HTML before saving it: what a screen would refuse, each with what to change (a script, an event attribute, a javascript: link, a frame or form, a picture from outside the media library, a font from outside Google Fonts, too long). Empty when it may be saved. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Core permission | `screens:control` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `html` | string | yes | max length 80000 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `problems` | array of object | yes |   |   |
| `problems[].rule` | string | yes |   |   |
| `problems[].message` | string | yes |   |   |

### slideCreate

Add a slide for the business's screens: a title for staff and its HTML (a 1920 by 1080 canvas), on or off, its place in the turn, the days it shows and how long. Refused, with each reason, when the HTML holds what a screen never shows. Staff who run the screens.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Core permission | `screens:control` |
| Kept from the audit log | `html` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `title` | string | yes | min length 1, max length 120 | What the slide is, for staff: not shown |
| `html` | string | yes | max length 40000 | The slide: HTML for a 1920 by 1080 canvas. No script, event attributes, javascript: links, frames or forms; pictures only from the media library (/api/media/&lt;id&gt;) or small inline data:image pictures; fonts only from Google Fonts. |
| `enabled` | boolean |   |   | Shown on the screens; off keeps it as a draft |
| `order` | integer |   | ≥ 0, ≤ 10000 | Lower comes first |
| `startsOn` | string or null |   |   | The first day it shows |
| `endsOn` | string or null |   |   | The last day it shows |
| `seconds` | integer or null |   |   | How long it shows, 5 to 300 seconds; left out, each screen's interval |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `title` | string | yes |   |   |
| `html` | string | yes |   |   |
| `enabled` | boolean | yes |   | Shown on the screens (between its dates, when it has them) |
| `order` | number | yes |   | Where it comes in the turn: lower first |
| `startsOn` | string or null | yes |   | The first day it shows, a local date |
| `endsOn` | string or null | yes |   | The last day it shows, a local date |
| `seconds` | number or null | yes |   | How long it shows; empty: each screen's interval |
| `problems` | array of object | yes |   | What a screen would refuse in it now (never shown while there is one) |
| `problems[].rule` | string | yes |   |   |
| `problems[].message` | string | yes |   |   |

### slideUpdate

Change a slide: its title, HTML, whether it is on, its place, its days or how long it shows. Only what is given changes. New HTML is checked as when it was added. Staff who run the screens.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Core permission | `screens:control` |
| Kept from the audit log | `html` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |
| `title` | string |   | min length 1, max length 120 | What the slide is, for staff: not shown |
| `html` | string |   | max length 40000 | The slide: HTML for a 1920 by 1080 canvas. No script, event attributes, javascript: links, frames or forms; pictures only from the media library (/api/media/&lt;id&gt;) or small inline data:image pictures; fonts only from Google Fonts. |
| `enabled` | boolean |   |   | Shown on the screens; off keeps it as a draft |
| `order` | integer |   | ≥ 0, ≤ 10000 | Lower comes first |
| `startsOn` | string or null |   |   | The first day it shows |
| `endsOn` | string or null |   |   | The last day it shows |
| `seconds` | integer or null |   |   | How long it shows, 5 to 300 seconds; left out, each screen's interval |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `title` | string | yes |   |   |
| `html` | string | yes |   |   |
| `enabled` | boolean | yes |   | Shown on the screens (between its dates, when it has them) |
| `order` | number | yes |   | Where it comes in the turn: lower first |
| `startsOn` | string or null | yes |   | The first day it shows, a local date |
| `endsOn` | string or null | yes |   | The last day it shows, a local date |
| `seconds` | number or null | yes |   | How long it shows; empty: each screen's interval |
| `problems` | array of object | yes |   | What a screen would refuse in it now (never shown while there is one) |
| `problems[].rule` | string | yes |   |   |
| `problems[].message` | string | yes |   |   |

### slideRemove

Take a slide off the screens for good: it goes to the Trash, from where it can be brought back. To stop showing it for a while, switch it off instead. Staff who run the screens.

|  |  |
| --- | --- |
| Risk | `destructive` |
| Audiences | `staff` |
| Core permission | `screens:control` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `removed` | `true` | yes |   |   |

### homeView

A screen's home: its menu of what it may show, with the time. Called by a screen showing it.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `device` |
| Permission | `signage:screen` |

#### Input

No fields.

#### Output

No fields.

### messageView

A message on a screen: a headline and a line under it, as staff wrote them. Called by a screen showing it, with them.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `device` |
| Permission | `signage:screen` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `headline` | string |   | min length 1, max length 80 | Large, a few words; left out, the screen says there is no message |
| `sub` | string |   | max length 160 | A line under it |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `headline` | string or null | yes |   |   |
| `sub` | string or null | yes |   |   |

### timerView

A timer on a screen (a countdown, a stopwatch, or work and rest rounds): set, running or paused, counted by the screen from these. Called by a screen showing it, with them.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `device` |
| Permission | `signage:screen` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `mode` | `"countdown"`, `"stopwatch"`, `"intervals"` | yes |   | Down, up, or work and rest |
| `label` | string |   | max length 40 | A name on the clock ("Tabata") |
| `countdownSeconds` | integer |   | ≥ 5, ≤ 5940 |   |
| `capSeconds` | integer |   | ≥ 0, ≤ 5940 | A stopwatch's cap; 0 none |
| `workSeconds` | integer |   | ≥ 5, ≤ 1800 |   |
| `restSeconds` | integer |   | ≥ 0, ≤ 1800 |   |
| `rounds` | integer |   | ≥ 1, ≤ 99 |   |
| `leadInSeconds` | integer |   | ≥ 0, ≤ 10 | A 3-2-1 before it starts |
| `startedAt` | string |   | pattern `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$` | When it started; left out, it is set and waiting |
| `pausedAt` | string |   | pattern `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$` | When it was paused; left out, it is running |
| `pausedMs` | integer |   | ≥ 0, ≤ 864000000 | Time paused before |
| `setup` | boolean |   |   | Showing its settings to change before it starts, not its clock |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `mode` | `"countdown"`, `"stopwatch"`, `"intervals"` | yes |   | Down, up, or work and rest |
| `label` | string |   | max length 40 | A name on the clock ("Tabata") |
| `countdownSeconds` | integer |   | ≥ 5, ≤ 5940 |   |
| `capSeconds` | integer |   | ≥ 0, ≤ 5940 | A stopwatch's cap; 0 none |
| `workSeconds` | integer |   | ≥ 5, ≤ 1800 |   |
| `restSeconds` | integer |   | ≥ 0, ≤ 1800 |   |
| `rounds` | integer |   | ≥ 1, ≤ 99 |   |
| `leadInSeconds` | integer |   | ≥ 0, ≤ 10 | A 3-2-1 before it starts |
| `startedAt` | string |   | pattern `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$` | When it started; left out, it is set and waiting |
| `pausedAt` | string |   | pattern `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$` | When it was paused; left out, it is running |
| `pausedMs` | integer |   | ≥ 0, ≤ 864000000 | Time paused before |
| `setup` | boolean |   |   | Showing its settings to change before it starts, not its clock |

### slidesView

The slides a screen turns through: those switched on, in their turn, each with its HTML and how long it shows, and its days (the screen shows a slide on its days only). A slide the check refuses is never sent. Called by a screen showing them.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `device` |
| Permission | `signage:screen` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `slides` | array of object | yes |   |   |
| `slides[].id` | string | yes |   |   |
| `slides[].title` | string | yes |   |   |
| `slides[].html` | string | yes |   |   |
| `slides[].seconds` | number or null | yes |   |   |
| `slides[].startsOn` | string or null | yes |   |   |
| `slides[].endsOn` | string or null | yes |   |   |

### idleView

A screen's quiet page: the business's name and the time, dimmed, for when it is closed. Called by a screen showing it.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `device` |
| Permission | `signage:screen` |

#### Input

No fields.

#### Output

No fields.

## Automations

None.

## Core operations it may call

The operations its code may call through `ctx.ops`, as its manifest asks for them.

None.

Host modules it asks for: `ops`.
