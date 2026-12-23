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

## text.blanks

The blanks a text to one person may hold about one record (a visit's day, a job's address), as the pack that owns the record declares them, each with what the host would put in for this record and why not when it has nothing. A blank is written in the text in braces by its key ({day of the visit}); pass the same record as about to text.send. The record is read as the caller and must be this person's. An object that declares no blanks answers none. For staff who may send texts. People only. Read-only.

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
| `about` | object | yes |   |   |
| `about.object` | string | yes | pattern `^[a-z][a-z0-9-]{0,39}\.[a-z][a-zA-Z0-9]{0,39}$` | The object's name: jobs.visit |
| `about.id` | string | yes | min length 1, max length 64 | The record's id |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].key` | string | yes |   | How it is written in a text, in braces |
| `items[].name` | string | yes |   | Its name in the pack's declaration: jobs.visit.day |
| `items[].group` | string | yes |   | The heading it is offered under |
| `items[].value` | string or null | yes |   | What goes in for this record |
| `items[].problem` | string or null | yes |   | Why there is nothing to put in |

## text.people

The people the business has texts with, the one with the newest text first, each with that text and whether it is a reply nobody has answered (needsReply). needsReply: true lists only those. Up to 200. People only. Read-only.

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
| `needsReply` | boolean |   | default `false` |   |
| `limit` | integer |   | ≥ 1, ≤ 200, default `100` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].person` | object | yes |   |   |
| `items[].person.id` | string | yes |   |   |
| `items[].person.name` | string | yes |   |   |
| `items[].last` | object | yes |   |   |
| `items[].last.direction` | `"in"`, `"out"` | yes |   |   |
| `items[].last.body` | string | yes |   |   |
| `items[].last.source` | `"person"`, `"staff"`, `"campaign"`, `"follow_up"`, `"program"` | yes |   | What sent it: the person (a reply), a staff member, a campaign, a follow-up the business set up, or an automatic message of the product |
| `items[].last.sourceLabel` | string or null | yes |   |   |
| `items[].last.authorName` | string or null | yes |   |   |
| `items[].last.occurredAt` | string | yes |   |   |
| `items[].needsReply` | boolean | yes |   |   |
| `waiting` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many of those listed need a reply |

## text.preview

What one text written for many people would be for each of them, before anything is sent: the words with that person's details filled in, how many texts long it is, whether they would be left out and why, and what was last said between them and the business (lastSaid: 'replied_not_answered', 'texted' or 'none'). People in a conversation with the business in the last two days come first. leaveOut names people the sender leaves out: they stay listed and are not counted. campaign: true asks as a campaign does (the person's yes to news and offers) and adds the business's name and 'Reply STOP to stop'. Sends nothing. People only. Read-only.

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
| `words` | string | yes | min length 1, max length 1000 |   |
| `personIds` | array of string (starts_with) | yes | at least 1, at most 200 |   |
| `campaign` | boolean |   | default `true` |   |
| `leaveOut` | array of string (starts_with) |   | at most 200, default `[]` | People the sender chose to leave out: listed, and not counted |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].person` | object | yes |   |   |
| `items[].person.id` | string | yes |   |   |
| `items[].person.name` | string | yes |   |   |
| `items[].text` | string | yes |   | As this person would get it |
| `items[].texts` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many texts long |
| `items[].leftOut` | object or null | yes |   | Why they would not get it, or null |
| `items[].leftOut.code` | `"no_number"`, `"not_textable"`, `"stopped"`, `"texts_off"`, `"too_long"`, `"missing_detail"`, `"quiet_hours"`, `"day_limit"`, `"month_limit"`, `"not_set_up"` | yes |   |   |
| `items[].leftOut.detail` | string | yes |   | Why, in words |
| `items[].leftOut.sendAt` | string |   |   | quiet_hours: when it may go |
| `items[].lastSaid` | `"replied_not_answered"`, `"texted"`, `"none"` | yes |   |   |
| `items[].last` | object or null | yes |   |   |
| `items[].last.direction` | `"in"`, `"out"` | yes |   |   |
| `items[].last.body` | string | yes |   |   |
| `items[].last.source` | `"person"`, `"staff"`, `"campaign"`, `"follow_up"`, `"program"` | yes |   | What sent it: the person (a reply), a staff member, a campaign, a follow-up the business set up, or an automatic message of the product |
| `items[].last.sourceLabel` | string or null | yes |   |   |
| `items[].last.authorName` | string or null | yes |   |   |
| `items[].last.occurredAt` | string | yes |   |   |
| `items[].inConversation` | boolean | yes |   | A text either way in the last two days |
| `going` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many would get it |
| `each` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many texts long it is for the person it is longest for |
| `texts` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many texts in all, for those who would get it |
| `priceMinor` | integer or null | yes |   | The price of one text, when it is set |
| `costMinor` | integer or null | yes |   | What sending it would cost, when a price is set |

## text.saved.list

The business's saved messages for texts, by name: its own and the ones its product ships (starter: true), each with its words as written (details unfilled) and the moment a screen starts with it, if any. People only. Read-only.

