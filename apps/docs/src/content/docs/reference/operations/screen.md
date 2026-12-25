---
title: "screen.* operations"
description: "The core operations named screen.*"
sidebar:
  label: "screen"
editUrl: false
---

## screen.configure

Set a screen's settings (the TV on the wall): its home view (where its remote's Back goes, and what it shows each morning) with that view's arguments, the hours it shows its quiet page (local times in the business's time zone; until may be past midnight), and how many seconds each slide shows. Replaces all three: leave homeView or idle out for none. Staff with screens:control.

|  |  |
| --- | --- |
| Permission | `screens:control` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `deviceId` | string | yes | min length 1, max length 64 | The screen (dev_…) |
| `homeView` | string |   | min length 3, max length 81 | The home view; left out, the screen's menu |
| `homeArgs` | map of any |   |   | The home view's arguments (its read tool's input) |
| `idle` | object |   |   | When it shows its quiet page; left out, never |
| `idle.from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A local time in the business's time zone, HH:MM |
| `idle.until` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | A local time in the business's time zone, HH:MM |
| `intervalSeconds` | integer |   | ≥ 5, ≤ 300 | Seconds each slide shows (5 to 300; 15 left out) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `deviceId` | string | yes |   |   |
| `settings` | object | yes |   |   |
| `settings.home` | object or null | yes |   | The view it goes back to (the remote's Back, and each morning); none: its menu |
| `settings.home.view` | string | yes |   |   |
| `settings.home.label` | string | yes |   |   |
| `settings.home.args` | map of any | yes |   |   |
| `settings.idle` | object or null | yes |   | Local times (the business's zone) it shows its quiet page between; none: never |
| `settings.idle.from` | string | yes |   |   |
| `settings.idle.until` | string | yes |   |   |
| `settings.intervalSeconds` | number | yes |   | How long each slide (or person, in a carousel) shows |

## screen.current

Called by a screen (the TV) on the desk origin: what it shows now, the view's block and read tool and the exact arguments to read it with, and the views it may choose itself from its remote. Live: the screen hears at once when staff or its remote change it. Only the screen itself.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `device` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `name` | string | yes |   | The name an admin gave the screen |
| `showing` | object or null | yes |   |   |
| `showing.view` | string | yes |   |   |
| `showing.label` | string | yes |   |   |
| `showing.args` | map of any | yes |   |   |
| `showing.setAt` | string | yes |   |   |
| `showing.setBy` | object | yes |   |   |
| `showing.setBy.kind` | `"staff"`, `"screen"` | yes |   |   |
| `showing.setBy.name` | string | yes |   |   |
| `showing.block` | string | yes |   | The web block that draws the view |
| `showing.export` | string | yes |   | The component the block exports |
| `showing.read` | string | yes |   | The read tool to call, with exactly args |
| `over` | object or null | yes |   | A view running over what it shows (a timer), read as showing is |
| `over.view` | string | yes |   |   |
| `over.label` | string | yes |   |   |
| `over.args` | map of any | yes |   |   |
| `over.setAt` | string | yes |   |   |
| `over.setBy` | object | yes |   |   |
| `over.setBy.kind` | `"staff"`, `"screen"` | yes |   |   |
| `over.setBy.name` | string | yes |   |   |
| `over.block` | string | yes |   |   |
| `over.export` | string | yes |   |   |
| `over.read` | string | yes |   |   |
| `version` | string | yes |   | Changes whenever what it shows changes: screen.select's basis, on a replay |
| `selectable` | array of object | yes |   | Views the screen may choose itself (screen.select) |
| `selectable[].key` | string | yes |   |   |
| `selectable[].label` | string | yes |   |   |
| `selectable[].description` | string or null | yes |   |   |
| `selectable[].selfSelect` | boolean | yes |   | The screen may choose it itself, from its remote |
| `selectable[].over` | boolean | yes |   | It may run over the view a screen shows (a timer) |
| `settings` | object | yes |   |   |
| `settings.home` | object or null | yes |   | The view it goes back to (the remote's Back, and each morning); none: its menu |
| `settings.home.view` | string | yes |   |   |
| `settings.home.label` | string | yes |   |   |
| `settings.home.args` | map of any | yes |   |   |
| `settings.idle` | object or null | yes |   | Local times (the business's zone) it shows its quiet page between; none: never |
| `settings.idle.from` | string | yes |   |   |
| `settings.idle.until` | string | yes |   |   |
| `settings.intervalSeconds` | number | yes |   | How long each slide (or person, in a carousel) shows |
| `business` | string or null | yes |   | The business's name, for the screen's quiet page |
| `logo` | string or null | yes |   | The business's logo (a data: picture), for the screen's home, message and quiet page |
| `zone` | string | yes |   | The business's time zone: the screen's clock and its idle hours |
| `now` | string | yes |   | The host's time, so the screen's clock and timer agree with it |

## screen.list

The business's screens (TVs paired by a code): each one's name, when it was last seen, and what it shows now (the view, its arguments, who put it there and when); and every view the installed packs declare for screens, saying which a screen may choose itself from its remote. Read-only.

|  |  |
| --- | --- |
| Permission | `screens:control` |
| Risk | `read` |
| Audiences | `staff` |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `screens` | array of object | yes |   |   |
| `screens[].id` | string | yes |   |   |
| `screens[].name` | string | yes |   |   |
| `screens[].paired` | boolean | yes |   | The TV has finished pairing |
| `screens[].lastSeenAt` | string or null | yes |   |   |
| `screens[].state` | `"active"`, `"lapsed"` | yes |   |   |
| `screens[].showing` | object or null | yes |   |   |
| `screens[].showing.view` | string | yes |   |   |
| `screens[].showing.label` | string | yes |   |   |
| `screens[].showing.args` | map of any | yes |   |   |
| `screens[].showing.setAt` | string | yes |   |   |
| `screens[].showing.setBy` | object | yes |   |   |
| `screens[].showing.setBy.kind` | `"staff"`, `"screen"` | yes |   |   |
| `screens[].showing.setBy.name` | string | yes |   |   |
| `screens[].over` | object or null | yes |   | A view running over what it shows (a timer) |
| `screens[].over.view` | string | yes |   |   |
| `screens[].over.label` | string | yes |   |   |
| `screens[].over.args` | map of any | yes |   |   |
| `screens[].over.setAt` | string | yes |   |   |
| `screens[].over.setBy` | object | yes |   |   |
| `screens[].over.setBy.kind` | `"staff"`, `"screen"` | yes |   |   |
| `screens[].over.setBy.name` | string | yes |   |   |
| `screens[].settings` | object | yes |   |   |
| `screens[].settings.home` | object or null | yes |   | The view it goes back to (the remote's Back, and each morning); none: its menu |
| `screens[].settings.home.view` | string | yes |   |   |
| `screens[].settings.home.label` | string | yes |   |   |
| `screens[].settings.home.args` | map of any | yes |   |   |
| `screens[].settings.idle` | object or null | yes |   | Local times (the business's zone) it shows its quiet page between; none: never |
| `screens[].settings.idle.from` | string | yes |   |   |
| `screens[].settings.idle.until` | string | yes |   |   |
| `screens[].settings.intervalSeconds` | number | yes |   | How long each slide (or person, in a carousel) shows |
| `views` | array of object | yes |   |   |
| `views[].key` | string | yes |   |   |
| `views[].label` | string | yes |   |   |
| `views[].description` | string or null | yes |   |   |
| `views[].selfSelect` | boolean | yes |   | The screen may choose it itself, from its remote |
| `views[].over` | boolean | yes |   | It may run over the view a screen shows (a timer) |
| `now` | string | yes |   | The host's time: a timer started or paused from here is timed by it, as a screen's is |

## screen.pair

Pair a TV as one of the business's screens: type the 6-character code it shows at the desk's /screen, with a name for it. The TV becomes the screen at its next check. Five wrong codes in ten minutes lock you out for ten minutes. Every admin is told. An admin who is a person only.

|  |  |
| --- | --- |
| Permission | `users:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `code` | string | yes | min length 1, max length 20 | The code the TV shows |
| `name` | string | yes | min length 1, max length 80 | What the screen is called ("Front desk TV") |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `name` | string | yes |   |   |

