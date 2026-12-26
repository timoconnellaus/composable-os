---
title: "ages.* operations"
description: "The core operations named ages.*"
sidebar:
  label: "ages"
editUrl: false
---

## ages.settings

The business's choices about ages and families: the youngest who may join (null for any age), the age under which a parent or guardian signs first (16 or 18), whether parents may add children, whether a parent signs before a child joins, what happens when someone is too old for their plan and how many weeks before they are told, and the youngest with a sign-in of their own. With what can have ages of its own. Read-only.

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
| `parentsAdd` | boolean | yes |   | A parent may add a child from their own account |
| `parentSigns` | boolean | yes |   | A parent or guardian signs that a child may join before they buy or book |
| `tooOld` | `"move"`, `"end"`, `"ask"` | yes |   | When someone is too old for their plan: move them to the plan that plan names, end it, or ask the family |
| `tellWeeks` | integer | yes | ≥ 1, ≤ 12 | How many weeks before that birthday the family is told |
| `signInFrom` | integer | yes | ≥ 0, ≤ 18 | The youngest who may have a sign-in of their own, in years |
| `things` | array of object | yes |   | What can have ages of its own here: class types, plans. Empty: nothing can |
| `things[].object` | string | yes |   |   |
| `things[].label` | string | yes |   |   |

## ages.updateSettings

Change the business's choices about ages and families (ages.settings), those named only. They hold from the next booking, purchase, signature or sign-in. Admins, and only a person: never the assistant, an MCP client or code.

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
| `parentsAdd` | boolean |   |   | A parent may add a child from their own account |
| `parentSigns` | boolean |   |   | A parent or guardian signs that a child may join before they buy or book |
| `tooOld` | `"move"`, `"end"`, `"ask"` |   |   | When someone is too old for their plan: move them to the plan that plan names, end it, or ask the family |
| `tellWeeks` | integer |   | ≥ 1, ≤ 12 | How many weeks before that birthday the family is told |
| `signInFrom` | integer |   | ≥ 0, ≤ 18 | The youngest who may have a sign-in of their own, in years |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `joinFrom` | integer or null | yes |   | The youngest who may join, in years; null for any age |
| `signingAge` | `16` or `18` | yes |   | Under this age a parent or guardian agrees first: 16 or 18 |
| `parentsAdd` | boolean | yes |   | A parent may add a child from their own account |
| `parentSigns` | boolean | yes |   | A parent or guardian signs that a child may join before they buy or book |
| `tooOld` | `"move"`, `"end"`, `"ask"` | yes |   | When someone is too old for their plan: move them to the plan that plan names, end it, or ask the family |
| `tellWeeks` | integer | yes | ≥ 1, ≤ 12 | How many weeks before that birthday the family is told |
| `signInFrom` | integer | yes | ≥ 0, ≤ 18 | The youngest who may have a sign-in of their own, in years |
