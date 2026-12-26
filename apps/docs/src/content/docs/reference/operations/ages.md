---
title: "ages.* operations"
description: "The core operations named ages.*"
sidebar:
  label: "ages"
editUrl: false
---

## ages.adults

What some records with ages (class types, rooms) ask of an adult with a child: under what age one must be with them (null for no age), how many children one adult can bring, whether the adult needs a place of their own, and the business's own words ticked before booking. With personId and day, for a customer about themselves or someone they act for, or a person on the staff: whether that person needs one that day (null with no date of birth), and the adults linked to them who can be named. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Also | host-internal (`hostInternal`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | The object, e.g. x.bookings.classtype |
| `ids` | array of string | yes | at least 1, at most 200 |   |
| `personId` | string |   | min length 1, max length 64 | Who it is for |
| `day` | string (date) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))$` | The day it is on, YYYY-MM-DD, as its own clock has it |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].under` | integer or null | yes |   |   |
| `items[].most` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `items[].place` | boolean | yes |   |   |
| `items[].tick` | string or null | yes |   |   |
| `items[].needed` | boolean or null | yes |   | They need one that day; null when not known |
| `adults` | array of object | yes |   |   |
| `adults[].personId` | string | yes |   |   |
| `adults[].name` | string | yes |   |   |
| `adults[].self` | boolean | yes |   |   |

## ages.settings

The business's choices about ages and families: the youngest who may join (null for any age), the age under which a parent or guardian signs first (16 or 18), whether parents may add children, whether a parent signs before a child joins, what happens when someone is too old for their plan and how many weeks before they are told, the youngest with a sign-in of their own, and under what age an adult must be with a child (null for no age), how many children one adult can bring and whether the adult needs a place. With what can have ages of its own. Read-only.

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
| `adultUnder` | integer or null | yes |   | Under this age an adult must be with them, in years; null for no age |
| `adultMost` | integer | yes | ≥ 1, ≤ 20 | How many children one adult can bring |
| `adultPlace` | `"stays"`, `"place"` | yes |   | stays: the adult takes no place; place: they need one of their own |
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
| `adultUnder` | integer or null |   |   | Under this age an adult must be with them, in years; null for no age |
| `adultMost` | integer |   | ≥ 1, ≤ 20 | How many children one adult can bring |
| `adultPlace` | `"stays"`, `"place"` |   |   | stays: the adult takes no place; place: they need one of their own |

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
| `adultUnder` | integer or null | yes |   | Under this age an adult must be with them, in years; null for no age |
| `adultMost` | integer | yes | ≥ 1, ≤ 20 | How many children one adult can bring |
| `adultPlace` | `"stays"`, `"place"` | yes |   | stays: the adult takes no place; place: they need one of their own |