## screen.pairPoll

On the desk origin's /screen: the TV asks whether an admin has typed its code. Once one has, this browser becomes that screen: the host sets its device credential in a cookie, as /enrol does. Answers none (no pairing asked for), waiting, expired or paired.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `public` |
| Also | host-internal (`hostInternal`); only on the business's enrolled device (`deskOnly`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `state` | `"none"`, `"waiting"`, `"expired"`, `"paired"` | yes |   |   |
| `name` | string or null | yes |   | Once paired: the name the admin gave the screen |
| `expiresAt` | string or null | yes |   |   |

## screen.pairStart

On the desk origin's /screen: a TV with no credential asks to be paired as a screen. Answers a 6-character code to show, good for 10 minutes; the TV keeps the pairing's secret in a cookie its page never reads. An admin types the code in Settings. Limited per network address.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `public` |
| Also | host-internal (`hostInternal`); only on the business's enrolled device (`deskOnly`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `code` | string | yes |   | The code to show on the TV |
| `expiresAt` | string | yes |   |   |

## screen.picture

Called by a screen (the TV) on the desk origin: one picture of the media library, as base64 with its type, for a slide it draws. A slide's frame is sandboxed and loads nothing from the host itself, so the screen's page fetches each picture a slide names (/api/media/&lt;id&gt;) and hands the frame its own copy (issue #851). A live picture only: never a file, a video or a deleted one. Only a paired screen.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `device` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | pattern `^med_[A-Za-z0-9]{1,60}$` | The picture's media id |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `type` | string | yes |   | The picture's type, e.g. image/webp |
| `data` | string | yes |   | The picture's bytes, base64 |

## screen.select

Called by a screen (the TV) from its remote: show a view that declares selfSelect (one about no one person: the timer, the slides, a class's program), with its arguments, on this screen only; and run one that declares over (a timer) over it, or stop it (over: null). Given basis (the version it chose on), refused when the screen has changed since, so a TV back online never undoes what staff did while it was away. A view about one person is staff's to put on a screen (screen.show). Only the screen itself.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `device` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `view` | string |   | min length 3, max length 81 | The view, &lt;pack&gt;.&lt;view&gt;, as an installed pack declares it (screen.list lists them) |
| `args` | map of any |   |   | The view's arguments: its read tool's input (none for a view that takes none) |
| `over` | object or null |   |   | A view to run over what it shows (one that declares over, a timer); null: none |
| `over.view` | string | yes | min length 3, max length 81 | The view, &lt;pack&gt;.&lt;view&gt;, as an installed pack declares it (screen.list lists them) |
| `over.args` | map of any |   |   | The view's arguments: its read tool's input (none for a view that takes none) |
| `basis` | string |   | max length 80 | screen.current's version the choice was made on; refused if it has changed |
| `deviceId` | string |   | min length 1, max length 64 | This screen; any other is refused |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `showing` | object or null | yes |   |   |
| `showing.view` | string | yes |   |   |
| `showing.label` | string | yes |   |   |
| `showing.args` | map of any | yes |   |   |
| `showing.setAt` | string | yes |   |   |
| `showing.setBy` | object | yes |   |   |
| `showing.setBy.kind` | `"staff"`, `"screen"` | yes |   |   |
| `showing.setBy.name` | string | yes |   |   |
| `over` | object or null | yes |   |   |
| `over.view` | string | yes |   |   |
| `over.label` | string | yes |   |   |
| `over.args` | map of any | yes |   |   |
| `over.setAt` | string | yes |   |   |
| `over.setBy` | object | yes |   |   |
| `over.setBy.kind` | `"staff"`, `"screen"` | yes |   |   |
| `over.setBy.name` | string | yes |   |   |
| `version` | string | yes |   |   |

## screen.show

Put a view on a screen (the TV on the wall): one of the views the installed packs declare (screen.list lists them), with its arguments (which class, which day); and run a view that declares over (a timer) over it, or stop the one running (over: null). The screen follows within a second or two. Staff with screens:control.

|  |  |
| --- | --- |
| Permission | `screens:control` |
| Risk | `write` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `deviceId` | string | yes | min length 1, max length 64 | The screen (dev_…) |
| `view` | string |   | min length 3, max length 81 | The view, &lt;pack&gt;.&lt;view&gt;, as an installed pack declares it (screen.list lists them) |
| `args` | map of any |   |   | The view's arguments: its read tool's input (none for a view that takes none) |
| `over` | object or null |   |   | A view to run over what it shows (one that declares over, a timer); null: none |
| `over.view` | string | yes | min length 3, max length 81 | The view, &lt;pack&gt;.&lt;view&gt;, as an installed pack declares it (screen.list lists them) |
| `over.args` | map of any |   |   | The view's arguments: its read tool's input (none for a view that takes none) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `deviceId` | string | yes |   |   |
| `showing` | object or null | yes |   |   |
| `showing.view` | string | yes |   |   |
| `showing.label` | string | yes |   |   |
| `showing.args` | map of any | yes |   |   |
| `showing.setAt` | string | yes |   |   |
| `showing.setBy` | object | yes |   |   |
| `showing.setBy.kind` | `"staff"`, `"screen"` | yes |   |   |
| `showing.setBy.name` | string | yes |   |   |
| `over` | object or null | yes |   |   |
| `over.view` | string | yes |   |   |
| `over.label` | string | yes |   |   |
| `over.args` | map of any | yes |   |   |
| `over.setAt` | string | yes |   |   |
| `over.setBy` | object | yes |   |   |
| `over.setBy.kind` | `"staff"`, `"screen"` | yes |   |   |
| `over.setBy.name` | string | yes |   |   |
