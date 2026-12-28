---
title: "needs.* operations"
description: "The core operations named needs.*"
sidebar:
  label: "needs"
editUrl: false
---

## needs.check

What some class types, one to ones, plans or passes need first, in words (null: nothing), and for each person asked about whether they have it today: met is false with why and where they get it, or null when it depends on an age and they have no date of birth. A customer asks about themselves or someone they act for; a visitor names nobody. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Also | host-internal (`hostInternal`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | The object, e.g. bookings.classtype |
| `ids` | array of string | yes | at least 1, at most 100 |   |
| `personIds` | array of string |   | at most 200, default `[]` | Who (per_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].words` | string or null | yes |   | "Needs Reformer Intro"; null: nothing is needed |
| `items[].needs` | array of object | yes |   | The levels and skills themselves, for finding what a level opens |
| `items[].needs[].of` | string | yes |   |   |
| `items[].needs[].id` | string | yes |   |   |
| `items[].needs[].upTo` | string or null | yes |   |   |
| `items[].people` | array of object | yes |   |   |
| `items[].people[].personId` | string | yes |   |   |
| `items[].people[].met` | boolean or null | yes |   |   |
| `items[].people[].message` | string or null | yes |   | Why not, when they do not have it |
| `items[].people[].from` | array of object | yes |   | Where they get it. Empty: they ask |
| `items[].people[].from[].object` | string | yes |   |   |
| `items[].people[].from[].id` | string | yes |   |   |
| `items[].people[].from[].title` | string | yes |   |   |

## needs.choices

Everything a class type, a one to one, a plan or a pass can need first: levels and skills, by the list each is in. Empty when nothing here can be needed. Read-only.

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
| `lists` | array of object | yes |   |   |
| `lists[].of` | string | yes |   | The object, for a need's `of`: levels.level, levels.skill |
| `lists[].label` | string | yes |   | What one is: "Level", "Skill" |
| `lists[].id` | string or null | yes |   |   |
| `lists[].title` | string or null | yes |   | The list's name: Belts |
| `lists[].ordered` | boolean | yes |   | One counts as every one below it, and `upTo` may be given |
| `lists[].items` | array of object | yes |   | Lowest first |
| `lists[].items[].id` | string | yes |   |   |
| `lists[].items[].title` | string | yes |   |   |
