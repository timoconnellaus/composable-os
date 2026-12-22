---
title: "text.* operations"
description: "The core operations named text.*"
sidebar:
  label: "text"
editUrl: false
---

## text.assign

Gives the replies from one unmatched number to a person: the reply named and every other unmatched reply from the same number move to that person's texts. Admins only, people only. Returns how many moved.

|  |  |
| --- | --- |
| Permission | `texts:read` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string (starts_with) | yes | max length 64, pattern `^txm_.*` | An unmatched reply (txm_…) |
| `personId` | string (starts_with) | yes | max length 64, pattern `^per_.*` | Person id (per_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `moved` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |

## text.send

Sends one text to one person from the business's number, as the staff member calling. words may hold the details {first name}, {business name} and {my first name}, filled by the host. The host checks the number can be texted, that it has not replied STOP, that the person has not turned texts off, that it is at most two texts long, quiet hours, and the day's and the month's limits; a refusal says which (code) and sends nothing. In quiet hours it is refused with the time it may go: pass when 'after_quiet_hours' to send it then. No business name or STOP line is added. People only. Returns the text.

|  |  |
| --- | --- |
| Permission | `texts:send` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string (starts_with) | yes | max length 64, pattern `^per_.*` | Person id (per_…) |
| `words` | string | yes | min length 1, max length 1000 | The words, plain text |
| `when` | `"now"`, `"after_quiet_hours"` |   | default `"now"` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `direction` | `"in"`, `"out"` | yes |   | in: from the person; out: from the business |
| `body` | string | yes |   | The words as sent or received |
| `source` | `"person"`, `"staff"`, `"campaign"`, `"follow_up"`, `"program"` | yes |   | What sent it: the person (a reply), a staff member, a campaign, a follow-up the business set up, or an automatic message of the product |
| `sourceLabel` | string or null | yes |   | The campaign's, follow-up's or automatic message's name |
| `author` | object or null | yes |   | The staff member who wrote it |
| `author.id` | string | yes |   |   |
| `author.name` | string or null | yes |   |   |
| `status` | `"scheduled"`, `"sending"`, `"sent"`, `"delivered"`, `"failed"`, `"received"` | yes |   |   |
| `error` | string or null | yes |   | Why it did not go |
| `keyword` | `"stop"`, `"start"`, `"help"` or null | yes |   |   |
| `segments` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many texts long it is |
| `sendAfter` | string or null | yes |   | When a scheduled text will go |
| `occurredAt` | string | yes |   |   |
| `deliveredAt` | string or null | yes |   |   |

## text.thread

Every text to and from one person, oldest first: the business's texts (each with what sent it: a staff member, a campaign, a follow-up or an automatic message) and the person's replies, with where each stands (scheduled, sent, delivered, failed and why). Returns the latest page; pass earlierCursor back as cursor for the texts before it. People only. Read-only.

|  |  |
| --- | --- |
| Permission | `texts:read` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string (starts_with) | yes | max length 64, pattern `^per_.*` | Person id (per_…) |
| `cursor` | string |   | max length 500 |   |
| `limit` | integer |   | ≥ 1, ≤ 200, default `100` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `person` | object | yes |   |   |
| `person.id` | string | yes |   |   |
| `person.name` | string | yes |   |   |
| `person.firstName` | string or null | yes |   |   |
| `items` | array of object | yes |   | Oldest first |
| `items[].id` | string | yes |   |   |
| `items[].direction` | `"in"`, `"out"` | yes |   | in: from the person; out: from the business |
| `items[].body` | string | yes |   | The words as sent or received |
| `items[].source` | `"person"`, `"staff"`, `"campaign"`, `"follow_up"`, `"program"` | yes |   | What sent it: the person (a reply), a staff member, a campaign, a follow-up the business set up, or an automatic message of the product |
| `items[].sourceLabel` | string or null | yes |   | The campaign's, follow-up's or automatic message's name |
| `items[].author` | object or null | yes |   | The staff member who wrote it |
| `items[].author.id` | string | yes |   |   |
| `items[].author.name` | string or null | yes |   |   |
| `items[].status` | `"scheduled"`, `"sending"`, `"sent"`, `"delivered"`, `"failed"`, `"received"` | yes |   |   |
| `items[].error` | string or null | yes |   | Why it did not go |
| `items[].keyword` | `"stop"`, `"start"`, `"help"` or null | yes |   |   |
| `items[].segments` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many texts long it is |
| `items[].sendAfter` | string or null | yes |   | When a scheduled text will go |
| `items[].occurredAt` | string | yes |   |   |
| `items[].deliveredAt` | string or null | yes |   |   |
| `earlierCursor` | string or null | yes |   | Set when there are earlier texts |
| `writer` | object or null | yes |   | Whether the caller may text this person now; null when they may not send texts |
| `writer.canText` | boolean | yes |   |   |
| `writer.refusal` | object or null | yes |   | Why not, when canText is false |
| `writer.refusal.code` | `"no_number"`, `"not_textable"`, `"stopped"`, `"texts_off"`, `"too_long"`, `"missing_detail"`, `"quiet_hours"`, `"day_limit"`, `"month_limit"`, `"not_set_up"` | yes |   |   |
| `writer.refusal.detail` | string | yes |   | Why, in words |
| `writer.refusal.sendAt` | string |   |   | quiet_hours: when it may go |
| `writer.quietUntil` | string or null | yes |   | Inside quiet hours: when they end |
| `writer.mayAnswerNow` | boolean | yes |   | The person texted in the last hour, so a text may go inside quiet hours |
| `writer.details` | array of object | yes |   | The details a text may hold, written {first name}, with this person's values |
| `writer.details[].key` | `"first name"`, `"business name"`, `"my first name"` | yes |   |   |
| `writer.details[].value` | string or null | yes |   |   |

## text.unmatched

Replies that came from a number no person could be matched to (nobody holds it, or several people do and none was texted), newest first, with the number. Admins only, people only. Read-only.

|  |  |
| --- | --- |
| Permission | `texts:read` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `limit` | integer |   | ≥ 1, ≤ 100, default `50` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].from` | string | yes |   | The number it came from |
| `items[].body` | string | yes |   |   |
| `items[].occurredAt` | string | yes |   |   |
