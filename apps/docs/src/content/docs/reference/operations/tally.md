---
title: "tally.* operations"
description: "The core operations named tally.*"
sidebar:
  label: "tally"
editUrl: false
---

## tally.board

From a tool called by a customer: the board of one challenge they are in: whoever is in it and said yes to boards, by picture and short name, with their place and number, or only their band where the business chose bands. Never a child, never anyone they blocked or who blocked them; up to 100, and the caller's own row. Null when they are not in it, are a child, or it has no board. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | called only from a tool's run (`toolOnly`); host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | Your extension's object whose records put people in it, e.g. `community.entry` |
| `of` | string | yes | min length 1, max length 64 | What they are in: a challenge's record id |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `board` | object or null | yes |   |   |
| `board.rows` | array of object | yes |   |   |
| `board.rows[].name` | string | yes |   |   |
| `board.rows[].picture` | string or null | yes |   | Their picture (mfl_…): photo.open gives its address |
| `board.rows[].you` | boolean | yes |   |   |
| `board.rows[].place` | integer or null | yes |   | Equal ones share a place |
| `board.rows[].value` | number or null | yes |   |   |
| `board.rows[].band` | number or null | yes |   | In bands: at least this many |
| `board.count` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many are on it |
| `board.you` | boolean | yes |   | The caller said they may be shown on it |

## tally.list

From a tool called by staff: how everybody in one challenge is doing, worked out now, with the last time something counted and, for whoever said yes to shout-outs, the name to use; and `ways`, what this business can count. What someone did in private is in their number and is not told of. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |
| Also | called only from a tool's run (`toolOnly`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | Your extension's object whose records put people in it, e.g. `community.entry` |
| `of` | string or null | yes |   | Null: only what this business can count |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `people` | array of object | yes |   |   |
| `people[].person` | string | yes |   |   |
| `people[].value` | number | yes |   | How many that count, or the total, or the best result |
| `people[].last` | string or null | yes |   | The moment, or the day (YYYY-MM-DD) |
| `people[].shoutOut` | string or null | yes |   | The name to say in a shout-out; null: never name them, they did not say yes |
| `ways` | array of string | yes |   |   |
| `ends` | string or null | yes |   |   |

## tally.mine

From a tool called by a customer: how they are doing in each of these challenges they may read, worked out now, with the last ones that counted. Also for one they are not in yet: what they did in its days counts when they join. `people` is how many are in it. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | called only from a tool's run (`toolOnly`); host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `object` | string | yes | min length 1, max length 81 | Your extension's object whose records put people in it, e.g. `community.entry` |
| `of` | array of string | yes | at least 1, at most 20 |   |
| `last` | integer |   | ≥ 0, ≤ 10, default `0` | How many of the last ones |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `tallies` | array of object | yes |   |   |
| `tallies[].id` | string | yes | min length 1, max length 64 | What they are in: a challenge's record id |
| `tallies[].in` | boolean | yes |   | They are in it |
| `tallies[].member` | boolean | yes |   | They hold a plan or pass that is running |
| `tallies[].people` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many people are in it |
| `tallies[].value` | number | yes |   | How many that count, or the total, or the best result |
| `tallies[].has` | boolean | yes |   | Something of theirs counted |
| `tallies[].ends` | string or null | yes |   | The first moment that no longer counts |
| `tallies[].last` | array of object | yes |   |   |
| `tallies[].last[].title` | string or null | yes |   | What it was: the class type's name |
| `tallies[].last[].at` | string | yes |   | The moment, or the day (YYYY-MM-DD) |
| `tallies[].last[].amount` | number | yes |   |   |
| `tallies[].last[].added` | boolean | yes |   | A number somebody put in, not something they did |