|  |  |
| --- | --- |
| Permission | `texts:read` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].words` | string | yes |   |   |
| `items[].starter` | boolean | yes |   | The product ships it: it can be reworded, never removed |
| `items[].reworded` | boolean | yes |   | A starter whose name or words the business changed |
| `items[].readyWhen` | string or null | yes |   |   |
| `items[].version` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `items[].updatedAt` | string | yes |   |   |
| `details` | array of object | yes |   | The details a message may hold, with the business's name and the caller's first name for a sample (the person's first name has no value here) |
| `details[].key` | `"first name"`, `"business name"`, `"my first name"`, `"booking link"` | yes |   |   |
| `details[].value` | string or null | yes |   |   |
| `details[].group` | string |   |   | The heading it is offered under; none, with the names |

## text.saved.remove

Removes one of the business's own saved messages for texts: it is no longer offered. A starter the product ships is refused (reword it, or put its original back). People only.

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
| `id` | string (starts_with) | yes | max length 64, pattern `^svr_.*` | Saved message id (svr_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

## text.saved.restore

Puts a reworded starter's original name and words back. Refused for a message that is not a starter. People only. Returns the saved message.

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
| `id` | string (starts_with) | yes | max length 64, pattern `^svr_.*` | Saved message id (svr_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `name` | string | yes |   |   |
| `words` | string | yes |   |   |
| `starter` | boolean | yes |   | The product ships it: it can be reworded, never removed |
| `reworded` | boolean | yes |   | A starter whose name or words the business changed |
| `readyWhen` | string or null | yes |   |   |
| `version` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `updatedAt` | string | yes |   |   |

## text.saved.save

Saves a message for texts, for everyone who sends them: without id a new one, with id that one reworded (a starter too). name and words are required; readyWhen is optional (null clears it). Refused when it is more than two texts long with each name at its longest. People only. Returns the saved message.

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
| `id` | string (starts_with) |   | max length 64, pattern `^svr_.*` | Saved message id (svr_…) |
| `name` | string | yes | min length 1, max length 120 | Its name |
| `words` | string | yes | min length 1, max length 1000 | The message, plain text. Details: {first name}, {business name}, {my first name}, {booking link} |
| `readyWhen` | string or null |   |   | The moment a screen starts the box with it, such as visit.running_late |
| `version` | integer |   | ≥ 0, ≤ 9007199254740991 | The version you read |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `name` | string | yes |   |   |
| `words` | string | yes |   |   |
| `starter` | boolean | yes |   | The product ships it: it can be reworded, never removed |
| `reworded` | boolean | yes |   | A starter whose name or words the business changed |
| `readyWhen` | string or null | yes |   |   |
| `version` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `updatedAt` | string | yes |   |   |

## text.saved.starter

A saved message the product ships, made once under its key: a second call with the same key changes nothing, so the business's own wording is never overwritten. For a product's setup. Admins only, people only. Returns its id.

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
| `key` | string | yes | min length 1, max length 80, pattern `^[a-z][a-z0-9_.:-]*$` | Unique for ever, such as jobs:running_late |
| `name` | string | yes | min length 1, max length 120 | Its name |
| `words` | string | yes | min length 1, max length 1000 | The message, plain text. Details: {first name}, {business name}, {my first name}, {booking link} |
| `readyWhen` | string or null |   |   | The moment a screen starts the box with it, such as visit.running_late |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `made` | boolean | yes |   |   |

## text.send

Sends one text to one person from the business's number, as the staff member calling. words may hold the details {first name}, {business name}, {my first name} and {booking link} (the page where a customer books, when the business has set one), filled by the host, and with about the blanks its pack declares for that record. The host checks the number can be texted, that it has not replied STOP, that the person has not turned texts off, that it is at most two texts long, quiet hours, and the day's and the month's limits; a refusal says which (code) and sends nothing. In quiet hours it is refused with the time it may go: pass when 'after_quiet_hours' to send it then. No business name or STOP line is added. People only. Returns the text.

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
| `personId` | string (starts_with) | yes | max length 64, pattern `^per_.*` | Person id (per_…) |
| `words` | string | yes | min length 1, max length 1000 | The words, plain text |
| `when` | `"now"`, `"after_quiet_hours"` |   | default `"now"` |   |
| `about` | object |   |   | The record the text is about, when its words hold a blank its pack declares ({day of the visit}): the host fills each from this record, read as the caller. The record must be this person's. text.blanks lists them |
| `about.object` | string | yes | pattern `^[a-z][a-z0-9-]{0,39}\.[a-z][a-zA-Z0-9]{0,39}$` | The object's name: jobs.visit |
| `about.id` | string | yes | min length 1, max length 64 | The record's id |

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

Every text to and from one person, oldest first: the business's texts (each with what sent it: a staff member, a campaign, a follow-up or an automatic message) and the person's replies, with where each stands (scheduled, sent, delivered, failed and why). Returns the latest page; pass earlierCursor back as cursor for the texts before it. People only. An account with a pack role (a coach) reads only the people it looks after, and never writes one (writer is null). Read-only.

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
| `person.number` | string or null | yes |   | Their first phone number as it was typed, to show and to call; null: none, or the caller holds a pack role |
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
| `writer.details[].key` | `"first name"`, `"business name"`, `"my first name"`, `"booking link"` | yes |   |   |
| `writer.details[].value` | string or null | yes |   |   |
| `writer.details[].group` | string |   |   | The heading it is offered under; none, with the names |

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
