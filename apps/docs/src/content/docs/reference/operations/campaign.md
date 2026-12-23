---
title: "campaign.* operations"
description: "The core operations named campaign.*"
sidebar:
  label: "campaign"
editUrl: false
---

## campaign.check

Says, for each person a campaign names, whether its text would go to them now and as what words, or why they are left out: no mobile number, they asked for no texts, they have not said yes to offers by text, they have had this week's texts from follow-ups and campaigns, or the text is too long. Also each person's latest text, so someone already in a conversation is seen before sending. Sends nothing. Read-only.

|  |  |
| --- | --- |
| Permission | `texts:send` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `words` | string | yes | min length 1, max length 600 |   |
| `people` | array of string (starts_with) | yes | at least 1, at most 500 |   |
| `leaveOut` | array of string (starts_with) |   | at most 500, default `[]` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `people` | array of object | yes |   |   |
| `people[].personId` | string | yes |   |   |
| `people[].name` | string | yes |   |   |
| `people[].goes` | boolean | yes |   |   |
| `people[].reason` | `"left_out"`, `"no_consent"`, `"said_no"`, `"stopped_texts"`, `"no_number"`, `"texts_off"`, `"not_set_up"`, `"too_long"`, `"missing_detail"`, `"child"`, `"over_limit"`, `"failed"` or null | yes |   |   |
| `people[].why` | string or null | yes |   | Why they are left out, in words |
| `people[].text` | string or null | yes |   | The text as they would get it |
| `people[].texts` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many texts long it is for them |
| `people[].lastTextAt` | string or null | yes |   |   |
| `people[].recent` | `"replied"`, `"texted"` or null | yes |   | A text in the last two days: they replied last, or the business texted last |
| `goesTo` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `texts` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | The most texts it is long for anyone |
| `quietUntil` | string or null | yes |   | Quiet hours for texts: nothing goes until then |

## campaign.get

One campaign: its name, words, who sent it and when, each person it named with whether the text went or why they were left out, and how many have replied or asked for no texts since. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string (starts_with) | yes | max length 64, pattern `^cmp_.*` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `name` | string | yes |   |   |
| `words` | string | yes |   |   |
| `sentAt` | string | yes |   |   |
| `sentBy` | string or null | yes |   |   |
| `sent` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `pending` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `leftOut` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `failed` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `replied` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `stopped` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Asked for no texts after it |
| `people` | array of object | yes |   |   |
| `people[].personId` | string | yes |   |   |
| `people[].name` | string | yes |   |   |
| `people[].outcome` | `"pending"`, `"sent"`, `"left_out"`, `"failed"` | yes |   |   |
| `people[].reason` | `"left_out"`, `"no_consent"`, `"said_no"`, `"stopped_texts"`, `"no_number"`, `"texts_off"`, `"not_set_up"`, `"too_long"`, `"missing_detail"`, `"child"`, `"over_limit"`, `"failed"` or null | yes |   |   |
| `people[].why` | string or null | yes |   |   |
| `people[].replied` | boolean | yes |   |   |

## campaign.list

Lists the campaigns sent, newest first: each one's name, words, who sent it and when, and how many people it went to, is still going to, left out and failed for. Read-only.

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
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].words` | string | yes |   |   |
| `items[].sentAt` | string | yes |   |   |
| `items[].sentBy` | string or null | yes |   |   |
| `items[].sent` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `items[].pending` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `items[].leftOut` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `items[].failed` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |

## campaign.send

Sends a campaign: one text to each person named, as the staff member calling. Every person is decided at this moment (the number, a STOP, their yes to offers by text, two texts at most, the weekly limit shared with follow-ups); who cannot get it is left out and listed with why. Refused in quiet hours. It cannot be taken back. People only.

|  |  |
| --- | --- |
| Permission | `texts:send` |
| Risk | `outbound` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `name` | string | yes | min length 1, max length 120 |   |
| `words` | string | yes | min length 1, max length 600 |   |
| `people` | array of string (starts_with) | yes | at least 1, at most 500 |   |
| `leaveOut` | array of string (starts_with) |   | at most 500, default `[]` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `sent` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `pending` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Still going: sent over the next minutes |
| `leftOut` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `failed` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
