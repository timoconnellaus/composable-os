---
title: "circle.* operations"
description: "The core operations named circle.*"
sidebar:
  label: "circle"
editUrl: false
---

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

From a tool: how many replies of each kind (comments, likes) these posts of a circle have, and whether one is the caller's own. A customer is told of the posts they may read, counting only what they could read; staff of every live one. Who replied is never said. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer` |
| Also | called only from a tool's run (`toolOnly`); host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | The object whose records are the circle's posts, e.g. `community.post` |
| `ids` | array of string | yes | at least 1, at most 100 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `posts` | array of object | yes |   |   |
| `posts[].id` | string | yes |   |   |
| `posts[].replies` | map of object | yes |   |   |

## circle.standing

From a tool called by a customer: whether they take part in a circle (posts people make for each other) now. `on` is the business's switch; `refusal` is why this person reads and makes nothing (`age`, `no_plan`) or null; `pausedUntil` is when staff's pause ends. `everyone` says whether a post may be for everyone, `replies` which kinds of reply are on, `photos` whether a post may have photos, `name` how others see this person, `business` the business's name, `settings` the settings the pack asks to be told. Read-only.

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
| `replies` | map of boolean | yes |   |   |
| `photos` | boolean | yes |   |   |
| `name` | string | yes |   | First name and last initial, as others see them: "Priya N" |
| `business` | string or null | yes |   |   |
| `settings` | map of any | yes |   |   |
