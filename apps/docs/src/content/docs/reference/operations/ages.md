---
title: "ages.* operations"
description: "The core operations named ages.*"
sidebar:
  label: "ages"
editUrl: false
---

## ages.settings

The business's two choices about ages: the youngest who may join (null for any age), and the age under which a parent or guardian signs first (16 or 18). With what can have ages of its own. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `joinFrom` | integer or null | yes |   | The youngest who may join, in years; null for any age |
| `signingAge` | `16` or `18` | yes |   | Under this age a parent or guardian agrees first: 16 or 18 |
| `things` | array of object | yes |   | What can have ages of its own here: class types, plans. Empty: nothing can |
| `things[].object` | string | yes |   |   |
| `things[].label` | string | yes |   |   |

## ages.updateSettings

Change the youngest age people can join from (null for any age), or the age under which a parent or guardian signs first (16 or 18). It holds from the next booking, purchase or signature. Admins, and only a person: never the assistant, an MCP client or code.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `joinFrom` | integer or null |   |   | The youngest who may join, in years; null for any age |
| `signingAge` | `16` or `18` |   |   | Under this age a parent or guardian agrees first: 16 or 18 |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `joinFrom` | integer or null | yes |   | The youngest who may join, in years; null for any age |
| `signingAge` | `16` or `18` | yes |   | Under this age a parent or guardian agrees first: 16 or 18 |
