---
title: "circle.* operations"
description: "The core operations named circle.*"
sidebar:
  label: "circle"
editUrl: false
---

## circle.chats

From a tool called by a customer: the chats they are in, each with how many people its group has (null: everyone's), whether anyone is in it for a child, how many of others' messages are new since the moment given for it, and the id of the newest message they read. Empty for someone in none. Never who is in one. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | called only from a tool's run (`toolOnly`); host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | The object whose records are said in the circle's chats, e.g. `community.message` |
| `since` | array of object |   | at most 100, default `[]` | When they last read each chat |
| `since[].group` | string | yes | min length 1, max length 64 |   |
| `since[].at` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z))$` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `chats` | array of object | yes |   |   |
| `chats[].group` | string | yes |   |   |
| `chats[].people` | integer or null | yes |   |   |
| `chats[].children` | boolean | yes |   |   |
| `chats[].unread` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `chats[].last` | string or null | yes |   |   |

## circle.going

From a tool called by a customer: who is going to one record with places (a class), of those who chose to be shown on class lists: how many, and up to 5 by picture and short name. Only for someone who holds a place on it or holds a plan or pass; null for anyone else, or when the business has it off. Never a child, and never how many are going in all. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | called only from a tool's run (`toolOnly`); host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | The object with places, e.g. `bookings.class` |
| `id` | string | yes | min length 1, max length 64 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `going` | object or null | yes |   |   |
| `going.count` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `going.people` | array of object | yes |   |   |
| `going.people[].name` | string | yes |   |   |
| `going.people[].picture` | string or null | yes |   |   |

## circle.pictures

From a tool called by a customer: the picture of whoever wrote each of these posts or comments of a circle, for those the caller reads whose writer has a picture. Never whose it is, and never a child's. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | called only from a tool's run (`toolOnly`); host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | The circle's posts, or its comments |
| `ids` | array of string | yes | at least 1, at most 100 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `pictures` | array of object | yes |   |   |
| `pictures[].id` | string | yes |   |   |
| `pictures[].picture` | string | yes |   | Their picture (mfl_…): photo.open gives its address to whoever they are shown to |

## circle.replies

From a tool: how many replies of each kind (comments, likes) these posts of a circle, or messages in its chats, have, and whether one is the caller's own. A customer is told of the posts they may read, counting only what they could read; staff of every live one. Who replied is never said. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Also | called only from a tool's run (`toolOnly`); host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | The posts' object, or the messages', e.g. `community.post` |
| `ids` | array of string | yes | at least 1, at most 100 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `posts` | array of object | yes |   |   |
| `posts[].id` | string | yes |   |   |
| `posts[].replies` | map of object | yes |   |   |

## circle.standing

From a tool called by a customer: whether they take part in a circle (posts people make for each other) now. `on` is the business's switch; `refusal` is why this person reads and makes nothing (`age`, `no_plan`) or null; `pausedUntil` is when staff's pause ends. `everyone` says whether a post may be for everyone, `chats` whether they may be in a chat (chats are on, and they take part or a child of theirs does), `replies` which kinds of reply are on, `photos` whether a post may have photos, `name` how others see this person, `business` the business's name, `settings` the settings the pack asks to be told. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | called only from a tool's run (`toolOnly`); host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | The object whose records are the circle's posts, e.g. `community.post` |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `on` | boolean | yes |   |   |
| `refusal` | `"age"`, `"no_plan"` or null | yes |   |   |
| `pausedUntil` | string or null | yes |   |   |
| `everyone` | boolean | yes |   |   |
| `chats` | boolean | yes |   |   |
| `replies` | map of boolean | yes |   |   |
| `photos` | boolean | yes |   |   |
| `name` | string | yes |   | First name and last initial, as others see them: "Priya N" |
| `business` | string or null | yes |   |   |
| `settings` | map of any | yes |   |   |

## circle.tell

From a pack's own code: alerts on the app that something new was said in a chat. The host picks who, asking for each person what their own app would ask: whoever may read this message now, never the person who wrote it, anyone they blocked or were blocked by, or the people named in `except`. It says the chat's name and who wrote, never what. Quiet hours hold it. Telling twice sends once.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |
| Also | called only from a tool's run (`toolOnly`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | The object whose records are said in the circle's chats, e.g. `community.message` |
| `id` | string | yes | min length 1, max length 64 |   |
| `except` | array of string |   | at most 5000, default `[]` | People who asked for no alert from this chat, or only for replies to them |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `told` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |

## circle.whoJoins

From a pack's own code: who to put in a group for each of these people. Themselves or, for a child, their live parents and guardians and never the child. Someone who is gone, or a child with no parent on record, gives nobody. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |
| Also | called only from a tool's run (`toolOnly`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `people` | array of string | yes | at least 1, at most 50 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `people` | array of object | yes |   |   |
| `people[].person` | string | yes |   |   |
| `people[].child` | boolean | yes |   |   |
| `people[].join` | array of string | yes |   |   |
