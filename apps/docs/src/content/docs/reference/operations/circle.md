---
title: "circle.* operations"
description: "The core operations named circle.*"
sidebar:
  label: "circle"
editUrl: false
---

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

From a tool called by a customer: whether they take part in a circle (posts people make for each other) now. `on` is the business's switch; `refusal` is why this person reads and makes nothing (`age`, `no_plan`) or null; `pausedUntil` is when staff's pause ends. `everyone` says whether a post may be for everyone, `replies` which kinds of reply are on, `settings` the settings the pack asks to be told. Read-only.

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
| `settings` | map of any | yes |   |   |
